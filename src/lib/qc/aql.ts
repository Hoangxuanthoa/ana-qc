// AQL theo ISO 2859-1 (lấy mẫu một lần, kiểm thường) — bảng đầy đủ.
// Dùng chung cho điện thoại (hiện kết quả ngay), PDF và máy chủ (tính lại khi
// lưu, không tin số do điện thoại gửi lên).
//
// Mỗi phiếu có một tiêu chuẩn: mức kiểm tra (I/II/III, S-1..S-4) + AQL cho
// từng mức lỗi Cr/Ma/Mi. Không có thì dùng chuẩn công ty (COMPANY_AQL).
import type { QcResult, QcSeverity } from "./types";

export type AqlLevel = "S-1" | "S-2" | "S-3" | "S-4" | "I" | "II" | "III";
export type AqlStd = { level: AqlLevel; cr: number; ma: number; mi: number };

// Chuẩn công ty — đổi ở đây là mọi khách "theo chuẩn công ty" đổi theo.
export const COMPANY_AQL: AqlStd = { level: "II", cr: 0, ma: 2.5, mi: 4.0 };

export const LEVELS: AqlLevel[] = ["I", "II", "III", "S-1", "S-2", "S-3", "S-4"];
// Giá trị AQL chọn được (0 = không chấp nhận lỗi nào).
export const AQL_VALUES = [0, 0.065, 0.1, 0.15, 0.25, 0.4, 0.65, 1.0, 1.5, 2.5, 4.0, 6.5, 10];

// Cột AQL trong bảng II-A (0.010 … 10).
const AQL_COLS = [0.01, 0.015, 0.025, 0.04, 0.065, 0.1, 0.15, 0.25, 0.4, 0.65, 1.0, 1.5, 2.5, 4.0, 6.5, 10];
// Chữ mã cỡ mẫu A…R và cỡ mẫu tương ứng.
const SAMPLE = [2, 3, 5, 8, 13, 20, 32, 50, 80, 125, 200, 315, 500, 800, 1250, 2000];
const LETTERS = "ABCDEFGHJKLMNPQR";
// Bảng I: cỡ lô → chữ mã theo mức kiểm tra.
const LOT_MAX = [8, 15, 25, 50, 90, 150, 280, 500, 1200, 3200, 10000, 35000, 150000, 500000, Infinity];
const CODE: Record<AqlLevel, string> = {
  "S-1": "AAAAABBBCCCCDDD",
  "S-2": "AAAABBCCCDDDEEE",
  "S-3": "AABBCCDDEEFFGGH",
  "S-4": "AABCCDEEFGGHJJK",
  I: "AABCCDEFGHJKLMN",
  II: "ABCDEFGHJKLMNPQ",
  III: "BCDEFGHJKLMNPQR",
};
// Số lỗi chấp nhận (Ac) dọc theo đường chéo của bảng II-A.
const AC = [1, 2, 3, 5, 7, 10, 14, 21];

export type Plan = { sample: number; ac: number };

// Tra bảng II-A cho chữ mã i và AQL; đi theo mũi tên (↓ / ↑) tới phương án dùng được.
function plan(i: number, aql: number): Plan {
  if (aql <= 0) return { sample: SAMPLE[i], ac: 0 };
  let j = AQL_COLS.findIndex((v) => Math.abs(v - aql) < 1e-9);
  if (j < 0) j = AQL_COLS.findIndex((v) => v > aql) - 1; // giá trị lạ: lấy cột nhỏ hơn gần nhất
  if (j < 0) j = 0;
  for (let guard = 0; guard < 20; guard++) {
    const d = i + j - 14;
    if (d === 0) return { sample: SAMPLE[i], ac: 0 };
    if (d >= 3 && d <= 10) return { sample: SAMPLE[i], ac: AC[d - 3] };
    if (d < 0 || d === 2) i = Math.min(SAMPLE.length - 1, i + 1); // ↓
    else i = Math.max(0, i - 1); // ↑ (d = 1 hoặc > 10)
  }
  return { sample: SAMPLE[i], ac: 0 };
}

