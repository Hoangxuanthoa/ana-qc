"use client";

// Màn hình phiếu kiểm: thẻ tóm tắt đơn hàng + danh sách mã hàng (mỗi mã có
// tiến độ mục kiểm). Thông tin đơn sửa trong bảng riêng (OrderSheet) để màn
// hình chính gọn, QC chỉ thấy cái cần làm.
import { useEffect, useRef, useState } from "react";
import { useQc } from "./store";
import { RESULT_LABEL, Sheet, SyncError, TopBar, numOrNull, badgeClass } from "./common";
import { COMPANY_AQL, aqlText, evalItem, sameAql, type AqlStd } from "@/lib/qc/aql";
import { AqlField } from "./AqlField";
import { ReportCard } from "./ReportCard";
import { checklistProgress, finalResult, itemResult } from "@/lib/qc/checklist";
import { FINAL_GROUPS } from "@/lib/qc/config";
import { fmtDate, uuid } from "@/lib/qc/util";
import type { ItemDraft } from "@/lib/qc/types";

export function InspView() {
  const { insp, photos, catalog, setView, openSheet, openItem } = useQc();
  const asked = useRef<string | null>(null);

  // Phiếu mới, chưa có gì → mở ngay bảng thông tin đơn hàng.
  useEffect(() => {
    if (insp && !insp.customerCode && !insp.orderNo && !insp.items.length && asked.current !== insp.id) {
      asked.current = insp.id;
      openSheet((close) => <OrderSheet close={close} />);
    }
  }, [insp, openSheet]);

  if (!insp) return null;
  const i = insp;
  const r = finalResult(i);
  const names = i.inspectorIds.map((id) => catalog.users.find((u) => u.id === id)?.fullName).filter(Boolean);
  const nDefects = i.items.reduce((s, it) => s + it.defects.reduce((a, d) => a + d.qty, 0), 0);
  const openOrder = () => openSheet((close) => <OrderSheet close={close} />);

  return (
    <>
      <TopBar
        title={i.code}
        left={
          <button className="ib" aria-label="Quay lại" onClick={() => setView("home")}>
            ‹
          </button>
        }
        right={
          <button className="ib" aria-label="Thêm" onClick={() => openSheet((close) => <InspMenu close={close} />)}>
            ⋯
          </button>
        }
      />
      <div className="page">
        <SyncError />
        <div className="hero">
          <div className="row">
            <div style={{ flex: 1 }}>
              <div className="cust">{i.customerCode || "Chưa chọn khách hàng"}</div>
              <div className="ord">
                {i.orderNo ? `Đơn ${i.orderNo}` : "Chưa có số đơn"}
                {i.piNo ? ` · PI ${i.piNo}` : ""}
              </div>
            </div>
            <button className="edit" onClick={openOrder}>
              Sửa
            </button>
          </div>
          <div className="meta">
            <span>
              Final · <b>{fmtDate(i.inspectionDate)}</b>
            </span>
            <span>
              QC <b>{names.join(", ") || "—"}</b>
            </span>
            <span>
              AQL <b>{aqlText(i.aql ?? COMPANY_AQL)}</b>
            </span>
            {i.totalQty != null && (
              <span>
                SL đơn <b>{i.totalQty.toLocaleString("vi-VN")}</b>
                {i.packedPct != null && ` · đóng gói ${i.packedPct}%`}
              </span>
            )}
            {i.packedPct != null && i.packedPct < 80 && (
              <span style={{ color: "var(--warn)", fontWeight: 600 }}>Đóng gói dưới 80% — chưa đủ điều kiện kiểm Final</span>
            )}
          </div>
          <div className="stats3">
            <div>
              <b>{i.items.length}</b>
              <span>mã hàng</span>
            </div>
            <div>
              <b>{photos.length}</b>
              <span>ảnh</span>
            </div>
            <div>
              <b style={{ color: nDefects ? "var(--bad)" : undefined }}>{nDefects}</b>
              <span>lỗi</span>
            </div>
          </div>
        </div>

        <div className="sec-h">
          <h2>Mã hàng</h2>
          {r && i.items.length > 0 && <span className={`badge ${badgeClass(r)}`}>{RESULT_LABEL[r]}</span>}
        </div>
        {i.items.map((it, n) => {
          const res = itemResult(it, i.aql);
          const p = checklistProgress(it);
          const ph = photos.filter((x) => x.itemId === it.id).length;
          return (
            <button key={it.id} className="irow" onClick={() => openItem(it.id)}>
              <div className="l1">
                <span className="no">
                  {n + 1}. {it.itemNo}
                </span>
                {res && <span className={`badge ${badgeClass(res)}`}>{RESULT_LABEL[res]}</span>}
              </div>
              <div className="l2">
                {[it.description, it.supplierName || "Chưa chọn NCC"].filter(Boolean).join(" · ")}
              </div>
              <div className="l3">
                <div className={`pbar ${p.fail ? "bad" : ""}`}>
                  <i style={{ width: `${(p.done / p.total) * 100}%` }} />
                </div>
                <span>
                  {p.done}/{p.total} mục
                </span>
                <span>{ph} ảnh</span>
                <span>Mẫu {evalItem(it, i.aql).sample}</span>
              </div>
            </button>
          );
        })}
        {!i.items.length && (
          <div className="empty" style={{ padding: "24px 10px" }}>
            Chưa có mã hàng. Thêm mã hàng đầu tiên để bắt đầu kiểm.
          </div>
        )}
        {(i.status === "DONE" || i.reports?.en || i.reports?.vi) && (
          <div style={{ marginTop: 16 }}>
            <ReportCard />
          </div>
        )}
      </div>
      <div className="dock">
        <button className="btn sec" onClick={() => openSheet((close) => <ItemSheet id={null} close={close} />)}>
          + Mã hàng
        </button>
        <button className="btn" disabled={!i.items.length} onClick={() => setView("finish")}>
          Hoàn tất
        </button>
      </div>
    </>
  );
}

