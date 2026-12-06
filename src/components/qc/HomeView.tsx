"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQc } from "./store";
import { RESULT_LABEL, Sheet, SyncError, TopBar, badgeClass } from "./common";
import { Local, type LocalInspection } from "@/lib/qc/local-db";
import { finalResult } from "@/lib/qc/checklist";
import { fmtDate } from "@/lib/qc/util";
import { serverList, type ServerSummary } from "@/lib/qc/pull";
import type { QcResult } from "@/lib/qc/types";
import { createClient } from "@/lib/supabase/client";

type Row = {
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
  sort: number;
};

export function HomeView() {
  const { me, catalog, newInsp, openInsp, openSheet } = useQc();
  const [local, setLocal] = useState<LocalInspection[] | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(new Set()); // phiếu đã xoá trên máy, chờ xoá trên máy chủ
  const [server, setServer] = useState<ServerSummary[] | null>(null);
  const [serverErr, setServerErr] = useState("");
  const [opening, setOpening] = useState<string | null>(null);

  useEffect(() => {
    Local.inspections(me.id).then(setLocal);
    Local.allInspections().then((all) => setHidden(new Set(all.filter((x) => x.deleted).map((x) => x.id))));
    serverList()
      .then(setServer)
      .catch((e) => setServerErr(e instanceof Error ? e.message : String(e)));
  }, [me.id]);

  const userName = (id: string) => catalog.users.find((u) => u.id === id)?.fullName ?? "";
  const localIds = new Set((local ?? []).map((i) => i.id));
  const rows: Row[] = [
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
      sort: i.updatedAt,
    })),
    ...(server ?? [])
      .filter((s) => !localIds.has(s.id) && !hidden.has(s.id))
      .map((s) => ({ ...s, remote: true, dirty: false, sort: Date.parse(s.updatedAt) })),
  ].sort((a, b) => b.sort - a.sort);

  async function open(r: Row) {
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
        {local === null ? null : rows.length ? (
          rows.map((r) => (
            <button key={r.id} className="li" onClick={() => open(r)} style={r.remote ? { borderStyle: "dashed" } : undefined}>
              <span className="grow">
                <span className="t">
                  {r.customerCode || "—"} · {r.orderNo || "Chưa có số đơn"}
                </span>
                <br />
                <span className="muted">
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
