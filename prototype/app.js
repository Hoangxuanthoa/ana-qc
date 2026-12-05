/* App kiểm hàng QC – Artex Nam An
 * Lưu trên máy (IndexedDB) trước, đồng bộ lên Google Sheets + Drive qua Apps Script khi có mạng.
 */
(() => {
'use strict';
const CFG = window.QC_CONFIG;
const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = (p = '') => p + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();
const pad = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const fmtDate = s => { if (!s) return ''; const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; };
const LS = {
  get(k, d) { try { const v = localStorage.getItem('anaqc.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('anaqc.' + k, JSON.stringify(v)); } catch (e) {} }
};

/* ---------- toast ---------- */
let toastT;
function toast(msg, ms = 2200) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms);
}

/* ---------- IndexedDB ---------- */
const DB = {
  db: null,
  open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('anaqc', 1);
      r.onupgradeneeded = () => {
        const db = r.result;
        db.createObjectStore('insp', { keyPath: 'id' });
        const p = db.createObjectStore('photos', { keyPath: 'id' });
        p.createIndex('insp', 'inspId');
      };
      r.onsuccess = () => { DB.db = r.result; res(); };
      r.onerror = () => rej(r.error);
    });
  },
  tx(store, mode, fn) {
    return new Promise((res, rej) => {
      const t = DB.db.transaction(store, mode); const s = t.objectStore(store);
      let out; const r = fn(s); if (r) r.onsuccess = () => { out = r.result; };
      t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
  },
  put: (st, v) => DB.tx(st, 'readwrite', s => s.put(v)),
  get: (st, k) => DB.tx(st, 'readonly', s => s.get(k)),
  del: (st, k) => DB.tx(st, 'readwrite', s => s.delete(k)),
  all: st => DB.tx(st, 'readonly', s => s.getAll()),
  photosOf: id => DB.tx('photos', 'readonly', s => s.index('insp').getAll(id))
};

/* ---------- settings / masters ---------- */
const S = Object.assign({ api: CFG.API_URL || '', key: '', user: '' }, LS.get('settings', {}));
const saveSettings = () => LS.set('settings', S);
(function readHashConfig() {
  const m = location.hash.match(/^#cfg=(.+)$/);
  if (!m) return;
  try {
    const c = JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(m[1])))));
    if (c.api) S.api = c.api; if (c.key) S.key = c.key; saveSettings();
  } catch (e) { console.warn('cfg', e); }
  history.replaceState(null, '', location.pathname);
})();
let M = LS.get('masters', null) || CFG.DEMO;
const demo = () => !S.api;

/* ---------- API ---------- */
async function api(action, data = {}, timeout = 60000) {
  if (!S.api) throw new Error('Chưa cấu hình máy chủ');
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(S.api, { method: 'POST', body: JSON.stringify({ key: S.key, action, data }), signal: ctl.signal, redirect: 'follow' });
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || 'Lỗi máy chủ');
    return j.data;
  } finally { clearTimeout(t); }
}
async function loadMasters() {
  if (demo()) return;
  try { const d = await api('bootstrap'); if (d && d.defects) { M = d; LS.set('masters', d); } }
  catch (e) { console.warn('bootstrap', e); }
}

/* ---------- AQL (giữ đúng bảng của app AppSheet cũ) ---------- */
const AQL = {
  sample(q) {
    q = +q || 0;
    const t = [[8, 2], [15, 3], [25, 5], [50, 8], [90, 13], [150, 20], [280, 32], [500, 50], [1200, 80], [3200, 125], [10000, 200], [35000, 315]];
    for (const [lim, n] of t) if (q <= lim) return n; return 500;
  },
  allow(n) {
    const ma = { 20: 1, 32: 2, 50: 3, 80: 5, 125: 7, 200: 10, 315: 14, 500: 21 };
    const mi = { 8: 1, 13: 1, 20: 2, 32: 3, 50: 5, 80: 7, 125: 10, 200: 14, 315: 21, 500: 21 };
    return { Cr: 0, Ma: ma[n] || 0, Mi: mi[n] || 0 };
  },
  eval(item) {
    const sample = AQL.sample(item.qty); const allow = AQL.allow(sample);
    const found = { Cr: 0, Ma: 0, Mi: 0 };
    (item.defects || []).forEach(d => { if (d.cls && found[d.cls] != null) found[d.cls] += (+d.qty || 0); });
    const pass = found.Cr <= allow.Cr && found.Ma <= allow.Ma && found.Mi <= allow.Mi;
    return { sample, allow, found, result: item.qty ? (pass ? 'PASS' : 'FAIL') : '' };
  }
};
function overall(insp) {
  if (insp.resultOverride && insp.resultOverride !== 'AUTO') return insp.resultOverride;
  if (!insp.items.length) return '';
  return insp.items.every(i => AQL.eval(i).result === 'PASS') ? 'PASS' : 'FAIL';
}

/* ---------- photos helpers ---------- */
const urlCache = new Map();
function thumbURL(p) {
  if (!urlCache.has(p.id)) urlCache.set(p.id, URL.createObjectURL(p.thumb || p.blob));
  return urlCache.get(p.id);
}
function loadImg(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}
function toBlob(canvas, q) { return new Promise(r => canvas.toBlob(r, 'image/jpeg', q)); }
async function resizeTo(src, w, h, max, q) {
  const s = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas'); c.width = Math.round(w * s); c.height = Math.round(h * s);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return { blob: await toBlob(c, q), w: c.width, h: c.height };
}
function blobToB64(b) {
  return new Promise(res => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(b); });
}
window.QC_UTIL = { loadImg, resizeTo, blobToB64, AQL, overall, esc };

/* ---------- state ---------- */
const st = { view: 'home', insp: null, photos: [] };
async function openInsp(id) {
  st.insp = await DB.get('insp', id);
  st.photos = (await DB.photosOf(id)).filter(p => !p.deleted);
  st.view = 'insp'; render();
}
async function saveInsp(dirty = true) {
  const i = st.insp; i.updatedAt = Date.now(); if (dirty) i.dirty = true;
  await DB.put('insp', i); Sync.kick();
}
const itemPhotos = itemId => st.photos.filter(p => p.itemId === itemId);

/* ======================================================
   RENDER
   ====================================================== */
