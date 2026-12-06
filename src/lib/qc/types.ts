// Dữ liệu một phiếu kiểm như điện thoại giữ trong IndexedDB và gửi lên
// máy chủ (PUT /api/inspections/[id]). Mọi id do điện thoại sinh (uuid),
// để gửi lại nhiều lần không bị trùng.

export type QcSeverity = "CR" | "MA" | "MI";
export type QcResult = "PASS" | "FAIL" | "PENDING";

export type DefectDraft = {
  id: string;
  defectTypeId: string | null; // null = chưa chọn tên lỗi
  code: string;
  nameVi: string;
  nameEn: string;
  severity: QcSeverity | null;
  qty: number;
  noteVi: string;
};

export type ItemDraft = {
  id: string;
  itemNo: string;
  description: string;
  lotQty: number | null;
  supplierName: string;
  cartonSize: string;
  sampleCartons: number | null;
  noteVi: string;
  defects: DefectDraft[];
  // Mục kiểm — khoá là mã nhóm (carton_dim, moisture, ...). Phiếu cũ có thể thiếu.
  spec?: Record<string, (number | null)[]>; // thông số chuẩn theo tấm (Dài/Rộng/Cao/Cân nặng)
  measures?: Record<string, (number | null)[]>; // số đo thực tế theo tấm / theo lần đo
  checks?: Record<string, CheckStatus>; // kết quả QC chọn tay cho từng mục
};

export type CheckStatus = "PASS" | "FAIL" | "NA";

export type InspectionDraft = {
  id: string;
  code: string; // F261205-XXXX
  type: "FINAL";
  status: "DRAFT" | "DONE";
  customerCode: string;
  sales: string;
  orderNo: string;
  piNo: string;
  inspectionDate: string; // YYYY-MM-DD
  inspectorIds: string[];
  totalQty: number | null;
  packedPct: number | null;
  resultOverride: QcResult | null; // null = tự động
  remarksVi: string;
  items: ItemDraft[];
  createdById: string;
  createdAt: number;
  updatedAt: number;
};

// Danh mục tải về từ máy chủ (GET /api/bootstrap).
export type Catalog = {
  users: { id: string; fullName: string; role: string }[];
  customers: { id: string; code: string | null; name: string; sales: string | null }[];
  suppliers: { id: string; name: string }[];
  defects: { id: string; code: string; nameVi: string; nameEn: string; severity: QcSeverity; groupName: string | null }[];
};

export type Me = { id: string; fullName: string; email: string; role: string };
