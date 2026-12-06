"use client";

// Màn hình QC trên điện thoại: danh sách phiếu → phiếu kiểm → hoàn tất,
// cộng màn hình chụp ảnh phủ lên trên. Chạy hoàn toàn trên máy, dữ liệu
// lưu IndexedDB và tự đồng bộ lên máy chủ (xem lib/qc/sync.ts).
import "./qc.css";
import { QcProvider, useQc } from "./store";
import { HomeView } from "./HomeView";
import { InspView } from "./InspView";
import { FinishView } from "./FinishView";
import { ItemView } from "./ItemView";
import { Capture } from "./Capture";
import type { Me } from "@/lib/qc/types";

export function QcApp({ me }: { me: Me }) {
  return (
    <QcProvider me={me}>
      <div className="qc-root">
        <Screens />
      </div>
    </QcProvider>
  );
}

function Screens() {
  const { view, insp, capture } = useQc();
  return (
    <>
      {view === "home" || !insp ? <HomeView /> : view === "insp" ? <InspView /> : view === "item" ? <ItemView /> : <FinishView />}
      {capture && insp && <Capture key={capture.itemId + (capture.group ?? "")} itemId={capture.itemId} startGroup={capture.group} />}
    </>
  );
}
