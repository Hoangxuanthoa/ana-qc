/**
 * ARTEX NAM AN – App kiểm hàng QC · Máy chủ Apps Script
 * Lưu dữ liệu vào Google Sheets, ảnh và báo cáo PDF vào Google Drive.
 *
 * CÀI ĐẶT (làm 1 lần):
 *   1. Chạy hàm setup()  → tạo file Sheet "ANA QC DATA", thư mục Drive "ANA QC", mã bảo mật.
 *      (setup tự tạo thư viện lỗi mẫu + danh sách người kiểm; KH và NCC tự thêm khi QC gõ mới trong app)
 *   2. Deploy > New deployment > Web app: Execute as = Me, Who has access = Anyone. Copy link /exec.
 *   3. Chạy hàm showSetupLink() → lấy link cài đặt để mở trên iPhone của QC.
 */

const APP_URL = 'https://hoangxuanthoa.github.io/ana-qc/'; // link app trên GitHub Pages, VD: https://ten-tai-khoan.github.io/ana-qc/

const TABS = {
  Phieu: ['ID', 'Loai', 'Khach_hang', 'Ten_KH', 'Sales', 'Don_so', 'PI', 'Ngay', 'Inspector', 'Tong_SL', 'Pct_Dong_goi',
    'Ket_qua', 'Nhan_xet', 'Nhan_xet_EN', 'So_ma_hang', 'So_anh', 'Trang_thai', 'Thu_muc', 'Bao_cao_VI', 'Bao_cao_EN', 'TBDH_ref', 'Tao_luc', 'Cap_nhat', 'JSON'],
  MaHang: ['ID', 'ID_Phieu', 'STT', 'Item_no', 'Mo_ta', 'Qty', 'NCC', 'Carton_size', 'Sample_carton', 'Sample_size',
    'Allow_Cr', 'Allow_Ma', 'Allow_Mi', 'Found_Cr', 'Found_Ma', 'Found_Mi', 'Ket_qua', 'Ghi_chu', 'So_anh'],
  Loi: ['ID', 'ID_Phieu', 'ID_MaHang', 'Item_no', 'Ma_loi', 'Ten_loi', 'Ten_loi_EN', 'Phan_loai', 'SL', 'Ghi_chu', 'So_anh', 'NCC', 'Khach_hang', 'Ngay'],
  Anh: ['ID', 'ID_Phieu', 'ID_MaHang', 'Item_no', 'Nhom', 'Vi_tri', 'Nhan', 'ID_Loi', 'Thoi_gian', 'FileId', 'Url'],
  KhachHang: ['Ma_KH', 'Ten_KH', 'Sales'],
  NCC: ['Ma_NCC', 'Ten_NCC', 'Dia_chi'],
  ThuVienLoi: ['Ma_loi', 'Ten_loi', 'Ten_loi_EN', 'Phan_loai', 'Nhom_loi'],
  User: ['Email', 'Ho_ten', 'Chuc_vu', 'Quyen']
};

/* ================= CÀI ĐẶT ================= */
function setup() {
  const P = PropertiesService.getScriptProperties();
  let ssId = P.getProperty('SS_ID'), folderId = P.getProperty('FOLDER_ID');
  if (!folderId) { folderId = DriveApp.createFolder('ANA QC').getId(); P.setProperty('FOLDER_ID', folderId); }
  if (!ssId) {
    const ss = SpreadsheetApp.create('ANA QC DATA');
    ssId = ss.getId(); P.setProperty('SS_ID', ssId);
    DriveApp.getFileById(ssId).moveTo(DriveApp.getFolderById(folderId));
  }
  const ss = SpreadsheetApp.openById(ssId);
  Object.keys(TABS).forEach(name => {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, TABS[name].length).setValues([TABS[name]]).setFontWeight('bold').setBackground('#1f2a24').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  });
  const def = ss.getSheetByName('Sheet1') || ss.getSheetByName('Trang tính1'); if (def && ss.getSheets().length > 1) ss.deleteSheet(def);
  if (!P.getProperty('API_KEY')) P.setProperty('API_KEY', Utilities.getUuid().replace(/-/g, '').slice(0, 20));
  seedDefaults();
  Logger.log('Sheet: ' + ss.getUrl());
  Logger.log('Thư mục Drive: ' + DriveApp.getFolderById(folderId).getUrl());
  Logger.log('API_KEY: ' + P.getProperty('API_KEY'));
}

