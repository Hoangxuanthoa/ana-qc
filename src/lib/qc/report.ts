// Tạo báo cáo PDF ngay trên điện thoại (jsPDF) — chuyển từ prototype/report.js,
// giữ nguyên bố cục. Bản tiếng Anh: tên lỗi, nhóm ảnh, tiêu đề đã có sẵn tiếng
// Anh; phần QC tự gõ (mô tả, ghi chú, nhận xét) tạm giữ tiếng Việt cho tới khi
// làm phần dịch.
import type { jsPDF as JsPDF } from "jspdf";
import { COMPANY, DEFECT_GROUP, FINAL_GROUPS, PDF_PHOTO_MAX, PDF_PHOTO_QUALITY } from "./config";
import { evalItem, SEV_LABEL } from "./aql";
import { checkpoints, checkState, finalResult, fmtNum, itemResult, readingsSummary, specOf, valuesOf, type CheckState } from "./checklist";
import type { LocalInspection, LocalPhoto } from "./local-db";
import type { Catalog, QcResult } from "./types";
import { blobToDataURL, fmtDate, loadImg, resizeTo, timeoutSignal } from "./util";

export type Lang = "vi" | "en";

const T = {
  vi: {
    title: "BÁO CÁO KIỂM HÀNG FINAL", customer: "Khách hàng", order: "Số đơn", pi: "PI No", date: "Ngày kiểm", inspector: "Người kiểm",
    total: "Tổng SL đơn", packed: "Đã đóng gói", sales: "Sales", reportId: "Mã báo cáo", summary: "Tổng hợp kết quả", item: "Mã hàng", supplier: "Nhà cung cấp",
    lot: "SL lô", sample: "Mẫu", result: "Kết quả", remarks: "Nhận xét chung", none: "Không có", defects: "Danh sách lỗi", defect: "Lỗi", cls: "Mức",
    qty: "SL", note: "Ghi chú", cartonSize: "KT carton", sampleCarton: "Thùng mở kiểm", desc: "Mô tả", allowed: "Lỗi tìm thấy / cho phép",
    signInsp: "Người kiểm", signAppr: "Người duyệt", page: "Trang", defPhotos: "Ảnh lỗi", aqlNote: "AQL: Cr 0 · Ma 2.5 · Mi 4.0 (mức kiểm tra II)",
    sev: { CR: "Nghiêm trọng (Cr)", MA: "Nặng (Ma)", MI: "Nhẹ (Mi)" }, cont: "tiếp", building: "Đang dựng báo cáo",
    res: { PASS: "ĐẠT", FAIL: "KHÔNG ĐẠT", PENDING: "CHỜ DUYỆT" },
    checkpoints: "Mục kiểm", cpResult: "Kết quả", cpDetail: "Chi tiết (thực tế / chuẩn)", photosN: "ảnh", readings: "lần đo", max: "cao nhất", avg: "TB",
    cp: { PASS: "Đạt", FAIL: "Không đạt", NA: "Không áp dụng", TODO: "Chưa kiểm" }, clickHint: "Bấm vào ảnh để xem ảnh gốc",
  },
  en: {
    title: "FINAL INSPECTION REPORT", customer: "Customer", order: "Order No", pi: "PI No", date: "Inspection date", inspector: "Inspector",
    total: "Order quantity", packed: "Packed", sales: "Sales", reportId: "Report ID", summary: "Result summary", item: "Item no", supplier: "Supplier",
    lot: "Lot qty", sample: "Sample", result: "Result", remarks: "General remarks", none: "None", defects: "Defect list", defect: "Defect", cls: "Class",
    qty: "Qty", note: "Note", cartonSize: "Carton size", sampleCarton: "Cartons opened", desc: "Description", allowed: "Defects found / allowed",
    signInsp: "Inspected by", signAppr: "Approved by", page: "Page", defPhotos: "Defect photos", aqlNote: "AQL: Critical 0 · Major 2.5 · Minor 4.0 (General level II)",
    sev: { CR: "Critical", MA: "Major", MI: "Minor" }, cont: "cont.", building: "Đang dựng báo cáo EN",
    res: { PASS: "PASS", FAIL: "FAIL", PENDING: "PENDING" },
    checkpoints: "Checkpoints", cpResult: "Result", cpDetail: "Details (actual / spec)", photosN: "photos", readings: "readings", max: "max", avg: "avg",
    cp: { PASS: "Pass", FAIL: "Fail", NA: "N/A", TODO: "Not checked" }, clickHint: "Click a photo to view full resolution",
  },
} as const;

