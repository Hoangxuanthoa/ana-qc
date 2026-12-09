"use client";

// Trạng thái màn hình QC: phiếu đang mở, ảnh của phiếu, danh mục, thông báo
// nhanh (toast) và các bảng trượt (sheet). Mọi thay đổi phiếu đi qua
// update(): ghi vào IndexedDB rồi báo hàng đợi đồng bộ.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Local, type LocalInspection, type LocalPhoto } from "@/lib/qc/local-db";
import { Sync } from "@/lib/qc/sync";
import { api, inspectionCode, today, uuid } from "@/lib/qc/util";
import { pullInspection } from "@/lib/qc/pull";
import type { Catalog, Me } from "@/lib/qc/types";
import { COMPANY_AQL } from "@/lib/qc/aql";

export type View = "home" | "insp" | "item" | "finish";
export type CaptureTarget = { itemId: string; group?: string };

type Store = {
  me: Me;
  catalog: Catalog;
  reloadCatalog: () => Promise<void>;
  view: View;
  setView: (v: View) => void;
  insp: LocalInspection | null;
  photos: LocalPhoto[];
  openInsp: (id: string) => Promise<void>;
  newInsp: () => Promise<void>;
  update: (fn: (d: LocalInspection) => void, opts?: { local?: boolean }) => Promise<void>;
  deleteInsp: () => Promise<void>;
  addPhoto: (p: LocalPhoto) => Promise<void>;
  removePhoto: (p: LocalPhoto) => Promise<void>;
  relabelPhotos: (match: (p: LocalPhoto) => boolean, labelVi: string, labelEn: string) => Promise<void>;
  // Đổi thông tin 1 ảnh (chuyển mục, đổi tên) — ảnh đã gửi thì gửi lại thông tin.
  patchPhoto: (id: string, patch: Partial<Pick<LocalPhoto, "groupKey" | "slot" | "labelVi" | "labelEn" | "defectId">>) => Promise<void>;
  toast: (msg: string, ms?: number) => void;
  openSheet: (render: (close: () => void) => ReactNode) => void;
  itemId: string | null; // mã hàng đang mở ở màn hình chi tiết
  openItem: (id: string) => void;
  capture: CaptureTarget | null; // đang chụp mã hàng nào, mở ở mục nào
  setCapture: (t: CaptureTarget | null) => void;
};

const Ctx = createContext<Store | null>(null);
export const useQc = () => {
  const s = useContext(Ctx);
  if (!s) throw new Error("useQc ngoài QcProvider");
  return s;
};

const EMPTY: Catalog = { users: [], customers: [], suppliers: [], defects: [] };

// Ảnh nhỏ hiển thị: tạo object URL một lần cho mỗi ảnh. Ảnh tải từ máy chủ
// (không có file trên máy) thì dùng link xem có thời hạn.
const urlCache = new Map<string, string>();
export function thumbURL(p: LocalPhoto) {
  const file = p.thumb ?? p.blob;
  if (!file) return p.remoteUrl ?? "";
  let u = urlCache.get(p.id);
  if (!u) {
    u = URL.createObjectURL(file);
    urlCache.set(p.id, u);
  }
  return u;
}