/** Thư viện lỗi mẫu và người kiểm – chỉ ghi khi tab còn trống. Sửa trực tiếp trên Sheet sau. */
function seedDefaults() {
  const loi = [
    ['L01', 'Mốc', 'Mold', 'Cr', 'Vật liệu'], ['L02', 'Mọt, lỗ côn trùng', 'Insect / borer holes', 'Cr', 'Vật liệu'],
    ['L03', 'Vật sắc nhọn, ghim/đinh lòi', 'Sharp point / exposed staple or nail', 'Cr', 'An toàn'],
    ['L04', 'Độ ẩm vượt mức', 'Moisture over limit', 'Ma', 'Vật liệu'], ['L05', 'Sai kích thước ngoài dung sai', 'Dimension out of tolerance', 'Ma', 'Kích thước'],
    ['L06', 'Méo, cong vênh', 'Deformed / warped', 'Ma', 'Kết cấu'], ['L07', 'Gãy nan, nứt khung', 'Broken cane / cracked frame', 'Ma', 'Kết cấu'],
    ['L08', 'Mối nối lỏng, không chắc', 'Loose joint', 'Ma', 'Kết cấu'], ['L09', 'Đan lỏng, hở nan', 'Loose weaving / gaps', 'Ma', 'Đan'],
    ['L10', 'Đan sai mẫu', 'Weaving pattern differs from sample', 'Ma', 'Đan'], ['L11', 'Lệch màu so với mẫu', 'Color differs from approved sample', 'Ma', 'Màu'],
    ['L12', 'Loang màu nhẹ', 'Slight color unevenness', 'Mi', 'Màu'], ['L13', 'Xơ, sợi thừa', 'Loose fibers / hairs', 'Mi', 'Hoàn thiện'],
    ['L14', 'Bẩn, vết keo', 'Dirt / glue marks', 'Mi', 'Hoàn thiện'], ['L15', 'Vết xước nhẹ', 'Minor scratches', 'Mi', 'Hoàn thiện'],
    ['L16', 'Đầu nan chưa giấu', 'Visible cane ends', 'Mi', 'Hoàn thiện'], ['L17', 'Sai nhãn, sai barcode', 'Wrong label / barcode', 'Ma', 'Đóng gói'],
    ['L18', 'Thiếu nhãn, thiếu phụ kiện', 'Missing label / accessory', 'Ma', 'Đóng gói'], ['L19', 'Sai marka thùng', 'Wrong shipping marks', 'Ma', 'Đóng gói'],
    ['L20', 'Thùng carton móp, rách', 'Damaged carton', 'Mi', 'Đóng gói'], ['L21', 'Đóng gói sai quy cách', 'Packing not as specification', 'Ma', 'Đóng gói']
  ];
  if (sheet_('ThuVienLoi').getLastRow() < 2) writeTab_('ThuVienLoi', loi);
  if (sheet_('User').getLastRow() < 2) writeTab_('User', [['', 'Mr. Hong', 'QC', ''], ['', 'Mr. Linh', 'QC', ''], ['', 'Mr. Tuong', 'QC', '']]);
  Logger.log('Đã có thư viện lỗi và danh sách người kiểm.');
}

/** Khách hàng / NCC mới do QC gõ trong app → tự thêm vào danh mục */
function addMasterIfNew_(tab, code, name) {
  if (!code) return;
  if (findRow_(tab, code)) return;
  appendRow_(tab, tab === 'KhachHang' ? [code, name || code, ''] : [code, name || code, '']);
}

/** In ra link để mở trên iPhone – app tự lưu link máy chủ và mã bảo mật. */
function showSetupLink() {
  const P = PropertiesService.getScriptProperties();
  const exec = ScriptApp.getService().getUrl();
  if (!exec) throw new Error('Chưa Deploy Web app. Làm bước 3 trước.');
  const cfg = Utilities.base64Encode(JSON.stringify({ api: exec, key: P.getProperty('API_KEY') }), Utilities.Charset.UTF_8);
  Logger.log('Link máy chủ: ' + exec);
  Logger.log('Mã bảo mật: ' + P.getProperty('API_KEY'));
  if (APP_URL) Logger.log('Link cài đặt cho QC (mở bằng Safari): ' + APP_URL + '#cfg=' + encodeURIComponent(cfg));
  else Logger.log('Điền APP_URL ở đầu file rồi chạy lại để có link cài đặt 1 chạm.');
}

/* ================= API ================= */
function doGet() { return json_({ ok: true, data: 'ANA QC server' }); }

function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents);
    if (req.key !== PropertiesService.getScriptProperties().getProperty('API_KEY')) return json_({ ok: false, error: 'Sai mã bảo mật' });
    const fn = API[req.action];
    if (!fn) return json_({ ok: false, error: 'Không rõ thao tác: ' + req.action });
    return json_({ ok: true, data: fn(req.data || {}) });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

