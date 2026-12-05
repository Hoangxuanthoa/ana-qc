// AQL — giữ đúng bảng của app AppSheet cũ (xem CLAUDE.md).
// Dùng chung cho điện thoại (hiện kết quả ngay) và máy chủ (tính lại khi
// lưu, không tin số do điện thoại gửi lên).
import type { QcResult, QcSeverity } from "./types";

const SAMPLE: [number, number][] = [
  [8, 2],
  [15, 3],
  [25, 5],
  [50, 8],
  [90, 13],
  [150, 20],
  [280, 32],
  [500, 50],
  [1200, 80],
  [3200, 125],
  [10000, 200],
  [35000, 315],
];
const ALLOW_MA: Record<number, number> = { 20: 1, 32: 2, 50: 3, 80: 5, 125: 7, 200: 10, 315: 14, 500: 21 };
const ALLOW_MI: Record<number, number> = { 8: 1, 13: 1, 20: 2, 32: 3, 50: 5, 80: 7, 125: 10, 200: 14, 315: 21, 500: 21 };

export function sampleSize(lotQty: number | null | undefined): number {
  const q = Number(lotQty) || 0;
  for (const [lim, n] of SAMPLE) if (q <= lim) return n;
  return 500;
}

export type Counts = Record<QcSeverity, number>;

export function allowed(sample: number): Counts {
  return { CR: 0, MA: ALLOW_MA[sample] ?? 0, MI: ALLOW_MI[sample] ?? 0 };
}

export type AqlEval = { sample: number; allow: Counts; found: Counts; result: QcResult | null };

export function evalItem(item: {
  lotQty: number | null | undefined;
  defects: { severity: QcSeverity | null; qty: number }[];
}): AqlEval {
  const sample = sampleSize(item.lotQty);
  const allow = allowed(sample);
  const found: Counts = { CR: 0, MA: 0, MI: 0 };
  for (const d of item.defects) if (d.severity) found[d.severity] += Number(d.qty) || 0;
  const pass = found.CR <= allow.CR && found.MA <= allow.MA && found.MI <= allow.MI;
  return { sample, allow, found, result: item.lotQty ? (pass ? "PASS" : "FAIL") : null };
}

// Kết quả tự động của cả phiếu: mọi mã hàng PASS thì PASS.
export function autoResult(items: Parameters<typeof evalItem>[0][]): QcResult | null {
  if (!items.length) return null;
  return items.every((i) => evalItem(i).result === "PASS") ? "PASS" : "FAIL";
}

export function finalResult(insp: {
  resultOverride: QcResult | null;
  items: Parameters<typeof evalItem>[0][];
}): QcResult | null {
  return insp.resultOverride ?? autoResult(insp.items);
}

export const SEV_LABEL: Record<QcSeverity, string> = { CR: "Cr", MA: "Ma", MI: "Mi" };
