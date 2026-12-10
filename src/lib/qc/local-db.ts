// Lưu trên máy (IndexedDB) — mất mạng vẫn làm tiếp được, có mạng thì
// sync.ts đẩy lên máy chủ. Giống bản mẫu, thêm ownerId để 2 người dùng
// chung một máy không thấy phiếu của nhau.
import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Catalog, InspectionDraft } from "./types";

export type LocalInspection = InspectionDraft & {
  ownerId: string; // người đăng nhập trên máy này khi tạo/mở phiếu
  dirty: boolean; // có thay đổi chưa gửi lên máy chủ
  deleted?: boolean; // đã xoá trên máy, chờ xoá trên máy chủ
  reports?: { vi?: string; en?: string }; // r2Key của PDF đã lưu
  serverUpdatedAt?: string; // thời điểm bản trên máy chủ đổi lần cuối (để biết có bản mới từ máy khác)
};

export type LocalPhoto = {
  id: string;
  inspectionId: string;
  itemId: string;
  defectId: string | null;
  groupKey: string;
  slot: number | null;
  labelVi: string;
  labelEn: string;
  blob: Blob | null; // null khi đã giải phóng bộ nhớ, hoặc ảnh tải từ máy chủ về (ảnh vẫn trên R2)
  thumb: Blob | null; // null với ảnh tải từ máy chủ — hiển thị bằng remoteUrl
  remoteUrl?: string; // link xem ảnh trên R2 (có thời hạn)
  remoteExp?: number; // hết hạn lúc (ms)
  width: number;
  height: number;
  takenAt: number;
  synced: boolean;
  deleted: boolean;
  r2Key?: string;
  metaDirty?: boolean; // đã gửi ảnh, nhưng tên (nhãn) vừa đổi → gửi lại thông tin
};

interface QcDB extends DBSchema {
  insp: { key: string; value: LocalInspection };
  photos: { key: string; value: LocalPhoto; indexes: { insp: string } };
  kv: { key: string; value: unknown };
}

let dbp: Promise<IDBPDatabase<QcDB>> | null = null;

export function db() {
  if (!dbp) {
    dbp = openDB<QcDB>("ana-qc", 1, {
      upgrade(d) {
        d.createObjectStore("insp", { keyPath: "id" });
        d.createObjectStore("photos", { keyPath: "id" }).createIndex("insp", "inspectionId");
        d.createObjectStore("kv");
      },
    });
    if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  }
  return dbp;
}

export const Local = {
  async inspections(ownerId: string) {
    const all = await (await db()).getAll("insp");
    return all.filter((i) => i.ownerId === ownerId && !i.deleted).sort((a, b) => b.updatedAt - a.updatedAt);
  },
  async allInspections() {
    return (await db()).getAll("insp");
  },
  async getInspection(id: string) {
    return (await db()).get("insp", id);
  },
  async putInspection(i: LocalInspection) {
    await (await db()).put("insp", i);
  },
  async removeInspection(id: string) {
    const d = await db();
    const tx = d.transaction(["insp", "photos"], "readwrite");
    for (const k of await tx.objectStore("photos").index("insp").getAllKeys(id)) await tx.objectStore("photos").delete(k);
    await tx.objectStore("insp").delete(id);
    await tx.done;
  },
  async photosOf(inspectionId: string) {
    return (await db()).getAllFromIndex("photos", "insp", inspectionId);
  },
  async allPhotos() {
    return (await db()).getAll("photos");
  },
  async getPhoto(id: string) {
    return (await db()).get("photos", id);
  },
  async putPhoto(p: LocalPhoto) {
    await (await db()).put("photos", p);
  },
  async deletePhoto(id: string) {
    await (await db()).delete("photos", id);
  },
  async getCatalog() {
    return ((await db()).get("kv", "catalog") as Promise<Catalog | undefined>);
  },
  async putCatalog(c: Catalog) {
    await (await db()).put("kv", c, "catalog");
  },
  // Bản PDF xuất gần nhất của 1 phiếu, giữ trên máy để mở lại ngay không cần dựng lại.
  async getReport(inspectionId: string) {
    return (await db()).get("kv", `report:${inspectionId}`) as Promise<LocalReport | undefined>;
  },
  async putReport(inspectionId: string, r: LocalReport) {
    await (await db()).put("kv", r, `report:${inspectionId}`);
  },
};

// at = lúc xuất; inspUpdatedAt = phiếu sửa lần cuối lúc xuất (để biết phiếu đã sửa sau đó chưa).
export type LocalReport = { blob: Blob; name: string; at: number; inspUpdatedAt: number };
