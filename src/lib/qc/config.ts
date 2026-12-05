// Cấu hình kiểm hàng — chuyển nguyên từ prototype/config.js.
// GROUPS quyết định thứ tự chụp. "shots" = các tấm bắt buộc theo thứ tự;
// null = chụp tự do bao nhiêu tấm cũng được ("min" = số tấm tối thiểu).

export const COMPANY = "ARTEX NAM AN";
export const PHOTO_MAX = 1600; // cạnh dài tối đa của ảnh lưu (px)
export const PHOTO_QUALITY = 0.82;
export const THUMB_MAX = 240;
export const PDF_PHOTO_MAX = 1100; // cạnh dài ảnh khi đưa vào PDF
export const PDF_PHOTO_QUALITY = 0.72;

export type PhotoGroup = {
  k: string;
  vi: string;
  en: string;
  shots: [string, string][] | null;
  min?: number;
};

export const FINAL_GROUPS: PhotoGroup[] = [
  { k: "overview", vi: "Tổng quan", en: "Overview", shots: null, min: 1 },
  {
    k: "carton_dim",
    vi: "Kích thước carton",
    en: "Carton measurement",
    shots: [
      ["Dài", "Length"],
      ["Rộng", "Width"],
      ["Cao", "Height"],
      ["Cân nặng", "Weight"],
    ],
  },
  { k: "carton_open", vi: "Thùng mở", en: "Opened carton", shots: null, min: 1 },
  { k: "stack", vi: "Xếp chồng", en: "Stacking", shots: null },
  {
    k: "marka",
    vi: "Marka",
    en: "Shipping marks",
    shots: [
      ["Mặt 1", "Side 1"],
      ["Mặt 2", "Side 2"],
      ["Mặt 3", "Side 3"],
      ["Mặt 4", "Side 4"],
    ],
  },
  {
    k: "barcode",
    vi: "Barcode",
    en: "Barcode",
    shots: [
      ["Barcode", "Barcode"],
      ["Quét kiểm tra", "Scan check"],
    ],
  },
  {
    k: "product_dim",
    vi: "Kích thước SP",
    en: "Product measurement",
    shots: [
      ["Dài", "Length"],
      ["Rộng", "Width"],
      ["Cao", "Height"],
    ],
  },
  { k: "label", vi: "Nhãn", en: "Labels", shots: null },
  { k: "moisture", vi: "Độ ẩm", en: "Moisture", shots: null, min: 1 },
  { k: "other", vi: "Khác", en: "Others", shots: null },
];

export const DEFECT_GROUP = "defect";
