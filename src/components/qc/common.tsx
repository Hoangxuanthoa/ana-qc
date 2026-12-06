"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { Sync } from "@/lib/qc/sync";
import { FINAL_GROUPS, type PhotoGroup } from "@/lib/qc/config";
import type { LocalPhoto } from "@/lib/qc/local-db";
import type { ItemDraft, QcResult } from "@/lib/qc/types";
import { useQc } from "./store";

export const RESULT_LABEL: Record<QcResult, string> = { PASS: "PASS", FAIL: "FAIL", PENDING: "Chờ duyệt" };
export const badgeClass = (r: QcResult | null) => (r === "PASS" ? "pass" : r === "FAIL" ? "fail" : "pend");

export function SyncPill() {
  const s = useSyncExternalStore(Sync.subscribe, Sync.get, Sync.get);
  const { openSheet } = useQc();
  let cls = "sync ok";
  let text = "Đã đồng bộ";
  if (!s.online) {
    cls = "sync off";
    text = `Mất mạng${s.pending ? " · chờ " + s.pending : ""}`;
  } else if (s.error) {
    cls = "sync err";
    text = `Lỗi đồng bộ${s.pending ? " · chờ " + s.pending : ""}`;
  } else if (s.pending) {
    cls = "sync busy";
    text = `Đang tải ${s.pending}`;
  }
  return (
    <button className={cls} onClick={() => openSheet((close) => <SyncSheet close={close} />)}>
      {text}
    </button>
  );
}

const ago = (t: number | null) => {
  if (!t) return "chưa có";
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? "vừa xong" : m < 60 ? `${m} phút trước` : new Date(t).toLocaleString("vi-VN");
};

// Tình trạng đồng bộ chi tiết — để QC (và em) biết đang kẹt ở đâu.
function SyncSheet({ close }: { close: () => void }) {
  const s = useSyncExternalStore(Sync.subscribe, Sync.get, Sync.get);
  return (
    <Sheet
      title="Đồng bộ"
      close={close}
      foot={
        <button className="btn" disabled={s.running || !s.online} onClick={() => Sync.kick(0)}>
          {s.running ? "Đang đồng bộ…" : "Đồng bộ lại ngay"}
        </button>
      }
    >
      <div className="grp">
        <div className="info2">
          <div>
            <div className="k">Mạng</div>
            <div className="v">{s.online ? "Có mạng" : "Mất mạng"}</div>
          </div>
          <div>
            <div className="k">Đồng bộ xong lần cuối</div>
            <div className="v">{ago(s.lastOk)}</div>
          </div>
          <div>
            <div className="k">Phiếu chờ gửi</div>
            <div className="v">{s.pendingInsp}</div>
          </div>
          <div>
            <div className="k">Ảnh chờ gửi</div>
            <div className="v">{s.pendingPhotos}</div>
          </div>
        </div>
      </div>
      {s.error ? (
        <div className="grp" style={{ borderColor: "#f0b4ab", background: "var(--bad2)" }}>
          <h3 style={{ color: "var(--bad)" }}>Lỗi gần nhất · {ago(s.errorAt)}</h3>
          <p style={{ margin: 0, wordBreak: "break-word" }}>{s.error}</p>
          <p className="muted" style={{ margin: "8px 0 0" }}>App tự thử lại sau 15 giây. Dữ liệu vẫn nằm an toàn trên máy này.</p>
        </div>
      ) : (
        <p className="muted">Không có lỗi. {s.pending ? "Đang gửi dần lên máy chủ." : "Mọi thứ đã lên máy chủ."}</p>
      )}
      <p className="muted">
        Lưu ý: trên iPhone, Safari và app ngoài màn hình chính là 2 nơi lưu riêng. Phiếu đã lên máy chủ thì mở ở đâu cũng thấy;
        phiếu chưa gửi xong chỉ nằm ở nơi tạo ra nó.
      </p>
    </Sheet>
  );
}

export function SyncError() {
  const s = useSyncExternalStore(Sync.subscribe, Sync.get, Sync.get);
  if (!s.error || !s.online) return null;
  return <p className="syncerr">Lỗi đồng bộ: {s.error} — sẽ tự thử lại.</p>;
}

export function TopBar({ title, left, right }: { title: string; left?: ReactNode; right?: ReactNode }) {
  return (
    <div className="top">
      {left}
      <h1>{title}</h1>
      <SyncPill />
      {right}
    </div>
  );
}

export function Sheet({
  title,
  close,
  children,
  foot,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  foot?: ReactNode;
}) {
  return (
    <div className="scrim" onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="sheet">
        <div className="sh">
          <h2>{title}</h2>
          <button className="btn ghost" style={{ minHeight: 40, padding: "0 12px" }} onClick={close}>
            Đóng
          </button>
        </div>
        <div className="sb">{children}</div>
        {foot && <div className="sf">{foot}</div>}
      </div>
    </div>
  );
}

export const groupsOf = (): PhotoGroup[] => FINAL_GROUPS;

export function groupDone(g: PhotoGroup, n: number, strict = false) {
  return g.shots ? n >= g.shots.length : n >= (strict ? (g.min ?? 0) : (g.min ?? 1));
}

// Nhóm ảnh còn thiếu của một mã hàng (để nhắc trước khi hoàn tất).
export function missingGroups(item: ItemDraft, photos: LocalPhoto[]) {
  const ph = photos.filter((p) => p.itemId === item.id);
  return groupsOf()
    .filter((g) => !groupDone(g, ph.filter((p) => p.groupKey === g.k).length, true))
    .map((g) => g.vi);
}

export const numOrNull = (v: string) => {
  const n = Number(v);
  return v.trim() === "" || !Number.isFinite(n) ? null : n;
};