const app = $('#app');
function render() {
  if (!S.user) return renderLogin();
  ({ home: renderHome, insp: renderInsp, finish: renderFinish, settings: renderSettings })[st.view]();
  Sync.paint();
}
function topbar(title, left = '', right = '') {
  return `<div class="top">${left}<h1>${esc(title)}</h1><span id="syncPill" class="sync"></span>${right}</div>`;
}

/* ---- login ---- */
function renderLogin() {
  app.innerHTML = `${topbar('Artex Nam An · Kiểm hàng')}
  <div class="page">
    <div class="card"><h3>Chọn tên người kiểm</h3>
      <p class="muted">Chỉ cần chọn một lần trên máy này.</p>
      ${(M.users || []).map(u => `<button class="li" data-user="${esc(u.name)}"><span class="grow t">${esc(u.name)}</span><span class="muted">${esc(u.email || '')}</span></button>`).join('')}
      <label class="f"><span>Hoặc nhập tên</span><input id="uName" placeholder="VD: Mr. Hong"></label>
      <button class="btn block" id="uOk">Tiếp tục</button>
    </div>
    ${demo() ? `<div class="card muted">Đang chạy chế độ thử, dữ liệu chỉ lưu trên máy này. Vào Cài đặt để kết nối Google Sheets.</div>` : ''}
  </div>`;
  app.querySelectorAll('[data-user]').forEach(b => b.onclick = () => { S.user = b.dataset.user; saveSettings(); render(); });
  $('#uOk').onclick = () => { const v = $('#uName').value.trim(); if (!v) return toast('Nhập tên người kiểm'); S.user = v; saveSettings(); render(); };
}

/* ---- home ---- */
async function renderHome() {
  const list = (await DB.all('insp')).sort((a, b) => b.updatedAt - a.updatedAt);
  app.innerHTML = `${topbar('Kiểm hàng QC', '', `<button class="ib" id="goSet" aria-label="Cài đặt">⚙</button>`)}
  <div class="page">
    <p class="muted" style="margin:0 0 12px">Xin chào <b>${esc(S.user)}</b>${demo() ? ' · chế độ thử' : ''}</p>
    ${list.length ? list.map(i => {
      const r = overall(i); const n = i.items.length;
      return `<button class="li" data-open="${i.id}">
        <span class="grow"><span class="t">${esc(i.customer || '—')} · ${esc(i.orderNo || 'Chưa có số đơn')}</span><br>
        <span class="muted">${i.type} · ${fmtDate(i.date)} · ${n} mã hàng · ${esc((i.inspectors || []).join(', '))}</span></span>
        ${i.status === 'done' ? `<span class="badge ${r === 'PASS' ? 'pass' : r === 'FAIL' ? 'fail' : 'pend'}">${r || '—'}</span>` : `<span class="badge draft">Nháp</span>`}
      </button>`;
    }).join('') : `<div class="empty">Chưa có phiếu kiểm nào.<br>Bấm nút bên dưới để bắt đầu.</div>`}
  </div>
  <div class="dock"><button class="btn block" id="newF">+ Phiếu kiểm Final</button></div>`;
  $('#goSet').onclick = () => { st.view = 'settings'; render(); };
  $('#newF').onclick = newInsp;
  app.querySelectorAll('[data-open]').forEach(b => b.onclick = () => openInsp(b.dataset.open));
  Sync.paint();
}
async function newInsp() {
  const d = new Date();
  const i = {
    id: `F${d.getFullYear() % 100}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${uid().slice(-6)}`,
    type: 'Final', status: 'draft', customer: '', customerName: '', sales: '', orderNo: '', pi: '', date: today(),
    inspectors: [S.user], totalQty: '', packedPct: '', remarks: '', resultOverride: 'AUTO', items: [],
    tbdhRef: '', tr: {}, reports: {}, createdAt: Date.now(), updatedAt: Date.now(), dirty: true
  };
  await DB.put('insp', i); st.insp = i; st.photos = []; st.view = 'insp'; render();
}