type RGB = [number, number, number];
const C: Record<string, RGB> = {
  dark: [31, 42, 36], ink: [28, 31, 29], mute: [110, 114, 108], line: [222, 217, 206], soft: [246, 243, 236],
  good: [31, 122, 67], bad: [194, 55, 43], pend: [44, 79, 140], white: [255, 255, 255],
};

let fontsB64: { r: string; b: string } | null = null;
async function loadFonts() {
  if (fontsB64) return fontsB64;
  const get = async (u: string) => {
    const b = new Uint8Array(await (await fetch(u)).arrayBuffer());
    let s = "";
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
    return btoa(s);
  };
  fontsB64 = { r: await get("/fonts/BeVietnamPro-Regular.ttf"), b: await get("/fonts/BeVietnamPro-Bold.ttf") };
  return fontsB64;
}

// Ảnh đã giải phóng khỏi máy thì tải lại từ R2.
async function photoBlob(p: LocalPhoto): Promise<Blob | null> {
  if (p.blob) return p.blob;
  if (!p.r2Key) return null;
  try {
    // Qua máy chủ (đọc thẳng R2 sẽ bị trình duyệt chặn).
    const r = await fetch(`/api/file?key=${encodeURIComponent(p.r2Key)}`, { signal: timeoutSignal(60000) });
    return r.ok ? await r.blob() : null;
  } catch {
    return null;
  }
}

// Link "xem ảnh gốc" của từng ảnh (/a/<mã>, khách không cần đăng nhập).
// Mất mạng hoặc lỗi thì PDF vẫn dựng được, chỉ là ảnh không có link.
async function photoLinks(inspectionId: string): Promise<Record<string, string>> {
  try {
    const r = await fetch(`/api/photos/links?inspectionId=${inspectionId}`, { signal: timeoutSignal(20000) });
    if (!r.ok) return {};
    const { links } = (await r.json()) as { links: Record<string, string> };
    const base = location.origin;
    return Object.fromEntries(Object.entries(links).map(([id, t]) => [id, `${base}/a/${t}`]));
  } catch {
    return {};
  }
}

