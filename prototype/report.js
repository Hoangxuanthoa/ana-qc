/* Tạo báo cáo PDF ngay trên điện thoại (jsPDF) – tiếng Việt hoặc tiếng Anh */
(() => {
'use strict';
const CFG = window.QC_CONFIG;
const T = {
  vi: {
    title: 'BÁO CÁO KIỂM HÀNG FINAL', customer: 'Khách hàng', order: 'Số đơn', pi: 'PI No', date: 'Ngày kiểm', inspector: 'Người kiểm',
    total: 'Tổng SL đơn', packed: 'Đã đóng gói', sales: 'Sales', reportId: 'Mã báo cáo', summary: 'Tổng hợp kết quả', item: 'Mã hàng', supplier: 'Nhà cung cấp',
    lot: 'SL lô', sample: 'Mẫu', result: 'Kết quả', remarks: 'Nhận xét chung', none: 'Không có', defects: 'Danh sách lỗi', defect: 'Lỗi', cls: 'Mức',
    qty: 'SL', note: 'Ghi chú', photos: 'Hình ảnh', cartonSize: 'KT carton', sampleCarton: 'Thùng mở kiểm', desc: 'Mô tả', allowed: 'Lỗi tìm thấy / cho phép',
    signInsp: 'Người kiểm', signAppr: 'Người duyệt', page: 'Trang', defPhotos: 'Ảnh lỗi', aqlNote: 'AQL: Cr 0 · Ma 2.5 · Mi 4.0 (mức kiểm tra II)',
    res: { PASS: 'ĐẠT', FAIL: 'KHÔNG ĐẠT', PENDING: 'CHỜ DUYỆT', '': '—' }
  },
  en: {
    title: 'FINAL INSPECTION REPORT', customer: 'Customer', order: 'Order No', pi: 'PI No', date: 'Inspection date', inspector: 'Inspector',
    total: 'Order quantity', packed: 'Packed', sales: 'Sales', reportId: 'Report ID', summary: 'Result summary', item: 'Item no', supplier: 'Supplier',
    lot: 'Lot qty', sample: 'Sample', result: 'Result', remarks: 'General remarks', none: 'None', defects: 'Defect list', defect: 'Defect', cls: 'Class',
    qty: 'Qty', note: 'Note', photos: 'Photos', cartonSize: 'Carton size', sampleCarton: 'Cartons opened', desc: 'Description', allowed: 'Defects found / allowed',
    signInsp: 'Inspected by', signAppr: 'Approved by', page: 'Page', defPhotos: 'Defect photos', aqlNote: 'AQL: Critical 0 · Major 2.5 · Minor 4.0 (General level II)',
    res: { PASS: 'PASS', FAIL: 'FAIL', PENDING: 'PENDING', '': '—' }
  }
};
const C = { dark: [31, 42, 36], ink: [28, 31, 29], mute: [110, 114, 108], line: [222, 217, 206], soft: [246, 243, 236], good: [31, 122, 67], bad: [194, 55, 43], pend: [44, 79, 140] };
let fontsB64 = null;
async function loadFonts() {
  if (fontsB64) return fontsB64;
  const get = async u => { const b = new Uint8Array(await (await fetch(u)).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
  fontsB64 = { r: await get('fonts/BeVietnamPro-Regular.ttf'), b: await get('fonts/BeVietnamPro-Bold.ttf') };
  return fontsB64;
}
function dataURL(blob) { return new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); }); }

async function build(insp, photos, lang, M, onProg = () => {}) {
  const { loadImg, resizeTo, AQL, overall } = window.QC_UTIL;
  const L = T[lang]; const en = lang === 'en';
  const tr = (key, vi) => (en && insp.tr && insp.tr[key]) || vi || '';
  const fonts = await loadFonts();
  const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true });
  doc.addFileToVFS('BVP-R.ttf', fonts.r); doc.addFont('BVP-R.ttf', 'BVP', 'normal');
  doc.addFileToVFS('BVP-B.ttf', fonts.b); doc.addFont('BVP-B.ttf', 'BVP', 'bold');
  const W = 210, H = 297, M0 = 12, CW = W - 2 * M0, BOTTOM = H - 16;
  let y = 0;
  const font = (sz, b, col = C.ink) => { doc.setFont('BVP', b ? 'bold' : 'normal'); doc.setFontSize(sz); doc.setTextColor(...col); };
  const fill = c => doc.setFillColor(...c), stroke = c => doc.setDrawColor(...c);
  const ensure = h => { if (y + h > BOTTOM) { doc.addPage(); y = M0; return true; } return false; };
  const resCol = r => r === 'PASS' ? C.good : r === 'FAIL' ? C.bad : C.pend;
  const nccName = c => { const s = (M.suppliers || []).find(x => x.code === c); return s ? s.name : (c || ''); };
  const groups = CFG.GROUPS[insp.type] || CFG.GROUPS.Final;
  const overallRes = overall(insp);

  /* ---------- trang bìa ---------- */
  fill(C.dark); doc.rect(0, 0, W, 30, 'F');
  font(9, true, [190, 210, 198]); doc.text(CFG.COMPANY, M0, 11);
  font(18, true, [255, 255, 255]); doc.text(L.title, M0, 21);
  font(8.5, false, [210, 220, 214]); doc.text(`${L.reportId}: ${insp.id}`, W - M0, 11, { align: 'right' });
  const d = insp.date ? insp.date.split('-').reverse().join('/') : '';
  doc.text(d, W - M0, 16, { align: 'right' });
  y = 38;
  // ô kết quả
  const rc = resCol(overallRes); fill(rc); doc.roundedRect(W - M0 - 52, y, 52, 24, 2.5, 2.5, 'F');
  font(8, false, [255, 255, 255]); doc.text(L.result.toUpperCase(), W - M0 - 26, y + 7, { align: 'center' });
  font(16, true, [255, 255, 255]); doc.text(L.res[overallRes] || overallRes, W - M0 - 26, y + 17, { align: 'center' });
  // thông tin
  const info = [
    [L.customer, [insp.customer, insp.customerName && insp.customerName !== insp.customer ? insp.customerName : ''].filter(Boolean).join(' · ')],
    [L.order, insp.orderNo], [L.pi, insp.pi], [L.date, d],
    [L.inspector, (insp.inspectors || []).join(', ')], [L.sales, insp.sales],
    [L.total, insp.totalQty ? Number(insp.totalQty).toLocaleString('en-US') + ' pcs' : ''], [L.packed, insp.packedPct !== '' && insp.packedPct != null ? insp.packedPct + '%' : '']
  ];
  const colW = (CW - 58) / 2;
  info.forEach((r, k) => {
    const cx = M0 + (k % 2) * colW, cy = y + Math.floor(k / 2) * 11;
    font(7.5, false, C.mute); doc.text(r[0], cx, cy + 3);
    font(10.5, true); doc.text(doc.splitTextToSize(String(r[1] || '—'), colW - 4)[0], cx, cy + 8);
  });
  y += 4 * 11 + 6;

  // bảng tổng hợp
  font(12, true); doc.text(L.summary, M0, y); y += 4;
  const cols = [{ t: L.item, w: 38, a: 'left' }, { t: L.supplier, w: 46, a: 'left' }, { t: L.lot, w: 16 }, { t: L.sample, w: 15 }, { t: 'Cr', w: 15 }, { t: 'Ma', w: 15 }, { t: 'Mi', w: 15 }, { t: L.result, w: CW - 160 }];
  const thead = () => { fill(C.soft); doc.rect(M0, y, CW, 8, 'F'); let x = M0; font(8, true, C.mute);
    cols.forEach(c => { doc.text(c.t, c.a === 'left' ? x + 2 : x + c.w / 2, y + 5.3, { align: c.a === 'left' ? 'left' : 'center' }); x += c.w; }); y += 8; };
  thead();
  insp.items.forEach(it => {
    if (ensure(9)) thead();
    const a = AQL.eval(it); let x = M0;
    const vals = [it.itemNo, nccName(it.ncc), it.qty, a.sample, `${a.found.Cr}/${a.allow.Cr}`, `${a.found.Ma}/${a.allow.Ma}`, `${a.found.Mi}/${a.allow.Mi}`, L.res[a.result] || a.result];
    vals.forEach((v, k) => {
      const c = cols[k]; const over = k >= 4 && k <= 6 && a.found[['Cr', 'Ma', 'Mi'][k - 4]] > a.allow[['Cr', 'Ma', 'Mi'][k - 4]];
      font(8.5, k === 0 || k === 7 || over, k === 7 ? resCol(a.result) : over ? C.bad : C.ink);
      const s = doc.splitTextToSize(String(v ?? ''), c.w - 3)[0] || '';
      doc.text(s, c.a === 'left' ? x + 2 : x + c.w / 2, y + 5.5, { align: c.a === 'left' ? 'left' : 'center' }); x += c.w;
    });
    stroke(C.line); doc.line(M0, y + 8.5, M0 + CW, y + 8.5); y += 8.5;
  });
  font(7.5, false, C.mute); doc.text(`${L.allowed}. ${L.aqlNote}`, M0, y + 4.5); y += 11;

  // nhận xét
  const rem = tr('remarks', insp.remarks);
  font(12, true); ensure(20); doc.text(L.remarks, M0, y); y += 5;
  font(9.5, false); const rl = doc.splitTextToSize(rem || L.none, CW - 8);
  fill(C.soft); doc.roundedRect(M0, y, CW, rl.length * 4.6 + 7, 2, 2, 'F'); doc.text(rl, M0 + 4, y + 6); y += rl.length * 4.6 + 14;

  // chữ ký
  ensure(26); stroke(C.line);
  [[L.signInsp, (insp.inspectors || []).join(', ')], [L.signAppr, '']].forEach((s, k) => {
    const x = M0 + k * (CW / 2 + 4); font(8.5, false, C.mute); doc.text(s[0], x, y);
    doc.line(x, y + 16, x + CW / 2 - 8, y + 16); font(9, true); doc.text(s[1], x, y + 21);
  });

  /* ---------- từng mã hàng ---------- */
  const totalPh = photos.length || 1; let done = 0;
  const cellW = (CW - 8) / 3, imgH = 46, capH = 6;
  for (let n = 0; n < insp.items.length; n++) {
    const it = insp.items[n]; const a = AQL.eval(it);
    doc.addPage(); y = M0;
    fill(C.dark); doc.rect(0, 0, W, 20, 'F');
    font(8, false, [190, 210, 198]); doc.text(`${L.item} ${n + 1}/${insp.items.length} · ${insp.customer || ''} · ${insp.orderNo || ''}`, M0, 8);
    font(14, true, [255, 255, 255]); doc.text(String(it.itemNo || ''), M0, 15.5);
    fill(resCol(a.result)); doc.roundedRect(W - M0 - 32, 5, 32, 10, 2, 2, 'F'); font(10, true, [255, 255, 255]); doc.text(L.res[a.result] || '—', W - M0 - 16, 11.6, { align: 'center' });
    y = 27;
    const facts = [[L.desc, tr('desc:' + it.id, it.desc)], [L.supplier, nccName(it.ncc)], [L.lot, it.qty], [L.sample, a.sample], [L.sampleCarton, it.sampleCarton], [L.cartonSize, it.cartonSize]];
    const fw = CW / 3;
    facts.forEach((f, k) => { const cx = M0 + (k % 3) * fw, cy = y + Math.floor(k / 3) * 10;
      font(7.5, false, C.mute); doc.text(f[0], cx, cy + 3); font(9.5, true); doc.text(doc.splitTextToSize(String(f[1] ?? '—') || '—', fw - 3)[0] || '—', cx, cy + 7.5); });
    y += 22;
    // AQL mini
    ['Cr', 'Ma', 'Mi'].forEach((k, j) => { const x = M0 + j * (CW / 3); const over = a.found[k] > a.allow[k];
      fill(over ? [251, 233, 231] : C.soft); doc.roundedRect(x, y, CW / 3 - 3, 12, 2, 2, 'F');
      font(8, false, C.mute); doc.text(k === 'Cr' ? (en ? 'Critical' : 'Nghiêm trọng (Cr)') : k === 'Ma' ? (en ? 'Major' : 'Nặng (Ma)') : (en ? 'Minor' : 'Nhẹ (Mi)'), x + 3, y + 5);
      font(11, true, over ? C.bad : C.ink); doc.text(`${a.found[k]} / ${a.allow[k]}`, x + CW / 3 - 6, y + 8.3, { align: 'right' }); });
    y += 18;
    const note = tr('note:' + it.id, it.note);
    if (note) { font(9, false); const nl = doc.splitTextToSize(`${L.note}: ${note}`, CW); ensure(nl.length * 4.5 + 4); doc.text(nl, M0, y + 3); y += nl.length * 4.5 + 4; }
    // bảng lỗi
    font(11, true); ensure(16); doc.text(L.defects, M0, y + 3); y += 6;
    if (!it.defects.length) { font(9, false, C.mute); doc.text(L.none, M0, y + 3); y += 8; }
    else {
      fill(C.soft); doc.rect(M0, y, CW, 7, 'F'); font(8, true, C.mute);
      doc.text('#', M0 + 2, y + 4.8); doc.text(L.defect, M0 + 10, y + 4.8); doc.text(L.cls, M0 + 110, y + 4.8); doc.text(L.qty, M0 + 125, y + 4.8); doc.text(L.note, M0 + 138, y + 4.8); y += 7;
      it.defects.forEach((df, k) => {
        const name = en ? (df.en || tr('dname:' + df.id, df.name)) : df.name; const nt = tr('dnote:' + df.id, df.note);
        const nl = doc.splitTextToSize(nt || '', CW - 140); const h = Math.max(7, nl.length * 4 + 3); ensure(h);
        font(8.5, false); doc.text(String(k + 1), M0 + 2, y + 4.8); doc.text(doc.splitTextToSize(name || '?', 98)[0], M0 + 10, y + 4.8);
        font(8.5, true, df.cls === 'Cr' || df.cls === 'Ma' ? C.bad : C.ink); doc.text(df.cls || '-', M0 + 110, y + 4.8);
        font(8.5, false); doc.text(String(df.qty), M0 + 125, y + 4.8); doc.text(nl, M0 + 138, y + 4.8);
        stroke(C.line); doc.line(M0, y + h, M0 + CW, y + h); y += h;
      });
      y += 4;
    }
    // ảnh
    const ip = photos.filter(p => p.itemId === it.id);
    const blocks = groups.map(g => ({ title: en ? g.en : g.vi, list: ip.filter(p => p.group === g.k).sort((a, b) => (a.slot ?? 99) - (b.slot ?? 99) || a.ts - b.ts) }))
      .concat([{ title: L.defPhotos, list: ip.filter(p => p.group === 'defect').sort((a, b) => a.ts - b.ts), def: true }]).filter(b => b.list.length);
    for (const b of blocks) {
      ensure(8 + imgH + capH); font(10.5, true); doc.text(`${b.title} (${b.list.length})`, M0, y + 4); y += 7;
      for (let k = 0; k < b.list.length; k++) {
        const col = k % 3; if (col === 0 && k > 0) y += imgH + capH + 3;
        if (col === 0 && ensure(imgH + capH)) { font(9, true, C.mute); doc.text(`${b.title} (${en ? 'cont.' : 'tiếp'})`, M0, y + 3); y += 5; }
        const p = b.list[k]; const x = M0 + col * (cellW + 4);
        fill(C.soft); doc.rect(x, y, cellW, imgH, 'F');
        try {
          const url = URL.createObjectURL(p.blob); const img = await loadImg(url); URL.revokeObjectURL(url);
          const r = await resizeTo(img, img.naturalWidth, img.naturalHeight, CFG.PDF_PHOTO_MAX, CFG.PDF_PHOTO_QUALITY);
          const s = Math.min(cellW / r.w, imgH / r.h); const iw = r.w * s, ih = r.h * s;
          doc.addImage(await dataURL(r.blob), 'JPEG', x + (cellW - iw) / 2, y + (imgH - ih) / 2, iw, ih, undefined, 'NONE');
        } catch (e) { console.warn('img', e); }
        let cap = en ? (p.labelEn || p.label) : p.label;
        if (b.def) { const df = it.defects.find(x => x.id === p.defectId); if (df) cap = `${en ? (df.en || tr('dname:' + df.id, df.name)) : df.name} (${df.cls || '?'})`; }
        font(7.5, false, C.mute); doc.text(doc.splitTextToSize(cap || '', cellW)[0] || '', x, y + imgH + 4);
        done++; onProg(0.05 + 0.9 * done / totalPh, `${en ? 'Đang dựng báo cáo EN' : 'Đang dựng báo cáo'} · ảnh ${done}/${photos.length}`);
      }
      y += imgH + capH + 6;
    }
  }

  /* ---------- chân trang ---------- */
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p); stroke(C.line); doc.line(M0, H - 11, W - M0, H - 11);
    font(7.5, false, C.mute); doc.text(`${CFG.COMPANY} · ${L.title} · ${insp.id}`, M0, H - 6.5);
    doc.text(`${L.page} ${p}/${pages}`, W - M0, H - 6.5, { align: 'right' });
  }
  return doc.output('blob');
}
window.QC_REPORT = { build };
})();
