// Danh mục (khách hàng, NCC, lỗi) phía máy chủ: đọc ra dạng điện thoại dùng,
// và kiểm tra dữ liệu QC gửi lên khi thêm/sửa. Dùng ở /api/bootstrap và /api/catalog.
import type { QcCustomer, QcDefectType, QcSupplier } from "@prisma/client";
import { parseAql, type AqlStd } from "@/lib/qc/aql";
import type { CatCustomer, CatDefect, CatSupplier } from "@/lib/qc/types";

export const KINDS = ["customers", "suppliers", "defects"] as const;
export type Kind = (typeof KINDS)[number];

export const customerAql = (c: Pick<QcCustomer, "aqlLevel" | "aqlCr" | "aqlMa" | "aqlMi">): AqlStd | null =>
  parseAql({ level: c.aqlLevel, cr: c.aqlCr, ma: c.aqlMa, mi: c.aqlMi });

export const toCustomer = (c: QcCustomer): CatCustomer => ({
  id: c.id,
  code: c.code,
  name: c.name,
  sales: c.sales,
  aql: customerAql(c),
  active: c.active,
  isNew: c.isNew,
});
export const toSupplier = (s: QcSupplier): CatSupplier => ({
  id: s.id,
  code: s.code,
  name: s.name,
  address: s.address,
  active: s.active,
  isNew: s.isNew,
});
export const toDefect = (d: QcDefectType): CatDefect => ({
  id: d.id,
  code: d.code,
  nameVi: d.nameVi,
  nameEn: d.nameEn,
  severity: d.severity,
  groupName: d.groupName,
  active: d.active,
  isNew: d.isNew,
});

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

// Trả về dữ liệu đã làm sạch, hoặc chuỗi báo lỗi.
export function parseCustomer(b: Record<string, unknown>) {
  const code = str(b.code, 20).toUpperCase();
  if (!code) return "Nhập mã khách.";
  if (!/^[A-Z0-9][A-Z0-9._-]*$/.test(code)) return "Mã khách chỉ gồm chữ không dấu, số, dấu - _ .";
  const aql = b.aql == null ? null : parseAql(b.aql);
  if (b.aql != null && !aql) return "Tiêu chuẩn AQL không hợp lệ.";
  return {
    code,
    name: str(b.name, 200) || code,
    sales: str(b.sales, 100) || null,
    aqlLevel: aql?.level ?? null,
    aqlCr: aql?.cr ?? null,
    aqlMa: aql?.ma ?? null,
    aqlMi: aql?.mi ?? null,
  };
}

export function parseSupplier(b: Record<string, unknown>) {
  const name = str(b.name, 200);
  if (!name) return "Nhập tên NCC.";
  return { name, address: str(b.address, 300) || null };
}

const SEVS = new Set(["CR", "MA", "MI"]);
export function parseDefect(b: Record<string, unknown>) {
  const nameVi = str(b.nameVi, 200);
  if (!nameVi) return "Nhập tên lỗi.";
  if (!SEVS.has(b.severity as string)) return "Chọn mức lỗi Cr / Ma / Mi.";
  return {
    nameVi,
    nameEn: str(b.nameEn, 200),
    severity: b.severity as "CR" | "MA" | "MI",
    groupName: str(b.groupName, 60) || null,
  };
}

// Mã tiếp theo dạng NCC23, L49 (lấy số lớn nhất đang có + 1).
export function nextCode(prefix: string, codes: (string | null)[], width: number) {
  const re = new RegExp(`^${prefix}(\\d+)$`);
  const max = Math.max(0, ...codes.map((c) => Number(c?.match(re)?.[1] ?? 0)));
  return prefix + String(max + 1).padStart(width, "0");
}