export async function buildReport(
  insp: LocalInspection,
  photos: LocalPhoto[],
  lang: Lang,
  catalog: Catalog,
  onProg: (f: number, t: string) => void = () => {},
): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const L = T[lang];
  const en = lang === "en";
  const fonts = await loadFonts();
  const links = await photoLinks(insp.id);
  let hinted = false;
  const doc: JsPDF = new jsPDF({ unit: "mm", format: "a4", compress: true });
  doc.addFileToVFS("BVP-R.ttf", fonts.r);
  doc.addFont("BVP-R.ttf", "BVP", "normal");
  doc.addFileToVFS("BVP-B.ttf", fonts.b);
  doc.addFont("BVP-B.ttf", "BVP", "bold");

  const W = 210, H = 297, M0 = 12, CW = W - 2 * M0, BOTTOM = H - 16;
  let y = 0;
  const font = (sz: number, b: boolean, col: RGB = C.ink) => {
    doc.setFont("BVP", b ? "bold" : "normal");
    doc.setFontSize(sz);
    doc.setTextColor(...col);
  };
  const fill = (c: RGB) => doc.setFillColor(...c);
  const stroke = (c: RGB) => doc.setDrawColor(...c);
  const ensure = (h: number) => {
    if (y + h > BOTTOM) {
      doc.addPage();
      y = M0;
      return true;
    }
    return false;
  };
  const resCol = (r: QcResult | null) => (r === "PASS" ? C.good : r === "FAIL" ? C.bad : C.pend);
  const resText = (r: QcResult | null) => (r ? L.res[r] : "—");
  const first = (s: string, w: number) => (doc.splitTextToSize(s, w)[0] as string) || "";

  const overall = finalResult(insp);
  const names = insp.inspectorIds.map((id) => catalog.users.find((u) => u.id === id)?.fullName).filter(Boolean).join(", ");
  const cust = catalog.customers.find((c) => c.code === insp.customerCode);
  const d = fmtDate(insp.inspectionDate);

  /* ---------- trang bìa ---------- */
  fill(C.dark);
  doc.rect(0, 0, W, 30, "F");
  font(9, true, [190, 210, 198]);
  doc.text(COMPANY, M0, 11);
  font(18, true, C.white);
  doc.text(L.title, M0, 21);
  font(8.5, false, [210, 220, 214]);
  doc.text(`${L.reportId}: ${insp.code}`, W - M0, 11, { align: "right" });
  doc.text(d, W - M0, 16, { align: "right" });
  y = 38;
  fill(resCol(overall));
  doc.roundedRect(W - M0 - 52, y, 52, 24, 2.5, 2.5, "F");
  font(8, false, C.white);
  doc.text(L.result.toUpperCase(), W - M0 - 26, y + 7, { align: "center" });
  font(16, true, C.white);
  doc.text(resText(overall), W - M0 - 26, y + 17, { align: "center" });

  const info: [string, string][] = [
    [L.customer, [insp.customerCode, cust && cust.name !== cust.code ? cust.name : ""].filter(Boolean).join(" · ")],
    [L.order, insp.orderNo],
    [L.pi, insp.piNo],
    [L.date, d],
    [L.inspector, names],
    [L.sales, insp.sales],
    [L.total, insp.totalQty ? insp.totalQty.toLocaleString("en-US") + " pcs" : ""],
    [L.packed, insp.packedPct != null ? insp.packedPct + "%" : ""],
  ];
  const colW = (CW - 58) / 2;
  info.forEach((r, k) => {
    const cx = M0 + (k % 2) * colW;
    const cy = y + Math.floor(k / 2) * 11;
    font(7.5, false, C.mute);
    doc.text(r[0], cx, cy + 3);
    font(10.5, true);
    doc.text(first(r[1] || "—", colW - 4), cx, cy + 8);
  });
  y += 4 * 11 + 6;

  font(12, true);
  doc.text(L.summary, M0, y);
  y += 4;
  const cols: { t: string; w: number; left?: boolean }[] = [
    { t: L.item, w: 38, left: true }, { t: L.supplier, w: 46, left: true }, { t: L.lot, w: 16 }, { t: L.sample, w: 15 },
    { t: "Cr", w: 15 }, { t: "Ma", w: 15 }, { t: "Mi", w: 15 }, { t: L.result, w: CW - 160 },
  ];
  const thead = () => {
    fill(C.soft);
    doc.rect(M0, y, CW, 8, "F");
    let x = M0;
    font(8, true, C.mute);
    cols.forEach((c) => {
      doc.text(c.t, c.left ? x + 2 : x + c.w / 2, y + 5.3, { align: c.left ? "left" : "center" });
      x += c.w;
    });
    y += 8;
  };
  thead();
  const SEVS = ["CR", "MA", "MI"] as const;
  for (const it of insp.items) {
    if (ensure(9)) thead();
    const a = evalItem(it);
    let x = M0;
    const ir = itemResult(it);
    const vals = [it.itemNo, it.supplierName, it.lotQty ?? "", a.sample, ...SEVS.map((s) => `${a.found[s]}/${a.allow[s]}`), resText(ir)];
    vals.forEach((v, k) => {
      const c = cols[k];
      const over = k >= 4 && k <= 6 && a.found[SEVS[k - 4]] > a.allow[SEVS[k - 4]];
      font(8.5, k === 0 || k === 7 || over, k === 7 ? resCol(ir) : over ? C.bad : C.ink);
      doc.text(first(String(v ?? ""), c.w - 3), c.left ? x + 2 : x + c.w / 2, y + 5.5, { align: c.left ? "left" : "center" });
      x += c.w;
    });
    stroke(C.line);
    doc.line(M0, y + 8.5, M0 + CW, y + 8.5);
    y += 8.5;
  }
  font(7.5, false, C.mute);
  doc.text(`${L.allowed}. ${L.aqlNote}`, M0, y + 4.5);
  y += 11;

  font(12, true);
  ensure(20);
  doc.text(L.remarks, M0, y);
  y += 5;
  font(9.5, false);
  const rl: string[] = doc.splitTextToSize(insp.remarksVi || L.none, CW - 8);
  fill(C.soft);
  doc.roundedRect(M0, y, CW, rl.length * 4.6 + 7, 2, 2, "F");
  doc.text(rl, M0 + 4, y + 6);
  y += rl.length * 4.6 + 14;

  ensure(26);
  stroke(C.line);
  [[L.signInsp, names], [L.signAppr, ""]].forEach((s, k) => {
    const x = M0 + k * (CW / 2 + 4);
    font(8.5, false, C.mute);
    doc.text(s[0], x, y);
    doc.line(x, y + 16, x + CW / 2 - 8, y + 16);
    font(9, true);
    doc.text(s[1], x, y + 21);
  });

  /* ---------- từng mã hàng ---------- */
  const total = photos.length || 1;
  let done = 0;
  const cellW = (CW - 8) / 3, imgH = 46, capH = 6;
  for (let n = 0; n < insp.items.length; n++) {
    const it = insp.items[n];
    const a = evalItem(it);
    doc.addPage();
    fill(C.dark);
    doc.rect(0, 0, W, 20, "F");
    font(8, false, [190, 210, 198]);
    doc.text(`${L.item} ${n + 1}/${insp.items.length} · ${insp.customerCode} · ${insp.orderNo}`, M0, 8);
    font(14, true, C.white);
    doc.text(it.itemNo, M0, 15.5);
    const ir = itemResult(it);
    fill(resCol(ir));
    doc.roundedRect(W - M0 - 32, 5, 32, 10, 2, 2, "F");
    font(10, true, C.white);
    doc.text(resText(ir), W - M0 - 16, 11.6, { align: "center" });
    y = 27;

    const facts: [string, unknown][] = [
      [L.desc, it.description], [L.supplier, it.supplierName], [L.lot, it.lotQty],
      [L.sample, a.sample], [L.sampleCarton, it.sampleCartons], [L.cartonSize, it.cartonSize],
    ];
    const fw = CW / 3;
    facts.forEach((f, k) => {
      const cx = M0 + (k % 3) * fw;
      const cy = y + Math.floor(k / 3) * 10;
      font(7.5, false, C.mute);
      doc.text(f[0], cx, cy + 3);
      font(9.5, true);
      doc.text(first(f[1] == null || f[1] === "" ? "—" : String(f[1]), fw - 3) || "—", cx, cy + 7.5);
    });
    y += 22;

    SEVS.forEach((k, j) => {
      const x = M0 + j * (CW / 3);
      const over = a.found[k] > a.allow[k];
      fill(over ? [251, 233, 231] : C.soft);
      doc.roundedRect(x, y, CW / 3 - 3, 12, 2, 2, "F");
      font(8, false, C.mute);
      doc.text(L.sev[k], x + 3, y + 5);
      font(11, true, over ? C.bad : C.ink);
      doc.text(`${a.found[k]} / ${a.allow[k]}`, x + CW / 3 - 6, y + 8.3, { align: "right" });
    });
    y += 18;

    // Bảng mục kiểm: kết quả + số đo thực tế / chuẩn.
    const ip0 = photos.filter((p) => p.itemId === it.id);
    const cpCol: Record<CheckState, RGB> = { PASS: C.good, FAIL: C.bad, NA: C.mute, TODO: C.mute };
    font(11, true);
    ensure(16);
    doc.text(L.checkpoints, M0, y + 3);
    y += 6;
    fill(C.soft);
    doc.rect(M0, y, CW, 7, "F");
    font(8, true, C.mute);
    doc.text(L.checkpoints, M0 + 2, y + 4.8);
    doc.text(L.cpResult, M0 + 52, y + 4.8);
    doc.text(L.cpDetail, M0 + 80, y + 4.8);
    y += 7;
    for (const g of checkpoints()) {
      const st = checkState(it, g);
      const m = g.measure;
      const vals = valuesOf(it, g.k);
      const spec = specOf(it, g.k);
      let detail = "";
      if (m?.kind === "slots") {
        detail = g
          .shots!.map(([vi, enName], i) => {
            const sp = spec[i] != null ? ` / ${fmtNum(spec[i])}` : "";
            return `${en ? enName : vi} ${fmtNum(vals[i])}${sp} ${m.units[i]}`;
          })
          .join("  ·  ");
      } else if (m?.kind === "readings") {
        const r = readingsSummary(vals);
        detail = r
          ? `${r.n} ${L.readings} · ${L.max} ${fmtNum(r.max)}${m.unit} · ${L.avg} ${fmtNum(r.avg)}${m.unit} (≤ ${m.max}${m.unit})`
          : `≤ ${m.max}${m.unit}`;
      } else {
        const n = ip0.filter((p) => p.groupKey === g.k).length;
        detail = n ? `${n} ${L.photosN}` : "";
      }
      const dl: string[] = doc.splitTextToSize(detail, CW - 82);
      const h = Math.max(7, dl.length * 4 + 3);
      ensure(h);
      font(8.5, false);
      doc.text(first(en ? g.en : g.vi, 48), M0 + 2, y + 4.8);
      font(8.5, true, cpCol[st]);
      doc.text(L.cp[st], M0 + 52, y + 4.8);
      font(8.5, false, st === "FAIL" && m ? C.bad : C.ink);
      doc.text(dl, M0 + 80, y + 4.8);
      stroke(C.line);
      doc.line(M0, y + h, M0 + CW, y + h);
      y += h;
    }
    y += 6;

    if (it.noteVi) {
      font(9, false);
      const nl: string[] = doc.splitTextToSize(`${L.note}: ${it.noteVi}`, CW);
      ensure(nl.length * 4.5 + 4);
      doc.text(nl, M0, y + 3);
      y += nl.length * 4.5 + 4;
    }

    font(11, true);
    ensure(16);
    doc.text(L.defects, M0, y + 3);
    y += 6;
    if (!it.defects.length) {
      font(9, false, C.mute);
      doc.text(L.none, M0, y + 3);
      y += 8;
    } else {
      fill(C.soft);
      doc.rect(M0, y, CW, 7, "F");
      font(8, true, C.mute);
      doc.text("#", M0 + 2, y + 4.8);
      doc.text(L.defect, M0 + 10, y + 4.8);
      doc.text(L.cls, M0 + 110, y + 4.8);
      doc.text(L.qty, M0 + 125, y + 4.8);
      doc.text(L.note, M0 + 138, y + 4.8);
      y += 7;
      it.defects.forEach((df, k) => {
        const name = (en ? df.nameEn : df.nameVi) || df.nameVi || "?";
        const nl: string[] = doc.splitTextToSize(df.noteVi || "", CW - 140);
        const h = Math.max(7, nl.length * 4 + 3);
        ensure(h);
        font(8.5, false);
        doc.text(String(k + 1), M0 + 2, y + 4.8);
        doc.text(first(name, 98), M0 + 10, y + 4.8);
        font(8.5, true, df.severity === "CR" || df.severity === "MA" ? C.bad : C.ink);
        doc.text(df.severity ? SEV_LABEL[df.severity] : "-", M0 + 110, y + 4.8);
        font(8.5, false);
        doc.text(String(df.qty), M0 + 125, y + 4.8);
        doc.text(nl, M0 + 138, y + 4.8);
        stroke(C.line);
        doc.line(M0, y + h, M0 + CW, y + h);
        y += h;
      });
      y += 4;
    }

    const ip = photos.filter((p) => p.itemId === it.id);
    const blocks = FINAL_GROUPS.map((g) => ({
      title: en ? g.en : g.vi,
      def: false,
      list: ip.filter((p) => p.groupKey === g.k).sort((a, b) => (a.slot ?? 99) - (b.slot ?? 99) || a.takenAt - b.takenAt),
    }))
      .concat([{ title: L.defPhotos, def: true, list: ip.filter((p) => p.groupKey === DEFECT_GROUP).sort((a, b) => a.takenAt - b.takenAt) }])
      .filter((b) => b.list.length);

    for (const b of blocks) {
      ensure(8 + imgH + capH);
      font(10.5, true);
      doc.text(`${b.title} (${b.list.length})`, M0, y + 4);
      if (!hinted && b.list.some((p) => links[p.id])) {
        hinted = true;
        font(7.5, false, C.mute);
        doc.text(L.clickHint, W - M0, y + 4, { align: "right" });
      }
      y += 7;
      for (let k = 0; k < b.list.length; k++) {
        const col = k % 3;
        if (col === 0 && k > 0) y += imgH + capH + 3;
        if (col === 0 && ensure(imgH + capH)) {
          font(9, true, C.mute);
          doc.text(`${b.title} (${L.cont})`, M0, y + 3);
          y += 5;
        }
        const p = b.list[k];
        const x = M0 + col * (cellW + 4);
        fill(C.soft);
        doc.rect(x, y, cellW, imgH, "F");
        try {
          const blob = await photoBlob(p);
          if (blob) {
            const url = URL.createObjectURL(blob);
            const img = await loadImg(url);
            URL.revokeObjectURL(url);
            const r = await resizeTo(img, img.naturalWidth, img.naturalHeight, PDF_PHOTO_MAX, PDF_PHOTO_QUALITY);
            const s = Math.min(cellW / r.w, imgH / r.h);
            const iw = r.w * s, ih = r.h * s;
            doc.addImage(await blobToDataURL(r.blob), "JPEG", x + (cellW - iw) / 2, y + (imgH - ih) / 2, iw, ih, undefined, "NONE");
            if (links[p.id]) doc.link(x, y, cellW, imgH, { url: links[p.id] });
          }
        } catch (e) {
          console.warn("img", e);
        }
        let cap = en ? p.labelEn || p.labelVi : p.labelVi;
        // Ảnh đo: chú thích kèm con số đã nhập.
        const pg = FINAL_GROUPS.find((x) => x.k === p.groupKey);
        const pv = p.slot != null ? valuesOf(it, p.groupKey)[p.slot] : null;
        if (pg?.measure && pv != null)
          cap += ` · ${fmtNum(pv)}${pg.measure.kind === "slots" ? " " + pg.measure.units[p.slot!] : pg.measure.unit}`;
        if (b.def) {
          const df = it.defects.find((x) => x.id === p.defectId);
          if (df) cap = `${(en ? df.nameEn : df.nameVi) || df.nameVi || "?"} (${df.severity ? SEV_LABEL[df.severity] : "?"})`;
        }
        font(7.5, false, C.mute);
        doc.text(first(cap || "", cellW), x, y + imgH + 4);
        done++;
        onProg(0.05 + 0.9 * (done / total), `${L.building} · ảnh ${done}/${photos.length}`);
      }
      y += imgH + capH + 6;
    }
  }

  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    stroke(C.line);
    doc.line(M0, H - 11, W - M0, H - 11);
    font(7.5, false, C.mute);
    doc.text(`${COMPANY} · ${L.title} · ${insp.code}`, M0, H - 6.5);
    doc.text(`${L.page} ${p}/${pages}`, W - M0, H - 6.5, { align: "right" });
  }
  return doc.output("blob");
}

export function reportFileName(insp: LocalInspection, lang: Lang) {
  return `Final_${insp.customerCode || "KH"}_${insp.orderNo || insp.code}_${lang.toUpperCase()}.pdf`.replace(/[^\w.\-]+/g, "_");
}