// Thông tin đơn hàng — sửa trong bảng riêng, lưu một lần khi bấm Lưu.
export function OrderSheet({ close }: { close: () => void }) {
  const { insp, catalog, update, me } = useQc();
  const [f, setF] = useState({
    customerCode: insp?.customerCode ?? "",
    sales: insp?.sales ?? "",
    orderNo: insp?.orderNo ?? "",
    piNo: insp?.piNo ?? "",
    inspectionDate: insp?.inspectionDate ?? "",
    totalQty: insp?.totalQty?.toString() ?? "",
    packedPct: insp?.packedPct?.toString() ?? "",
    inspectorIds: insp?.inspectorIds ?? [me.id],
  });
  const custOf = (code: string) => catalog.customers.find((x) => x.code === code);
  const [aql, setAql] = useState<AqlStd>(insp?.aql ?? custOf(insp?.customerCode ?? "")?.aql ?? COMPANY_AQL);
  const [aqlTouched, setAqlTouched] = useState(false);
  if (!insp) return null;
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const cust = custOf(f.customerCode.trim().toUpperCase());
  const custAql = cust?.aql ?? COMPANY_AQL;

  function pickCustomer(v: string) {
    const code = v.toUpperCase();
    const c = custOf(code.trim());
    setF({ ...f, customerCode: code, sales: c?.sales && !f.sales ? c.sales : f.sales });
    // Chọn khách → AQL theo khách (trừ khi QC đã tự đổi AQL cho phiếu này).
    if (!aqlTouched) setAql(c?.aql ?? COMPANY_AQL);
  }

  async function save() {
    await update((d) => {
      d.customerCode = f.customerCode.trim().toUpperCase();
      d.sales = f.sales.trim();
      d.orderNo = f.orderNo.trim().toUpperCase();
      d.piNo = f.piNo.trim().toUpperCase();
      if (f.inspectionDate) d.inspectionDate = f.inspectionDate;
      d.totalQty = numOrNull(f.totalQty);
      d.packedPct = numOrNull(f.packedPct);
      d.inspectorIds = f.inspectorIds;
      d.aql = aql;
    });
    close();
  }

  return (
    <Sheet
      title="Thông tin đơn hàng"
      close={close}
      foot={
        <button className="btn" onClick={save}>
          Lưu
        </button>
      }
    >
      <div className="grp">
        <h3>Đơn hàng</h3>
        <label className="f">
          <span>Khách hàng (chọn hoặc gõ mã mới)</span>
          <input
            list="dlCust"
            value={f.customerCode}
            onChange={(e) => pickCustomer(e.target.value)}
            autoCapitalize="characters"
            autoComplete="off"
            placeholder="VD: IKEA"
          />
          <datalist id="dlCust">
            {catalog.customers
              .filter((c) => c.active)
              .map((c) => (
                <option key={c.id} value={c.code ?? c.name}>
                  {c.name !== c.code ? c.name : ""}
                </option>
              ))}
          </datalist>
          {f.customerCode.trim() && !cust && (
            <span className="muted" style={{ display: "block", marginTop: 4 }}>
              Khách mới — sẽ tự thêm vào danh mục khi lưu.
            </span>
          )}
        </label>
        <div className="row2">
          <label className="f">
            <span>Số đơn</span>
            <input value={f.orderNo} onChange={set("orderNo")} autoCapitalize="characters" />
          </label>
          <label className="f">
            <span>PI No</span>
            <input value={f.piNo} onChange={set("piNo")} autoCapitalize="characters" />
          </label>
        </div>
        <label className="f" style={{ margin: 0 }}>
          <span>Sales</span>
          <input value={f.sales} onChange={set("sales")} />
        </label>
      </div>
      <div className="grp">
        <h3>Tiêu chuẩn AQL</h3>
        <AqlField
          value={aql}
          onChange={(v) => {
            setAql(v ?? COMPANY_AQL);
            setAqlTouched(true);
          }}
          hint={
            sameAql(aql, custAql)
              ? cust?.aql
                ? `Theo yêu cầu của khách ${cust.code}`
                : "Chuẩn công ty"
              : "Riêng cho phiếu này"
          }
        />
      </div>
      <div className="grp">
        <h3>Số lượng</h3>
        <div className="row2">
          <label className="f" style={{ margin: 0 }}>
            <span>Tổng SL đơn</span>
            <input type="number" inputMode="numeric" value={f.totalQty} onChange={set("totalQty")} />
          </label>
          <label className="f" style={{ margin: 0 }}>
            <span>% đã đóng gói</span>
            <input type="number" inputMode="decimal" value={f.packedPct} onChange={set("packedPct")} placeholder="VD: 100" />
          </label>
        </div>
        {numOrNull(f.packedPct) != null && numOrNull(f.packedPct)! < 80 && (
          <p className="muted" style={{ color: "var(--warn)", margin: "8px 0 0" }}>
            Kiểm Final thường yêu cầu đóng gói từ 80% trở lên.
          </p>
        )}
      </div>
      <div className="grp">
        <h3>Ngày & người kiểm</h3>
        <label className="f">
          <span>Ngày kiểm</span>
          <input type="date" value={f.inspectionDate} onChange={set("inspectionDate")} />
        </label>
        <div className="chk">
          {catalog.users.map((u) => {
            const on = f.inspectorIds.includes(u.id);
            return (
              <button
                key={u.id}
                className={on ? "on" : ""}
                onClick={() =>
                  // Người đang đăng nhập luôn nằm trong danh sách (để còn quyền sửa phiếu).
                  setF({
                    ...f,
                    inspectorIds: on
                      ? u.id === me.id
                        ? f.inspectorIds
                        : f.inspectorIds.filter((x) => x !== u.id)
                      : [...f.inspectorIds, u.id],
                  })
                }
              >
                {u.fullName}
              </button>
            );
          })}
        </div>
      </div>
    </Sheet>
  );
}