/* ---- inspection ---- */
function renderInsp() {
  const i = st.insp;
  const custOpts = (M.customers || []).map(c => `<option value="${esc(c.code)}">${esc(c.name && c.name !== c.code ? c.name : '')}</option>`).join('');
  app.innerHTML = `${topbar('Phiếu Final', `<button class="ib" id="back" aria-label="Quay lại">‹</button>`, `<button class="ib" id="more" aria-label="Thêm">⋯</button>`)}
  <div class="page">
    <div class="card">
      <h3>Thông tin chung</h3>
      <label class="f"><span>Khách hàng (chọn hoặc gõ mã mới)</span><input data-f="customer" list="dlCust" value="${esc(i.customer)}" autocapitalize="characters" autocomplete="off"><datalist id="dlCust">${custOpts}</datalist></label>
      <div class="row2">
        <label class="f"><span>Số đơn</span><input data-f="orderNo" value="${esc(i.orderNo)}" autocapitalize="characters"></label>
        <label class="f"><span>PI No</span><input data-f="pi" value="${esc(i.pi)}" autocapitalize="characters"></label>
      </div>
      <div class="row2">
        <label class="f"><span>Ngày kiểm</span><input type="date" data-f="date" value="${esc(i.date)}"></label>
        <label class="f"><span>Sales</span><input data-f="sales" value="${esc(i.sales)}"></label>
      </div>
      <div class="row2">
        <label class="f"><span>Tổng SL đơn</span><input type="number" inputmode="numeric" data-f="totalQty" value="${esc(i.totalQty)}"></label>
        <label class="f"><span>% đã đóng gói</span><input type="number" inputmode="decimal" data-f="packedPct" value="${esc(i.packedPct)}" placeholder="VD: 80"></label>
      </div>
      <label class="f" style="margin:0"><span>Người kiểm (cách nhau dấu phẩy)</span><input data-f="inspectors" value="${esc((i.inspectors || []).join(', '))}"></label>
    </div>
    <h3 style="margin:18px 2px 10px;font-size:15px">Mã hàng (${i.items.length})</h3>
    ${i.items.map((it, n) => {
      const a = AQL.eval(it); const ph = itemPhotos(it.id).length;
      return `<div class="item"><div class="h"><div class="grow"><b>${n + 1}. ${esc(it.itemNo || '—')}</b><br><span class="muted">${esc(nccName(it.ncc))}</span></div>
        ${a.result ? `<span class="badge ${a.result === 'PASS' ? 'pass' : 'fail'}">${a.result}</span>` : ''}</div>
        <div class="stats"><span>SL ${esc(it.qty || 0)}</span><span>Mẫu ${a.sample}</span><span>${ph} ảnh</span><span>${it.defects.length} lỗi</span>${missingGroups(it).length ? `<span style="color:var(--warn)">Thiếu: ${esc(missingGroups(it).join(', '))}</span>` : ''}</div>
        <div class="acts"><button data-edit="${it.id}">Sửa thông tin</button><button data-cap="${it.id}">Chụp ảnh</button></div></div>`;
    }).join('')}
    <button class="btn sec block" id="addItem">+ Thêm mã hàng</button>
  </div>
  <div class="dock"><button class="btn block" id="fin" ${i.items.length ? '' : 'disabled'}>Hoàn tất & báo cáo</button></div>`;

  app.querySelectorAll('[data-f]').forEach(el => el.onchange = () => {
    const f = el.dataset.f; let v = el.value;
    if (f === 'inspectors') v = v.split(',').map(s => s.trim()).filter(Boolean);
    if (f === 'customer') v = v.trim().toUpperCase();
    i[f] = v;
    if (f === 'customer') { const c = (M.customers || []).find(c => c.code === v); i.customerName = c ? c.name : ''; if (c && c.sales) { i.sales = c.sales; $('[data-f=sales]').value = c.sales; } }
    saveInsp();
  });
  $('#back').onclick = () => { st.view = 'home'; render(); };
  $('#more').onclick = inspMenu;
  $('#addItem').onclick = () => itemSheet(null);
  $('#fin').onclick = () => { st.view = 'finish'; render(); };
  app.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => itemSheet(b.dataset.edit));
  app.querySelectorAll('[data-cap]').forEach(b => b.onclick = () => Cap.open(b.dataset.cap));
}
const nccCode = t => { const s = (M.suppliers || []).find(x => x.name === t || x.code === t); return s ? s.code : t; };
const nccName = c => { const s = (M.suppliers || []).find(x => x.code === c); return s ? s.name : (c || 'Chưa chọn NCC'); };
function groupsOf(insp) { return CFG.GROUPS[insp.type] || CFG.GROUPS.Final; }
function missingGroups(it) {
  const ph = itemPhotos(it.id);
  return groupsOf(st.insp).filter(g => {
    const n = ph.filter(p => p.group === g.k).length;
    if (g.shots) return n < g.shots.length; return n < (g.min || 0);
  }).map(g => g.vi);
}

function sheet(title, body, foot, onMount) {
  const w = document.createElement('div'); w.className = 'scrim';
  w.innerHTML = `<div class="sheet"><div class="sh"><h2>${esc(title)}</h2><button class="btn ghost" data-x style="min-height:40px;padding:0 12px">Đóng</button></div><div class="sb">${body}</div>${foot ? `<div class="sf">${foot}</div>` : ''}</div>`;
  document.body.appendChild(w);
  const close = () => w.remove();
  w.querySelector('[data-x]').onclick = close;
  w.onclick = e => { if (e.target === w) close(); };
  onMount && onMount(w, close);
  return close;
}

function itemSheet(id) {
  const i = st.insp; const it = id ? i.items.find(x => x.id === id) : { id: uid('I'), itemNo: '', desc: '', qty: '', ncc: '', cartonSize: '', sampleCarton: '', note: '', defects: [] };
  const ncc = (M.suppliers || []).map(s => `<option value="${esc(s.name)}">${esc(s.code)}</option>`).join('');
  sheet(id ? 'Sửa mã hàng' : 'Thêm mã hàng', `
    <label class="f"><span>Mã hàng (Item no)</span><input id="fItem" value="${esc(it.itemNo)}" autocapitalize="characters"></label>
    <label class="f"><span>Mô tả</span><input id="fDesc" value="${esc(it.desc)}" placeholder="VD: Giỏ cói tròn D30"></label>
    <div class="row2">
      <label class="f"><span>Số lượng lô</span><input id="fQty" type="number" inputmode="numeric" value="${esc(it.qty)}"></label>
      <label class="f"><span>Số thùng mở kiểm</span><input id="fSC" type="number" inputmode="numeric" value="${esc(it.sampleCarton)}"></label>
    </div>
    <div id="aqlBox"></div>
    <label class="f" style="margin-top:12px"><span>Nhà cung cấp (chọn hoặc gõ tên mới)</span><input id="fNcc" list="dlNcc" value="${esc(nccName(it.ncc) === 'Chưa chọn NCC' ? '' : nccName(it.ncc))}" autocomplete="off"><datalist id="dlNcc">${ncc}</datalist></label>
    <label class="f"><span>Kích thước carton (D×R×C cm)</span><input id="fCS" value="${esc(it.cartonSize)}" placeholder="VD: 52x52x40"></label>
    <label class="f"><span>Ghi chú</span><textarea id="fNote">${esc(it.note)}</textarea></label>
    ${id ? `<button class="btn danger block" id="fDel">Xoá mã hàng</button>` : ''}`,
    `<button class="btn" id="fSave">${id ? 'Lưu' : 'Lưu & chụp ảnh'}</button>`,
    (w, close) => {
      const showAql = () => { const a = AQL.eval({ qty: $('#fQty', w).value, defects: it.defects });
        $('#aqlBox', w).innerHTML = `<div class="muted">Cỡ mẫu AQL: <b>${a.sample}</b> sp · Cho phép Cr ${a.allow.Cr} / Ma ${a.allow.Ma} / Mi ${a.allow.Mi}</div>`; };
      $('#fQty', w).oninput = showAql; showAql();
      $('#fSave', w).onclick = async () => {
        it.itemNo = $('#fItem', w).value.trim(); it.desc = $('#fDesc', w).value.trim(); it.qty = $('#fQty', w).value;
        it.sampleCarton = $('#fSC', w).value; it.ncc = nccCode($('#fNcc', w).value.trim()); it.cartonSize = $('#fCS', w).value.trim(); it.note = $('#fNote', w).value.trim();
        if (!it.itemNo) return toast('Nhập mã hàng');
        if (!id) i.items.push(it);
        await saveInsp(); close(); render();
        if (!id) Cap.open(it.id);
      };
      if (id) $('#fDel', w).onclick = async () => {
        if (!confirm('Xoá mã hàng này và toàn bộ ảnh của nó?')) return;
        i.items = i.items.filter(x => x.id !== id);
        for (const p of itemPhotos(id)) await removePhoto(p);
        await saveInsp(); close(); render();
      };
    });
}

