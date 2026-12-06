"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQc } from "./store";
import { RESULT_LABEL, Sheet, SyncError, TopBar, badgeClass } from "./common";
import { Local, type LocalInspection } from "@/lib/qc/local-db";
import { finalResult } from "@/lib/qc/checklist";
import { fmtDate } from "@/lib/qc/util";
import { createClient } from "@/lib/supabase/client";

export function HomeView() {
  const { me, catalog, newInsp, openInsp, openSheet } = useQc();
  const [list, setList] = useState<LocalInspection[] | null>(null);

  useEffect(() => {
    Local.inspections(me.id).then(setList);
  }, [me.id]);

  const userName = (id: string) => catalog.users.find((u) => u.id === id)?.fullName ?? "";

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
        {list === null ? null : list.length ? (
          list.map((i) => {
            const r = finalResult(i);
            return (
              <button key={i.id} className="li" onClick={() => openInsp(i.id)}>
                <span className="grow">
                  <span className="t">
                    {i.customerCode || "—"} · {i.orderNo || "Chưa có số đơn"}
                  </span>
                  <br />
                  <span className="muted">
                    {i.code} · {fmtDate(i.inspectionDate)} · {i.items.length} mã hàng ·{" "}
                    {i.inspectorIds.map(userName).filter(Boolean).join(", ")}
                  </span>
                </span>
                {i.status === "DONE" ? (
                  <span className={`badge ${badgeClass(r)}`}>{r ? RESULT_LABEL[r] : "—"}</span>
                ) : (
                  <span className="badge draft">Nháp</span>
                )}
              </button>
            );
          })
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