const API = {
  ping: () => 'pong',

  bootstrap() {
    const rows = name => readTab_(name);
    return {
      customers: rows('KhachHang').filter(r => r.Ma_KH).map(r => ({ code: String(r.Ma_KH), name: String(r.Ten_KH || r.Ma_KH), sales: String(r.Sales || '') })),
      suppliers: rows('NCC').filter(r => r.Ma_NCC).map(r => ({ code: String(r.Ma_NCC), name: String(r.Ten_NCC || r.Ma_NCC), addr: String(r.Dia_chi || '') })),
      defects: rows('ThuVienLoi').filter(r => r.Ma_loi).map(r => ({ code: String(r.Ma_loi), name: String(r.Ten_loi), en: String(r.Ten_loi_EN || ''), cls: String(r.Phan_loai || 'Mi'), group: String(r.Nhom_loi || '') })),
      users: rows('User').filter(r => r.Ho_ten).map(r => ({ email: String(r.Email || ''), name: String(r.Ho_ten) }))
    };
  },

  /** Lưu/ghi đè 1 phiếu: dòng Phieu + toàn bộ MaHang và Loi của phiếu */
  saveInspection({ insp }) {
    return withLock_(() => {
      const folder = inspFolder_(insp.id, insp.orderNo, insp.customer, insp.date);
      const now = new Date();
      const photoTotal = (insp.items || []).reduce((s, it) => s + (it.photoCount || 0), 0);
      const old = findRow_('Phieu', insp.id);
      const keep = old ? old.obj : {};
      upsert_('Phieu', insp.id, [insp.id, insp.type, insp.customer, insp.customerName, insp.sales, insp.orderNo, insp.pi, insp.date,
        (insp.inspectors || []).join(', '), num_(insp.totalQty), insp.packedPct === '' ? '' : num_(insp.packedPct) / 100,
        insp.result || '', insp.remarks || '', (insp.tr && insp.tr.remarks) || '', (insp.items || []).length, photoTotal,
        insp.status, folder.getUrl(), keep.Bao_cao_VI || '', keep.Bao_cao_EN || '', insp.tbdhRef || '',
        keep.Tao_luc || new Date(insp.createdAt || now), now, JSON.stringify(insp).slice(0, 49000)]);
      const items = (insp.items || []).map((it, k) => [it.id, insp.id, k + 1, it.itemNo, it.desc || '', num_(it.qty), it.ncc || '', it.cartonSize || '',
        num_(it.sampleCarton), it.sampleSize, it.allow.Cr, it.allow.Ma, it.allow.Mi, it.found.Cr, it.found.Ma, it.found.Mi, it.result, it.note || '', it.photoCount || 0]);
      replaceChildren_('MaHang', insp.id, items);
      const defs = [];
      (insp.items || []).forEach(it => (it.defects || []).forEach(d => defs.push([d.id, insp.id, it.id, it.itemNo, d.code, d.name, d.en || (insp.tr && insp.tr['dname:' + d.id]) || '',
        d.cls, num_(d.qty), d.note || '', d.photoCount || 0, it.ncc || '', insp.customer || '', insp.date])));
      replaceChildren_('Loi', insp.id, defs);
      addMasterIfNew_('KhachHang', insp.customer, insp.customerName);
      (insp.items || []).forEach(it => addMasterIfNew_('NCC', it.ncc, it.ncc));
      return { folder: folder.getUrl() };
    });
  },

  /** Tải 1 ảnh lên Drive. Gửi lại cùng ID thì không tạo trùng. */
  uploadPhoto({ inspId, orderNo, customer, itemNo, photo, b64 }) {
    const ex = findRow_('Anh', photo.id);
    if (ex) return { fileId: ex.obj.FileId, url: ex.obj.Url };
    const folder = inspFolder_(inspId, orderNo, customer);
    const name = [itemNo, photo.group, (photo.label || '').replace(/[\\/:*?"<>|]/g, ''), photo.id].filter(String).join('_') + '.jpg';
    const file = folder.createFile(Utilities.newBlob(Utilities.base64Decode(b64), 'image/jpeg', name));
    withLock_(() => appendRow_('Anh', [photo.id, inspId, photo.itemId, itemNo, photo.group, photo.slot, photo.label || '', photo.defectId || '', new Date(photo.ts), file.getId(), file.getUrl()]));
    return { fileId: file.getId(), url: file.getUrl() };
  },

  deletePhoto({ id }) {
    return withLock_(() => {
      const r = findRow_('Anh', id); if (!r) return true;
      try { DriveApp.getFileById(r.obj.FileId).setTrashed(true); } catch (e) {}
      sheet_('Anh').deleteRow(r.row); return true;
    });
  },

  translate({ texts, source, target }) {
    const cache = CacheService.getScriptCache();
    return (texts || []).map(t => {
      if (!t) return '';
      const k = 'tr_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, t, Utilities.Charset.UTF_8));
      const hit = cache.get(k); if (hit) return hit;
      const out = LanguageApp.translate(t, source || 'vi', target || 'en');
      cache.put(k, out, 21600); return out;
    });
  },

  uploadReport({ inspId, orderNo, customer, lang, filename, b64 }) {
    const folder = inspFolder_(inspId, orderNo, customer);
    folder.getFilesByName(filename).hasNext() && trashByName_(folder, filename);
    const file = folder.createFile(Utilities.newBlob(Utilities.base64Decode(b64), 'application/pdf', filename));
    withLock_(() => {
      const r = findRow_('Phieu', inspId);
      if (r) sheet_('Phieu').getRange(r.row, TABS.Phieu.indexOf(lang === 'en' ? 'Bao_cao_EN' : 'Bao_cao_VI') + 1).setValue(file.getUrl());
    });
    return { url: file.getUrl(), fileId: file.getId() };
  },

  /** Danh sách phiếu gần đây (để xem trên máy khác) */
  list({ limit }) {
    return readTab_('Phieu').slice(-(limit || 50)).reverse().map(r => ({ id: r.ID, customer: r.Khach_hang, orderNo: r.Don_so, date: r.Ngay, result: r.Ket_qua, status: r.Trang_thai, vi: r.Bao_cao_VI, en: r.Bao_cao_EN }));
  }
};

/* ================= HÀM PHỤ ================= */
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function num_(v) { return v === '' || v == null || isNaN(+v) ? '' : +v; }
function ss_() { return SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SS_ID')); }
function sheet_(n) { return ss_().getSheetByName(n); }
function withLock_(fn) { const l = LockService.getScriptLock(); l.waitLock(30000); try { return fn(); } finally { l.releaseLock(); } }
function readTab_(n) {
  const v = sheet_(n).getDataRange().getValues(); const h = v.shift();
  return v.filter(r => r.join('') !== '').map(r => Object.fromEntries(h.map((k, i) => [k, r[i]])));
}
function writeTab_(n, rows) {
  const sh = sheet_(n); const w = TABS[n].length;
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, w).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, w).setValues(rows.map(r => r.slice(0, w)));
}
function findRow_(n, id) {
  const sh = sheet_(n); const f = sh.getRange('A:A').createTextFinder(String(id)).matchEntireCell(true).findNext();
  if (!f) return null;
  const row = f.getRow(); const vals = sh.getRange(row, 1, 1, TABS[n].length).getValues()[0];
  return { row, obj: Object.fromEntries(TABS[n].map((k, i) => [k, vals[i]])) };
}
function appendRow_(n, r) { sheet_(n).appendRow(r); }
function upsert_(n, id, r) {
  const f = findRow_(n, id);
  if (f) sheet_(n).getRange(f.row, 1, 1, r.length).setValues([r]); else appendRow_(n, r);
}
/** Xoá các dòng con của 1 phiếu (cột B = ID_Phieu) rồi ghi lại */
function replaceChildren_(n, parentId, rows) {
  const sh = sheet_(n); const last = sh.getLastRow();
  if (last > 1) {
    const col = sh.getRange(2, 2, last - 1, 1).getValues();
    for (let i = col.length - 1; i >= 0; i--) if (String(col[i][0]) === String(parentId)) sh.deleteRow(i + 2);
  }
  if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
}
/** Thư mục: ANA QC / 2026-12 / <Khách>_<Số đơn>_<ID> */
function inspFolder_(inspId, orderNo, customer, date) {
  const row = findRow_('Phieu', inspId);
  const m = row && String(row.obj.Thu_muc || '').match(/folders\/([\w-]+)/);
  if (m) { try { return DriveApp.getFolderById(m[1]); } catch (e) {} }
  const root = DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('FOLDER_ID'));
  const ym = (date || Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM')).slice(0, 7);
  const it = root.getFoldersByName(ym); const month = it.hasNext() ? it.next() : root.createFolder(ym);
  const name = [customer || 'KH', orderNo || 'NoOrder', inspId].join('_');
  const ex = month.getFoldersByName(name);
  return ex.hasNext() ? ex.next() : month.createFolder(name);
}
function trashByName_(folder, name) { const it = folder.getFilesByName(name); while (it.hasNext()) it.next().setTrashed(true); }
