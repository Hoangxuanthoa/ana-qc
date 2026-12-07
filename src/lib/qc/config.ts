// Cấu hình kiểm hàng — chuyển nguyên từ prototype/config.js.
// GROUPS quyết định thứ tự chụp. "shots" = các tấm bắt buộc theo thứ tự;
// null = chụp tự do bao nhiêu tấm cũng được ("min" = số tấm tối thiểu).

export const COMPANY = "ARTEX NAM AN";
// Ảnh lưu lên kho = "ảnh gốc" mà khách mở từ link trong PDF, nên giữ nét.
// 3200 px (~7,7 MP) chất lượng 85% ≈ 1,5–2,5 MB/ảnh. Không để to hơn: khi dựng
// lại PDF, ảnh đi qua máy chủ Vercel — mỗi lần trả về tối đa ~4,5 MB.
export const PHOTO_MAX = 3200; // cạnh dài tối đa của ảnh lưu (px)
export const PHOTO_QUALITY = 0.85;
export const THUMB_MAX = 240;
export const PDF_PHOTO_MAX = 1100; // cạnh dài ảnh khi đưa vào PDF
export const PDF_PHOTO_QUALITY = 0.72;

// Mục kiểm có số đo:
//   slots    — mỗi tấm trong "shots" có 1 số (Dài/Rộng/Cao/Cân nặng), so với thông số chuẩn ± dung sai.
//   readings — đo nhiều lần (độ ẩm), mỗi ảnh 1 số; so giá trị lớn nhất với ngưỡng "max".
// Dung sai/ngưỡng dưới đây là MẶC ĐỊNH; sau này chỉnh theo mẫu kiểm của từng khách.
//
// 07/12/2026: anh và các QC chốt — ở mỗi mục kiểm CHỈ CHỤP ẢNH, không gõ số
// (cho nhanh). Nên tắt phần nhập số đo. Muốn bật lại (VD theo yêu cầu khách):
// đổi MEASURE_INPUT thành true — toàn bộ phần đo, so chuẩn, bảng PDF vẫn còn.
export const MEASURE_INPUT = false;
const measure = (m: Measure) => (MEASURE_INPUT ? m : undefined);

// 07/12/2026: anh chốt KHÔNG cố định số tấm ở mục nào — QC chụp thoải mái,
// thấy đủ thì bấm "Tiếp", sau đó rà lại xoá ảnh thừa. Danh sách tấm (Dài/
// Rộng/Cao, Mặt 1–4...) vẫn giữ trong code: bật FIXED_SHOTS (hoặc MEASURE_INPUT,
// vì đo theo tấm cần danh sách tấm) là có lại "chụp theo thứ tự, đủ tự sang".
export const FIXED_SHOTS = false;
const fixed = (s: [string, string][]) => (FIXED_SHOTS || MEASURE_INPUT ? s : null);
export type Measure =
  | { kind: "slots"; units: string[]; tol: number[]; tolPct?: boolean[] }
  | { kind: "readings"; unit: string; max: number };

export type PhotoGroup = {
  k: string;
  vi: string;
  en: string;
  shots: [string, string][] | null;
  min?: number;
  measure?: Measure;
};

export const FINAL_GROUPS: PhotoGroup[] = [
  { k: "overview", vi: "Tổng quan", en: "Overview", shots: null, min: 1 },
  {
    k: "carton_dim",
    vi: "Kích thước carton",
    en: "Carton measurement",
    shots: fixed([
      ["Dài", "Length"],
      ["Rộng", "Width"],
      ["Cao", "Height"],
      ["Cân nặng", "Weight"],
    ]),
    // Dài/Rộng/Cao ±1 cm, cân nặng ±5%.
    measure: measure({ kind: "slots", units: ["cm", "cm", "cm", "kg"], tol: [1, 1, 1, 5], tolPct: [false, false, false, true] }),
  },
  { k: "carton_open", vi: "Thùng mở", en: "Opened carton", shots: null, min: 1 },
  { k: "stack", vi: "Xếp chồng", en: "Stacking", shots: null },
  {
    k: "marka",
    vi: "Marka",
    en: "Shipping marks",
    shots: fixed([
      ["Mặt 1", "Side 1"],
      ["Mặt 2", "Side 2"],
      ["Mặt 3", "Side 3"],
      ["Mặt 4", "Side 4"],
    ]),
  },
  {
    k: "barcode",
    vi: "Barcode",
    en: "Barcode",
    shots: fixed([
      ["Barcode", "Barcode"],
      ["Quét kiểm tra", "Scan check"],
    ]),
  },
  {
    k: "product_dim",
    vi: "Kích thước SP",
    en: "Product measurement",
    shots: fixed([
      ["Dài", "Length"],
      ["Rộng", "Width"],
      ["Cao", "Height"],
    ]),
    measure: measure({ kind: "slots", units: ["cm", "cm", "cm"], tol: [1, 1, 1] }),
  },
  { k: "label", vi: "Nhãn", en: "Labels", shots: null },
  { k: "moisture", vi: "Độ ẩm", en: "Moisture", shots: null, min: 1, measure: measure({ kind: "readings", unit: "%", max: 14 }) },
  { k: "other", vi: "Khác", en: "Others", shots: null },
];

export const DEFECT_GROUP = "defect";
