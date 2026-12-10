// Tạo báo cáo PDF ngay trên điện thoại (jsPDF) — chuyển từ prototype/report.js.
// Một bản duy nhất (anh chốt 09/12/2026): tiêu đề, nhãn, tên mục kiểm, tên lỗi
// bằng tiếng Anh (lấy từ danh mục); phần QC tự gõ (mô tả, ghi chú, nhận xét)
// giữ nguyên tiếng Việt — sau này làm tính năng dịch. Lỗi chưa có tên tiếng
// Anh thì tạm in tên tiếng Việt.
import type { jsPDF as JsPDF } from "jspdf";
import { COMPANY, DEFECT_GROUP, FINAL_GROUPS, PDF_PHOTO_MAX, PDF_PHOTO_QUALITY } from "./config";
import { COMPANY_AQL, aqlTextEn, evalItem, SEV_LABEL } from "./aql";
import { checkpoints, checkState, finalResult, fmtNum, itemResult, readingsSummary, specOf, valuesOf, type CheckState } from "./checklist";
import type { LocalInspection, LocalPhoto } from "./local-db";
import type { Catalog, QcResult } from "./types";
import { blobToDataURL, fmtDate, loadImg, resizeTo, timeoutSignal } from "./util";

const L = {
    title: "FINAL INSPECTION REPORT", customer: "Customer", order: "Order No", pi: "PI No", date: "Inspection date", inspector: "Inspector",
    total: "Order quantity", packed: "Packed", sales: "Sales", reportId: "Report ID", summary: "Result summary", item: "Item no", supplier: "Supplier",
    lot: "Lot qty", sample: "Sample", result: "Result", remarks: "General remarks", none: "None", defects: "Defect list", defect: "Defect", cls: "Class",
    qty: "Qty", note: "Note", cartonSize: "Carton size", sampleCarton: "Cartons opened", desc: "Description", allowed: "Defects found / allowed",
    signInsp: "Inspected by", signAppr: "Approved by", page: "Page", defPhotos: "Defect photos",
    sev: { CR: "Critical", MA: "Major", MI: "Minor" }, cont: "cont.", building: "Đang dựng báo cáo",
    res: { PASS: "PASS", FAIL: "FAIL", PENDING: "PENDING" },
    checkpoints: "Checkpoints", cpResult: "Result", cpDetail: "Details (actual / spec)", photosN: "photos", readings: "readings", max: "max", avg: "avg",
    cp: { PASS: "Pass", FAIL: "Fail", NA: "N/A", TODO: "Not checked" }, clickHint: "Click a photo to view full resolution",
    aqlStd: "AQL standard", overall: "Overall result", remarksCol: "Remarks", lotSample: "Lot / Sample", allowedShort: "Found / allowed",
    defectsN: "defect(s)",
} as const;