function inspMenu() {
  sheet('Phiếu kiểm', `
    <p class="muted">Mã phiếu: <b>${esc(st.insp.id)}</b></p>
    <button class="btn danger block" id="delInsp">Xoá phiếu này</button>`, '', (w, close) => {
    $('#delInsp', w).onclick = async () => {
      if (!confirm('Xoá phiếu kiểm và toàn bộ ảnh trên máy? (Dữ liệu đã đồng bộ lên Sheet vẫn giữ)')) return;
      for (const p of await DB.photosOf(st.insp.id)) await DB.del('photos', p.id);
      await DB.del('insp', st.insp.id); close(); st.view = 'home'; render();
    };
  });
}

async function removePhoto(p) {
  const idx = st.photos.indexOf(p); if (idx >= 0) st.photos.splice(idx, 1);
  if (p.synced) { p.deleted = true; p.blob = null; await DB.put('photos', p); }
  else await DB.del('photos', p.id);
  Sync.kick();
}

/* ======================================================
   CAPTURE – camera mở liên tục, chạm nhóm rồi bấm chụp
   ====================================================== */
const Cap = {
  el: null, stream: null, itemId: null, gi: 0, defectId: null, busy: false,
  get item() { return st.insp.items.find(x => x.id === this.itemId); },
  get groups() { return groupsOf(st.insp); },
  get isDef() { return this.gi === this.groups.length; },
  async open(itemId) {
    this.itemId = itemId; this.defectId = null;
    // nhảy tới nhóm đầu tiên còn thiếu
    const miss = this.groups.findIndex(g => { const n = itemPhotos(itemId).filter(p => p.group === g.k).length; return g.shots ? n < g.shots.length : n < (g.min || 1); });
    this.gi = miss < 0 ? 0 : miss;
    const el = document.createElement('div'); el.className = 'cap'; this.el = el;
    el.innerHTML = `
      <div class="vf"><video playsinline muted autoplay></video><div class="flash"></div>
        <div class="ctop"><button class="ib" data-a="close" aria-label="Đóng">✕</button><div class="ti"></div>
          <button class="ib" data-a="lib" aria-label="Chọn ảnh có sẵn">⧉</button><button class="ib hidden" data-a="torch" aria-label="Đèn">ϟ</button></div>
        <div class="shot"></div>
        <div class="ctrl"><button class="last" data-a="view"></button><button class="shut" data-a="shoot" aria-label="Chụp"><i></i></button><button class="nx" data-a="next">Tiếp ›</button></div>
      </div>
      <div class="panel"><div class="chips"></div><div class="defarea"></div><div class="strip"></div></div>`;
    document.body.appendChild(el);
    el.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) this.act(b.dataset.a, b); });
    this.paint();
    await this.start();
  },
  async start() {
    const v = this.el.querySelector('video');
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } } });
      v.srcObject = this.stream; await v.play().catch(() => {});
      const tr = this.stream.getVideoTracks()[0]; const caps = tr.getCapabilities ? tr.getCapabilities() : {};
      if (caps.torch) this.el.querySelector('[data-a=torch]').classList.remove('hidden');
    } catch (e) {
      console.warn(e);
      const d = document.createElement('div'); d.className = 'camerr';
      d.innerHTML = `<div>Không mở được camera trực tiếp.<br><span style="opacity:.75;font-size:13px">Cho phép quyền Camera cho trang này trong Cài đặt Safari, hoặc dùng nút bên dưới.</span><br><br>
        <button class="btn" data-a="native">Chụp bằng camera iPhone</button></div>`;
      this.el.querySelector('.vf').appendChild(d);
    }
  },
  close() {
    if (this.stream) this.stream.getTracks().forEach(t => t.stop());
    this.stream = null; this.el && this.el.remove(); this.el = null; render();
  },
  /* tấm tiếp theo trong nhóm có thứ tự */
  nextSlot(g) {
    if (!g.shots) return null;
    const used = new Set(itemPhotos(this.itemId).filter(p => p.group === g.k).map(p => p.slot));
    for (let i = 0; i < g.shots.length; i++) if (!used.has(i)) return i;
    return null;
  },
  paint() {
    const el = this.el; if (!el) return; const it = this.item; const G = this.groups; const ph = itemPhotos(this.itemId);
    el.querySelector('.ti').innerHTML = `<b>${esc(it.itemNo)}</b>${esc(st.insp.customer || '')} · ${esc(st.insp.orderNo || '')}`;
    // chips
    el.querySelector('.chips').innerHTML = G.map((g, i) => {
      const n = ph.filter(p => p.group === g.k).length; const done = g.shots ? n >= g.shots.length : n >= (g.min || 1);
      return `<button class="chip ${i === this.gi ? 'on' : ''} ${done ? 'done' : ''}" data-a="g" data-i="${i}">${esc(g.vi)}<span class="n">${g.shots ? `${Math.min(n, g.shots.length)}/${g.shots.length}` : n}</span></button>`;
    }).join('') + `<button class="chip def ${this.isDef ? 'on' : ''}" data-a="g" data-i="${G.length}">Lỗi<span class="n">${it.defects.length}</span></button>`;
    const on = el.querySelector('.chip.on'); on && on.scrollIntoView({ inline: 'center', block: 'nearest' });
    // label
    const shot = el.querySelector('.shot'); const shut = el.querySelector('.shut');
    shut.classList.toggle('def', this.isDef);
    let list;
    if (this.isDef) {
      const d = it.defects.find(x => x.id === this.defectId);
      shot.innerHTML = d ? `Lỗi: ${esc(d.name || 'chưa chọn')}<small>ảnh ${ph.filter(p => p.defectId === d.id).length + 1}</small>` : 'Chụp ảnh lỗi mới';
      list = d ? ph.filter(p => p.defectId === d.id) : [];
      this.paintDef();
    } else {
      const g = G[this.gi]; const s = this.nextSlot(g); const n = ph.filter(p => p.group === g.k).length;
      shot.innerHTML = g.shots ? (s == null ? `${esc(g.vi)} · đủ ${g.shots.length} ảnh ✓` : `${esc(g.vi)} · ${esc(g.shots[s][0])}<small>${s + 1}/${g.shots.length}</small>`) : `${esc(g.vi)}<small>ảnh ${n + 1}</small>`;
      list = ph.filter(p => p.group === g.k);
      el.querySelector('.defarea').innerHTML = '';
    }
    el.querySelector('.nx').textContent = this.isDef ? 'Xong' : 'Tiếp ›';
    el.querySelector('.strip').innerHTML = list.length ? list.map(p => `<button class="th ${p.synced ? '' : 'up'}" data-a="pv" data-id="${p.id}" style="background-image:url(${thumbURL(p)})"><small>${esc(p.label || '')}</small></button>`).join('')
      : `<span class="hint">${this.isDef ? 'Chụp ảnh lỗi trước, rồi chọn tên lỗi.' : 'Chưa có ảnh trong nhóm này.'}</span>`;
    const last = ph[ph.length - 1]; const lb = el.querySelector('.last');
    lb.style.backgroundImage = last ? `url(${thumbURL(last)})` : ''; lb.innerHTML = ph.length ? `<span>${ph.length}</span>` : '';
  },
  paintDef() {
    const it = this.item; const d = it.defects.find(x => x.id === this.defectId);
    const others = it.defects.filter(x => x.id !== this.defectId);
    this.el.querySelector('.defarea').innerHTML = `
      ${d ? `<div class="defbar"><div class="grow" data-a="pick"><b>${esc(d.name || 'Chạm để chọn tên lỗi')}</b>${d.cls ? `<span class="cls ${d.cls}">${d.cls}</span>` : ''} <span style="opacity:.6;font-size:12px">đổi</span></div>
        <div class="step"><button data-a="qm">−</button><span>${d.qty}</span><button data-a="qp">+</button></div></div>` : ''}
      <div class="chips">${d ? `<button class="chip" data-a="newdef">+ Lỗi mới</button>` : ''}${others.map(o => `<button class="chip" data-a="seldef" data-id="${o.id}">${esc(o.name || 'Chưa chọn')} ×${o.qty}</button>`).join('')}</div>`;
  },
  async act(a, b) {
    const it = this.item;
    if (a === 'close') return this.close();
    if (a === 'g') { this.gi = +b.dataset.i; this.defectId = null; return this.paint(); }
    if (a === 'next') { if (this.isDef) return this.close(); this.gi++; this.defectId = null; return this.paint(); }
    if (a === 'shoot') return this.shoot();
    if (a === 'native' || a === 'lib') return this.pickFiles(a === 'native');
    if (a === 'torch') { const tr = this.stream && this.stream.getVideoTracks()[0]; if (tr) { this.torch = !this.torch; tr.applyConstraints({ advanced: [{ torch: this.torch }] }).catch(() => {}); } return; }
    if (a === 'pv') return this.viewer(b.dataset.id);
    if (a === 'view') { const ph = itemPhotos(this.itemId); if (ph.length) this.viewer(ph[ph.length - 1].id); return; }
    const d = it.defects.find(x => x.id === this.defectId);
    if (a === 'pick' && d) return this.picker(d);
    if (a === 'qm' && d) { d.qty = Math.max(1, d.qty - 1); await saveInsp(); return this.paint(); }
    if (a === 'qp' && d) { d.qty++; await saveInsp(); return this.paint(); }
    if (a === 'newdef') { this.defectId = null; toast('Chụp ảnh lỗi tiếp theo'); return this.paint(); }
    if (a === 'seldef') { this.defectId = b.dataset.id; return this.paint(); }
  },
  async shoot() {
    if (this.busy) return; const v = this.el.querySelector('video');
    if (!this.stream || v.readyState < 2 || !v.videoWidth) return this.pickFiles(true);
    this.busy = true;
    const fl = this.el.querySelector('.flash'); fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go');
    try {
      const big = await resizeTo(v, v.videoWidth, v.videoHeight, CFG.PHOTO_MAX, CFG.PHOTO_QUALITY);
      const th = await resizeTo(v, v.videoWidth, v.videoHeight, 240, 0.7);
      await this.addPhoto(big, th.blob);
    } finally { this.busy = false; }
  },
  async pickFiles(native) {
    const inp = $('#fileIn');
    if (native) inp.setAttribute('capture', 'environment'); else inp.removeAttribute('capture');
    inp.value = '';
    inp.onchange = async () => {
      for (const f of inp.files) {
        const url = URL.createObjectURL(f);
        try { const img = await loadImg(url);
          const big = await resizeTo(img, img.naturalWidth, img.naturalHeight, CFG.PHOTO_MAX, CFG.PHOTO_QUALITY);
          const th = await resizeTo(img, img.naturalWidth, img.naturalHeight, 240, 0.7);
          await this.addPhoto(big, th.blob);
        } finally { URL.revokeObjectURL(url); }
      }
    };
    inp.click();
  },
  async addPhoto(big, thumb) {
    const it = this.item; const G = this.groups;
    const p = { id: uid('P'), inspId: st.insp.id, itemId: it.id, ts: Date.now(), blob: big.blob, thumb, w: big.w, h: big.h, synced: false, slot: null, defectId: null };
    let advance = false, openPicker = false; // advance: nhóm có thứ tự đã đủ tấm
    if (this.isDef) {
      let d = it.defects.find(x => x.id === this.defectId);
      if (!d) { d = { id: uid('D'), code: '', name: '', en: '', cls: '', qty: 1, note: '' }; it.defects.push(d); this.defectId = d.id; openPicker = true; }
      p.group = 'defect'; p.defectId = d.id; p.label = d.name || 'Lỗi'; p.labelEn = d.en || 'Defect';
    } else {
      const g = G[this.gi]; p.group = g.k;
      const s = this.nextSlot(g);
      if (g.shots && s != null) { p.slot = s; p.label = g.shots[s][0]; p.labelEn = g.shots[s][1]; }
      else { const n = itemPhotos(it.id).filter(x => x.group === g.k).length + 1; p.slot = n - 1; p.label = `${g.vi} ${n}`; p.labelEn = `${g.en} ${n}`; }
    }
    await DB.put('photos', p); st.photos.push(p);
    // nhóm có thứ tự: đủ tấm thì tự sang nhóm kế
    if (!this.isDef) { const g = G[this.gi]; if (g.shots && this.nextSlot(g) == null) { advance = true; } else advance = false; }
    await saveInsp();
    this.paint();
    if (openPicker) this.picker(it.defects.find(x => x.id === this.defectId));
    if (advance && this.gi < G.length - 1) setTimeout(() => { this.gi++; this.paint(); toast(`Xong ${G[this.gi - 1].vi} → ${G[this.gi].vi}`, 1400); }, 450);
    Sync.kick();
  },
  picker(d) {
    const recent = LS.get('recentDefects', []);
    const all = (M.defects || []).slice().sort((a, b) => { const ra = recent.indexOf(a.code), rb = recent.indexOf(b.code); return (ra < 0 ? 999 : ra) - (rb < 0 ? 999 : rb); });
    const row = x => `<button class="d" data-code="${esc(x.code)}"><span class="cls ${esc(x.cls)}">${esc(x.cls)}</span><span class="grow">${esc(x.name)}<br><span class="muted">${esc(x.group || '')}${x.en ? ' · ' + esc(x.en) : ''}</span></span></button>`;
    sheet('Chọn tên lỗi', `<input id="dq" placeholder="Tìm lỗi..." autocomplete="off"><div class="dlist" id="dl" style="margin-top:8px">${all.map(row).join('')}</div>
      <label class="f" style="margin-top:14px"><span>Ghi chú lỗi (tuỳ chọn)</span><input id="dn" value="${esc(d.note || '')}"></label>`, '', (w, close) => {
      const q = $('#dq', w);
      const fold = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0111/g, 'd');
      q.oninput = () => { const s = fold(q.value);
        $('#dl', w).innerHTML = all.filter(x => fold(x.name + ' ' + x.code + ' ' + (x.en || '') + ' ' + (x.group || '')).includes(s)).map(row).join(''); };
      $('#dl', w).onclick = async e => {
        const b = e.target.closest('[data-code]'); if (!b) return;
        const x = all.find(y => y.code === b.dataset.code);
        Object.assign(d, { code: x.code, name: x.name, en: x.en || '', cls: x.cls }); d.note = $('#dn', w).value.trim();
        itemPhotos(this.itemId).filter(p => p.defectId === d.id).forEach(p => { p.label = x.name; p.labelEn = x.en || x.name; DB.put('photos', p); });
        LS.set('recentDefects', [x.code, ...recent.filter(c => c !== x.code)].slice(0, 12));
        await saveInsp(); close(); this.paint();
      };
    });
  },
  viewer(id) {
    const p = st.photos.find(x => x.id === id); if (!p) return;
    const v = document.createElement('div'); v.className = 'viewer';
    const url = URL.createObjectURL(p.blob || p.thumb);
    v.innerHTML = `<div class="vt">${esc(p.label || '')}</div><img src="${url}" alt=""><div class="vb"><button class="btn danger" data-d>Xoá / chụp lại</button><button class="btn ghost" data-c>Đóng</button></div>`;
    document.body.appendChild(v);
    const close = () => { URL.revokeObjectURL(url); v.remove(); };
    v.querySelector('[data-c]').onclick = close;
    v.querySelector('[data-d]').onclick = async () => {
      await removePhoto(p);
      if (p.defectId) { const d = this.item.defects.find(x => x.id === p.defectId); if (d && !itemPhotos(this.itemId).some(x => x.defectId === d.id)) { /* giữ lỗi, chỉ xoá ảnh */ } }
      const gi = this.groups.findIndex(g => g.k === p.group); if (gi >= 0) this.gi = gi;
      await saveInsp(); close(); this.paint();
    };
  }
};

