"use client";

// Màn hình Danh mục: Thư viện lỗi, Khách hàng, NCC (3 tab dưới cùng ở trang chủ).
// Danh sách có ô tìm (không dấu), chạm 1 dòng để sửa, nút "+ Thêm" để thêm mới.
// Không có nút xoá trên từng dòng (dễ bấm nhầm): xoá / ngừng dùng nằm trong
// bảng sửa và chỉ quản lý làm được. QC thêm mục mới → nhãn "Mới" để quản lý rà.
import { useMemo, useState, type ReactNode } from "react";
import { useQc } from "./store";
import { RESULT_LABEL, Sheet, TopBar, badgeClass } from "./common";
import { AqlField } from "./AqlField";
import { SEV_LABEL, aqlText, type AqlStd } from "@/lib/qc/aql";
import { api, fmtDate, fold, matches } from "@/lib/qc/util";
import type { CatCustomer, CatDefect, CatSupplier, QcSeverity } from "@/lib/qc/types";
import type { InspRow } from "./HomeView";

export type CatKind = "defects" | "customers" | "suppliers";
const isManager = (role: string) => role === "MANAGER" || role === "ADMIN";
const SEVS: QcSeverity[] = ["CR", "MA", "MI"];
const SEV_VI: Record<QcSeverity, string> = { CR: "Nghiêm trọng", MA: "Nặng", MI: "Nhẹ" };

// Gợi ý mục gần giống (chống tạo trùng): chung phần lớn các từ, bỏ dấu.
function similar<T>(q: string, list: T[], text: (x: T) => string) {
  const words = fold(q).split(/[^a-z0-9]+/).filter((w) => w.length >= 2);
  if (!words.length) return [];
  return list
    .map((x) => {
      const t = fold(text(x));
      const tw = new Set(t.split(/[^a-z0-9]+/));
      const hit = words.filter((w) => tw.has(w)).length;
      return { x, score: t === fold(q).trim() ? 99 : hit / words.length };
    })
    .filter((r) => r.score >= 0.5)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((r) => r.x);
}

/* ---------------- danh sách ---------------- */

