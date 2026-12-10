"use client";

import { useEffect, useState } from "react";
import { CatalogTab, type CatKind } from "./Catalog";
import { useRouter } from "next/navigation";
import { useQc } from "./store";
import { RESULT_LABEL, Sheet, SyncError, TopBar, badgeClass } from "./common";
import { Local, type LocalInspection } from "@/lib/qc/local-db";
import { finalResult } from "@/lib/qc/checklist";
import { fmtDate, fold, matches } from "@/lib/qc/util";
import { serverList, type ServerSummary } from "@/lib/qc/pull";
import type { QcResult } from "@/lib/qc/types";
import { createClient } from "@/lib/supabase/client";

export type InspRow = {
  id: string;
  code: string;
  customerCode: string;
  orderNo: string;
  inspectionDate: string;
  inspectorIds: string[];
  items: number;
  status: "DRAFT" | "DONE";
  result: QcResult | null;
  remote: boolean; // chỉ có trên máy chủ, chưa tải về máy này
  dirty: boolean; // có thay đổi chưa gửi
  pdf: boolean; // đã có báo cáo PDF lưu trên máy chủ
  sort: number;
};

type Tab = "insp" | CatKind;
const TAB_KEY = "anaqc.tab";
const CUST_KEY = "anaqc.homeCustomer";

// Trang chủ = tab Phiếu kiểm. Thanh dưới cùng: Phiếu kiểm · Lỗi · Khách hàng · NCC.
export function HomeView() {
  const { me } = useQc();
  const [tab, setTabState] = useState<Tab>("insp");
  // Nhớ tab đang mở (khi quay lại từ phiếu kiểm).
  useEffect(() => {
    const t = sessionStorage.getItem(TAB_KEY) as Tab | null;
    if (t) setTabState(t);
  }, []);
  const setTab = (t: Tab) => {
    setTabState(t);
    sessionStorage.setItem(TAB_KEY, t);
    window.scrollTo(0, 0);
  };
  const rows = useInspRows(me.id);
  return (
    <>
      {tab === "insp" ? <InspList data={rows} /> : <CatalogTab key={tab} kind={tab} rows={rows.rows} />}
      <nav className="tabbar">
        {(
          [
            ["insp", "Phiếu kiểm", "M9 5h6M9 3h6a1 1 0 0 1 1 1v1H8V4a1 1 0 0 1 1-1ZM6 5h2m8 0h2a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm3 9 2 2 4-4"],
            ["defects", "Lỗi", "M12 4 3 20h18L12 4Zm0 6v4m0 3v.01"],
            ["customers", "Khách hàng", "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0"],
            ["suppliers", "NCC", "M3 21V10l6 3V10l6 3V6l6 3v12H3Zm4-4h2m4 0h2"],
          ] as [Tab, string, string][]
        ).map(([k, label, d]) => (
          <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={d} />
            </svg>
            {label}
          </button>
        ))}
      </nav>
    </>
  );
}

// Danh sách phiếu: phiếu trên máy + phiếu trên máy chủ chưa tải về.
function useInspRows(meId: string) {
  const { catalog } = useQc();
  const [local, setLocal] = useState<LocalInspection[] | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(new Set()); // phiếu đã xoá trên máy, chờ xoá trên máy chủ
  const [server, setServer] = useState<ServerSummary[] | null>(null);
  const [serverErr, setServerErr] = useState("");

  useEffect(() => {
    Local.inspections(meId).then(setLocal);
    Local.allInspections().then((all) => setHidden(new Set(all.filter((x) => x.deleted).map((x) => x.id))));
    serverList()
      .then(setServer)
      .catch((e) => setServerErr(e instanceof Error ? e.message : String(e)));
  }, [meId]);

  const userName = (id: string) => catalog.users.find((u) => u.id === id)?.fullName ?? "";
  const localIds = new Set((local ?? []).map((i) => i.id));
  const rows: InspRow[] = [
    ...(local ?? []).map((i) => ({
      id: i.id,
      code: i.code,
      customerCode: i.customerCode,
      orderNo: i.orderNo,
      inspectionDate: i.inspectionDate,
      inspectorIds: i.inspectorIds,
      items: i.items.length,
      status: i.status,
      result: finalResult(i),
      remote: false,
      dirty: i.dirty,
      pdf: !!(i.reports?.en || i.reports?.vi),
      sort: i.updatedAt,
    })),
    ...(server ?? [])
      .filter((s) => !localIds.has(s.id) && !hidden.has(s.id))
      .map((s) => ({ ...s, remote: true, dirty: false, pdf: false, sort: Date.parse(s.updatedAt) })),
  ].sort((a, b) => b.sort - a.sort);
  return { rows, loaded: local !== null, server, serverErr, userName, catalog };
}

