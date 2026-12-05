"use client";

// Màn hình chụp — chuyển từ "Cap" trong bản mẫu, giữ nguyên cách dùng:
// camera mở liên tục, bấm là chụp, ảnh vào nhóm đang chọn, không có bước
// xác nhận. Nhóm có số tấm cố định thì đủ tấm tự sang nhóm sau. Nhóm "Lỗi":
// chụp trước rồi chọn tên lỗi, +/− số lượng.
import { useCallback, useEffect, useRef, useState } from "react";
import { thumbURL, useQc } from "./store";
import { Sheet, groupDone, groupsOf } from "./common";
import { DEFECT_GROUP, PHOTO_MAX, PHOTO_QUALITY, THUMB_MAX } from "@/lib/qc/config";
import { SEV_LABEL } from "@/lib/qc/aql";
import type { LocalPhoto } from "@/lib/qc/local-db";
import { fold, loadImg, resizeTo, uuid } from "@/lib/qc/util";

type Shot = { blob: Blob; w: number; h: number; thumb: Blob };

export function Capture({ itemId }: { itemId: string }) {
  const { insp, photos, update, addPhoto, removePhoto, setCapture, openSheet, toast } = useQc();
  const G = groupsOf();
  const item = insp?.items.find((x) => x.id === itemId);
  const ph = photos.filter((p) => p.itemId === itemId);

  const [gi, setGi] = useState(() => {
    const miss = G.findIndex((g) => !groupDone(g, ph.filter((p) => p.groupKey === g.k).length));
    return miss < 0 ? 0 : miss;
  });
  const [defectId, setDefectId] = useState<string | null>(null);
  const [camErr, setCamErr] = useState(false);
  const [torchCap, setTorchCap] = useState(false);
  const [viewer, setViewer] = useState<string | null>(null);
  const [flash, setFlash] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  const torch = useRef(false);
  const chipsRef = useRef<HTMLDivElement>(null);

  const isDef = gi === G.length;
  const close = useCallback(() => setCapture(null), [setCapture]);

  useEffect(() => {
    let stopped = false;
    (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1440 } },
        });
        if (stopped) return s.getTracks().forEach((t) => t.stop());
        streamRef.current = s;
        const v = videoRef.current!;
        v.srcObject = s;
        await v.play().catch(() => {});
        const caps = (s.getVideoTracks()[0].getCapabilities?.() ?? {}) as { torch?: boolean };
        setTorchCap(!!caps.torch);
      } catch (e) {
        console.warn(e);
        setCamErr(true);
      }
    })();
    return () => {
      stopped = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, []);

  useEffect(() => {
    chipsRef.current?.querySelector(".chip.on")?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [gi]);

  if (!insp || !item) return null;

  // Tấm tiếp theo còn trống trong nhóm có thứ tự.
  const nextSlot = (gIndex: number, list: LocalPhoto[]) => {
    const g = G[gIndex];
    if (!g.shots) return null;
    const used = new Set(list.filter((p) => p.groupKey === g.k).map((p) => p.slot));
    for (let i = 0; i < g.shots.length; i++) if (!used.has(i)) return i;
    return null;
  };

  async function addShot(shot: Shot) {
    const p: LocalPhoto = {
      id: uuid(),
      inspectionId: insp!.id,
      itemId,
      defectId: null,
      groupKey: "",
      slot: null,
      labelVi: "",
      labelEn: "",
      blob: shot.blob,
      thumb: shot.thumb,
      width: shot.w,
      height: shot.h,
      takenAt: Date.now(),
      synced: false,
      deleted: false,
    };
    let openPickerFor: string | null = null;
    let advance = false;
    if (isDef) {
      let d = item!.defects.find((x) => x.id === defectId);
      if (!d) {
        d = { id: uuid(), defectTypeId: null, code: "", nameVi: "", nameEn: "", severity: null, qty: 1, noteVi: "" };
        const nd = d;
        await update((draft) => void draft.items.find((x) => x.id === itemId)!.defects.push(nd));
        setDefectId(d.id);
        openPickerFor = d.id;
      }
      p.groupKey = DEFECT_GROUP;
      p.defectId = d.id;
      p.labelVi = d.nameVi || "Lỗi";
      p.labelEn = d.nameEn || "Defect";
    } else {
      const g = G[gi];
      p.groupKey = g.k;
      const s = nextSlot(gi, ph);
      if (g.shots && s != null) {
        p.slot = s;
        [p.labelVi, p.labelEn] = g.shots[s];
        advance = nextSlot(gi, [...ph, p]) == null;
      } else {
        const n = ph.filter((x) => x.groupKey === g.k).length + 1;
        p.slot = n - 1;
        p.labelVi = `${g.vi} ${n}`;
        p.labelEn = `${g.en} ${n}`;
      }
    }
    await addPhoto(p);
    if (openPickerFor) {
      const did = openPickerFor;
      openSheet((c) => <DefectPicker itemId={itemId} defectId={did} close={c} />);
    }
    if (advance && gi < G.length - 1) {
      const from = G[gi].vi;
      const to = G[gi + 1].vi;
      setTimeout(() => {
        setGi((x) => x + 1);
        toast(`Xong ${from} → ${to}`, 1400);
      }, 450);
    }
  }

  async function shoot() {
    const v = videoRef.current;
    if (busy.current) return;
    if (!streamRef.current || !v || v.readyState < 2 || !v.videoWidth) return pickFiles(true);
    busy.current = true;
    setFlash((f) => f + 1);
    try {
      const big = await resizeTo(v, v.videoWidth, v.videoHeight, PHOTO_MAX, PHOTO_QUALITY);
      const th = await resizeTo(v, v.videoWidth, v.videoHeight, THUMB_MAX, 0.7);
      await addShot({ ...big, thumb: th.blob });
    } finally {
      busy.current = false;
    }
  }

  function pickFiles(native: boolean) {
    const inp = fileRef.current!;
    if (native) inp.setAttribute("capture", "environment");
    else inp.removeAttribute("capture");
    inp.value = "";
    inp.click();
  }

  async function onFiles(files: FileList | null) {
    for (const f of Array.from(files ?? [])) {
      const url = URL.createObjectURL(f);
      try {
        const img = await loadImg(url);
        const big = await resizeTo(img, img.naturalWidth, img.naturalHeight, PHOTO_MAX, PHOTO_QUALITY);
        const th = await resizeTo(img, img.naturalWidth, img.naturalHeight, THUMB_MAX, 0.7);
        await addShot({ ...big, thumb: th.blob });
      } finally {
        URL.revokeObjectURL(url);
      }
    }
  }

  function toggleTorch() {
    const tr = streamRef.current?.getVideoTracks()[0];
    if (!tr) return;
    torch.current = !torch.current;
    tr.applyConstraints({ advanced: [{ torch: torch.current } as MediaTrackConstraintSet] }).catch(() => {});
  }

  const d = item.defects.find((x) => x.id === defectId);
  const setQty = (delta: number) =>
    update((draft) => {
      const x = draft.items.find((i) => i.id === itemId)!.defects.find((y) => y.id === defectId);
      if (x) x.qty = Math.max(1, x.qty + delta);
    });
  async function deleteDefect() {
    if (!d || !confirm(`Xoá lỗi "${d.nameVi || "chưa chọn tên"}" và ảnh của nó?`)) return;
    await update((draft) => {
      const it = draft.items.find((i) => i.id === itemId)!;
      it.defects = it.defects.filter((y) => y.id !== d.id);
    });
    for (const p of ph.filter((p) => p.defectId === d.id)) await removePhoto(p);
    setDefectId(null);
  }

  let label: React.ReactNode;
  let list: LocalPhoto[];
  if (isDef) {
    label = d ? (
      <>
        Lỗi: {d.nameVi || "chưa chọn"}
        <small>ảnh {ph.filter((p) => p.defectId === d.id).length + 1}</small>
      </>
    ) : (
      "Chụp ảnh lỗi mới"
    );
    list = d ? ph.filter((p) => p.defectId === d.id) : [];
  } else {
    const g = G[gi];
    const s = nextSlot(gi, ph);
    const n = ph.filter((p) => p.groupKey === g.k).length;
    label = g.shots ? (
      s == null ? (
        `${g.vi} · đủ ${g.shots.length} ảnh ✓`
      ) : (
        <>
          {g.vi} · {g.shots[s][0]}
          <small>
            {s + 1}/{g.shots.length}
          </small>
        </>
      )
    ) : (
      <>
        {g.vi}
        <small>ảnh {n + 1}</small>
      </>
    );
    list = ph.filter((p) => p.groupKey === g.k);
  }
  const last = ph[ph.length - 1];
  const viewing = viewer ? ph.find((p) => p.id === viewer) : undefined;

  return (
    <div className="cap">
      <div className="vf">
        <video ref={videoRef} playsInline muted autoPlay />
        <div key={flash} className={`flash ${flash ? "go" : ""}`} />
        <div className="ctop">
          <button className="ib" aria-label="Đóng" onClick={close}>
            ✕
          </button>
          <div className="ti">
            <b>{item.itemNo}</b>
            {insp.customerCode} · {insp.orderNo}
          </div>
          <button className="ib" aria-label="Chọn ảnh có sẵn" onClick={() => pickFiles(false)}>
            ⧉
          </button>
          {torchCap && (
            <button className="ib" aria-label="Đèn" onClick={toggleTorch}>
              ϟ
            </button>
          )}
        </div>
        <div className="shot">{label}</div>
        {camErr && (
          <div className="camerr">
            <div>
              Không mở được camera trực tiếp.
              <br />
              <span style={{ opacity: 0.75, fontSize: 13 }}>
                Cho phép quyền Camera cho trang này trong Cài đặt Safari, hoặc dùng nút bên dưới.
              </span>
              <br />
              <br />
              <button className="btn" onClick={() => pickFiles(true)}>
                Chụp bằng camera iPhone
              </button>
            </div>
          </div>
        )}
        <div className="ctrl">
          <button
            className="last"
            style={{ backgroundImage: last ? `url(${thumbURL(last)})` : undefined }}
            onClick={() => last && setViewer(last.id)}
          >
            {ph.length > 0 && <span>{ph.length}</span>}
          </button>
          <button className={`shut ${isDef ? "def" : ""}`} aria-label="Chụp" onClick={shoot}>
            <i />
          </button>
          <button
            className="nx"
            onClick={() => {
              if (isDef) return close();
              setGi(gi + 1);
              setDefectId(null);
            }}
          >
            {isDef ? "Xong" : "Tiếp ›"}
          </button>
        </div>
      </div>

      <div className="panel">
        <div className="chips" ref={chipsRef}>
          {G.map((g, i) => {
            const n = ph.filter((p) => p.groupKey === g.k).length;
            return (
              <button
                key={g.k}
                className={`chip ${i === gi ? "on" : ""} ${groupDone(g, n) ? "done" : ""}`}
                onClick={() => {
                  setGi(i);
                  setDefectId(null);
                }}
              >
                {g.vi}
                <span className="n">{g.shots ? `${Math.min(n, g.shots.length)}/${g.shots.length}` : n}</span>
              </button>
            );
          })}
          <button
            className={`chip def ${isDef ? "on" : ""}`}
            onClick={() => {
              setGi(G.length);
              setDefectId(null);
            }}
          >
            Lỗi<span className="n">{item.defects.length}</span>
          </button>
        </div>

        {isDef && (
          <div className="defarea">
            {d && (
              <div className="defbar">
                <div
                  className="grow"
                  onClick={() => openSheet((c) => <DefectPicker itemId={itemId} defectId={d.id} close={c} />)}
                >
                  <b>{d.nameVi || "Chạm để chọn tên lỗi"}</b>
                  {d.severity && <span className={`cls ${SEV_LABEL[d.severity]}`}>{SEV_LABEL[d.severity]}</span>}{" "}
                  <span style={{ opacity: 0.6, fontSize: 12 }}>đổi</span>
                </div>
                <div className="step">
                  <button onClick={() => setQty(-1)}>−</button>
                  <span>{d.qty}</span>
                  <button onClick={() => setQty(1)}>+</button>
                </div>
                <button className="del" aria-label="Xoá lỗi" onClick={deleteDefect}>
                  🗑
                </button>
              </div>
            )}
            <div className="chips">
              {d && (
                <button
                  className="chip"
                  onClick={() => {
                    setDefectId(null);
                    toast("Chụp ảnh lỗi tiếp theo");
                  }}
                >
                  + Lỗi mới
                </button>
              )}
              {item.defects
                .filter((x) => x.id !== defectId)
                .map((o) => (
                  <button key={o.id} className="chip" onClick={() => setDefectId(o.id)}>
                    {o.nameVi || "Chưa chọn"} ×{o.qty}
                  </button>
                ))}
            </div>
          </div>
        )}

        <div className="strip">
          {list.length ? (
            list.map((p) => (
              <button
                key={p.id}
                className={`th ${p.synced ? "" : "up"}`}
                style={{ backgroundImage: `url(${thumbURL(p)})` }}
                onClick={() => setViewer(p.id)}
              >
                <small>{p.labelVi}</small>
              </button>
            ))
          ) : (
            <span className="hint">{isDef ? "Chụp ảnh lỗi trước, rồi chọn tên lỗi." : "Chưa có ảnh trong nhóm này."}</span>
          )}
        </div>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => onFiles(e.target.files)}
      />

      {viewing && (
        <PhotoViewer
          photo={viewing}
          close={() => setViewer(null)}
          onDelete={async () => {
            await removePhoto(viewing);
            const g = G.findIndex((x) => x.k === viewing.groupKey);
            if (g >= 0) setGi(g);
            setViewer(null);
          }}
        />
      )}
    </div>
  );
}

