"use client";

// Thẻ "Báo cáo PDF": tạo báo cáo, và mở / chia sẻ lại bản đã xuất mà không
// phải dựng lại. Dùng ở màn hình phiếu (phiếu đã hoàn tất) và màn Hoàn tất.
// Bản xuất gần nhất giữ trên máy (Local.getReport); máy khác thì mở bản đã
// lưu trên máy chủ.
import { useCallback, useEffect, useState } from "react";
import { useQc } from "./store";
import { Local, type LocalReport } from "@/lib/qc/local-db";
import { buildReport, reportFileName } from "@/lib/qc/report";
import { Sync } from "@/lib/qc/sync";
import { api } from "@/lib/qc/util";

const fmtSize = (b: number) => (b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`);
const fmtTime = (t: number) =>
  new Date(t).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });

export function ReportCard({ title = "Báo cáo PDF" }: { title?: string }) {
  const { insp, photos, catalog, update, toast } = useQc();
  const [rep, setRep] = useState<LocalReport | null | undefined>(undefined);
  const [prog, setProg] = useState<{ f: number; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const id = insp?.id;

  useEffect(() => {
    if (id) Local.getReport(id).then((r) => setRep(r ?? null));
  }, [id]);

  const make = useCallback(async () => {
    if (!insp) return;
    const i = insp;
    setBusy(true);
    try {
      setProg({ f: 0.02, t: "Đang chuẩn bị..." });
      if (i.status !== "DONE") await update((d) => void (d.status = "DONE"));
      const cur = (await Local.getInspection(i.id))!;
      const all = (await Local.photosOf(i.id)).filter((p) => !p.deleted);
      const blob = await buildReport(cur, all, catalog, (f, t) => setProg({ f, t }));
      const r: LocalReport = { blob, name: reportFileName(cur), at: Date.now(), inspUpdatedAt: cur.updatedAt };
      await Local.putReport(i.id, r);
      setRep(r);
      setProg({ f: 1, t: `Xong · ${fmtSize(blob.size)}` });

      // Lưu một bản lên máy chủ để văn phòng/ERP và máy khác mở lại được.
      if (!navigator.onLine) {
        setProg({ f: 1, t: "Chưa có mạng — báo cáo mới nằm trên máy này, tạo lại khi có mạng để lưu lên máy chủ." });
        return;
      }
      setProg({ f: 1, t: "Đang lưu báo cáo lên máy chủ..." });
      try {
        await Sync.flush();
        const fresh = await Local.getInspection(i.id);
        if (fresh?.dirty) throw new Error(Sync.get().error || "Phiếu chưa đồng bộ xong");
        const { url, key } = await api<{ url: string; key: string }>("/api/upload-url", {
          method: "POST",
          json: { inspectionId: i.id, kind: "report", lang: "en" },
        });
        const put = await fetch(url, { method: "PUT", body: blob, headers: { "Content-Type": "application/pdf" } });
        if (!put.ok) throw new Error(`Gửi file lỗi (${put.status})`);
        await api("/api/reports", { method: "POST", json: { inspectionId: i.id, lang: "en", r2Key: key } });
        await update((d) => void (d.reports = { ...d.reports, en: key }), { local: true });
        setProg(null);
        toast("Đã tạo báo cáo và lưu lên máy chủ");
      } catch (e) {
        setProg({ f: 1, t: `Báo cáo đã tạo nhưng chưa lưu được lên máy chủ: ${e instanceof Error ? e.message : e}` });
      }
    } catch (e) {
      console.error(e);
      toast(`Lỗi tạo báo cáo: ${e instanceof Error ? e.message : e}`, 4000);
      setProg(null);
    } finally {
      setBusy(false);
    }
  }, [insp, catalog, update, toast]);

  if (!insp || rep === undefined) return null;
  const serverKey = insp.reports?.en ?? insp.reports?.vi;
  // Phiếu (hoặc ảnh) đổi sau lần xuất → nhắc tạo lại.
  const stale = !!rep && (insp.updatedAt > rep.inspUpdatedAt || photos.some((p) => p.takenAt > rep.at));

  async function openServer(key: string) {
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
    <div className="card repcard">
      <h3>{title}</h3>
      {rep ? (
        <>
          <div className="repfile">
            <span className="pdfi">PDF</span>
            <span className="grow">
              <b>{rep.name}</b>
              <small>
                Xuất lúc {fmtTime(rep.at)} · {fmtSize(rep.blob.size)}
              </small>
            </span>
          </div>
          {stale && <p className="repwarn">Phiếu đã sửa sau lần xuất này — bấm «Tạo lại» để báo cáo có nội dung mới nhất.</p>}
          <PdfButtons rep={rep} />
        </>
      ) : serverKey ? (
        <>
          <p className="muted" style={{ margin: "0 0 10px" }}>
            Đã có báo cáo lưu trên máy chủ (xuất ở máy khác hoặc trước đây).
          </p>
          <button className="btn sec block" onClick={() => openServer(serverKey)}>
            Mở báo cáo đã lưu
          </button>
        </>
      ) : (
        <p className="muted" style={{ margin: "0 0 10px" }}>
          Chưa xuất báo cáo. Tiêu đề, mục kiểm, tên lỗi in tiếng Anh; mô tả, ghi chú, nhận xét giữ nguyên tiếng Việt.
        </p>
      )}
      {prog && (
        <>
          <div className="progress">
            <i style={{ width: `${Math.round(prog.f * 100)}%` }} />
          </div>
          <p className="muted">{prog.t}</p>
        </>
      )}
      <button className={`btn block ${(rep && !stale) || (!rep && serverKey) ? "ghost" : ""}`} style={{ marginTop: 10 }} disabled={busy} onClick={make}>
        {busy ? "Đang tạo…" : rep || serverKey ? "Tạo lại báo cáo" : "Tạo báo cáo PDF"}
      </button>
    </div>
  );
}

function PdfButtons({ rep }: { rep: LocalReport }) {
  const { toast } = useQc();
  const [url, setUrl] = useState("");
  useEffect(() => {
    const u = URL.createObjectURL(rep.blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [rep.blob]);
  const file = () => new File([rep.blob], rep.name, { type: "application/pdf" });
  async function share() {
    try {
      const f = file();
      if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f], title: f.name });
      else toast("Máy không hỗ trợ chia sẻ, hãy bấm Mở");
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast((e as Error).message);
    }
  }
  return (
    <div className="row2">
      <a className="btn sec" href={url} target="_blank" rel="noopener" download={rep.name}>
        Mở
      </a>
      <button className="btn sec" onClick={share}>
        Chia sẻ
      </button>
    </div>
  );
}

