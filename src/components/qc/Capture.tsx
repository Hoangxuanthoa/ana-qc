"use client";

// Màn hình chụp — camera mở liên tục, bấm là chụp, ảnh vào mục kiểm đang
// chọn, không có bước xác nhận. Nhóm có số tấm cố định thì đủ tấm tự sang
// nhóm sau. Mục có số đo (kích thước, độ ẩm): chụp xong bàn phím số hiện
// ngay dưới camera, gõ số → OK → tấm tiếp theo; app tự so với chuẩn.
// Mục chỉ có ảnh: chọn Đạt / Không đạt / Không áp dụng; bấm "Tiếp" khi đã có
// ảnh mà chưa chọn thì tự tính là Đạt. Nhóm "Lỗi": chụp trước rồi chọn tên lỗi.
import { useCallback, useEffect, useRef, useState } from "react";
import { thumbURL, useQc } from "./store";
import { Sheet, groupsOf } from "./common";
import { DEFECT_GROUP, PHOTO_MAX, PHOTO_QUALITY, THUMB_MAX, type PhotoGroup } from "@/lib/qc/config";
import { SEV_LABEL } from "@/lib/qc/aql";
import { checkState, fmtNum, readingsSummary, specOf, valuesOf, withinTol } from "@/lib/qc/checklist";
import type { LocalPhoto } from "@/lib/qc/local-db";
import type { CheckStatus } from "@/lib/qc/types";
import { fold, loadImg, resizeTo, uuid } from "@/lib/qc/util";

type Shot = { blob: Blob; w: number; h: number; thumb: Blob };

