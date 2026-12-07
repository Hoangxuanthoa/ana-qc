"use client";

// "Tất cả ảnh" của một mã hàng — chia theo mục kiểm. QC chụp thoải mái rồi
// vào đây rà lại: chạm ảnh để xem to, vuốt / bấm ‹ › sang ảnh khác, xoá ảnh
// thừa, hoặc chuyển ảnh chụp nhầm mục sang mục đúng.
// Mở từ màn hình chụp (ô ảnh bên phải nút chụp) và từ chi tiết mã hàng.
import { useEffect, useRef, useState } from "react";
import { thumbURL, useQc } from "./store";
import { groupsOf } from "./common";
import { DEFECT_GROUP } from "@/lib/qc/config";
import type { LocalPhoto } from "@/lib/qc/local-db";

type Section = { key: string; title: string; list: LocalPhoto[] };

// Thứ tự ảnh giống trong báo cáo PDF: theo mục kiểm, rồi ảnh lỗi theo từng lỗi.
function sectionsOf(ph: LocalPhoto[], defects: { id: string; nameVi: string; qty: number }[]): Section[] {
  const byTime = (a: LocalPhoto, b: LocalPhoto) => (a.slot ?? 99) - (b.slot ?? 99) || a.takenAt - b.takenAt;
  const out: Section[] = groupsOf().map((g) => ({
    key: g.k,
    title: g.vi,
    list: ph.filter((p) => p.groupKey === g.k).sort(byTime),
  }));
  for (const d of defects)
    out.push({
      key: `d:${d.id}`,
      title: `Lỗi: ${d.nameVi || "chưa chọn tên"} ×${d.qty}`,
      list: ph.filter((p) => p.groupKey === DEFECT_GROUP && p.defectId === d.id).sort((a, b) => a.takenAt - b.takenAt),
    });
  // Ảnh lỗi mà lỗi đã bị xoá (không nên có, phòng hờ để không mất ảnh).
  const known = new Set(defects.map((d) => d.id));
  const orphan = ph.filter((p) => p.groupKey === DEFECT_GROUP && !known.has(p.defectId ?? ""));
  if (orphan.length) out.push({ key: "d:?", title: "Ảnh lỗi khác", list: orphan });
  return out.filter((s) => s.list.length);
}