export function QcProvider({ me, children }: { me: Me; children: ReactNode }) {
  const [catalog, setCatalog] = useState<Catalog>(EMPTY);
  const [view, setView] = useState<View>("home");
  const [insp, setInsp] = useState<LocalInspection | null>(null);
  const [photos, setPhotos] = useState<LocalPhoto[]>([]);
  const [toastMsg, setToastMsg] = useState<{ msg: string; on: boolean }>({ msg: "", on: false });
  const [sheets, setSheets] = useState<{ id: number; render: (close: () => void) => ReactNode }[]>([]);
  const [capture, setCapture] = useState<CaptureTarget | null>(null);
  const [itemId, setItemId] = useState<string | null>(null);
  const openItem = useCallback((id: string) => {
    setItemId(id);
    setView("item");
  }, []);
  const inspRef = useRef<LocalInspection | null>(null);
  const toastT = useRef<ReturnType<typeof setTimeout>>(undefined);
  const sheetSeq = useRef(0);

  const toast = useCallback((msg: string, ms = 2200) => {
    setToastMsg({ msg, on: true });
    clearTimeout(toastT.current);
    toastT.current = setTimeout(() => setToastMsg((t) => ({ ...t, on: false })), ms);
  }, []);

  const reloadCatalog = useCallback(async () => {
    const r = await api<{ catalog: Catalog }>("/api/bootstrap");
    setCatalog(r.catalog);
    await Local.putCatalog(r.catalog);
  }, []);

  useEffect(() => {
    Local.getCatalog().then((c) => c && setCatalog(c));
    reloadCatalog().catch((e) => console.warn("bootstrap", e));
    Sync.start();
    return Sync.onPhotoSynced((p) => setPhotos((list) => list.map((x) => (x.id === p.id ? p : x))));
  }, [reloadCatalog]);

  const setCurrent = (i: LocalInspection | null) => {
    inspRef.current = i;
    setInsp(i);
  };

  const openInsp = useCallback(
    async (id: string) => {
      let i = await Local.getInspection(id);
      if (!i) {
        // Phiếu làm ở máy khác: tải về trước khi mở.
        toast("Đang tải phiếu từ máy chủ…", 6000);
        try {
          i = await pullInspection(id, me.id);
        } catch (e) {
          toast(`Không tải được phiếu: ${e instanceof Error ? e.message : e}`, 4000);
          return;
        }
        toast("Đã tải phiếu", 1200);
        if (!i) return;
      }
      setCurrent(i);
      setPhotos((await Local.photosOf(id)).filter((p) => !p.deleted));
      setView("insp");
      // Làm mới ở nền: bản mới sửa ở máy khác, link ảnh hết hạn.
      if (navigator.onLine && !i.dirty) {
        pullInspection(id, me.id)
          .then(async (fresh) => {
            const cur = inspRef.current;
            if (!fresh || !cur || cur.id !== id || cur.dirty) return;
            setCurrent(fresh);
            setPhotos((await Local.photosOf(id)).filter((p) => !p.deleted));
          })
          .catch((e) => console.warn("pull", e));
      }
    },
    [me.id, toast],
  );

  const newInsp = useCallback(async () => {
    const now = Date.now();
    const i: LocalInspection = {
      id: uuid(),
      code: inspectionCode(),
      type: "FINAL",
      status: "DRAFT",
      customerCode: "",
      sales: "",
      orderNo: "",
      piNo: "",
      inspectionDate: today(),
      inspectorIds: [me.id],
      totalQty: null,
      packedPct: null,
      resultOverride: null,
      aql: COMPANY_AQL,
      remarksVi: "",
      items: [],
      createdById: me.id,
      createdAt: now,
      updatedAt: now,
      ownerId: me.id,
      dirty: true,
    };
    await Local.putInspection(i);
    setCurrent(i);
    setPhotos([]);
    setView("insp");
    Sync.kick();
  }, [me.id]);

  // local: chỉ đổi thông tin riêng của máy (VD link báo cáo), không cần gửi lên.
  const update = useCallback(async (fn: (d: LocalInspection) => void, opts?: { local?: boolean }) => {
    const cur = inspRef.current;
    if (!cur) return;
    const next = structuredClone(cur);
    fn(next);
    if (!opts?.local) {
      next.updatedAt = Date.now();
      next.dirty = true;
    }
    setCurrent(next);
    await Local.putInspection(next);
    if (!opts?.local) Sync.kick();
  }, []);

  const deleteInsp = useCallback(async () => {
    const cur = inspRef.current;
    if (!cur) return;
    await Local.putInspection({ ...cur, deleted: true });
    setCurrent(null);
    setPhotos([]);
    setView("home");
    Sync.kick(100);
  }, []);

  const addPhoto = useCallback(async (p: LocalPhoto) => {
    await Local.putPhoto(p);
    setPhotos((list) => [...list, p]);
    Sync.kick();
  }, []);

  const removePhoto = useCallback(async (p: LocalPhoto) => {
    setPhotos((list) => list.filter((x) => x.id !== p.id));
    const cur = await Local.getPhoto(p.id);
    if (cur?.synced || cur?.r2Key) await Local.putPhoto({ ...cur, deleted: true, synced: true, blob: null });
    else await Local.deletePhoto(p.id);
    Sync.kick();
  }, []);

  const relabelPhotos = useCallback(async (match: (p: LocalPhoto) => boolean, labelVi: string, labelEn: string) => {
    const cur = inspRef.current;
    if (!cur) return;
    const changed = new Map<string, LocalPhoto>();
    for (const p of await Local.photosOf(cur.id)) {
      if (p.deleted || !match(p)) continue;
      const n = { ...p, labelVi, labelEn, metaDirty: p.synced || p.metaDirty };
      changed.set(p.id, n);
      await Local.putPhoto(n);
    }
    setPhotos((list) => list.map((p) => changed.get(p.id) ?? p));
    Sync.kick();
  }, []);

  const patchPhoto = useCallback(
    async (id: string, patch: Partial<Pick<LocalPhoto, "groupKey" | "slot" | "labelVi" | "labelEn" | "defectId">>) => {
      const cur = await Local.getPhoto(id);
      if (!cur || cur.deleted) return;
      const n = { ...cur, ...patch, metaDirty: cur.synced || !!cur.r2Key || cur.metaDirty };
      await Local.putPhoto(n);
      setPhotos((list) => list.map((p) => (p.id === id ? { ...p, ...patch, metaDirty: n.metaDirty } : p)));
      Sync.kick();
    },
    [],
  );

  const openSheet = useCallback((render: (close: () => void) => ReactNode) => {
    const id = ++sheetSeq.current;
    setSheets((s) => [...s, { id, render }]);
  }, []);

  const store = useMemo<Store>(
    () => ({
      me,
      catalog,
      reloadCatalog,
      view,
      setView,
      insp,
      photos,
      openInsp,
      newInsp,
      update,
      deleteInsp,
      addPhoto,
      removePhoto,
      relabelPhotos,
      patchPhoto,
      toast,
      openSheet,
      itemId,
      openItem,
      capture,
      setCapture,
    }),
    [me, catalog, reloadCatalog, view, insp, photos, openInsp, newInsp, update, deleteInsp, addPhoto, removePhoto, relabelPhotos, patchPhoto, toast, openSheet, itemId, openItem, capture],
  );

  return (
    <Ctx.Provider value={store}>
      {children}
      {sheets.map((s) => {
        const close = () => setSheets((list) => list.filter((x) => x.id !== s.id));
        return <SheetHost key={s.id}>{s.render(close)}</SheetHost>;
      })}
      <div className={`toast ${toastMsg.on ? "on" : ""}`}>{toastMsg.msg}</div>
    </Ctx.Provider>
  );
}

// Mỗi sheet render trong component riêng để có state riêng.
function SheetHost({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