export function codeLetter(lotQty: number, level: AqlLevel) {
  const k = LOT_MAX.findIndex((m) => lotQty <= m);
  return LETTERS.indexOf(CODE[level][k < 0 ? LOT_MAX.length - 1 : k]);
}

export type Counts = Record<QcSeverity, number>;
export type AqlEval = { sample: number; allow: Counts; found: Counts; result: QcResult | null; letter: string };

// Cỡ mẫu chung của mã hàng = cỡ mẫu lớn nhất trong các phương án Ma/Mi (theo
// mũi tên của bảng), không vượt quá SL lô (lô nhỏ hơn cỡ mẫu → kiểm 100%).
export function aqlFor(lotQty: number | null | undefined, std: AqlStd = COMPANY_AQL) {
  const q = Math.max(0, Math.round(Number(lotQty) || 0));
  const i = codeLetter(Math.max(2, q), std.level);
  const p = { CR: plan(i, std.cr), MA: plan(i, std.ma), MI: plan(i, std.mi) };
  const base = Math.max(p.MA.sample, p.MI.sample, std.cr > 0 ? p.CR.sample : 0);
  return {
    letter: LETTERS[i],
    sample: q ? Math.min(q, base) : base,
    allow: { CR: p.CR.ac, MA: p.MA.ac, MI: p.MI.ac } as Counts,
  };
}

export function evalItem(
  item: { lotQty: number | null | undefined; defects: { severity: QcSeverity | null; qty: number }[] },
  std: AqlStd = COMPANY_AQL,
): AqlEval {
  const { sample, allow, letter } = aqlFor(item.lotQty, std);
  const found: Counts = { CR: 0, MA: 0, MI: 0 };
  for (const d of item.defects) if (d.severity) found[d.severity] += Number(d.qty) || 0;
  const pass = found.CR <= allow.CR && found.MA <= allow.MA && found.MI <= allow.MI;
  return { sample, allow, found, letter, result: item.lotQty ? (pass ? "PASS" : "FAIL") : null };
}

// Đọc tiêu chuẩn từ dữ liệu bất kỳ (phiếu cũ, máy chủ) — sai/thiếu thì null.
export function parseAql(v: unknown): AqlStd | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const ok = (x: unknown) => typeof x === "number" && AQL_VALUES.some((a) => Math.abs(a - x) < 1e-9);
  if (!LEVELS.includes(o.level as AqlLevel) || !ok(o.cr) || !ok(o.ma) || !ok(o.mi)) return null;
  return { level: o.level as AqlLevel, cr: o.cr as number, ma: o.ma as number, mi: o.mi as number };
}

export const sameAql = (a: AqlStd, b: AqlStd) => a.level === b.level && a.cr === b.cr && a.ma === b.ma && a.mi === b.mi;
const fv = (v: number) => (v === 0 ? "0" : Number.isInteger(v) && v < 10 ? v.toFixed(1) : String(v));
// "II · Cr 0 · Ma 2.5 · Mi 4.0"
export const aqlText = (s: AqlStd) => `${s.level} · Cr ${fv(s.cr)} · Ma ${fv(s.ma)} · Mi ${fv(s.mi)}`;
// Câu in lên PDF.
export const aqlTextEn = (s: AqlStd) =>
  `ISO 2859-1, ${s.level.startsWith("S") ? "special level " + s.level : "general level " + s.level}, single sampling, normal inspection · AQL Critical ${s.cr === 0 ? "0 (not allowed)" : fv(s.cr)} · Major ${fv(s.ma)} · Minor ${fv(s.mi)}`;

export const SEV_LABEL: Record<QcSeverity, string> = { CR: "Cr", MA: "Ma", MI: "Mi" };