function InspList({ data }: { data: ReturnType<typeof useInspRows> }) {
  const { me, newInsp, openInsp, openSheet } = useQc();
  const { rows: all, loaded, server, serverErr, userName } = data;
  const [opening, setOpening] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [cust, setCustState] = useState<string | null>(null);
  useEffect(() => setCustState(sessionStorage.getItem(CUST_KEY)), []);
  const setCust = (c: string | null) => {
    setCustState(c);
    if (c) sessionStorage.setItem(CUST_KEY, c);
    else sessionStorage.removeItem(CUST_KEY);
  };
  const s = fold(q.trim());
  const rows = all.filter(
    (r) => (!cust || r.customerCode === cust) && (!s || matches(`${r.customerCode} ${r.orderNo} ${r.code}`, s)),
  );

  async function open(r: InspRow) {
    if (opening) return;
    setOpening(r.id);
    await openInsp(r.id);
    setOpening(null);
  }

  return (
    <>
      <TopBar
        title="Kiểm hàng QC"
        right={
          <button className="ib" aria-label="Cài đặt" onClick={() => openSheet((close) => <SettingsSheet close={close} />)}>
            ⚙
          </button>
        }
      />
      <div className="page">
        <p className="muted" style={{ margin: "0 0 12px" }}>
          Xin chào <b>{me.fullName}</b>
        </p>
        <SyncError />
        {serverErr && <p className="syncerr">Chưa tải được danh sách phiếu trên máy chủ: {serverErr}</p>}
        {all.length > 0 && (
          <div className="filt">
            <input className="search" placeholder="Tìm khách, số đơn, mã phiếu…" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
            <button
              className={`fbtn ${cust ? "on" : ""}`}
              onClick={() =>
                cust ? setCust(null) : openSheet((close) => <CustomerFilter rows={all} pick={(c) => (setCust(c), close())} close={close} />)
              }
            >
              {cust ? `${cust} ✕` : "Khách ▾"}
            </button>
          </div>
        )}
        {(cust || s) && (
          <p className="muted" style={{ margin: "0 2px 10px" }}>
            {rows.length} phiếu{cust ? ` của khách ${cust}` : ""}{s ? ` khớp "${q.trim()}"` : ""}
          </p>
        )}
        {!loaded ? null : rows.length ? (
          rows.map((r) => (
            <button key={r.id} className="li" onClick={() => open(r)} style={r.remote ? { borderStyle: "dashed" } : undefined}>
              <span className="grow">
                <span className="t">
                  {r.customerCode || "—"} · {r.orderNo || "Chưa có số đơn"}
                </span>
                <br />
                <span className="muted">
                  {r.pdf && <span className="pdft">PDF</span>}
                  {r.code} · {fmtDate(r.inspectionDate)} · {r.items} mã hàng ·{" "}
                  {r.inspectorIds.map(userName).filter(Boolean).join(", ")}
                </span>
                {(r.remote || r.dirty) && (
                  <>
                    <br />
                    <span className="muted" style={{ color: r.dirty ? "var(--warn)" : "var(--pri)" }}>
                      {opening === r.id ? "Đang tải về…" : r.remote ? "☁ Trên máy chủ — chạm để tải về" : "● Chưa gửi hết lên máy chủ"}
                    </span>
                  </>
                )}
              </span>
              {r.status === "DONE" ? (
                <span className={`badge ${badgeClass(r.result)}`}>{r.result ? RESULT_LABEL[r.result] : "—"}</span>
              ) : (
                <span className="badge draft">Nháp</span>
              )}
            </button>
          ))
        ) : all.length ? (
          <div className="empty">Không có phiếu nào khớp.</div>
        ) : server === null && !serverErr ? (
          <div className="empty">Đang tải danh sách phiếu…</div>
        ) : (
          <div className="empty">
            Chưa có phiếu kiểm nào.
            <br />
            Bấm nút bên dưới để bắt đầu.
          </div>
        )}
      </div>
      <div className="dock">
        <button className="btn block" onClick={newInsp}>
          + Phiếu kiểm Final
        </button>
      </div>
    </>
  );
}

