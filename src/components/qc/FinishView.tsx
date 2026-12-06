"use client";

import { useState } from "react";
import { useQc } from "./store";
import { RESULT_LABEL, Sheet, SyncError, TopBar, badgeClass, missingGroups } from "./common";
import { evalItem } from "@/lib/qc/aql";
import { checkpoints, checkState, finalResult, itemResult } from "@/lib/qc/checklist";
import { Local } from "@/lib/qc/local-db";
import { buildReport, reportFileName, type Lang } from "@/lib/qc/report";
import { Sync } from "@/lib/qc/sync";
import { api } from "@/lib/qc/util";
import type { QcResult } from "@/lib/qc/types";

const SEVS = ["CR", "MA", "MI"] as const;
const fmtSize = (b: number) => (b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`);
const OVERRIDES: (QcResult | null)[] = [null, "PASS", "FAIL", "PENDING"];

export function FinishView() {
  const { insp, photos, catalog, update, setView, openSheet, toast } = useQc();
  const [prog, setProg] = useState<{ f: number; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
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

  async function makeReport(lang: Lang) {
    setBusy(true);
    try {
      setProg({ f: 0.02, t: "Đang chuẩn bị..." });
      if (i.status !== "DONE") await update((d) => void (d.status = "DONE"));
      const cur = (await Local.getInspection(i.id))!;
      const all = (await Local.photosOf(i.id)).filter((p) => !p.deleted);
      const blob = await buildReport(cur, all, lang, catalog, (f, t) => setProg({ f, t }));
      const name = reportFileName(cur, lang);
      const file = new File([blob], name, { type: "application/pdf" });
      setProg({ f: 1, t: `Xong · ${fmtSize(blob.size)}` });
      openSheet((close) => <PdfSheet file={file} close={close} />);

      // Lưu một bản lên máy chủ để văn phòng/ERP tải lại sau.
      if (!navigator.onLine) {
        setProg({ f: 1, t: "Chưa có mạng — báo cáo chưa lưu lên máy chủ, tạo lại khi có mạng." });
        return;
      }
      setProg({ f: 1, t: "Đang lưu báo cáo lên máy chủ..." });
      try {
        await Sync.flush();
        const fresh = await Local.getInspection(i.id);
        if (fresh?.dirty) throw new Error(Sync.get().error || "Phiếu chưa đồng bộ xong");
        const { url, key } = await api<{ url: string; key: string }>("/api/upload-url", {
          method: "POST",
          json: { inspectionId: i.id, kind: "report", lang },
        });
        const put = await fetch(url, { method: "PUT", body: blob, headers: { "Content-Type": "application/pdf" } });
        if (!put.ok) throw new Error(`Gửi file lỗi (${put.status})`);
        await api("/api/reports", { method: "POST", json: { inspectionId: i.id, lang, r2Key: key } });
        await update((d) => void (d.reports = { ...d.reports, [lang]: key }), { local: true });
        setProg({ f: 1, t: "Đã lưu báo cáo lên máy chủ." });
      } catch (e) {
        setProg({ f: 1, t: `Chưa lưu được lên máy chủ: ${e instanceof Error ? e.message : e}` });
      }
    } catch (e) {
      console.error(e);
      toast(`Lỗi tạo báo cáo: ${e instanceof Error ? e.message : e}`, 4000);
      setProg(null);
    } finally {
      setBusy(false);
    }
  }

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
                const a = evalItem(it);
                const res = itemResult(it);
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

        <div className="card">
          <h3>Báo cáo PDF</h3>
          <SavedReports />
          {prog && (
            <>
              <div className="progress">
                <i style={{ width: `${Math.round(prog.f * 100)}%` }} />
              </div>
              <p className="muted">{prog.t}</p>
            </>
          )}
          <div className="row2" style={{ marginTop: 10 }}>
            <button className="btn" disabled={busy} onClick={() => makeReport("vi")}>
              PDF tiếng Việt
            </button>
            <button className="btn" disabled={busy} onClick={() => makeReport("en")}>
              PDF English
            </button>
          </div>
          <p className="muted" style={{ margin: "8px 0 0" }}>
            Bản English: tên lỗi và tiêu đề đã có tiếng Anh; mô tả, ghi chú, nhận xét tạm giữ tiếng Việt (chưa làm phần dịch).
          </p>
        </div>
      </div>
    </>
  );
}

// Link mở báo cáo đã lưu trên máy chủ (link có thời hạn 1 giờ).
function SavedReports() {
  const { insp, toast } = useQc();
  const reps = insp?.reports ?? {};
  const langs = (["vi", "en"] as const).filter((l) => reps[l]);
  if (!langs.length) return null;
  async function open(key: string) {
    const w = window.open("", "_blank");
    try {
      const { url } = await api<{ url: string }>(`/api/file-url?key=${encodeURIComponent(key)}`);
      if (w) w.location.href = url;
      else location.href = url;
    } catch (e) {
      w?.close();
      toast(e instanceof Error ? e.message : String(e));
    }
  }
  return (
    <>
      {langs.map((l) => (
        <p key={l} style={{ margin: "4px 0" }}>
          <a href="#" onClick={(e) => (e.preventDefault(), open(reps[l]!))}>
            Mở báo cáo {l === "vi" ? "tiếng Việt" : "English"} đã lưu trên máy chủ
          </a>
        </p>
      ))}
    </>
  );
}

function PdfSheet({ file, close }: { file: File; close: () => void }) {
  const { toast } = useQc();
  const [url] = useState(() => URL.createObjectURL(file));
  async function share() {
    try {
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: file.name });
      else toast("Máy không hỗ trợ chia sẻ, hãy bấm Mở PDF");
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast((e as Error).message);
    }
  }
  return (
    <Sheet
      title="Báo cáo đã tạo"
      close={close}
      foot={
        <>
          <a className="btn ghost" href={url} target="_blank" rel="noopener" download={file.name}>
            Mở PDF
          </a>
          <button className="btn" onClick={share}>
            Chia sẻ
          </button>
        </>
      }
    >
      <p>
        <b>{file.name}</b>
      </p>
      <p className="muted">{fmtSize(file.size)}</p>
    </Sheet>
  );
}
