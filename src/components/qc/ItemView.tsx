"use client";

// Chi tiết một mã hàng: thông tin + danh sách mục kiểm. Mỗi mục hiện trạng
// thái (Đạt / Không đạt / Không áp dụng / chưa kiểm), số đo tóm tắt và số
// ảnh. Chạm một mục là mở camera đúng mục đó.
import { useState } from "react";
import { useQc } from "./store";
import { Gallery } from "./Gallery";
import { RESULT_LABEL, SyncError, TopBar, badgeClass } from "./common";
import { ItemSheet } from "./InspView";
import { evalItem } from "@/lib/qc/aql";
import { checkpoints, checkState, fmtNum, itemResult, readingsSummary, specOf, valuesOf, withinTol, type CheckState } from "@/lib/qc/checklist";
import { DEFECT_GROUP, type PhotoGroup } from "@/lib/qc/config";
import type { ItemDraft } from "@/lib/qc/types";

const ICON: Record<CheckState, string> = { PASS: "✓", FAIL: "✕", NA: "–", TODO: "" };

export function ItemView() {
  const { insp, itemId, photos, setView, openSheet, setCapture, update } = useQc();
  const item = insp?.items.find((x) => x.id === itemId);
  const [gallery, setGallery] = useState(false);
  if (!insp || !item) return null;
  const it = item;
  const ph = photos.filter((p) => p.itemId === it.id);
  const a = evalItem(it, insp.aql);
  const res = itemResult(it, insp.aql);
  const groups = checkpoints();
  const states = groups.map((g) => checkState(it, g));
  const firstTodo = groups.find((_, i) => states[i] === "TODO");
  const aqlState: CheckState = a.result === "PASS" ? "PASS" : a.result === "FAIL" ? "FAIL" : "TODO";
  const n = insp.items.indexOf(it) + 1;

  async function markRestPass() {
    await update((d) => {
      const x = d.items.find((y) => y.id === it.id)!;
      x.checks = { ...x.checks };
      groups.forEach((g, i) => {
        if (states[i] === "TODO" && !g.measure) x.checks![g.k] = "PASS";
      });
    });
  }

  return (
    <>
      <TopBar
        title={it.itemNo}
        left={
          <button className="ib" aria-label="Quay lại" onClick={() => setView("insp")}>
            ‹
          </button>
        }
        right={
          <button className="ib" aria-label="Sửa mã hàng" onClick={() => openSheet((c) => <ItemSheet id={it.id} close={c} />)}>
            ✎
          </button>
        }
      />
      <div className="page">
        <SyncError />
        <div className="hero">
          <div className="row">
            <div style={{ flex: 1 }}>
              <div className="muted">
                Mã hàng {n}/{insp.items.length} · {insp.customerCode} · {insp.orderNo}
              </div>
              <div className="cust">{it.itemNo}</div>
              <div className="ord">{it.description || "Chưa có mô tả"}</div>
            </div>
            {res && (
              <span className={`badge ${badgeClass(res)}`} style={{ fontSize: 14 }}>
                {RESULT_LABEL[res]}
              </span>
            )}
          </div>
          <div className="info2" style={{ marginTop: 14 }}>
            <div>
              <div className="k">Nhà cung cấp</div>
              <div className="v">{it.supplierName || "—"}</div>
            </div>
            <div>
              <div className="k">SL lô · Mẫu AQL</div>
              <div className="v">
                {it.lotQty?.toLocaleString("vi-VN") ?? "—"} · {a.sample} sp
              </div>
            </div>
          </div>
          <div className="stats3">
            {(["CR", "MA", "MI"] as const).map((k) => (
              <div key={k}>
                <b style={{ color: a.found[k] > a.allow[k] ? "var(--bad)" : undefined }}>
                  {a.found[k]}/{a.allow[k]}
                </b>
                <span>{k === "CR" ? "Nghiêm trọng" : k === "MA" ? "Nặng" : "Nhẹ"}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="sec-h">
          <h2>Mục kiểm</h2>
          <span className="muted">
            {states.filter((s) => s !== "TODO").length}/{groups.length} xong
          </span>
        </div>
        <div className="ckl">
          {groups.map((g, i) => (
            <button key={g.k} className="ck" onClick={() => setCapture({ itemId: it.id, group: g.k })}>
              <span className={`st ${states[i]}`}>{ICON[states[i]]}</span>
              <span className="bd">
                <div className="t">{g.vi}</div>
                <div className="d">
                  <Detail item={it} g={g} state={states[i]} />
                </div>
              </span>
              <span className="ph">{ph.filter((p) => p.groupKey === g.k).length || ""}</span>
            </button>
          ))}
          <button className="ck" onClick={() => setCapture({ itemId: it.id, group: DEFECT_GROUP })}>
            <span className={`st ${aqlState}`}>{ICON[aqlState]}</span>
            <span className="bd">
              <div className="t">Tay nghề (AQL)</div>
              <div className="d">
                {it.defects.length
                  ? it.defects.map((d) => `${d.nameVi || "Chưa chọn"} ×${d.qty}`).join(" · ")
                  : "Không có lỗi — chạm để chụp lỗi nếu có"}
              </div>
            </span>
            <span className="ph">{ph.filter((p) => p.groupKey === DEFECT_GROUP).length || ""}</span>
          </button>
        </div>
        {ph.length > 0 && (
          <button className="btn ghost block" style={{ marginTop: 10 }} onClick={() => setGallery(true)}>
            Rà ảnh · {ph.length} ảnh
          </button>
        )}
        {groups.some((g, i) => states[i] === "TODO" && !g.measure) && (
          <button className="linkbtn" style={{ marginTop: 8 }} onClick={markRestPass}>
            Đánh dấu các mục ảnh còn lại là Đạt
          </button>
        )}
        {it.noteVi && (
          <p className="muted" style={{ marginTop: 12 }}>
            Ghi chú: {it.noteVi}
          </p>
        )}
      </div>
      <div className="dock">
        <button className="btn block" onClick={() => setCapture({ itemId: it.id, group: firstTodo?.k })}>
          {firstTodo ? `Kiểm tiếp · ${firstTodo.vi}` : "Mở camera"}
        </button>
      </div>
      {gallery && <Gallery itemId={it.id} close={() => setGallery(false)} />}
    </>
  );
}

// Dòng tóm tắt dưới tên mục: số đo (tô đỏ số lệch chuẩn) hoặc trạng thái.
function Detail({ item, g, state }: { item: ItemDraft; g: PhotoGroup; state: CheckState }) {
  const m = g.measure;
  if (m?.kind === "slots") {
    const vals = valuesOf(item, g.k);
    const spec = specOf(item, g.k);
    if (!vals.some((v) => v != null)) {
      const hasSpec = spec.some((v) => v != null);
      return <>{hasSpec ? `Chuẩn ${g.shots!.map((_, i) => fmtNum(spec[i])).join(" × ")}` : "Chưa có thông số chuẩn"} · chưa đo</>;
    }
    return (
      <>
        {g.shots!.map(([vi], i) => {
          const ok = withinTol(g, i, vals[i], spec[i]);
          return (
            <span key={vi}>
              {i > 0 && " · "}
              {vi} <span className={ok === false ? "bad" : ""}>{fmtNum(vals[i])}</span>
              {spec[i] != null && ok === false && <> (chuẩn {fmtNum(spec[i])})</>}
            </span>
          );
        })}
      </>
    );
  }
  if (m?.kind === "readings") {
    const s = readingsSummary(valuesOf(item, g.k));
    if (!s) return <>Chưa đo · ngưỡng ≤ {m.max}{m.unit}</>;
    return (
      <>
        {s.n} lần đo · cao nhất <span className={s.max > m.max ? "bad" : ""}>{fmtNum(s.max)}{m.unit}</span> · TB {fmtNum(s.avg)}
        {m.unit} (≤ {m.max}
        {m.unit})
      </>
    );
  }
  return <>{state === "PASS" ? "Đạt" : state === "FAIL" ? "Không đạt" : state === "NA" ? "Không áp dụng" : "Chưa kiểm"}</>;
}
