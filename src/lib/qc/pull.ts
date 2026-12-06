// Tải phiếu từ máy chủ về máy — để mở được phiếu làm ở máy khác (Safari ↔
// app ngoài màn hình chính là 2 "máy" riêng trên iPhone), hoặc khi đổi điện thoại.
// Ảnh không tải file về, chỉ giữ link xem có thời hạn; khi cần dữ liệu ảnh
// (dựng PDF) thì lấy qua /api/file.
import { Local, type LocalInspection, type LocalPhoto } from "./local-db";
import type { InspectionDraft } from "./types";
import { api } from "./util";

export type ServerSummary = {
  id: string;
  code: string;
  status: "DRAFT" | "DONE";
  customerCode: string;
  orderNo: string;
  inspectionDate: string;
  inspectorIds: string[];
  result: "PASS" | "FAIL" | "PENDING" | null;
  items: number;
  photos: number;
  updatedAt: string;
};

type Detail = {
  inspection: InspectionDraft & { reports: { vi?: string; en?: string }; updatedAt: string };
  photos: (Omit<LocalPhoto, "blob" | "thumb" | "synced" | "deleted" | "inspectionId"> & { url: string })[];
  urlExpiresAt: number;
};

export async function serverList() {
  return (await api<{ inspections: ServerSummary[] }>("/api/inspections")).inspections;
}

// Ghi bản trên máy chủ vào máy. Phiếu đang có thay đổi chưa gửi thì giữ nguyên
// phần dữ liệu trên máy (bản trên máy mới hơn), chỉ cập nhật link ảnh.
export async function pullInspection(id: string, ownerId: string): Promise<LocalInspection | undefined> {
  const d = await api<Detail>(`/api/inspections/${id}`);
  const local = await Local.getInspection(id);
  const keepLocal = !!local && (local.dirty || local.deleted);

  let insp: LocalInspection;
  if (keepLocal) {
    insp = local!;
  } else {
    const { updatedAt, reports, ...rest } = d.inspection;
    insp = {
      ...rest,
      // updatedAt trên máy dùng giờ của máy; giữ giá trị cũ nếu có để không làm lệch thứ tự.
      updatedAt: local?.updatedAt ?? Date.parse(updatedAt),
      ownerId: local?.ownerId ?? ownerId,
      dirty: false,
      reports,
      serverUpdatedAt: updatedAt,
    };
    await Local.putInspection(insp);
  }

  const localPhotos = await Local.photosOf(id);
  const byId = new Map(localPhotos.map((p) => [p.id, p]));
  const onServer = new Set<string>();
  for (const sp of d.photos) {
    onServer.add(sp.id);
    const lp = byId.get(sp.id);
    if (lp) {
      if (lp.deleted) continue;
      await Local.putPhoto({ ...lp, r2Key: sp.r2Key, synced: true, remoteUrl: sp.url, remoteExp: d.urlExpiresAt });
    } else {
      const { url, ...meta } = sp;
      await Local.putPhoto({
        ...meta,
        inspectionId: id,
        blob: null,
        thumb: null,
        remoteUrl: url,
        remoteExp: d.urlExpiresAt,
        synced: true,
        deleted: false,
      });
    }
  }
  // Ảnh đã gửi lên nhưng máy chủ không còn → đã bị xoá ở máy khác.
  if (!keepLocal)
    for (const lp of localPhotos)
      if (lp.synced && !lp.deleted && !lp.metaDirty && !onServer.has(lp.id)) await Local.deletePhoto(lp.id);

  return insp;
}
