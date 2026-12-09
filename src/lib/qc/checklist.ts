// Chấm điểm từng mục kiểm của một mã hàng, và kết quả chung.
// Dùng chung cho điện thoại, PDF và máy chủ.
import { FINAL_GROUPS, type PhotoGroup } from "./config";
import { evalItem, type AqlStd } from "./aql";
import type { CheckStatus, ItemDraft, QcResult, QcSeverity } from "./types";

// "TODO" = chưa kiểm xong (thiếu số đo, chưa chọn Đạt/Không đạt).
export type CheckState = CheckStatus | "TODO";

type ItemLike = Pick<ItemDraft, "lotQty" | "spec" | "measures" | "checks"> & {
  defects: { severity: QcSeverity | null; qty: number }[];
};

export const valuesOf = (item: ItemLike, k: string) => item.measures?.[k] ?? [];
export const specOf = (item: ItemLike, k: string) => item.spec?.[k] ?? [];

// Một số đo có nằm trong dung sai không. null = chưa có số hoặc chưa có thông số chuẩn.
export function withinTol(g: PhotoGroup, slot: number, value: number | null | undefined, spec: number | null | undefined) {
  if (g.measure?.kind !== "slots" || value == null || spec == null) return null;
  const tol = g.measure.tolPct?.[slot] ? (Math.abs(spec) * g.measure.tol[slot]) / 100 : g.measure.tol[slot];
  return Math.abs(value - spec) <= tol + 1e-9;
}

export function readingsSummary(values: (number | null)[]) {
  const v = values.filter((x): x is number => x != null);
  if (!v.length) return null;
  const avg = v.reduce((a, b) => a + b, 0) / v.length;
  return { n: v.length, max: Math.max(...v), avg: Math.round(avg * 10) / 10 };
}

export function checkState(item: ItemLike, g: PhotoGroup): CheckState {
  const manual = item.checks?.[g.k];
  if (manual === "NA") return "NA";
  const m = g.measure;
  if (m?.kind === "slots") {
    const vals = valuesOf(item, g.k);
    const spec = specOf(item, g.k);
    const filled = g.shots!.every((_, i) => vals[i] != null);
    if (g.shots!.some((_, i) => withinTol(g, i, vals[i], spec[i]) === false)) return manual ?? "FAIL";
    if (filled) return manual ?? "PASS";
    return manual ?? "TODO";
  }
  if (m?.kind === "readings") {
    const s = readingsSummary(valuesOf(item, g.k));
    if (s) return manual ?? (s.max > m.max ? "FAIL" : "PASS");
    return manual ?? "TODO";
  }
  return manual ?? "TODO";
}

export const checkpoints = () => FINAL_GROUPS;

export function checklistProgress(item: ItemLike) {
  const states = checkpoints().map((g) => checkState(item, g));
  return {
    done: states.filter((s) => s !== "TODO").length,
    total: states.length,
    fail: states.filter((s) => s === "FAIL").length,
  };
}

// Kết quả mã hàng: không đạt AQL hoặc có mục kiểm Không đạt → FAIL.
export function itemResult(item: ItemLike, std?: AqlStd): QcResult | null {
  const aql = evalItem(item, std).result;
  if (checkpoints().some((g) => checkState(item, g) === "FAIL")) return "FAIL";
  return aql;
}

export function autoResult(items: ItemLike[], std?: AqlStd): QcResult | null {
  if (!items.length) return null;
  return items.every((i) => itemResult(i, std) === "PASS") ? "PASS" : "FAIL";
}

export function finalResult(insp: { resultOverride: QcResult | null; items: ItemLike[]; aql?: AqlStd }): QcResult | null {
  return insp.resultOverride ?? autoResult(insp.items, insp.aql);
}

// Số hiển thị: bỏ số 0 thừa (52 thay vì 52.0).
export const fmtNum = (n: number | null | undefined) =>
  n == null ? "—" : Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