// Chọn khách để lọc: khách kiểm gần đây lên đầu, rồi tới các khách khác.
function CustomerFilter({ rows, pick, close }: { rows: InspRow[]; pick: (code: string) => void; close: () => void }) {
  const { catalog } = useQc();
  const [q, setQ] = useState("");
  const count = new Map<string, number>();
  const order: string[] = [];
  for (const r of rows)
    if (r.customerCode) {
      if (!count.has(r.customerCode)) order.push(r.customerCode);
      count.set(r.customerCode, (count.get(r.customerCode) ?? 0) + 1);
    }
  const codes = [...order, ...catalog.customers.filter((c) => c.active && c.code && !count.has(c.code)).map((c) => c.code!)];
  const s = fold(q.trim());
  const shown = codes.filter((c) => !s || matches(`${c} ${catalog.customers.find((x) => x.code === c)?.name ?? ""}`, s));
  return (
    <Sheet title="Lọc theo khách hàng" close={close}>
      <input className="search" placeholder="Tìm mã khách…" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
      <div className="clist">
        {shown.map((c) => {
          const cat = catalog.customers.find((x) => x.code === c);
          return (
            <button key={c} className="crow" onClick={() => pick(c)}>
              <span className="grow">
                <b>{c}</b> {cat?.name && cat.name !== c && <span className="muted">{cat.name}</span>}
                <small>{cat?.sales || ""}</small>
              </span>
              <span className="muted">{count.get(c) ? `${count.get(c)} phiếu` : "chưa có phiếu"}</span>
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}

function SettingsSheet({ close }: { close: () => void }) {
  const { me, catalog, reloadCatalog, toast } = useQc();
  const router = useRouter();
  const [quota, setQuota] = useState("Đang tính...");

  useEffect(() => {
    navigator.storage
      ?.estimate?.()
      .then((e) => setQuota(`Đang dùng ${((e.usage ?? 0) / 1048576).toFixed(0)} MB / ${((e.quota ?? 0) / 1048576).toFixed(0)} MB`));
  }, []);

  async function cleanPhotos() {
    const done = new Set((await Local.allInspections()).filter((x) => x.status === "DONE" && !x.dirty).map((x) => x.id));
    let n = 0;
    for (const p of await Local.allPhotos()) {
      if (p.synced && !p.metaDirty && done.has(p.inspectionId) && p.blob) {
        await Local.putPhoto({ ...p, blob: null });
        n++;
      }
    }
    toast(`Đã giải phóng ${n} ảnh (vẫn còn trên máy chủ)`);
  }

  async function logout() {
    await createClient().auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <Sheet title="Cài đặt" close={close}>
      <div className="card">
        <h3>Tài khoản</h3>
        <p style={{ margin: "0 0 10px" }}>
          {me.fullName} · <span className="muted">{me.email}</span>
        </p>
        <button className="btn ghost" onClick={logout}>
          Đăng xuất
        </button>
      </div>
      <div className="card">
        <h3>Danh mục</h3>
        <p className="muted">
          {catalog.customers.length} khách hàng, {catalog.suppliers.length} NCC, {catalog.defects.length} lỗi.
        </p>
        <button
          className="btn sec"
          onClick={() =>
            reloadCatalog()
              .then(() => toast("Đã tải lại danh mục"))
              .catch((e) => toast(e.message))
          }
        >
          Tải lại danh mục
        </button>
      </div>
      <div className="card">
        <h3>Dung lượng trên máy</h3>
        <p className="muted">{quota}</p>
        <button className="btn ghost" onClick={cleanPhotos}>
          Xoá ảnh đã đồng bộ của phiếu đã hoàn tất
        </button>
      </div>
    </Sheet>
  );
}
