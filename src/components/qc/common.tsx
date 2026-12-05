"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { Sync } from "@/lib/qc/sync";
import { FINAL_GROUPS, type PhotoGroup } from "@/lib/qc/config";
import type { LocalPhoto } from "@/lib/qc/local-db";
import type { ItemDraft, QcResult } from "@/lib/qc/types";

export const RESULT_LABEL: Record<QcResult, string> = { PASS: "PASS", FAIL: "FAIL", PENDING: "Chờ duyệt" };
export const badgeClass = (r: QcResult | null) => (r === "PASS" ? "pass" : r === "FAIL" ? "fail" : "pend");

export function SyncPill() {
  const s = useSyncExternalStore(Sync.subscribe, Sync.get, Sync.get);
  let cls = "sync ok";
  let text = "Đã đồng bộ";
  if (!s.online) {
    cls = "sync off";
    text = `Mất mạng${s.pending ? " · chờ " + s.pending : ""}`;
  } else if (s.pending) {
    cls = "sync busy";
    text = `Đang tải ${s.pending}`;
  } else if (s.error) {
    text = "Lỗi đồng bộ";
  }
  return (
    <span className={cls} title={s.error} onClick={() => Sync.kick(0)}>
      {text}
    </span>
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