export function CatalogTab({ kind, rows }: { kind: CatKind; rows: InspRow[] }) {
  const { catalog, openSheet } = useQc();
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<string | null>(null);
  const [onlyNew, setOnlyNew] = useState(false);
  const [showOff, setShowOff] = useState(false);

  const title = kind === "defects" ? "Thư viện lỗi" : kind === "customers" ? "Khách hàng" : "Nhà cung cấp";
  type Any = CatDefect | CatCustomer | CatSupplier;
  const list: Any[] = catalog[kind];
  const text = (x: Any) =>
    kind === "defects"
      ? `${(x as CatDefect).code} ${(x as CatDefect).nameVi} ${(x as CatDefect).nameEn} ${(x as CatDefect).groupName ?? ""}`
      : kind === "customers"
        ? `${(x as CatCustomer).code} ${(x as CatCustomer).name} ${(x as CatCustomer).sales ?? ""}`
        : `${(x as CatSupplier).code} ${(x as CatSupplier).name} ${(x as CatSupplier).address ?? ""}`;
  const groups = useMemo(
    () => (kind === "defects" ? [...new Set(catalog.defects.map((d) => d.groupName).filter(Boolean) as string[])] : []),
    [kind, catalog.defects],
  );
  const s = fold(q.trim());
  const match = (x: Any) =>
    (!s || matches(text(x), s)) &&
    (!group || (x as CatDefect).groupName === group) &&
    (!onlyNew || x.isNew);
  const on = list.filter((x) => x.active && match(x));
  const off = list.filter((x) => !x.active && match(x));
  const nNew = list.filter((x) => x.isNew).length;

  const add = () => openSheet((close) => <EditSheet kind={kind} close={close} prefill={q} />);
  const openRow = (x: Any) =>
    kind === "customers"
      ? openSheet((close) => <CustomerPage c={x as CatCustomer} rows={rows} close={close} />)
      : openSheet((close) => <EditSheet kind={kind} item={x} close={close} />);

  return (
    <>
      <TopBar
        title={`${title} · ${list.filter((x) => x.active).length}`}
        right={
          <button className="addb" onClick={add}>
            + Thêm
          </button>
        }
      />
      <div className="page">
        <input
          className="search"
          placeholder={kind === "defects" ? "Tìm lỗi: hở đan, L09…" : kind === "customers" ? "Tìm mã khách, sales…" : "Tìm NCC, mã, tỉnh…"}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoComplete="off"
        />
        {(groups.length > 0 || nNew > 0) && (
          <div className="fchips">
            {groups.length > 0 && (
              <button className={!group ? "on" : ""} onClick={() => setGroup(null)}>
                Tất cả
              </button>
            )}
            {groups.map((g) => (
              <button key={g} className={group === g ? "on" : ""} onClick={() => setGroup(group === g ? null : g)}>
                {g}
              </button>
            ))}
            {nNew > 0 && (
              <button className={`new ${onlyNew ? "on" : ""}`} onClick={() => setOnlyNew(!onlyNew)}>
                Mới · {nNew}
              </button>
            )}
          </div>
        )}
        <div className="clist">
          {on.map((x) => (
            <CatRow key={x.id} kind={kind} x={x} onClick={() => openRow(x)} />
          ))}
          {!on.length && (
            <div className="empty" style={{ padding: "24px 10px" }}>
              Không tìm thấy.{" "}
              <button className="linkbtn" onClick={add}>
                + Thêm {q.trim() ? `"${q.trim()}"` : "mới"}
              </button>
            </div>
          )}
        </div>
        {off.length > 0 && (
          <>
            <button className="linkbtn" style={{ margin: "12px 2px 6px" }} onClick={() => setShowOff(!showOff)}>
              {showOff ? "Ẩn" : "Xem"} mục đã ngừng dùng ({off.length})
            </button>
            {showOff && (
              <div className="clist off">
                {off.map((x) => (
                  <CatRow key={x.id} kind={kind} x={x} onClick={() => openRow(x)} />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}

function CatRow({ kind, x, onClick }: { kind: CatKind; x: CatDefect | CatCustomer | CatSupplier; onClick: () => void }) {
  const isNew = x.isNew && <span className="newp">Mới</span>;
  if (kind === "defects") {
    const d = x as CatDefect;
    return (
      <button className="crow" onClick={onClick}>
        <span className="cd">{d.code}</span>
        <span className="grow">
          {d.nameVi} {isNew}
          <small>{d.nameEn || <i className="warnt">Chưa có tên tiếng Anh</i>}</small>
        </span>
        <span className={`cls ${SEV_LABEL[d.severity]}`}>{SEV_LABEL[d.severity]}</span>
      </button>
    );
  }
  if (kind === "customers") {
    const c = x as CatCustomer;
    return (
      <button className="crow" onClick={onClick}>
        <span className="grow">
          <b>{c.code}</b> {c.name && c.name !== c.code && <span className="muted">{c.name}</span>} {isNew}
          <small>
            {[c.sales || "Chưa có sales", c.aql ? `AQL riêng ${aqlText(c.aql)}` : ""].filter(Boolean).join(" · ")}
          </small>
        </span>
        <span className="chev">›</span>
      </button>
    );
  }
  const s = x as CatSupplier;
  return (
    <button className="crow" onClick={onClick}>
      <span className="cd">{s.code ?? "—"}</span>
      <span className="grow">
        {s.name} {isNew}
        <small>{s.address || "Chưa có địa chỉ"}</small>
      </span>
    </button>
  );
}

/* ---------------- trang 1 khách: thông tin + phiếu của khách ---------------- */

function CustomerPage({ c, rows, close }: { c: CatCustomer; rows: InspRow[]; close: () => void }) {
  const { catalog, openSheet, openInsp } = useQc();
  const cur = catalog.customers.find((x) => x.id === c.id) ?? c;
  const mine = rows.filter((r) => r.customerCode === cur.code);
  const done = mine.filter((r) => r.status === "DONE");
  const nPass = done.filter((r) => r.result === "PASS").length;
  const nFail = done.filter((r) => r.result === "FAIL").length;
  return (
    <Sheet
      title={`Khách ${cur.code}`}
      close={close}
      foot={
        <button className="btn ghost" onClick={() => openSheet((cl) => <EditSheet kind="customers" item={cur} close={cl} />)}>
          Sửa thông tin
        </button>
      }
    >
      <div className="grp">
        <div className="info2">
          <div>
            <div className="k">Tên khách</div>
            <div className="v">{cur.name || "—"}</div>
          </div>
          <div>
            <div className="k">Sales</div>
            <div className="v">{cur.sales || "—"}</div>
          </div>
          <div style={{ gridColumn: "1 / -1" }}>
            <div className="k">Tiêu chuẩn AQL</div>
            <div className="v">{cur.aql ? aqlText(cur.aql) : "Theo chuẩn công ty"}</div>
          </div>
        </div>
        {!cur.active && <p className="warnt" style={{ margin: "10px 0 0" }}>Đang ngừng dùng</p>}
      </div>
      <div className="stats3" style={{ marginBottom: 14 }}>
        <div>
          <b>{mine.length}</b>
          <span>phiếu</span>
        </div>
        <div>
          <b style={{ color: "var(--good)" }}>{nPass}</b>
          <span>PASS</span>
        </div>
        <div>
          <b style={{ color: nFail ? "var(--bad)" : undefined }}>{nFail}</b>
          <span>FAIL</span>
        </div>
      </div>
      {mine.map((r) => (
        <button
          key={r.id}
          className="li"
          onClick={async () => {
            close();
            await openInsp(r.id);
          }}
        >
          <span className="grow">
            <span className="t">{r.orderNo || "Chưa có số đơn"}</span>
            <br />
            <span className="muted">
              {r.code} · {fmtDate(r.inspectionDate)} · {r.items} mã hàng
            </span>
          </span>
          {r.status === "DONE" ? (
            <span className={`badge ${badgeClass(r.result)}`}>{r.result ? RESULT_LABEL[r.result] : "—"}</span>
          ) : (
            <span className="badge draft">Nháp</span>
          )}
        </button>
      ))}
      {!mine.length && <p className="muted">Chưa có phiếu kiểm nào của khách này (trên máy này / máy chủ).</p>}
    </Sheet>
  );
}

/* ---------------- bảng thêm / sửa ---------------- */

type Form = Record<string, string>;

export function EditSheet({
  kind,
  item,
  close,
  prefill,
  onSaved,
}: {
  kind: CatKind;
  item?: CatDefect | CatCustomer | CatSupplier;
  close: () => void;
  prefill?: string;
  onSaved?: (x: CatDefect | CatCustomer | CatSupplier) => void;
}) {
  const { me, catalog, reloadCatalog, toast } = useQc();
  const manager = isManager(me.role);
  const p = (prefill ?? "").trim();
  const [f, setF] = useState<Form>((): Form => {
    if (kind === "defects") {
      const d = item as CatDefect | undefined;
      return { nameVi: d?.nameVi ?? p, nameEn: d?.nameEn ?? "", severity: d?.severity ?? "", groupName: d?.groupName ?? "" };
    }
    if (kind === "customers") {
      const c = item as CatCustomer | undefined;
      return { code: c?.code ?? p.toUpperCase(), name: c?.name ?? "", sales: c?.sales ?? "" };
    }
    const s = item as CatSupplier | undefined;
    return { name: s?.name ?? p, address: s?.address ?? "" };
  });
  const [aql, setAql] = useState<AqlStd | null>((item as CatCustomer | undefined)?.aql ?? null);
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const noun = kind === "defects" ? "lỗi" : kind === "customers" ? "khách" : "NCC";
  const others = (catalog[kind] as (CatDefect | CatCustomer | CatSupplier)[]).filter((x) => x.id !== item?.id);
  const dupes =
    kind === "defects"
      ? similar(f.nameVi, others as CatDefect[], (x) => x.nameVi)
      : kind === "suppliers"
        ? similar(f.name, others as CatSupplier[], (x) => x.name)
        : (others as CatCustomer[]).filter((x) => x.code === f.code.trim().toUpperCase());
  const groups = [...new Set(catalog.defects.map((d) => d.groupName).filter(Boolean) as string[])];
  const sales = [...new Set(catalog.customers.map((c) => c.sales).filter(Boolean) as string[])].sort();

  async function save(patch: Record<string, unknown> = {}) {
    setBusy(true);
    try {
      const json = { ...f, ...(kind === "customers" ? { aql } : {}), ...patch };
      const r = await api<{ item: CatDefect | CatCustomer | CatSupplier }>(
        item ? `/api/catalog/${kind}/${item.id}` : `/api/catalog/${kind}`,
        { method: item ? "PATCH" : "POST", json },
      );
      await reloadCatalog();
      toast(item ? "Đã lưu" : `Đã thêm ${noun} ${"code" in r.item && r.item.code ? r.item.code : ""}`);
      close();
      onSaved?.(r.item);
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 4000);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!item || !confirm(`Xoá hẳn ${noun} này khỏi danh mục? (Chỉ xoá được khi chưa phiếu nào dùng.)`)) return;
    setBusy(true);
    try {
      await api(`/api/catalog/${kind}/${item.id}`, { method: "DELETE" });
      await reloadCatalog();
      toast("Đã xoá");
      close();
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 4000);
    } finally {
      setBusy(false);
    }
  }

  const title = item
    ? `Sửa ${noun} ${"code" in item && item.code ? item.code : ""}`
    : kind === "defects"
      ? "Thêm lỗi mới"
      : kind === "customers"
        ? "Thêm khách hàng"
        : "Thêm nhà cung cấp";

  let body: ReactNode;
  if (kind === "defects")
    body = (
      <>
        <label className="f">
          <span>Tên lỗi (tiếng Việt)</span>
          <input value={f.nameVi} onChange={set("nameVi")} placeholder="Đan lỏng, hở đường đan" autoComplete="off" />
        </label>
        <label className="f">
          <span>Tên tiếng Anh — in lên PDF (không bắt buộc, quản lý điền sau cũng được)</span>
          <input value={f.nameEn} onChange={set("nameEn")} placeholder="Loose weaving / gaps" autoComplete="off" />
        </label>
        <div className="f">
          <span className="lbl">Mức lỗi</span>
          <div className="sevseg">
            {SEVS.map((s) => (
              <button key={s} type="button" className={`${SEV_LABEL[s]} ${f.severity === s ? "on" : ""}`} onClick={() => setF({ ...f, severity: s })}>
                <b>{SEV_LABEL[s]}</b>
                <small>{SEV_VI[s]}</small>
              </button>
            ))}
          </div>
        </div>
        <label className="f">
          <span>Nhóm</span>
          <select value={f.groupName} onChange={set("groupName")}>
            <option value="">— Chọn nhóm —</option>
            {groups.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </label>
      </>
    );
  else if (kind === "customers")
    body = (
      <>
        <div className="row2">
          <label className="f">
            <span>Mã khách</span>
            <input
              value={f.code}
              onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })}
              autoCapitalize="characters"
              autoComplete="off"
              disabled={!!item}
              placeholder="TRP"
            />
          </label>
          <label className="f">
            <span>Sales</span>
            <input list="dlSales" value={f.sales} onChange={set("sales")} autoComplete="off" placeholder="Ms. Rosa" />
            <datalist id="dlSales">
              {sales.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </label>
        </div>
        <label className="f">
          <span>Tên khách đầy đủ (in lên PDF)</span>
          <input value={f.name} onChange={set("name")} autoComplete="off" placeholder="Tên công ty" />
        </label>
        <div className="f">
          <span className="lbl">Tiêu chuẩn AQL của khách</span>
          <AqlField value={aql} onChange={setAql} allowDefault hint="Riêng cho khách này" />
          <span className="muted" style={{ display: "block", marginTop: 6 }}>
            Tạo phiếu, chọn khách này là AQL tự điền theo đây. Đổi ở đây không làm đổi kết quả phiếu cũ.
          </span>
        </div>
      </>
    );
  else
    body = (
      <>
        <label className="f">
          <span>Tên NCC</span>
          <input value={f.name} onChange={set("name")} autoComplete="off" placeholder="Anh Công" />
        </label>
        <label className="f">
          <span>Tỉnh / địa chỉ</span>
          <input value={f.address} onChange={set("address")} autoComplete="off" placeholder="Ninh Bình" />
        </label>
        {!item && <p className="muted">Mã NCC (NCC23…) app tự cấp.</p>}
      </>
    );

  return (
    <Sheet
      title={title}
      close={close}
      foot={
        <button className="btn" disabled={busy} onClick={() => save()}>
          {busy ? "Đang lưu…" : item ? "Lưu" : "Thêm"}
        </button>
      }
    >
      {item?.isNew && (
        <p className="newbox">
          <span className="newp">Mới</span> Do QC thêm, quản lý chưa rà.{manager ? " Bấm Lưu là coi như đã rà." : ""}
        </p>
      )}
      {body}
      {!item && dupes.length > 0 && (
        <div className="dupe">
          <b>{kind === "customers" ? "Mã này đã có:" : "Có thể trùng với:"}</b>
          {dupes.map((x) => (
            <button
              key={x.id}
              type="button"
              onClick={() => {
                if (!onSaved) return;
                close();
                onSaved(x);
              }}
            >
              {"nameVi" in x ? `${x.code} · ${x.nameVi}` : "address" in x ? `${x.code ?? ""} ${x.name}` : `${x.code} · ${x.name}`}
              {onSaved ? <span>Dùng mục này ›</span> : null}
            </button>
          ))}
        </div>
      )}
      {item && manager && (
        <div className="grp" style={{ marginTop: 16 }}>
          <h3>Quản lý</h3>
          <button className="btn ghost block" disabled={busy} style={{ marginBottom: 10 }} onClick={() => save({ active: !item.active })}>
            {item.active ? "Ngừng dùng (ẩn khỏi danh sách chọn)" : "Dùng lại"}
          </button>
          <button className="btn danger block" disabled={busy} onClick={remove}>
            Xoá hẳn
          </button>
        </div>
      )}
      {item && !manager && !item.active && <p className="warnt">Mục này đang ngừng dùng.</p>}
    </Sheet>
  );
}