/* ======================================================
   FINISH – tổng kết, xuất báo cáo
   ====================================================== */
function renderFinish() {
  const i = st.insp; const r = overall(i);
  const warn = i.items.map(it => ({ it, m: missingGroups(it), und: it.defects.filter(d => !d.code).length })).filter(x => x.m.length || x.und);
  app.innerHTML = `${topbar('Hoàn tất phiếu', `<button class="ib" id="back">‹</button>`)}
  <div class="page">
    <div class="card"><h3>Kết quả AQL từng mã hàng</h3>
      <table class="sum"><thead><tr><th>Mã hàng</th><th>Mẫu</th><th>Cr</th><th>Ma</th><th>Mi</th><th>KQ</th></tr></thead><tbody>
      ${i.items.map(it => { const a = AQL.eval(it); const c = k => `<span style="${a.found[k] > a.allow[k] ? 'color:var(--bad);font-weight:700' : ''}">${a.found[k]}/${a.allow[k]}</span>`;
        return `<tr><td>${esc(it.itemNo)}</td><td>${a.sample}</td><td>${c('Cr')}</td><td>${c('Ma')}</td><td>${c('Mi')}</td><td><span class="badge ${a.result === 'PASS' ? 'pass' : 'fail'}">${a.result || '—'}</span></td></tr>`; }).join('')}
      </tbody></table>
      <p class="muted" style="margin:8px 0 0">Số lỗi tìm thấy / số lỗi cho phép.</p>
    </div>
    ${warn.length ? `<div class="card" style="border-color:#f0c77a;background:#fffaf0"><h3>Cần kiểm tra lại</h3>${warn.map(x => `<div class="muted" style="margin:4px 0"><b>${esc(x.it.itemNo)}</b>: ${x.m.length ? 'thiếu ảnh ' + esc(x.m.join(', ')) : ''}${x.und ? ` · ${x.und} lỗi chưa chọn tên` : ''}</div>`).join('')}<p class="muted">Vẫn xuất báo cáo được nếu anh/chị chắc chắn.</p></div>` : ''}
    <div class="card"><h3>Kết luận chung</h3>
      <div class="seg" id="seg">${['AUTO', 'PASS', 'FAIL', 'PENDING'].map(v => `<button data-v="${v}" class="${(i.resultOverride || 'AUTO') === v ? 'on' : ''}">${v === 'AUTO' ? 'Tự động' : v === 'PENDING' ? 'Chờ duyệt' : v}</button>`).join('')}</div>
      <p style="margin:12px 0 4px">Kết quả: <span class="badge ${r === 'PASS' ? 'pass' : r === 'FAIL' ? 'fail' : 'pend'}" style="font-size:15px">${r || '—'}</span></p>
      <label class="f" style="margin-top:12px"><span>Nhận xét chung (gõ tiếng Việt, bản tiếng Anh sẽ tự dịch)</span><textarea id="rem">${esc(i.remarks)}</textarea></label>
    </div>
    <div class="card"><h3>Báo cáo PDF</h3>
      <div id="rep">${repLinks(i)}</div>
      <div class="progress hidden" id="pg"><i></i></div><p class="muted hidden" id="pgt"></p>
      <div class="row2" style="margin-top:10px"><button class="btn" data-lang="vi">PDF tiếng Việt</button><button class="btn" data-lang="en">PDF English</button></div>
    </div>
  </div>`;
  $('#back').onclick = () => { st.view = 'insp'; render(); };
  $('#seg').onclick = async e => { const b = e.target.closest('[data-v]'); if (!b) return; i.resultOverride = b.dataset.v; await saveInsp(); render(); };
  $('#rem').onchange = async e => { i.remarks = e.target.value; delete i.tr['remarks']; await saveInsp(); };
  app.querySelectorAll('[data-lang]').forEach(b => b.onclick = () => makeReport(b.dataset.lang));
}
function repLinks(i) {
  return ['vi', 'en'].filter(l => i.reports && i.reports[l]).map(l => `<p style="margin:4px 0"><a href="${esc(i.reports[l])}" target="_blank" rel="noopener">Mở báo cáo ${l === 'vi' ? 'tiếng Việt' : 'English'} trên Drive</a></p>`).join('');
}