export function Capture({ itemId, startGroup }: { itemId: string; startGroup?: string }) {
  const { insp, photos, update, addPhoto, removePhoto, setCapture, openSheet, toast } = useQc();
  const G = groupsOf();
  const item = insp?.items.find((x) => x.id === itemId);
  const ph = photos.filter((p) => p.itemId === itemId);

  const [gi, setGi] = useState(() => {
    if (startGroup === DEFECT_GROUP) return G.length;
    const s = G.findIndex((g) => g.k === startGroup);
    if (s >= 0) return s;
    const todo = item ? G.findIndex((g) => checkState(item, g) === "TODO") : -1;
    return todo < 0 ? 0 : todo;
  });
  const [defectId, setDefectId] = useState<string | null>(null);
  const [entry, setEntry] = useState<number | null>(null); // đang nhập số cho tấm/lần đo nào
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
    // Vào mục đo theo tấm: tấm nào đã chụp mà chưa có số thì mở bàn phím luôn.
    const gr = G[gi];
    if (item && gr?.measure?.kind === "slots") {
      const v = valuesOf(item, gr.k);
      const s = gr.shots!.findIndex((_, i) => v[i] == null && photos.some((p) => p.itemId === itemId && p.groupKey === gr.k && p.slot === i));
      if (s >= 0) setEntry(s);
    }
    // Chỉ chạy khi đổi mục.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gi]);

  if (!insp || !item) return null;
  const g: PhotoGroup | undefined = isDef ? undefined : G[gi];
  const m = g?.measure;
  const vals = g ? valuesOf(item, g.k) : [];
  const spec = g ? specOf(item, g.k) : [];

  // Tấm tiếp theo còn trống trong nhóm có thứ tự.
  const nextSlot = (gIndex: number, list: LocalPhoto[]) => {
    const gr = G[gIndex];
    if (!gr.shots) return null;
    const used = new Set(list.filter((p) => p.groupKey === gr.k).map((p) => p.slot));
    for (let i = 0; i < gr.shots.length; i++) if (!used.has(i)) return i;
    return null;
  };
  // Nhóm tự do: số thứ tự mới không trùng ảnh/lần đo đã có (kể cả khi đã xoá ảnh giữa chừng).
  const nextFree = (gr: PhotoGroup, list: LocalPhoto[]) => {
    const slots = list.filter((p) => p.groupKey === gr.k).map((p) => p.slot ?? -1);
    return Math.max(slots.length ? Math.max(...slots) + 1 : 0, gr.measure?.kind === "readings" ? valuesOf(item!, gr.k).length : 0);
  };

  const patchItem = (fn: (x: NonNullable<typeof item>) => void) =>
    update((d) => {
      const x = d.items.find((y) => y.id === itemId);
      if (x) fn(x);
    });

  const setCheck = (k: string, s: CheckStatus | null) =>
    patchItem((x) => {
      const c = { ...x.checks };
      if (s) c[k] = s;
      else delete c[k];
      x.checks = c;
    });

  function goNext(from: number) {
    const gr = G[from];
    // Mục chỉ có ảnh, đã chụp mà chưa chọn kết quả → tính là Đạt.
    if (gr && !gr.measure && !item!.checks?.[gr.k] && ph.some((p) => p.groupKey === gr.k)) setCheck(gr.k, "PASS");
    setEntry(null);
    setDefectId(null);
    setGi(from + 1);
  }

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
    let askValue: number | null = null;
    if (isDef) {
      let d = item!.defects.find((x) => x.id === defectId);
      if (!d) {
        d = { id: uuid(), defectTypeId: null, code: "", nameVi: "", nameEn: "", severity: null, qty: 1, noteVi: "" };
        const nd = d;
        await patchItem((x) => void x.defects.push(nd));
        setDefectId(d.id);
        openPickerFor = d.id;
      }
      p.groupKey = DEFECT_GROUP;
      p.defectId = d.id;
      p.labelVi = d.nameVi || "Lỗi";
      p.labelEn = d.nameEn || "Defect";
    } else {
      const gr = G[gi];
      p.groupKey = gr.k;
      const s = nextSlot(gi, ph);
      if (gr.shots && s != null) {
        p.slot = s;
        [p.labelVi, p.labelEn] = gr.shots[s];
        if (gr.measure) askValue = s; // mục có số đo: hỏi số ngay sau khi chụp
        else advance = nextSlot(gi, [...ph, p]) == null;
      } else {
        const n = nextFree(gr, ph);
        p.slot = n;
        p.labelVi = `${gr.vi} ${n + 1}`;
        p.labelEn = `${gr.en} ${n + 1}`;
        if (gr.measure?.kind === "readings") askValue = n;
      }
    }
    await addPhoto(p);
    if (askValue != null) setEntry(askValue);
    if (openPickerFor) {
      const did = openPickerFor;
      openSheet((c) => <DefectPicker itemId={itemId} defectId={did} close={c} />);
    }
    if (advance && gi < G.length) {
      const from = gi;
      setTimeout(() => {
        goNext(from);
        if (G[from + 1]) toast(`Xong ${G[from].vi} → ${G[from + 1].vi}`, 1400);
      }, 450);
    }
  }

  // Lưu số vừa nhập; mục kích thước đủ ảnh + đủ số thì tự sang mục sau.
  async function saveValue(slot: number, v: number | null) {
    if (!g) return;
    const arr = [...vals];
    while (arr.length <= slot) arr.push(null);
    arr[slot] = v;
    await patchItem((x) => void (x.measures = { ...x.measures, [g.k]: arr }));
    setEntry(null);
    if (m?.kind === "slots") {
      const missing = g.shots!.findIndex((_, i) => arr[i] == null);
      const photosDone = nextSlot(gi, ph) == null;
      if (missing < 0 && photosDone) {
        const from = gi;
        setTimeout(() => {
          goNext(from);
          if (G[from + 1]) toast(`Xong ${G[from].vi} → ${G[from + 1].vi}`, 1400);
        }, 250);
      } else if (missing >= 0 && !ph.some((p) => p.groupKey === g.k && p.slot === missing) && photosDone) {
        setEntry(missing); // đã đủ ảnh nhưng còn thiếu số → nhập tiếp
      }
    }
  }

  async function shoot() {
    const v = videoRef.current;
    if (busy.current || entry != null) return;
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
    patchItem((x) => {
      const y = x.defects.find((z) => z.id === defectId);
      if (y) y.qty = Math.max(1, y.qty + delta);
    });
  async function deleteDefect() {
    if (!d || !confirm(`Xoá lỗi "${d.nameVi || "chưa chọn tên"}" và ảnh của nó?`)) return;
    await patchItem((x) => void (x.defects = x.defects.filter((y) => y.id !== d.id)));
    for (const p of ph.filter((p) => p.defectId === d.id)) await removePhoto(p);
    setDefectId(null);
  }

  // Nhãn nổi trên camera: đang chụp tấm nào.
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
  } else if (entry != null && m) {
    // Đang nhập số: nhãn chỉ đúng tấm / lần đo đang nhập.
    label = (
      <>
        {g!.vi} · {m.kind === "slots" ? g!.shots![entry][0] : `lần ${entry + 1}`}
        <small>nhập số</small>
      </>
    );
    list = ph.filter((p) => p.groupKey === g!.k);
  } else {
    const s = nextSlot(gi, ph);
    const n = ph.filter((p) => p.groupKey === g!.k).length;
    label = g!.shots ? (
      s == null ? (
        `${g!.vi} · đủ ${g!.shots.length} ảnh ✓`
      ) : (
        <>
          {g!.vi} · {g!.shots[s][0]}
          <small>
            {s + 1}/{g!.shots.length}
          </small>
        </>
      )
    ) : (
      <>
        {g!.vi}
        <small>ảnh {n + 1}</small>
      </>
    );
    list = ph.filter((p) => p.groupKey === g!.k);
  }
  const last = ph[ph.length - 1];
  const viewing = viewer ? ph.find((p) => p.id === viewer) : undefined;
  const status = g ? checkState(item, g) : null;
  const manual = g ? item.checks?.[g.k] : undefined;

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
          <button
            className={`shut ${isDef ? "def" : ""}`}
            aria-label="Chụp"
            onClick={shoot}
            style={entry != null ? { opacity: 0.35 } : undefined}
          >
            <i />
          </button>
          <button className="nx" onClick={() => (isDef ? close() : goNext(gi))}>
            {isDef ? "Xong" : "Tiếp ›"}
          </button>
        </div>
      </div>

      <div className="panel">
        <div className="chips" ref={chipsRef}>
          {G.map((gr, i) => {
            const st = checkState(item, gr);
            const n = ph.filter((p) => p.groupKey === gr.k).length;
            return (
              <button
                key={gr.k}
                className={`chip ${i === gi ? "on" : ""} ${st === "PASS" || st === "NA" ? "done" : ""}`}
                style={st === "FAIL" ? { color: "#ff8c80" } : undefined}
                onClick={() => {
                  setGi(i);
                  setDefectId(null);
                  setEntry(null);
                }}
              >
                {gr.vi}
                <span className="n">
                  {st === "FAIL" ? "✕" : gr.shots ? `${Math.min(n, gr.shots.length)}/${gr.shots.length}` : n}
                </span>
              </button>
            );
          })}
          <button
            className={`chip def ${isDef ? "on" : ""}`}
            onClick={() => {
              setGi(G.length);
              setDefectId(null);
              setEntry(null);
            }}
          >
            Lỗi<span className="n">{item.defects.length}</span>
          </button>
        </div>

        {/* Mục có số đo theo tấm: chip từng số, chạm để nhập / sửa. */}
        {g && m?.kind === "slots" && entry == null && (
          <div className="mchips">
            {g.shots!.map(([vi], i) => {
              const ok = withinTol(g, i, vals[i], spec[i]);
              return (
                <button key={vi} className={`mchip ${ok === true ? "ok" : ok === false ? "bad" : ""}`} onClick={() => setEntry(i)}>
                  <small>
                    {vi}
                    {spec[i] != null && <span className="sp">chuẩn {fmtNum(spec[i])}</span>}
                  </small>
                  <b>{vals[i] != null ? fmtNum(vals[i]) : "—"}</b> <small style={{ display: "inline" }}>{m.units[i]}</small>
                </button>
              );
            })}
          </div>
        )}
        {/* Độ ẩm: các lần đo + cao nhất / trung bình. */}
        {g && m?.kind === "readings" && entry == null && (
          <>
            <div className="mchips">
              {vals.map((v, i) =>
                v == null ? null : (
                  <button key={i} className={`mchip ${v > m.max ? "bad" : "ok"}`} onClick={() => setEntry(i)}>
                    <small>Lần {i + 1}</small>
                    <b>{fmtNum(v)}</b> <small style={{ display: "inline" }}>{m.unit}</small>
                  </button>
                ),
              )}
              <button className="mchip" onClick={() => setEntry(Math.max(vals.length, nextFree(g, ph)))}>
                <small>Nhập số</small>
                <b>+</b>
              </button>
            </div>
            <ReadingsSum values={vals} max={m.max} unit={m.unit} />
          </>
        )}
        {g && entry != null && m && (
          <Keypad
            key={`${g.k}-${entry}`}
            label={m.kind === "slots" ? `${g.vi} · ${g.shots![entry][0]}` : `${g.vi} · lần ${entry + 1}`}
            hint={
              m.kind === "slots"
                ? spec[entry] != null
                  ? `chuẩn ${fmtNum(spec[entry])} ±${m.tol[entry]}${m.tolPct?.[entry] ? "%" : " " + m.units[entry]}`
                  : "chưa có thông số chuẩn"
                : `ngưỡng ≤ ${m.max}${m.unit}`
            }
            unit={m.kind === "slots" ? m.units[entry] : m.unit}
            initial={vals[entry] ?? null}
            judge={(v) => (m.kind === "slots" ? withinTol(g, entry, v, spec[entry]) : v <= m.max)}
            onOk={(v) => saveValue(entry, v)}
            onSkip={() => setEntry(null)}
          />
        )}

        {/* Kết quả mục kiểm. */}
        {g && entry == null && (
          <div className="ckseg">
            {(m ? (["NA"] as const) : (["PASS", "FAIL", "NA"] as const)).map((s) => (
              <button
                key={s}
                className={`${s} ${manual === s || (!m && !manual && status === s) ? "on" : ""}`}
                onClick={() => setCheck(g.k, manual === s ? null : s)}
              >
                {s === "PASS" ? "Đạt" : s === "FAIL" ? "Không đạt" : "Không áp dụng"}
              </button>
            ))}
            {m && (
              <span style={{ alignSelf: "center", fontSize: 12, color: "#aaa", flex: 2 }}>
                {status === "PASS" ? "✓ Đạt theo số đo" : status === "FAIL" ? "✕ Không đạt theo số đo" : "Tự chấm khi đủ số đo"}
              </span>
            )}
          </div>
        )}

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

        {entry == null && (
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
              <span className="hint">
                {isDef
                  ? "Chụp ảnh lỗi trước, rồi chọn tên lỗi."
                  : m
                    ? "Chụp ảnh số đo, rồi gõ số. Hoặc chạm ô số để nhập không cần ảnh."
                    : "Chưa có ảnh trong mục này."}
              </span>
            )}
          </div>
        )}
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
            // Ảnh độ ẩm: xoá ảnh thì bỏ luôn số đo của lần đó.
            const vg = G.find((x) => x.k === viewing.groupKey);
            if (vg?.measure?.kind === "readings" && viewing.slot != null) {
              const k = vg.k;
              const s = viewing.slot;
              await patchItem((x) => {
                const arr = [...(x.measures?.[k] ?? [])];
                if (s < arr.length) arr[s] = null;
                x.measures = { ...x.measures, [k]: arr };
              });
            }
            const idx = G.findIndex((x) => x.k === viewing.groupKey);
            if (idx >= 0) setGi(idx);
            setViewer(null);
          }}
        />
      )}
    </div>
  );
}