export function Gallery({ itemId, close, startPhoto }: { itemId: string; close: () => void; startPhoto?: string }) {
  const { insp, photos } = useQc();
  const item = insp?.items.find((x) => x.id === itemId);
  const [viewer, setViewer] = useState<string | null>(startPhoto ?? null);
  if (!insp || !item) return null;
  const ph = photos.filter((p) => p.itemId === itemId && !p.deleted);
  const secs = sectionsOf(ph, item.defects);
  const flat = secs.flatMap((s) => s.list);

  return (
    <div className="gal">
      <div className="gtop">
        <button className="ib" aria-label="Quay lại" onClick={close}>
          ‹
        </button>
        <div className="ti">
          <b>Tất cả ảnh · {item.itemNo}</b>
          {ph.length} ảnh · chạm ảnh để xem, xoá hoặc chuyển mục
        </div>
      </div>
      <div className="gbody">
        {!secs.length && <p className="hint">Mã hàng này chưa có ảnh nào.</p>}
        {secs.map((s) => (
          <section key={s.key}>
            <h3>
              {s.title} <span>{s.list.length}</span>
            </h3>
            <div className="ggrid">
              {s.list.map((p) => (
                <button
                  key={p.id}
                  className={`th ${p.synced ? "" : "up"}`}
                  style={{ backgroundImage: `url(${thumbURL(p)})` }}
                  onClick={() => setViewer(p.id)}
                >
                  <small>{p.labelVi}</small>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
      {viewer && flat.some((p) => p.id === viewer) && (
        <PhotoViewer
          list={flat}
          id={viewer}
          itemId={itemId}
          onChange={setViewer}
          close={() => setViewer(null)}
        />
      )}
    </div>
  );
}

// Xem 1 ảnh to, kèm nút sang ảnh trước/sau, xoá, chuyển mục.
// list = các ảnh được phép lướt qua (cả mã hàng, hoặc chỉ mục đang chụp).
export function PhotoViewer({
  list,
  id,
  itemId,
  onChange,
  close,
  afterDelete,
}: {
  list: LocalPhoto[];
  id: string;
  itemId: string;
  onChange: (id: string) => void;
  close: () => void;
  afterDelete?: (p: LocalPhoto) => void;
}) {
  const { insp, update, removePhoto, patchPhoto, photos, toast } = useQc();
  const item = insp?.items.find((x) => x.id === itemId);
  const i = list.findIndex((p) => p.id === id);
  const photo = list[i];
  const [url, setUrl] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const touchX = useRef<number | null>(null);

  useEffect(() => {
    if (!photo) return;
    const blob = photo.blob ?? photo.thumb;
    // Ảnh tải từ máy chủ: không có file trên máy, xem bằng link có thời hạn.
    if (!blob) return setUrl(photo.remoteUrl ?? null);
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [photo]);

  if (!photo || !item) return null;
  const go = (d: number) => {
    const n = list[i + d];
    if (n) onChange(n.id);
  };

  async function del() {
    if (!confirm("Xoá ảnh này?")) return;
    const next = list[i + 1] ?? list[i - 1];
    await removePhoto(photo);
    // Ảnh độ ẩm: xoá ảnh thì bỏ luôn số đo của lần đó.
    const g = groupsOf().find((x) => x.k === photo.groupKey);
    if (g?.measure?.kind === "readings" && photo.slot != null) {
      const k = g.k;
      const s = photo.slot;
      await update((d) => {
        const x = d.items.find((y) => y.id === itemId);
        if (!x) return;
        const arr = [...(x.measures?.[k] ?? [])];
        if (s < arr.length) arr[s] = null;
        x.measures = { ...x.measures, [k]: arr };
      });
    }
    afterDelete?.(photo);
    if (next && next.id !== photo.id) onChange(next.id);
    else close();
  }

  // Chuyển sang mục khác: lấy số thứ tự mới ở mục đích, nhãn đặt lại theo mục đó.
  async function moveTo(target: { groupKey: string; defectId: string | null; vi: string; en: string }) {
    setMoving(false);
    const same = photos.filter(
      (p) => p.itemId === itemId && !p.deleted && p.groupKey === target.groupKey && p.defectId === target.defectId,
    );
    const slot = same.length ? Math.max(...same.map((p) => p.slot ?? -1)) + 1 : 0;
    const def = target.groupKey === DEFECT_GROUP;
    await patchPhoto(photo.id, {
      groupKey: target.groupKey,
      defectId: target.defectId,
      slot: def ? null : slot,
      labelVi: def ? target.vi : `${target.vi} ${slot + 1}`,
      labelEn: def ? target.en : `${target.en} ${slot + 1}`,
    });
    toast(`Đã chuyển sang ${target.vi}`, 1400);
  }

  const targets = [
    ...groupsOf().map((g) => ({ key: g.k, groupKey: g.k, defectId: null as string | null, vi: g.vi, en: g.en })),
    ...item.defects.map((d) => ({
      key: `d:${d.id}`,
      groupKey: DEFECT_GROUP,
      defectId: d.id as string | null,
      vi: d.nameVi || "Lỗi",
      en: d.nameEn || "Defect",
    })),
  ].filter((t) => !(t.groupKey === photo.groupKey && t.defectId === (photo.groupKey === DEFECT_GROUP ? photo.defectId : null)));

  return (
    <div className="viewer">
      <div className="vt">
        <b>{photo.labelVi}</b>
        <span>
          {i + 1}/{list.length}
        </span>
      </div>
      <div
        className="vimg"
        onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touchX.current == null) return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          touchX.current = null;
          if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {url && <img src={url} alt="" />}
        {i > 0 && (
          <button className="vnav l" aria-label="Ảnh trước" onClick={() => go(-1)}>
            ‹
          </button>
        )}
        {i < list.length - 1 && (
          <button className="vnav r" aria-label="Ảnh sau" onClick={() => go(1)}>
            ›
          </button>
        )}
      </div>
      <div className="vb">
        <button className="btn ghost" onClick={close}>
          Đóng
        </button>
        <button className="btn ghost" onClick={() => setMoving(true)}>
          Chuyển mục
        </button>
        <button className="btn danger" onClick={del}>
          Xoá
        </button>
      </div>
      {moving && (
        <div className="scrim" style={{ zIndex: 80 }} onClick={(e) => e.target === e.currentTarget && setMoving(false)}>
          <div className="sheet">
            <div className="sh">
              <h2>Chuyển ảnh sang mục</h2>
              <button className="btn ghost" style={{ minHeight: 40, padding: "0 12px" }} onClick={() => setMoving(false)}>
                Đóng
              </button>
            </div>
            <div className="sb mvlist">
              {targets.map((t) => (
                <button key={t.key} className="btn ghost block" onClick={() => moveTo(t)}>
                  {t.groupKey === DEFECT_GROUP ? `Lỗi: ${t.vi}` : t.vi}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