/* dịch các đoạn tiếng Việt do QC gõ sang tiếng Anh, lưu lại để không dịch lại */
async function ensureEnglish(i) {
  i.tr = i.tr || {};
  const need = [];
  const add = (key, text) => { if (text && !i.tr[key]) need.push({ key, text }); };
  add('remarks', i.remarks);
  i.items.forEach(it => { add('desc:' + it.id, it.desc); add('note:' + it.id, it.note); it.defects.forEach(d => { add('dnote:' + d.id, d.note); if (!d.en) add('dname:' + d.id, d.name); }); });
  const list = need.filter(n => n.text);
  if (!list.length) return true;
  if (demo() || !navigator.onLine) return false;
  const out = await api('translate', { texts: list.map(n => n.text) });
  list.forEach((n, k) => { i.tr[n.key] = out[k] || n.text; });
  await saveInsp(false);
  return true;
}

async function makeReport(lang) {
  const i = st.insp; const pg = $('#pg'), pgt = $('#pgt');
  const prog = (f, t) => { pg.classList.remove('hidden'); pgt.classList.remove('hidden'); pg.firstChild.style.width = Math.round(f * 100) + '%'; pgt.textContent = t; };
  app.querySelectorAll('[data-lang]').forEach(b => b.disabled = true);
  try {
    i.remarks = $('#rem').value;
    if (lang === 'en') { prog(0.02, 'Đang dịch sang tiếng Anh...'); const ok = await ensureEnglish(i).catch(e => { console.warn(e); return false; }); if (!ok) toast('Chưa dịch được (không có mạng/chưa kết nối). Ghi chú giữ tiếng Việt.', 3500); }
    i.status = 'done'; await saveInsp();
    const photos = (await DB.photosOf(i.id)).filter(p => !p.deleted && p.blob);
    const blob = await window.QC_REPORT.build(i, photos, lang, M, prog);
    const name = `${i.type}_${(i.customer || 'KH')}_${(i.orderNo || i.id)}_${lang.toUpperCase()}.pdf`.replace(/[^\w.\-]+/g, '_');
    prog(1, `Xong · ${(blob.size / 1048576).toFixed(1)} MB`);
    const file = new File([blob], name, { type: 'application/pdf' });
    showPdf(file);
    if (!demo()) {
      pgt.textContent += ' · đang lưu lên Drive...';
      try {
        const r = await api('uploadReport', { inspId: i.id, orderNo: i.orderNo, customer: i.customer, lang, filename: name, b64: await blobToB64(blob) }, 180000);
        i.reports = i.reports || {}; i.reports[lang] = r.url; await saveInsp();
        $('#rep').innerHTML = repLinks(i); pgt.textContent = 'Đã lưu báo cáo lên Drive.';
      } catch (e) { pgt.textContent = 'Chưa lưu được lên Drive: ' + e.message; }
    }
  } catch (e) { console.error(e); toast('Lỗi tạo báo cáo: ' + e.message, 4000); }
  finally { app.querySelectorAll('[data-lang]').forEach(b => b.disabled = false); }
}
function showPdf(file) {
  const url = URL.createObjectURL(file);
  sheet('Báo cáo đã tạo', `<p><b>${esc(file.name)}</b></p><p class="muted">${(file.size / 1048576).toFixed(1)} MB</p>`,
    `<a class="btn ghost" href="${url}" target="_blank" rel="noopener" download="${esc(file.name)}">Mở PDF</a><button class="btn" id="shr">Chia sẻ</button>`, (w) => {
      $('#shr', w).onclick = async () => {
        try { if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title: file.name }); else toast('Máy không hỗ trợ chia sẻ, hãy bấm Mở PDF'); }
        catch (e) { if (e.name !== 'AbortError') toast(e.message); }
      };
    });
}

