// Cách đặt tên file trên R2, gom một chỗ:
//   qc/<yyyy-MM>/<inspection_id>/<photo_id>.jpg
//   qc/<yyyy-MM>/<inspection_id>/report-<vi|en>.pdf
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

function monthFolder(date: Date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function photoKey(inspectionId: string, photoId: string, date = new Date()) {
  return `qc/${monthFolder(date)}/${inspectionId}/${photoId}.jpg`;
}

export function reportKey(inspectionId: string, lang: "vi" | "en", date = new Date()) {
  return `qc/${monthFolder(date)}/${inspectionId}/report-${lang}.pdf`;
}

// File chỉ được đọc/ghi nếu nằm trong thư mục qc/ — chặn việc xin link
// tới file ngoài phạm vi app.
export const isQcKey = (key: unknown): key is string =>
  typeof key === "string" && /^qc\/\d{4}-\d{2}\/[0-9a-f-]{36}\/[\w.-]+$/i.test(key);
