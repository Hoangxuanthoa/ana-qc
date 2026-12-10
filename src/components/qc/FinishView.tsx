"use client";

import { useQc } from "./store";
import { RESULT_LABEL, SyncError, TopBar, badgeClass, missingGroups } from "./common";
import { evalItem } from "@/lib/qc/aql";
import { checkpoints, checkState, finalResult, itemResult } from "@/lib/qc/checklist";
import { ReportCard } from "./ReportCard";
import type { QcResult } from "@/lib/qc/types";

const SEVS = ["CR", "MA", "MI"] as const;
const OVERRIDES: (QcResult | null)[] = [null, "PASS", "FAIL", "PENDING"];

export function FinishView() {
  const { insp, photos, update, setView } = useQc();
  if (!insp) return null;
  const i = insp;
  const r = finalResult(i);
  const warn = i.items
    .map((it) => ({
      it,
      m: missingGroups(it, photos),
      und: it.defects.filter((d) => !d.defectTypeId).length,
      todo: checkpoints().filter((g) => checkState(it, g) === "TODO").map((g) => g.vi),
    }))
    .filter((x) => x.m.length || x.und || x.todo.length);

  return (
    <>
      <TopBar
        title="Hoàn tất phiếu"
        left={
          <button className="ib" aria-label="Quay lại" onClick={() => setView("insp")}>
            ‹
          </button>
        }
      />
      <div className="page">
        <SyncError />
        <div className="card">
          <h3>Kết quả từng mã hàng</h3>
          <table className="sum">
            <thead>
              <tr>
                <th>Mã hàng</th>
                <th>Mẫu</th>
                <th>Cr</th>
                <th>Ma</th>
                <th>Mi</th>
                <th>Mục KĐ</th>
                <th>KQ</th>
              </tr>
            </thead>
            <tbody>
              {i.items.map((it) => {
                const a = evalItem(it, i.aql);
                const res = itemResult(it, i.aql);
                const nFail = checkpoints().filter((g) => checkState(it, g) === "FAIL").length;
                return (
                  <tr key={it.id}>
                    <td>{it.itemNo}</td>
                    <td>{a.sample}</td>
                    {SEVS.map((k) => (
                      <td key={k}>
                        <span style={a.found[k] > a.allow[k] ? { color: "var(--bad)", fontWeight: 700 } : undefined}>
                          {a.found[k]}/{a.allow[k]}
                        </span>
                      </td>
                    ))}
                    <td style={nFail ? { color: "var(--bad)", fontWeight: 700 } : undefined}>{nFail}</td>
                    <td>
                      <span className={`badge ${badgeClass(res)}`}>{res ? RESULT_LABEL[res] : "—"}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="muted" style={{ margin: "8px 0 0" }}>
            Lỗi tìm thấy / cho phép · Mục KĐ = số mục kiểm Không đạt.
          </p>
        </div>

        {warn.length > 0 && (
          <div className="card" style={{ borderColor: "#f0c77a", background: "#fffaf0" }}>
            <h3>Cần kiểm tra lại</h3>
            {warn.map((x) => (
              <div key={x.it.id} className="muted" style={{ margin: "4px 0" }}>
                <b>{x.it.itemNo}</b>: {x.todo.length ? "chưa kiểm " + x.todo.join(", ") : ""}
                {x.m.length ? `${x.todo.length ? " · " : ""}thiếu ảnh ${x.m.join(", ")}` : ""}
                {x.und ? ` · ${x.und} lỗi chưa chọn tên` : ""}
              </div>
            ))}
            <p className="muted">Vẫn xuất báo cáo được nếu anh/chị chắc chắn.</p>
          </div>
        )}

        <div className="card">
          <h3>Kết luận chung</h3>
          <div className="seg">
            {OVERRIDES.map((v) => (
              <button key={v ?? "AUTO"} className={i.resultOverride === v ? "on" : ""} onClick={() => update((d) => void (d.resultOverride = v))}>
                {v === null ? "Tự động" : RESULT_LABEL[v]}
              </button>
            ))}
          </div>
          <p style={{ margin: "12px 0 4px" }}>
            Kết quả:{" "}
            <span className={`badge ${badgeClass(r)}`} style={{ fontSize: 15 }}>
              {r ? RESULT_LABEL[r] : "—"}
            </span>
          </p>
          <label className="f" style={{ marginTop: 12 }}>
            <span>Nhận xét chung</span>
            <textarea
              key={i.id}
              defaultValue={i.remarksVi}
              onBlur={(e) => e.target.value.trim() !== i.remarksVi && update((d) => void (d.remarksVi = e.target.value.trim()))}
            />
          </label>
        </div>

        <ReportCard />
      </div>
    </>
  );
}