/* ---- settings ---- */
function renderSettings() {
  app.innerHTML = `${topbar('Cài đặt', `<button class="ib" id="back">‹</button>`)}
  <div class="page">
    <div class="card"><h3>Người kiểm</h3><p>${esc(S.user)}</p><button class="btn ghost" id="chUser">Đổi người kiểm</button></div>
    <div class="card"><h3>Kết nối Google Sheets</h3>
      <label class="f"><span>Link Web App Apps Script (…/exec)</span><input id="sApi" value="${esc(S.api)}" placeholder="https://script.google.com/macros/s/.../exec"></label>
      <label class="f"><span>Mã bảo mật (API key)</span><input id="sKey" value="${esc(S.key)}"></label>
      <div class="row2"><button class="btn" id="sSave">Lưu & kiểm tra</button><button class="btn sec" id="sReload">Tải lại danh mục</button></div>
      <p class="muted" id="sMsg">${demo() ? 'Đang chạy chế độ thử.' : `Danh mục: ${(M.customers || []).length} khách hàng, ${(M.suppliers || []).length} NCC, ${(M.defects || []).length} lỗi.`}</p>
    </div>
    <div class="card"><h3>Dung lượng trên máy</h3><p class="muted" id="quota">Đang tính...</p>
      <button class="btn ghost" id="clean">Xoá ảnh đã đồng bộ của phiếu đã hoàn tất</button></div>
  </div>`;
  $('#back').onclick = () => { st.view = 'home'; render(); };
  $('#chUser').onclick = () => { S.user = ''; saveSettings(); render(); };
  $('#sSave').onclick = async () => {
    S.api = $('#sApi').value.trim(); S.key = $('#sKey').value.trim(); saveSettings();
    if (!S.api) { M = CFG.DEMO; $('#sMsg').textContent = 'Đã chuyển về chế độ thử.'; return; }
    $('#sMsg').textContent = 'Đang kiểm tra...';
    try { await api('ping'); await loadMasters(); $('#sMsg').textContent = `Kết nối tốt. ${M.customers.length} khách hàng, ${M.suppliers.length} NCC, ${M.defects.length} lỗi.`; Sync.kick(); }
    catch (e) { $('#sMsg').textContent = 'Lỗi: ' + e.message; }
  };
  $('#sReload').onclick = async () => { await loadMasters(); render(); toast('Đã tải lại danh mục'); };
  $('#clean').onclick = async () => {
    const done = new Set((await DB.all('insp')).filter(x => x.status === 'done' && !x.dirty).map(x => x.id)); let n = 0;
    for (const p of await DB.all('photos')) if (p.synced && done.has(p.inspId) && p.blob) { p.blob = null; await DB.put('photos', p); n++; }
    toast(`Đã giải phóng ${n} ảnh (vẫn còn trên Drive)`);
  };
  if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(e => { $('#quota').textContent = `Đang dùng ${(e.usage / 1048576).toFixed(0)} MB / ${(e.quota / 1048576).toFixed(0)} MB`; });
}