function InspMenu({ close }: { close: () => void }) {
  const { insp, deleteInsp, openSheet } = useQc();
  if (!insp) return null;
  return (
    <Sheet title="Phiếu kiểm" close={close}>
      <p className="muted">
        Mã phiếu: <b>{insp.code}</b>
      </p>
      <button
        className="btn ghost block"
        style={{ marginBottom: 10 }}
        onClick={() => {
          close();
          openSheet((c) => <OrderSheet close={c} />);
        }}
      >
        Sửa thông tin đơn hàng
      </button>
      <button
        className="btn danger block"
        onClick={async () => {
          if (!confirm("Xoá phiếu kiểm này cùng toàn bộ ảnh, cả trên máy và trên máy chủ?")) return;
          close();
          await deleteInsp();
        }}
      >
        Xoá phiếu này
      </button>
    </Sheet>
  );
}

// Nhóm có số đo theo tấm (kích thước carton / SP) — để nhập thông số chuẩn.
const SPEC_GROUPS = FINAL_GROUPS.filter((g) => g.measure?.kind === "slots");

export function ItemSheet({ id, close }: { id: string | null; close: () => void }) {
  const { insp, catalog, update, photos, removePhoto, setCapture, openItem, setView, toast } = useQc();
  const existing = id ? insp?.items.find((x) => x.id === id) : undefined;
  const [f, setF] = useState({
    itemNo: existing?.itemNo ?? "",
    description: existing?.description ?? "",
    lotQty: existing?.lotQty?.toString() ?? "",
    sampleCartons: existing?.sampleCartons?.toString() ?? "",
    supplierName: existing?.supplierName ?? "",
    noteVi: existing?.noteVi ?? "",
  });
  // Thông số chuẩn: { nhóm: ["52", "52", "40", "8.5"] } — giữ dạng chữ khi đang gõ.
  const [spec, setSpec] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(
      SPEC_GROUPS.map((g) => [g.k, g.shots!.map((_, i) => existing?.spec?.[g.k]?.[i]?.toString() ?? "")]),
    ),
  );
  if (!insp) return null;
  const set = (key: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [key]: e.target.value });
  const a = evalItem({ lotQty: numOrNull(f.lotQty), defects: existing?.defects ?? [] }, insp?.aql);

  async function save() {
    if (!f.itemNo.trim()) return toast("Nhập mã hàng");
    const specNums = Object.fromEntries(Object.entries(spec).map(([k, v]) => [k, v.map(numOrNull)]));
    const fields: Omit<ItemDraft, "id" | "defects" | "measures" | "checks"> = {
      itemNo: f.itemNo.trim().toUpperCase(),
      description: f.description.trim(),
      lotQty: numOrNull(f.lotQty),
      sampleCartons: numOrNull(f.sampleCartons),
      supplierName: f.supplierName.trim(),
      cartonSize: specNums.carton_dim?.slice(0, 3).every((x) => x != null) ? specNums.carton_dim.slice(0, 3).join("x") : "",
      noteVi: f.noteVi.trim(),
      spec: specNums,
    };
    const newId = uuid();
    await update((d) => {
      if (id) Object.assign(d.items.find((x) => x.id === id)!, fields);
      else d.items.push({ id: newId, defects: [], measures: {}, checks: {}, ...fields });
    });
    close();
    if (!id) {
      openItem(newId);
      setCapture({ itemId: newId });
    }
  }

  async function remove() {
    if (!id || !confirm("Xoá mã hàng này và toàn bộ ảnh của nó?")) return;
    await update((d) => void (d.items = d.items.filter((x) => x.id !== id)));
    for (const p of photos.filter((p) => p.itemId === id)) await removePhoto(p);
    close();
    setView("insp");
  }

  return (
    <Sheet
      title={id ? "Sửa mã hàng" : "Thêm mã hàng"}
      close={close}
      foot={
        <button className="btn" onClick={save}>
          {id ? "Lưu" : "Lưu & bắt đầu kiểm"}
        </button>
      }
    >
      <div className="grp">
        <h3>Mã hàng</h3>
        <label className="f">
          <span>Mã hàng (Item no)</span>
          <input value={f.itemNo} onChange={set("itemNo")} autoCapitalize="characters" />
        </label>
        <label className="f">
          <span>Mô tả</span>
          <input value={f.description} onChange={set("description")} placeholder="VD: Giỏ cói tròn D30" />
        </label>
        <label className="f" style={{ margin: 0 }}>
          <span>Nhà cung cấp (chọn hoặc gõ tên mới)</span>
          <input list="dlNcc" value={f.supplierName} onChange={set("supplierName")} autoComplete="off" />
          <datalist id="dlNcc">
            {catalog.suppliers
              .filter((s) => s.active)
              .map((s) => (
                <option key={s.id} value={s.name}>
                  {[s.code, s.address].filter(Boolean).join(" · ")}
                </option>
              ))}
          </datalist>
        </label>
      </div>
      <div className="grp">
        <h3>Số lượng & AQL</h3>
        <div className="row2">
          <label className="f">
            <span>Số lượng lô</span>
            <input type="number" inputMode="numeric" value={f.lotQty} onChange={set("lotQty")} />
          </label>
          <label className="f">
            <span>Số thùng mở kiểm</span>
            <input type="number" inputMode="numeric" value={f.sampleCartons} onChange={set("sampleCartons")} />
          </label>
        </div>
        <div className="muted">
          Cỡ mẫu <b>{a.sample}</b> sp · Cho phép Cr {a.allow.CR} / Ma {a.allow.MA} / Mi {a.allow.MI}
        </div>
      </div>
      {SPEC_GROUPS.map((g) => (
        <div className="grp" key={g.k}>
          <h3>Chuẩn · {g.vi}</h3>
          <div className="spec3">
            {g.shots!.map(([vi], i) => (
              <label key={vi}>
                <span>
                  {vi} ({g.measure?.kind === "slots" ? g.measure.units[i] : ""})
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  value={spec[g.k][i]}
                  onChange={(e) => setSpec({ ...spec, [g.k]: spec[g.k].map((x, j) => (j === i ? e.target.value : x)) })}
                />
              </label>
            ))}
          </div>
        </div>
      ))}
      <label className="f">
        <span>Ghi chú</span>
        <textarea value={f.noteVi} onChange={set("noteVi")} />
      </label>
      {id && (
        <button className="btn danger block" onClick={remove}>
          Xoá mã hàng
        </button>
      )}
    </Sheet>
  );
}
