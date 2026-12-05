"use client";

import { useState } from "react";
import { useQc } from "./store";
import { RESULT_LABEL, Sheet, SyncError, TopBar, missingGroups, numOrNull, badgeClass } from "./common";
import { evalItem } from "@/lib/qc/aql";
import { uuid } from "@/lib/qc/util";
import type { ItemDraft } from "@/lib/qc/types";

export function InspView() {
  const { insp, photos, catalog, update, setView, openSheet, setCapture, me } = useQc();
  if (!insp) return null;
  const i = insp;
  const k = i.id; // khoá để ô nhập nạp lại khi đổi phiếu

  return (
    <>
      <TopBar
        title="Phiếu Final"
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
        <div className="card">
          <h3>Thông tin chung</h3>
          <label className="f">
            <span>Khách hàng (chọn hoặc gõ mã mới)</span>
            <input
              key={k + "c"}
              list="dlCust"
              defaultValue={i.customerCode}
              autoCapitalize="characters"
              autoComplete="off"
              onBlur={(e) => {
                const v = e.target.value.trim().toUpperCase();
                e.target.value = v;
                if (v === i.customerCode) return;
                const c = catalog.customers.find((x) => x.code === v);
                update((d) => {
                  d.customerCode = v;
                  if (c?.sales) d.sales = c.sales;
                });
              }}
            />
            <datalist id="dlCust">
              {catalog.customers.map((c) => (
                <option key={c.id} value={c.code ?? c.name}>
                  {c.name !== c.code ? c.name : ""}
                </option>
              ))}
            </datalist>
          </label>
          <div className="row2">
            <TextField label="Số đơn" k={k} value={i.orderNo} caps onSave={(v) => update((d) => void (d.orderNo = v))} />
            <TextField label="PI No" k={k} value={i.piNo} caps onSave={(v) => update((d) => void (d.piNo = v))} />
          </div>
          <div className="row2">
            <label className="f">
              <span>Ngày kiểm</span>
              <input
                key={k + "d"}
                type="date"
                defaultValue={i.inspectionDate}
                onChange={(e) => e.target.value && update((d) => void (d.inspectionDate = e.target.value))}
              />
            </label>
            <TextField label="Sales" k={k + i.sales} value={i.sales} onSave={(v) => update((d) => void (d.sales = v))} />
          </div>
          <div className="row2">
            <TextField
              label="Tổng SL đơn"
              k={k}
              value={i.totalQty?.toString() ?? ""}
              numeric
              onSave={(v) => update((d) => void (d.totalQty = numOrNull(v)))}
            />
            <TextField
              label="% đã đóng gói"
              k={k}
              value={i.packedPct?.toString() ?? ""}
              numeric
              placeholder="VD: 80"
              onSave={(v) => update((d) => void (d.packedPct = numOrNull(v)))}
            />
          </div>
          <div className="f" style={{ margin: 0 }}>
            <span className="muted" style={{ display: "block", margin: "0 0 6px" }}>
              Người kiểm
            </span>
            <div className="chk">
              {catalog.users.map((u) => {
                const on = i.inspectorIds.includes(u.id);
                return (
                  <button
                    key={u.id}
                    className={on ? "on" : ""}
                    onClick={() =>
                      update((d) => {
                        // Người đang đăng nhập luôn nằm trong danh sách (để còn quyền sửa phiếu).
                        if (on && u.id !== me.id) d.inspectorIds = d.inspectorIds.filter((x) => x !== u.id);
                        else if (!on) d.inspectorIds.push(u.id);
                      })
                    }
                  >
                    {u.fullName}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <h3 style={{ margin: "18px 2px 10px", fontSize: 15 }}>Mã hàng ({i.items.length})</h3>
        {i.items.map((it, n) => {
          const a = evalItem(it);
          const ph = photos.filter((p) => p.itemId === it.id).length;
          const miss = missingGroups(it, photos);
          return (
            <div className="item" key={it.id}>
              <div className="h">
                <div className="grow">
                  <b>
                    {n + 1}. {it.itemNo || "—"}
                  </b>
                  <br />
                  <span className="muted">{it.supplierName || "Chưa chọn NCC"}</span>
                </div>
                {a.result && <span className={`badge ${badgeClass(a.result)}`}>{RESULT_LABEL[a.result]}</span>}
              </div>
              <div className="stats">
                <span>SL {it.lotQty ?? 0}</span>
                <span>Mẫu {a.sample}</span>
                <span>{ph} ảnh</span>
                <span>{it.defects.length} lỗi</span>
                {miss.length > 0 && <span style={{ color: "var(--warn)" }}>Thiếu: {miss.join(", ")}</span>}
              </div>
              <div className="acts">
                <button onClick={() => openSheet((close) => <ItemSheet id={it.id} close={close} />)}>Sửa thông tin</button>
                <button onClick={() => setCapture(it.id)}>Chụp ảnh</button>
              </div>
            </div>
          );
        })}
        <button className="btn sec block" onClick={() => openSheet((close) => <ItemSheet id={null} close={close} />)}>
          + Thêm mã hàng
        </button>
      </div>
      <div className="dock">
        <button className="btn block" disabled={!i.items.length} onClick={() => setView("finish")}>
          Hoàn tất & báo cáo
        </button>
      </div>
    </>
  );
}

function TextField({
  label,
  k,
  value,
  onSave,
  caps,
  numeric,
  placeholder,
}: {
  label: string;
  k: string;
  value: string;
  onSave: (v: string) => void;
  caps?: boolean;
  numeric?: boolean;
  placeholder?: string;
}) {
  return (
    <label className="f">
      <span>{label}</span>
      <input
        key={k}
        defaultValue={value}
        placeholder={placeholder}
        type={numeric ? "number" : "text"}
        inputMode={numeric ? "decimal" : undefined}
        autoCapitalize={caps ? "characters" : undefined}
        onBlur={(e) => {
          const v = e.target.value.trim();
          if (v !== value) onSave(v);
        }}
      />
    </label>
  );
}

function InspMenu({ close }: { close: () => void }) {
  const { insp, deleteInsp } = useQc();
  if (!insp) return null;
  return (
    <Sheet title="Phiếu kiểm" close={close}>
      <p className="muted">
        Mã phiếu: <b>{insp.code}</b>
      </p>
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

export function ItemSheet({ id, close }: { id: string | null; close: () => void }) {
  const { insp, catalog, update, photos, removePhoto, setCapture, toast } = useQc();
  const existing = id ? insp?.items.find((x) => x.id === id) : undefined;
  const [f, setF] = useState({
    itemNo: existing?.itemNo ?? "",
    description: existing?.description ?? "",
    lotQty: existing?.lotQty?.toString() ?? "",
    sampleCartons: existing?.sampleCartons?.toString() ?? "",
    supplierName: existing?.supplierName ?? "",
    cartonSize: existing?.cartonSize ?? "",
    noteVi: existing?.noteVi ?? "",
  });
  if (!insp) return null;
  const set = (key: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [key]: e.target.value });
  const a = evalItem({ lotQty: numOrNull(f.lotQty), defects: existing?.defects ?? [] });

  async function save() {
    if (!f.itemNo.trim()) return toast("Nhập mã hàng");
    const fields: Omit<ItemDraft, "id" | "defects"> = {
      itemNo: f.itemNo.trim().toUpperCase(),
      description: f.description.trim(),
      lotQty: numOrNull(f.lotQty),
      sampleCartons: numOrNull(f.sampleCartons),
      supplierName: f.supplierName.trim(),
      cartonSize: f.cartonSize.trim(),
      noteVi: f.noteVi.trim(),
    };
    const newId = uuid();
    await update((d) => {
      if (id) Object.assign(d.items.find((x) => x.id === id)!, fields);
      else d.items.push({ id: newId, defects: [], ...fields });
    });
    close();
    if (!id) setCapture(newId);
  }

  async function remove() {
    if (!id || !confirm("Xoá mã hàng này và toàn bộ ảnh của nó?")) return;
    await update((d) => void (d.items = d.items.filter((x) => x.id !== id)));
    for (const p of photos.filter((p) => p.itemId === id)) await removePhoto(p);
    close();
  }

  return (
    <Sheet
      title={id ? "Sửa mã hàng" : "Thêm mã hàng"}
      close={close}
      foot={
        <button className="btn" onClick={save}>
          {id ? "Lưu" : "Lưu & chụp ảnh"}
        </button>
      }
    >
      <label className="f">
        <span>Mã hàng (Item no)</span>
        <input value={f.itemNo} onChange={set("itemNo")} autoCapitalize="characters" />
      </label>
      <label className="f">
        <span>Mô tả</span>
        <input value={f.description} onChange={set("description")} placeholder="VD: Giỏ cói tròn D30" />
      </label>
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
        Cỡ mẫu AQL: <b>{a.sample}</b> sp · Cho phép Cr {a.allow.CR} / Ma {a.allow.MA} / Mi {a.allow.MI}
      </div>
      <label className="f" style={{ marginTop: 12 }}>
        <span>Nhà cung cấp (chọn hoặc gõ tên mới)</span>
        <input list="dlNcc" value={f.supplierName} onChange={set("supplierName")} autoComplete="off" />
        <datalist id="dlNcc">
          {catalog.suppliers.map((s) => (
            <option key={s.id} value={s.name} />
          ))}
        </datalist>
      </label>
      <label className="f">
        <span>Kích thước carton (D×R×C cm)</span>
        <input value={f.cartonSize} onChange={set("cartonSize")} placeholder="VD: 52x52x40" />
      </label>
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