type RGB = [number, number, number];
const C: Record<string, RGB> = {
  dark: [31, 42, 36], ink: [28, 31, 29], mute: [96, 102, 98], line: [222, 217, 206], soft: [246, 243, 236],
  grid: [154, 163, 157], lab: [243, 245, 242], head: [231, 238, 233], brand: [31, 92, 63], badBg: [251, 233, 231],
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
  catalog: Catalog,
  onProg: (f: number, t: string) => void = () => {},
  opts: { links?: boolean } = {},
): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const std = insp.aql ?? COMPANY_AQL;
  // Tên lỗi tiếng Anh: lấy bản mới nhất trong danh mục (quản lý có thể vừa điền), thiếu thì tên tiếng Việt.
  const defName = (df: { defectTypeId: string | null; nameEn: string; nameVi: string }) =>
    catalog.defects.find((x) => x.id === df.defectTypeId)?.nameEn || df.nameEn || df.nameVi || "?";
  const fonts = await loadFonts();
  // links: false = không gắn link xem ảnh gốc (bản xem thử, không tạo mã chia sẻ).
  const links = opts.links === false ? {} : await photoLinks(insp.id);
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

  const supName = (name: string) => {
    const s = catalog.suppliers.find((x) => x.name.toLowerCase() === name.toLowerCase());
    return s?.code ? `${s.code} ${name}` : name;
  };
  const SEVS = ["CR", "MA", "MI"] as const;

  /* ---------- bảng kẻ ô ---------- */
  type Cell = { t: string; bold?: boolean; color?: RGB; fill?: RGB; align?: "left" | "center" | "right"; span?: number; size?: number };
  const PAD = 1.8, LH = 3.9;
  const lab = (t: string, span = 1): Cell => ({ t, fill: C.lab, color: C.mute, size: 7.5, span });
  const head = (t: string, align: Cell["align"] = "left"): Cell => ({ t, fill: C.head, bold: true, color: C.dark, size: 7.8, align });
  // Vẽ 1 dòng bảng; ô tự xuống dòng, cả dòng cao theo ô nhiều chữ nhất.
  // Sang trang thì gọi again() để vẽ lại dòng tiêu đề bảng.
  const drawRow = (cells: Cell[], widths: number[], minH = 7, again?: () => void) => {
    let k = 0;
    const placed = cells.map((c) => {
      const span = c.span ?? 1;
      const x = M0 + widths.slice(0, k).reduce((a, b) => a + b, 0);
      const w = widths.slice(k, k + span).reduce((a, b) => a + b, 0);
      k += span;
      font(c.size ?? 8.5, !!c.bold);
      const lines = (c.t ? (doc.splitTextToSize(c.t, w - 2 * PAD) as string[]) : [""]).slice(0, 12);
      return { c, x, w, lines };
    });
    const h = Math.max(minH, ...placed.map((p) => p.lines.length * LH + 2 * PAD));
    if (ensure(h) && again) again();
    doc.setLineWidth(0.2);
    for (const p of placed) {
      if (p.c.fill) {
        fill(p.c.fill);
        doc.rect(p.x, y, p.w, h, "F");
      }
      stroke(C.grid);
      doc.rect(p.x, y, p.w, h, "S");
      font(p.c.size ?? 8.5, !!p.c.bold, p.c.color ?? C.ink);
      const al = p.c.align ?? "left";
      const tx = al === "left" ? p.x + PAD : al === "center" ? p.x + p.w / 2 : p.x + p.w - PAD;
      const ty0 = y + (h - p.lines.length * LH) / 2 + LH * 0.75;
      p.lines.forEach((ln, i) => doc.text(ln, tx, ty0 + i * LH, { align: al }));
    }
    y += h;
  };
  const sectionTitle = (t: string) => {
    ensure(14);
    font(10, true, C.dark);
    doc.text(t, M0, y + 4);
    y += 6.5;
  };
  // Ô kết quả tô màu (chữ trắng trên nền xanh / đỏ / xanh dương).
  const resCell = (r: QcResult | null, span = 1): Cell => ({ t: resText(r), bold: true, color: C.white, fill: resCol(r), align: "center", span });
  const pageHead = (small: string, big: string, right: () => void) => {
    font(7.5, false, C.mute);
    doc.text(small, M0, 11);
    font(15, true, C.brand);
    doc.text(big, M0, 18.5);
    right();
    doc.setLineWidth(0.8);
    stroke(C.brand);
    doc.line(M0, 22, W - M0, 22);
    doc.setLineWidth(0.2);
    y = 27;
  };

  /* ---------- trang đầu: tổng hợp ---------- */
  pageHead(COMPANY, L.title, () => {
    font(8, false, C.mute);
    doc.text(`${L.reportId}: `, W - M0 - doc.getTextWidth(insp.code) - 1, 12, { align: "right" });
    font(8, true);
    doc.text(insp.code, W - M0, 12, { align: "right" });
    font(8, false, C.mute);
    doc.text(d, W - M0, 17.5, { align: "right" });
  });

  const IW = [30, 63, 30, 63];
  drawRow([lab(L.customer), { t: [insp.customerCode, cust && cust.name !== cust.code ? cust.name : ""].filter(Boolean).join(" · ") || "—", bold: true }, lab(L.order), { t: insp.orderNo || "—", bold: true }], IW);
  drawRow([lab(L.pi), { t: insp.piNo || "—" }, lab(L.date), { t: d }], IW);
  drawRow([lab(L.total), { t: insp.totalQty ? insp.totalQty.toLocaleString("en-US") + " pcs" : "—" }, lab(L.packed), { t: insp.packedPct != null ? insp.packedPct + "%" : "—" }], IW);
  drawRow([lab(L.sales), { t: insp.sales || "—" }, lab(L.inspector), { t: names || "—" }], IW);
  drawRow([lab(L.aqlStd), { t: aqlTextEn(std), span: 3 }], IW);
  drawRow([lab(L.overall), resCell(overall, 3)], IW, 9);
  y += 6;

  sectionTitle(L.summary);
  const SW = [26, 36, 15, 15, 12, 12, 12, 18, 40];
  const sumHead = () =>
    drawRow(
      [head(L.item), head(L.supplier), head(L.lot, "center"), head(L.sample, "center"), head("Cr", "center"), head("Ma", "center"), head("Mi", "center"), head(L.result, "center"), head(L.remarksCol)],
      SW,
    );
  sumHead();
  for (const it of insp.items) {
    const a = evalItem(it, std);
    const ir = itemResult(it, std);
    const why = [
      ...SEVS.filter((k) => a.found[k] > a.allow[k]).map((k) => `${L.sev[k]} ${a.found[k]}/${a.allow[k]}`),
      ...checkpoints()
        .filter((g) => checkState(it, g) === "FAIL")
        .map((g) => `${g.en || g.vi}: ${L.cp.FAIL}`),
    ].join("; ");
    const sev = (k: (typeof SEVS)[number]): Cell => {
      const over = a.found[k] > a.allow[k];
      return { t: `${a.found[k]}/${a.allow[k]}`, align: "center", bold: over, color: over ? C.bad : C.ink, fill: over ? C.badBg : undefined };
    };
    drawRow(
      [
        { t: it.itemNo, bold: true },
        { t: supName(it.supplierName) || "—", size: 8 },
        { t: it.lotQty != null ? it.lotQty.toLocaleString("en-US") : "—", align: "center" },
        { t: String(a.sample), align: "center" },
        sev("CR"),
        sev("MA"),
        sev("MI"),
        resCell(ir),
        { t: why, size: 7.5, color: C.bad },
      ],
      SW,
      7,
      sumHead,
    );
  }
  font(7, false, C.mute);
  doc.text(L.allowed, M0, y + 3.5);
  y += 9;

  sectionTitle(L.remarks);
  drawRow([{ t: insp.remarksVi || L.none, size: 9 }], [CW], 16);
  y += 8;

  ensure(30);
  const half = [CW / 2, CW / 2];
  drawRow([head(L.signInsp), head(L.signAppr)], half);
  const sy = y;
  drawRow([{ t: "" }, { t: "" }], half, 22);
  font(9, true);
  doc.text(names, M0 + PAD, sy + 19);

  /* ---------- từng mã hàng ---------- */
  const total = photos.length || 1;
  let done = 0;
  const cellW = (CW - 8) / 3, imgH = 46, capH = 6;
  const cpCol: Record<CheckState, RGB> = { PASS: C.good, FAIL: C.bad, NA: C.mute, TODO: C.mute };
  for (let n = 0; n < insp.items.length; n++) {
    const it = insp.items[n];
    const a = evalItem(it, std);
    const ir = itemResult(it, std);
    doc.addPage();
    pageHead(`Item ${n + 1}/${insp.items.length} · ${[insp.customerCode, insp.orderNo].filter(Boolean).join(" · ")}`, it.itemNo, () => {
      fill(resCol(ir));
      doc.roundedRect(W - M0 - 30, 9, 30, 10, 1.5, 1.5, "F");
      font(10, true, C.white);
      doc.text(resText(ir), W - M0 - 15, 15.6, { align: "center" });
    });

    drawRow([lab(L.desc), { t: it.description || "—", span: 3 }], IW);
    drawRow([lab(L.supplier), { t: supName(it.supplierName) || "—" }, lab(L.lotSample), { t: `${it.lotQty != null ? it.lotQty.toLocaleString("en-US") : "—"} / ${a.sample}` }], IW);
    drawRow([lab(L.sampleCarton), { t: it.sampleCartons != null ? String(it.sampleCartons) : "—" }, lab(L.cartonSize), { t: it.cartonSize || "—" }], IW);
    // Mỗi mức lỗi 1 ô; ô nào vượt mức cho phép thì tô đỏ.
    drawRow(
      [
        lab(L.allowedShort),
        ...SEVS.map((k): Cell => {
          const o = a.found[k] > a.allow[k];
          return { t: `${L.sev[k]}  ${a.found[k]} / ${a.allow[k]}`, bold: o, color: o ? C.bad : C.ink, fill: o ? C.badBg : undefined };
        }),
      ],
      [30, 52, 52, 52],
    );
    if (it.noteVi) drawRow([lab(L.note), { t: it.noteVi, span: 3 }], IW);
    y += 5;

    sectionTitle(L.defects);
    const DW = [9, 79, 16, 12, 70];
    const defHead = () => drawRow([head("#", "center"), head(L.defect), head(L.cls, "center"), head(L.qty, "center"), head(L.note)], DW);
    defHead();
    if (!it.defects.length) drawRow([{ t: L.none, span: 5, color: C.mute }], DW);
    it.defects.forEach((df, k) =>
      drawRow(
        [
          { t: String(k + 1), align: "center" },
          { t: defName(df) },
          { t: df.severity ? SEV_LABEL[df.severity] : "-", align: "center", bold: true, color: df.severity === "CR" || df.severity === "MA" ? C.bad : C.ink },
          { t: String(df.qty), align: "center" },
          { t: df.noteVi || "", size: 8 },
        ],
        DW,
        7,
        defHead,
      ),
    );
    y += 6;

    // Mỗi mục kiểm: thanh tiêu đề (tên + chi tiết + kết quả) rồi lưới ảnh.
    const ip = photos.filter((p) => p.itemId === it.id);
    type Block = { title: string; detail: string; status: string; col: RGB; list: LocalPhoto[]; def: boolean };
    const blocks: Block[] = [];
    for (const g of checkpoints()) {
      const st = checkState(it, g);
      const list = ip.filter((p) => p.groupKey === g.k).sort((a, b) => (a.slot ?? 99) - (b.slot ?? 99) || a.takenAt - b.takenAt);
      if (!list.length && st !== "FAIL") continue; // không ảnh, không lỗi → bỏ cho gọn
      const m = g.measure;
      const vals = valuesOf(it, g.k);
      const spec = specOf(it, g.k);
      let detail = "";
      if (m?.kind === "slots" && vals.some((v) => v != null))
        detail = g.shots!.map(([vi, enName], i) => `${enName || vi} ${fmtNum(vals[i])}${spec[i] != null ? "/" + fmtNum(spec[i]) : ""}${m.units[i]}`).join(" · ");
      else if (m?.kind === "readings") {
        const r = readingsSummary(vals);
        if (r) detail = `${r.n} ${L.readings} · ${L.max} ${fmtNum(r.max)}${m.unit} (≤ ${m.max}${m.unit})`;
      }
      blocks.push({ title: g.en || g.vi, detail, status: L.cp[st], col: cpCol[st], list, def: false });
    }
    const dph = ip.filter((p) => p.groupKey === DEFECT_GROUP).sort((a, b) => a.takenAt - b.takenAt);
    if (dph.length)
      blocks.push({
        title: L.defPhotos,
        detail: "",
        status: `${it.defects.length} ${L.defectsN}`,
        col: it.defects.length ? C.bad : C.mute,
        list: dph,
        def: true,
      });

    const bar = (b: Block, cont = false) => {
      const h = 7;
      fill(C.lab);
      doc.rect(M0, y, CW, h, "F");
      stroke(C.grid);
      doc.rect(M0, y, CW, h, "S");
      font(8.5, true, C.dark);
      const t = `${b.title}${cont ? ` (${L.cont})` : b.list.length ? ` (${b.list.length})` : ""}`;
      doc.text(t, M0 + PAD, y + 4.7);
      font(8.5, true, b.col);
      doc.text(b.status, W - M0 - PAD, y + 4.7, { align: "right" });
      if (b.detail) {
        const room = CW - doc.getTextWidth(b.status) - 8;
        font(7.5, false, C.mute);
        const tw = (font(8.5, true), doc.getTextWidth(t));
        font(7.5, false, C.mute);
        doc.text(first("· " + b.detail, room - tw), M0 + PAD + tw + 2, y + 4.7);
      }
      y += h + 2;
    };

    for (const b of blocks) {
      ensure(9 + (b.list.length ? imgH + capH : 0));
      bar(b);
      if (!hinted && b.list.some((p) => links[p.id])) {
        hinted = true;
        font(6.5, false, C.mute);
        doc.text(L.clickHint, W - M0, y - 10.5, { align: "right" });
      }
      for (let k = 0; k < b.list.length; k++) {
        const col = k % 3;
        if (col === 0 && k > 0) y += imgH + capH + 3;
        if (col === 0 && ensure(imgH + capH)) bar(b, true);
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
        let cap = p.labelEn || p.labelVi;
        // Ảnh đo: chú thích kèm con số đã nhập.
        const pg = FINAL_GROUPS.find((x) => x.k === p.groupKey);
        const pv = p.slot != null ? valuesOf(it, p.groupKey)[p.slot] : null;
        if (pg?.measure && pv != null)
          cap += ` · ${fmtNum(pv)}${pg.measure.kind === "slots" ? " " + pg.measure.units[p.slot!] : pg.measure.unit}`;
        if (b.def) {
          const df = it.defects.find((x) => x.id === p.defectId);
          if (df) cap = `${defName(df)} (${df.severity ? SEV_LABEL[df.severity] : "?"})`;
        }
        font(7.5, false, C.mute);
        doc.text(first(cap || "", cellW), x, y + imgH + 4);
        done++;
        onProg(0.05 + 0.9 * (done / total), `${L.building} · ảnh ${done}/${photos.length}`);
      }
      if (b.list.length) y += imgH + capH + 4;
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

export function reportFileName(insp: LocalInspection) {
  return `Final_${insp.customerCode || "KH"}_${insp.orderNo || insp.code}.pdf`.replace(/[^\w.\-]+/g, "_");
}
