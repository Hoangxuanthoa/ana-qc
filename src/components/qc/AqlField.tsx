"use client";

// Ô chọn tiêu chuẩn AQL: một dòng tóm tắt, chạm "Đổi" thì mở 4 ô chọn
// (mức kiểm tra, AQL Cr / Ma / Mi). Chỉ chọn từ giá trị chuẩn, không gõ tay.
import { useState } from "react";
import { AQL_VALUES, COMPANY_AQL, LEVELS, aqlText, sameAql, type AqlLevel, type AqlStd } from "@/lib/qc/aql";

const LEVEL_LABEL: Record<AqlLevel, string> = {
  I: "Mức I (nhẹ)",
  II: "Mức II (thường dùng)",
  III: "Mức III (chặt)",
  "S-1": "Đặc biệt S-1",
  "S-2": "Đặc biệt S-2",
  "S-3": "Đặc biệt S-3",
  "S-4": "Đặc biệt S-4",
};
const valLabel = (v: number) => (v === 0 ? "0" : Number.isInteger(v) && v < 10 ? v.toFixed(1) : String(v));

export function AqlField({
  value,
  onChange,
  hint,
  allowDefault,
}: {
  value: AqlStd | null; // null = theo chuẩn công ty (chỉ khi allowDefault)
  onChange: (v: AqlStd | null) => void;
  hint?: string;
  allowDefault?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const cur = value ?? COMPANY_AQL;
  const set = (patch: Partial<AqlStd>) => onChange({ ...cur, ...patch });
  const sel = (k: "cr" | "ma" | "mi", label: string) => (
    <label className="f" style={{ margin: 0 }}>
      <span>{label}</span>
      <select value={String(cur[k])} onChange={(e) => set({ [k]: Number(e.target.value) })}>
        {AQL_VALUES.map((v) => (
          <option key={v} value={String(v)}>
            {valLabel(v)}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="aqlf">
      <div className="row" style={{ alignItems: "center" }}>
        <div style={{ flex: 1 }}>
          <b>{value == null && allowDefault ? "Theo chuẩn công ty" : aqlText(cur)}</b>
          <div className="muted">{value == null && allowDefault ? aqlText(COMPANY_AQL) : hint}</div>
        </div>
        <button type="button" className="btn ghost" style={{ minHeight: 40 }} onClick={() => setOpen(!open)}>
          {open ? "Xong" : "Đổi"}
        </button>
      </div>
      {open && (
        <div style={{ marginTop: 10 }}>
          {allowDefault && (
            <div className="seg" style={{ marginBottom: 10 }}>
              <button type="button" className={value == null ? "on" : ""} onClick={() => onChange(null)}>
                Chuẩn công ty
              </button>
              <button type="button" className={value != null ? "on" : ""} onClick={() => onChange({ ...cur })}>
                Riêng cho khách
              </button>
            </div>
          )}
          {(!allowDefault || value != null) && (
            <>
              <label className="f">
                <span>Mức kiểm tra</span>
                <select value={cur.level} onChange={(e) => set({ level: e.target.value as AqlLevel })}>
                  {LEVELS.map((l) => (
                    <option key={l} value={l}>
                      {LEVEL_LABEL[l]}
                    </option>
                  ))}
                </select>
              </label>
              <div className="spec3">
                {sel("cr", "Cr (nghiêm trọng)")}
                {sel("ma", "Ma (nặng)")}
                {sel("mi", "Mi (nhẹ)")}
              </div>
              {!sameAql(cur, COMPANY_AQL) && (
                <button type="button" className="linkbtn" onClick={() => onChange(allowDefault ? null : { ...COMPANY_AQL })}>
                  Về chuẩn công ty ({aqlText(COMPANY_AQL)})
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