function ReadingsSum({ values, max, unit }: { values: (number | null)[]; max: number; unit: string }) {
  const s = readingsSummary(values);
  if (!s) return <div className="rdsum">Chụp máy đo độ ẩm rồi gõ số. Ngưỡng ≤ {max}{unit}.</div>;
  return (
    <div className="rdsum">
      {s.n} lần đo · cao nhất{" "}
      <b className={s.max > max ? "bad" : ""}>
        {fmtNum(s.max)}
        {unit}
      </b>{" "}
      · trung bình <b>{fmtNum(s.avg)}{unit}</b> · ngưỡng ≤ {max}
      {unit}
    </div>
  );
}

// Bàn phím số riêng — to, không bật bàn phím iPhone (che camera, không có nút OK).
function Keypad({
  label,
  hint,
  unit,
  initial,
  judge,
  onOk,
  onSkip,
}: {
  label: string;
  hint: string;
  unit: string;
  initial: number | null;
  judge: (v: number) => boolean | null;
  onOk: (v: number | null) => void;
  onSkip: () => void;
}) {
  const [s, setS] = useState(initial != null ? fmtNum(initial) : "");
  const press = (k: string) => {
    if (k === "⌫") return setS((x) => x.slice(0, -1));
    if (k === "." && s.includes(".")) return;
    if (s.length >= 7) return;
    setS((x) => (x === "" && k === "." ? "0." : x + k));
  };
  const v = s === "" || s === "0." ? null : Number(s);
  const verdict = v == null ? null : judge(v);
  return (
    <div className="kp">
      <div className="disp">
        <span className="lb">
          <b style={{ color: "#fff", fontSize: 14 }}>{label}</b>
          <br />
          {hint}
        </span>
        <span className="v" style={{ color: verdict === false ? "#ff8c80" : verdict === true ? "#6fe3a1" : "#fff" }}>
          {s || "—"}
        </span>
        <span className="u">{unit}</span>
      </div>
      <div className="keys">
        {["7", "8", "9", "⌫", "4", "5", "6"].map((k) => (
          <button key={k} className={k === "⌫" ? "fn" : ""} onClick={() => press(k)}>
            {k}
          </button>
        ))}
        <button className="ok" onClick={() => onOk(v)}>
          OK
        </button>
        {["1", "2", "3", ".", "0"].map((k) => (
          <button key={k} onClick={() => press(k)}>
            {k}
          </button>
        ))}
        <button className="fn" style={{ gridColumn: "span 2" }} onClick={onSkip}>
          Để sau
        </button>
      </div>
    </div>
  );
}

function PhotoViewer({ photo, close, onDelete }: { photo: LocalPhoto; close: () => void; onDelete: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const blob = photo.blob ?? photo.thumb;
    // Ảnh tải từ máy chủ: không có file trên máy, xem bằng link có thời hạn.
    if (!blob) return setUrl(photo.remoteUrl ?? null);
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
