// Hàng đợi đồng bộ — chuyển từ "Sync" trong bản mẫu.
// Thứ tự mỗi lượt: xoá phiếu đã xoá → lưu phiếu có thay đổi → xoá ảnh đã xoá
// → gửi ảnh mới (xin link R2, PUT ảnh thẳng lên R2, rồi ghi dòng qc_photos).
// Lỗi giữa chừng thì giữ nguyên, 15 giây sau thử lại.
import { Local, type LocalInspection, type LocalPhoto } from "./local-db";
import { api, ApiError, isTimeout, timeoutSignal } from "./util";

export type SyncState = {
  pending: number; // số việc còn chờ gửi (phiếu + ảnh)
  pendingInsp: number;
  pendingPhotos: number;
  running: boolean;
  error: string; // lỗi gần nhất (trống = không lỗi)
  errorAt: number | null;
  lastOk: number | null; // lần đồng bộ xong gần nhất
  online: boolean;
};

let state: SyncState = {
  pending: 0,
  pendingInsp: 0,
  pendingPhotos: 0,
  running: false,
  error: "",
  errorAt: null,
  lastOk: null,
  online: true,
};
const listeners = new Set<() => void>();
const photoListeners = new Set<(p: LocalPhoto) => void>();
let timer: ReturnType<typeof setTimeout> | undefined;
let retry: ReturnType<typeof setTimeout> | undefined;
let started = false;

function set(patch: Partial<SyncState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

// Phần dữ liệu phiếu gửi lên máy chủ (bỏ các cột chỉ dùng trên máy).
function payload(i: LocalInspection) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { ownerId, dirty, deleted, reports, serverUpdatedAt, ...rest } = i;
  return rest;
}

async function uploadPhoto(p: LocalPhoto) {
  if (!p.r2Key) {
    if (!p.blob) throw new Error("Ảnh không còn trên máy");
    const { url, key } = await api<{ url: string; key: string }>("/api/upload-url", {
      method: "POST",
      json: { inspectionId: p.inspectionId, kind: "photo", photoId: p.id },
    });
    // Gửi thẳng lên kho R2; quá 2 phút thì huỷ để không kẹt cả hàng đợi.
    const put = await fetch(url, {
      method: "PUT",
      body: p.blob,
      headers: { "Content-Type": "image/jpeg" },
      signal: timeoutSignal(120000),
    }).catch((e) => {
      throw new Error(`Gửi ảnh lên kho lỗi: ${isTimeout(e) ? "quá thời gian chờ" : e?.message || e}`);
    });
    if (!put.ok) throw new Error(`Gửi ảnh lên kho lỗi (${put.status})`);
    p.r2Key = key;
    // Lưu key ngay: lần thử lại sẽ không gửi lại file.
    const cur = await Local.getPhoto(p.id);
    if (cur) await Local.putPhoto({ ...cur, r2Key: key });
  }
  await api("/api/photos", {
    method: "POST",
    json: {
      id: p.id,
      inspectionId: p.inspectionId,
      itemId: p.itemId,
      defectId: p.defectId,
      groupKey: p.groupKey,
      slot: p.slot,
      labelVi: p.labelVi,
      labelEn: p.labelEn,
      r2Key: p.r2Key,
      width: p.width,
      height: p.height,
      bytes: p.blob?.size ?? null,
      takenAt: p.takenAt,
    },
  });
}