/* ======================================================
   SYNC – đẩy ảnh và phiếu lên Apps Script
   ====================================================== */
const Sync = {
  running: false, pending: 0, err: '', timer: null,
  kick() { clearTimeout(this.timer); this.timer = setTimeout(() => this.run(), 800); },
  paint() {
    const el = $('#syncPill'); if (!el) return;
    if (demo()) { el.className = 'sync off'; el.textContent = 'Chế độ thử'; return; }
    if (!navigator.onLine) { el.className = 'sync off'; el.textContent = `Mất mạng${this.pending ? ' · chờ ' + this.pending : ''}`; return; }
    if (this.pending) { el.className = 'sync busy'; el.textContent = `Đang tải ${this.pending}`; return; }
    el.className = 'sync ok'; el.textContent = this.err ? 'Lỗi đồng bộ' : 'Đã đồng bộ';
    el.title = this.err;
  },
  async run() {
    if (this.running || demo()) return this.paint();
    this.running = true;
    try {
      const photos = await DB.all('photos'); const insps = await DB.all('insp');
      const todo = photos.filter(p => (!p.synced && !p.deleted) || (p.deleted && p.synced));
      this.pending = todo.length + insps.filter(i => i.dirty).length; this.paint();
      if (!navigator.onLine) return;
      // phiếu trước (để có thư mục), rồi tới ảnh
      for (const i of insps.filter(i => i.dirty)) {
        const stamp = i.updatedAt;
        const photosMeta = photos.filter(p => p.inspId === i.id && !p.deleted);
        await api('saveInspection', { insp: slim(i, photosMeta) });
        const cur = await DB.get('insp', i.id); if (cur && cur.updatedAt === stamp) { cur.dirty = false; await DB.put('insp', cur); if (st.insp && st.insp.id === cur.id) st.insp.dirty = false; }
        this.pending--; this.paint();
      }
      if (insps.some(i => i.dirty)) loadMasters(); // máy chủ có thể vừa thêm KH/NCC mới
      for (const p of todo.sort((a, b) => a.ts - b.ts)) {
        if (p.deleted) { await api('deletePhoto', { id: p.id }); await DB.del('photos', p.id); }
        else {
          const i = insps.find(x => x.id === p.inspId); if (!i) { await DB.del('photos', p.id); continue; }
          const it = i.items.find(x => x.id === p.itemId) || {};
          const r = await api('uploadPhoto', { inspId: i.id, orderNo: i.orderNo, customer: i.customer, itemNo: it.itemNo || '', photo: { id: p.id, itemId: p.itemId, group: p.group, slot: p.slot, label: p.label, defectId: p.defectId, ts: p.ts }, b64: await blobToB64(p.blob) }, 120000);
          const cur = await DB.get('photos', p.id); if (cur) { cur.synced = true; cur.fileId = r.fileId; cur.url = r.url; await DB.put('photos', cur); }
          const mem = st.photos.find(x => x.id === p.id); if (mem) mem.synced = true;
          if (Cap.el) Cap.paint();
        }
        this.pending--; this.paint();
      }
      this.err = '';
    } catch (e) { this.err = e.message; console.warn('sync', e); setTimeout(() => this.kick(), 15000); }
    finally { this.running = false; this.pending = Math.max(0, this.pending); this.paint(); }
  }
};
function slim(i, photos) {
  const copy = JSON.parse(JSON.stringify(i)); delete copy.dirty;
  copy.result = overall(i);
  copy.items.forEach(it => { const a = AQL.eval(it); Object.assign(it, { sampleSize: a.sample, allow: a.allow, found: a.found, result: a.result, photoCount: photos.filter(p => p.itemId === it.id).length });
    it.defects.forEach(d => { d.photoCount = photos.filter(p => p.defectId === d.id).length; }); });
  return copy;
}
addEventListener('online', () => Sync.kick());
addEventListener('offline', () => Sync.paint());
setInterval(() => Sync.kick(), 30000);

/* ---------- boot ---------- */
(async () => {
  await DB.open();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  render();
  await loadMasters(); if (st.view === 'home') render();
  Sync.kick();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
window.QC_APP = { st, DB, Sync, Cap };
})();