function PhotoViewer({ photo, close, onDelete }: { photo: LocalPhoto; close: () => void; onDelete: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const blob = photo.blob ?? photo.thumb;
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [photo]);
  return (
    <div className="viewer">
      <div className="vt">{photo.labelVi}</div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url && <img src={url} alt="" />}
      <div className="vb">
        <button className="btn danger" onClick={onDelete}>
          Xoá / chụp lại
        </button>
        <button className="btn ghost" onClick={close}>
          Đóng
        </button>
      </div>
    </div>
  );
}

const RECENT_KEY = "anaqc.recentDefects";

export function DefectPicker({ itemId, defectId, close }: { itemId: string; defectId: string; close: () => void }) {
  const { insp, catalog, update, relabelPhotos } = useQc();
  const d = insp?.items.find((x) => x.id === itemId)?.defects.find((x) => x.id === defectId);
  const [q, setQ] = useState("");
  const [note, setNote] = useState(d?.noteVi ?? "");
  const recent: string[] = (() => {
    try {
      return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    } catch {
      return [];
    }
  })();
  // Lỗi hay dùng gần đây lên đầu.
  const rank = (code: string) => {
    const r = recent.indexOf(code);
    return r < 0 ? 999 : r;
  };
  const all = [...catalog.defects].sort((a, b) => rank(a.code) - rank(b.code));
  const s = fold(q);
  const shown = s ? all.filter((x) => fold(`${x.nameVi} ${x.code} ${x.nameEn} ${x.groupName ?? ""}`).includes(s)) : all;

  async function pick(x: (typeof all)[number]) {
    await update((draft) => {
      const y = draft.items.find((i) => i.id === itemId)?.defects.find((z) => z.id === defectId);
      if (y) Object.assign(y, { defectTypeId: x.id, code: x.code, nameVi: x.nameVi, nameEn: x.nameEn, severity: x.severity, noteVi: note.trim() });
    });
    await relabelPhotos((p) => p.defectId === defectId, x.nameVi, x.nameEn);
    localStorage.setItem(RECENT_KEY, JSON.stringify([x.code, ...recent.filter((c) => c !== x.code)].slice(0, 12)));
    close();
  }

  return (
    <Sheet title="Chọn tên lỗi" close={close}>
      <input placeholder="Tìm lỗi..." autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="dlist" style={{ marginTop: 8 }}>
        {shown.map((x) => (
          <button key={x.id} className="d" onClick={() => pick(x)}>
            <span className={`cls ${SEV_LABEL[x.severity]}`}>{SEV_LABEL[x.severity]}</span>
            <span className="grow">
              {x.nameVi}
              <br />
              <span className="muted">
                {x.groupName ?? ""}
                {x.nameEn ? " · " + x.nameEn : ""}
              </span>
            </span>
          </button>
        ))}
        {!shown.length && <p className="muted">Không tìm thấy lỗi nào.</p>}
      </div>
      <label className="f" style={{ marginTop: 14 }}>
        <span>Ghi chú lỗi (tuỳ chọn)</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
    </Sheet>
  );
}