async function run() {
  if (state.running) return;
  set({ running: true, online: navigator.onLine });
  clearTimeout(retry);
  try {
    const insps = await Local.allInspections();
    const photos = await Local.allPhotos();
    const photoTodo = photos.filter((p) => (p.deleted && p.synced) || (!p.deleted && (!p.synced || p.metaDirty)));
    const pendingInsp = insps.filter((i) => i.dirty || i.deleted).length;
    let pending = pendingInsp + photoTodo.length;
    set({ pending, pendingInsp, pendingPhotos: photoTodo.length });
    if (!navigator.onLine) return;
    const done = () => set({ pending: (pending = Math.max(0, pending - 1)) });

    for (const i of insps.filter((x) => x.deleted)) {
      await api(`/api/inspections/${i.id}`, { method: "DELETE" });
      await Local.removeInspection(i.id);
      done();
    }

    const failed = new Set<string>();
    for (const i of insps.filter((x) => x.dirty && !x.deleted)) {
      let res: { updatedAt?: string };
      try {
        res = await api<{ updatedAt?: string }>(`/api/inspections/${i.id}`, { method: "PUT", json: payload(i) });
      } catch (e) {
        // Lỗi dữ liệu/quyền của riêng phiếu này: báo lỗi, các phiếu khác vẫn chạy.
        if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 401) {
          failed.add(i.id);
          set({ error: `${i.code}: ${e.message}`, errorAt: Date.now() });
          continue;
        }
        throw e;
      }
      const cur = await Local.getInspection(i.id);
      if (cur && cur.updatedAt === i.updatedAt) await Local.putInspection({ ...cur, dirty: false, serverUpdatedAt: res.updatedAt });
      else if (cur) await Local.putInspection({ ...cur, serverUpdatedAt: res.updatedAt });
      done();
    }

    const deletedInsp = new Set(insps.filter((x) => x.deleted).map((x) => x.id));
    for (const p of photoTodo.sort((a, b) => a.takenAt - b.takenAt)) {
      if (deletedInsp.has(p.inspectionId)) continue;
      if (p.deleted) {
        await api(`/api/photos/${p.id}`, { method: "DELETE" });
        await Local.deletePhoto(p.id);
      } else {
        // Phiếu chưa lưu được lên máy chủ thì chưa gửi ảnh của nó.
        const owner = await Local.getInspection(p.inspectionId);
        if (!owner) {
          await Local.deletePhoto(p.id);
          done();
          continue;
        }
        if (owner.dirty || failed.has(p.inspectionId)) continue;
        try {
          await uploadPhoto(p);
        } catch (e) {
          // Mã hàng/lỗi chứa ảnh đã bị xoá → bỏ ảnh.
          if (e instanceof ApiError && e.status === 410) {
            await Local.deletePhoto(p.id);
            done();
            continue;
          }
          throw e;
        }
        const cur = await Local.getPhoto(p.id);
        if (cur) {
          const next = { ...cur, synced: true, r2Key: p.r2Key, metaDirty: cur.metaDirty && (cur.labelVi !== p.labelVi || cur.groupKey !== p.groupKey || cur.defectId !== p.defectId || cur.slot !== p.slot) };
          await Local.putPhoto(next);
          photoListeners.forEach((l) => l(next));
        }
      }
      done();
    }
    if (!failed.size) set({ error: "", errorAt: null, lastOk: Date.now() });
  } catch (e) {
    console.warn("sync", e);
    set({ error: e instanceof Error ? e.message : String(e), errorAt: Date.now() });
    retry = setTimeout(kick, 15000);
  } finally {
    set({ running: false });
    // Có thay đổi mới trong lúc đang chạy → chạy thêm lượt nữa.
    const insps = await Local.allInspections();
    if (navigator.onLine && !state.error && insps.some((i) => i.dirty || i.deleted)) kick();
  }
}

export function kick(delay = 800) {
  clearTimeout(timer);
  timer = setTimeout(run, delay);
}

export const Sync = {
  kick,
  get: () => state,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
  // Chạy đồng bộ ngay và chờ xong (dùng trước khi gửi báo cáo PDF).
  async flush() {
    clearTimeout(timer);
    while (state.running) await new Promise((r) => setTimeout(r, 200));
    await run();
    return state;
  },
  onPhotoSynced(l: (p: LocalPhoto) => void) {
    photoListeners.add(l);
    return () => void photoListeners.delete(l);
  },
  start() {
    if (started) return;
    started = true;
    addEventListener("online", () => kick(100));
    addEventListener("offline", () => set({ online: false }));
    setInterval(() => kick(0), 30000);
    kick(300);
  },
};
