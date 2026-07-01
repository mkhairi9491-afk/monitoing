/**
 * MONITORING DASHBOARD — Core App JS (Backend Mode)
 */

const CONFIG = {
  SESSION_KEY: 'mon_session',
  API_URL: window.location.origin + '/api'
};

const APP = { session: null };

// ========================= SESSION =========================
function loadSession() {
  try {
    const s = sessionStorage.getItem(CONFIG.SESSION_KEY);
    if (s) APP.session = JSON.parse(s);
  } catch(e) {}
}
function saveSession(user) {
  APP.session = user;
  sessionStorage.setItem(CONFIG.SESSION_KEY, JSON.stringify(user));
}
function clearSession() {
  APP.session = null;
  sessionStorage.removeItem(CONFIG.SESSION_KEY);
}
function isLoggedIn() { return !!APP.session; }
function requireAuth() {
  if (!isLoggedIn()) { window.location.href = 'index.html'; return false; }
  return true;
}

// ========================= API FETCH HELPERS =========================
async function fetchAPI(endpoint, options = {}) {
  const url = CONFIG.API_URL + endpoint;
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Server error');
  return data;
}

// ========================= MASTER DATA =========================
async function getMasterDataAsync(sheetName) {
  try { return await fetchAPI(`/master/${sheetName}`); }
  catch(e) { console.error(e); return []; }
}
async function addMasterRecord(sheetName, record) {
  return await fetchAPI(`/master/${sheetName}`, { method: 'POST', body: JSON.stringify(record) });
}
async function editMasterRecord(sheetName, index, record) {
  return await fetchAPI(`/master/${sheetName}/${index}`, { method: 'PUT', body: JSON.stringify(record) });
}
async function deleteMasterRecord(sheetName, index) {
  return await fetchAPI(`/master/${sheetName}/${index}`, { method: 'DELETE' });
}

// ========================= LOGIN / REGISTER =========================
async function doLogin(username, password) {
  return await fetchAPI('/login', { method: 'POST', body: JSON.stringify({ username, password }) });
}
async function doRegister(username, password, nama) {
  return await fetchAPI('/register', { method: 'POST', body: JSON.stringify({ username, password, nama }) });
}
async function approveUser(index) {
  return await fetchAPI(`/users/approve/${index}`, { method: 'POST' });
}

// ========================= IMPORT =========================
async function uploadFile(type, file, progressCb) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${CONFIG.API_URL}/upload/${type}`, true);
    xhr.upload.onprogress = e => {
      if (e.lengthComputable) {
        const p = Math.round((e.loaded / e.total) * 100);
        progressCb?.(p, `Mengunggah... ${p}%`);
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        progressCb?.(100, 'Selesai!');
        resolve(JSON.parse(xhr.responseText));
      } else {
        const err = JSON.parse(xhr.responseText);
        reject(new Error(err.error || 'Upload gagal'));
      }
    };
    xhr.onerror = () => reject(new Error('Network error'));
    const fd = new FormData();
    fd.append('file', file);
    xhr.send(fd);
  });
}

// ========================= DASHBOARD =========================
async function getDashboardAggregates(params = {}) {
  const query = new URLSearchParams(params).toString();
  return await fetchAPI(`/dashboard?${query}`);
}
async function getDashboardFilters() {
  return await fetchAPI(`/dashboard/filters`);
}
async function getInquiryMeta() {
  return await fetchAPI('/raw/inquiry/meta').catch(()=>null);
}
async function getSelloutMeta() {
  return await fetchAPI('/raw/sellout/meta').catch(()=>null);
}

// ========================= AGGREGATION & UTILS (for tables) =========================
async function getInquiryDataAsync() { return await fetchAPI('/raw/inquiry'); }
async function getSelloutDataAsync() { return await fetchAPI('/raw/sellout'); }

function aggregateByField(data, field, valueField) {
  const result = {};
  data.forEach(row => {
    const key = row[field] || 'Unknown';
    if (!result[key]) result[key] = { label: key, value: 0, count: 0 };
    const val = parseFloat(row[valueField] || 0);
    if (!isNaN(val)) { result[key].value += val; result[key].count++; }
  });
  return Object.values(result).sort((a, b) => b.value - a.value);
}
function sumField(data, field) {
  return data.reduce((acc, row) => acc + (parseFloat(row[field] || 0) || 0), 0);
}
function calculateKarton(selloutData) {
  return selloutData.reduce((acc, row) => {
    let ktn = parseFloat(row['KTN'] || row['KARTON'] || row['CARTON'] || 0);
    if (isNaN(ktn) || ktn === 0) {
      const qty = parseFloat(row['QTY'] || row['QTY3 (PCS)'] || row['QTY1 (CAR)'] || 0);
      const isi = parseFloat(row['ISI'] || 1);
      ktn = isi > 0 ? qty / isi : 0;
    }
    return acc + (isNaN(ktn) ? 0 : ktn);
  }, 0);
}

function findDateColumn(row) {
  if (!row) return null;
  for (let key of Object.keys(row)) { if (key.trim().toUpperCase() === 'ORD DATE') return key; }
  for (let key of Object.keys(row)) { if (row[key] instanceof Date) return key; }
  const dateKeywords = ['date', 'tanggal', 'tgl', 'waktu', 'hari', 'bulan'];
  for (let key of Object.keys(row)) {
    const k = key.trim().toLowerCase();
    if (dateKeywords.some(kw => k.includes(kw))) return key;
  }
  return null;
}

function parseRawDate(d) {
  if (!d) return NaN;
  if (d instanceof Date) return d.getTime();
  if (typeof d === 'number') return new Date(Math.round((d - 25569) * 86400 * 1000)).getTime();
  if (typeof d === 'string') {
    d = d.trim();
    const parts = d.split(/[\/\-]/);
    if (parts.length === 3) {
      if (parts[0].length <= 2 && parts[2].length === 4) {
        return new Date(`${parts[2]}-${parts[1].padStart(2,'0')}-${parts[0].padStart(2,'0')}T00:00:00`).getTime();
      }
    }
    return new Date(d).getTime();
  }
  return NaN;
}

function filterDataByDateRange(data, startDateStr, endDateStr) {
  if (!data || data.length === 0) return data;
  if (!startDateStr && !endDateStr) return data;
  const dateKey = findDateColumn(data[0]);
  if (!dateKey) return data;
  
  const start = startDateStr ? new Date(startDateStr).setHours(0,0,0,0) : -Infinity;
  const end   = endDateStr   ? new Date(endDateStr).setHours(23,59,59,999) : Infinity;
  
  return data.filter(row => {
    let d = row[dateKey];
    if (!d) return true; // Include rows with missing dates so they don't disappear mysteriously
    let rowTime = parseRawDate(d);
    
    if (isNaN(rowTime)) return true;
    return rowTime >= start && rowTime <= end;
  });
}

function formatRupiah(n) {
  if (isNaN(n) || n === null) return 'Rp 0';
  const abs = Math.abs(n);
  let str;
  if (abs >= 1e9)      str = (n/1e9).toFixed(1) + 'M';
  else if (abs >= 1e6) str = (n/1e6).toFixed(1) + 'Jt';
  else if (abs >= 1e3) str = (n/1e3).toFixed(0) + 'Rb';
  else                 str = n.toFixed(0);
  return 'Rp ' + str;
}
function formatNumber(n) {
  if (isNaN(n) || n === null) return '0';
  return new Intl.NumberFormat('id-ID').format(Math.round(n));
}
function formatRupiahFull(n) {
  if (isNaN(n) || n === null) return 'Rp 0';
  return 'Rp ' + new Intl.NumberFormat('id-ID').format(Math.round(n));
}

// ========================= TOAST =========================
let _toastContainer;
function initToasts() {
  _toastContainer = document.getElementById('toast-container');
  if (!_toastContainer) {
    _toastContainer = document.createElement('div');
    _toastContainer.id = 'toast-container';
    _toastContainer.className = 'toast-container';
    document.body.appendChild(_toastContainer);
  }
}
function showToast(msg, type = 'info', duration = 4000) {
  if (!_toastContainer) initToasts();
  const icons = { success:'✅', danger:'❌', warning:'⚠️', info:'💡' };
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.innerHTML = `<span class="toast-icon">${icons[type]||icons.info}</span><span class="toast-msg">${msg}</span><button class="toast-close" onclick="this.closest('.toast').remove()">×</button>`;
  _toastContainer.appendChild(el);
  setTimeout(() => { el.style.opacity='0'; el.style.transform='translateX(110%)'; el.style.transition='all .3s'; setTimeout(()=>el.remove(),300); }, duration);
}

// ========================= MODAL =========================
function openModal(id)  { const o=document.getElementById(id); if(o){o.classList.add('active');document.body.style.overflow='hidden'} }
function closeModal(id) { const o=document.getElementById(id); if(o){o.classList.remove('active');document.body.style.overflow=''} }
function closeAllModals() { document.querySelectorAll('.modal-overlay.active').forEach(m=>m.classList.remove('active')); document.body.style.overflow=''; }
document.addEventListener('click', e => { if(e.target.classList.contains('modal-overlay')) closeAllModals(); });

// ========================= CONFIRM =========================
function showConfirm(msg, title='Konfirmasi Hapus') {
  return new Promise(resolve => {
    const overlay = document.getElementById('confirm-modal');
    if (!overlay) { resolve(window.confirm(msg)); return; }
    document.getElementById('confirm-title').textContent = title;
    document.getElementById('confirm-msg').textContent   = msg;
    openModal('confirm-modal');
    const yes = document.getElementById('confirm-yes');
    const no  = document.getElementById('confirm-no');
    const done = (r) => { closeModal('confirm-modal'); yes.onclick=null; no.onclick=null; resolve(r); };
    yes.onclick = () => done(true);
    no.onclick  = () => done(false);
  });
}

// ========================= TABLE BUILDER =========================
function buildTable(containerId, data, columns, actions=null, page=1, pageSize=20) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const total = data.length;
  const totalPages = Math.ceil(total / pageSize);
  const start = (page-1)*pageSize;
  const pageData = data.slice(start, start+pageSize);

  let html = '<div class="table-wrapper"><table><thead><tr>';
  columns.forEach(c => { html += `<th>${c.label}</th>`; });
  if (actions) html += '<th style="width:120px">Aksi</th>';
  html += '</tr></thead><tbody>';

  if (pageData.length === 0) {
    html += `<tr><td colspan="${columns.length+(actions?1:0)}" style="text-align:center;padding:56px 24px">
      <div class="empty-state"><div class="empty-icon">📭</div><h4>Tidak ada data</h4><p>Data kosong atau belum dimuat.</p></div>
    </td></tr>`;
  } else {
    pageData.forEach((row, idx) => {
      const realIdx = start+idx;
      html += '<tr>';
      columns.forEach(col => {
        let val = col.key ? row[col.key] : '';
        if (col.render) val = col.render(val, row, realIdx);
        html += `<td class="${col.class||''}">${val??''}</td>`;
      });
      if (actions) {
        html += `<td><div class="flex gap-2">
          <button class="btn btn-edit btn-sm" onclick="${actions.edit}(${realIdx})">✏️</button>
          <button class="btn btn-delete btn-sm" onclick="${actions.delete}(${realIdx})">🗑️</button>
        </div></td>`;
      }
      html += '</tr>';
    });
  }
  html += '</tbody></table></div>';
  if (total > 0) {
    html += `<div class="table-footer">
      <span>Menampilkan ${start+1}–${Math.min(start+pageSize,total)} dari <strong>${formatNumber(total)}</strong> data</span>
      <div class="pagination">`;
    const maxButtons = 7;
    let startPage = Math.max(1, page - Math.floor(maxButtons/2));
    let endPage   = Math.min(totalPages, startPage + maxButtons - 1);
    if (endPage - startPage < maxButtons - 1) startPage = Math.max(1, endPage - maxButtons + 1);
    if (startPage > 1) html += `<button class="page-btn" onclick="${actions?.page||'changePage'}(1)">«</button>`;
    for (let i=startPage; i<=endPage; i++) {
      html += `<button class="page-btn ${i===page?'active':''}" onclick="${actions?.page||'changePage'}(${i})">${i}</button>`;
    }
    if (endPage < totalPages) html += `<button class="page-btn" onclick="${actions?.page||'changePage'}(${totalPages})">»</button>`;
    html += '</div></div>';
  }
  container.innerHTML = html;
}

function filterData(data, query, fields) {
  if (!query) return data;
  const q = query.toLowerCase();
  return data.filter(row => fields.some(f => String(row[f]||'').toLowerCase().includes(q)));
}

// ========================= SIDEBAR & NAV =========================
function toggleSidebar() {
  const s = document.getElementById('sidebar');
  const c = document.getElementById('main-content');
  if (!s) return;
  if (window.innerWidth <= 768) s.classList.toggle('mobile-open');
  else { s.classList.toggle('collapsed'); c?.classList.toggle('expanded'); }
}
function setActiveNav(page) {
  document.querySelectorAll('.nav-item,.submenu-item').forEach(i => {
    i.classList.toggle('active', i.dataset.page === page);
  });
}

// ========================= EXPORT =========================
function exportTableToExcel(data, filename, sheetName='Data') {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(data);
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, filename+'.xlsx');
  showToast('Export Excel berhasil!','success');
}

// ========================= LOADING =========================
function showLoading(msg='Memuat...') {
  let o=document.getElementById('loading-overlay');
  if(!o){
    o=document.createElement('div');o.id='loading-overlay';o.className='loading-overlay';
    o.innerHTML=`<div class="spinner"></div><div class="loading-text">${msg}</div>`;
    document.body.appendChild(o);
  } else { o.querySelector('.loading-text').textContent=msg; o.style.display='flex'; }
}
function hideLoading() { const o=document.getElementById('loading-overlay'); if(o)o.style.display='none'; }

// ========================= CHART CONFIG =========================
const CHART_COLORS = {
  mixed: ['#6366f1','#10b981','#f59e0b','#ef4444','#3b82f6','#8b5cf6','#06b6d4','#ec4899','#f97316','#14b8a6','#84cc16','#a855f7'],
};
const CHART_DEFAULTS = {
  responsive: true, maintainAspectRatio: false,
  plugins: {
    legend: { labels: { color:'#475569', font:{ family:'Inter', size:12 }, usePointStyle:true, padding:16 } },
    tooltip: {
      backgroundColor:'#1e293b', titleColor:'#f8fafc', bodyColor:'#94a3b8',
      borderColor:'#334155', borderWidth:1, padding:12, cornerRadius:8,
      callbacks: { label: ctx => { const v = ctx.parsed.y??ctx.parsed; return typeof v==='number' ? ' '+formatRupiahFull(v) : ctx.formattedValue; } }
    }
  },
  scales: {
    x: { grid:{ color:'rgba(0,0,0,0.05)' }, ticks:{ color:'#64748b', font:{ size:11 } } },
    y: { grid:{ color:'rgba(0,0,0,0.05)' }, ticks:{ color:'#64748b', font:{ size:11 }, callback: v => formatRupiah(v) } }
  }
};



// ========================= INIT =========================
document.addEventListener('DOMContentLoaded', ()=>{ initToasts(); loadSession(); });

// ========================= GLOBALS =========================
Object.assign(window,{
  APP, CONFIG, loadSession, saveSession, clearSession, isLoggedIn, requireAuth,
  getMasterDataAsync, addMasterRecord, editMasterRecord, deleteMasterRecord,
  doLogin, doRegister, approveUser, uploadFile,
  getDashboardAggregates, getDashboardFilters,
  getInquiryMeta, getSelloutMeta,
  getInquiryDataAsync, getSelloutDataAsync, aggregateByField, sumField, calculateKarton,
  formatRupiah, formatNumber, formatRupiahFull, filterDataByDateRange,
  showToast, openModal, closeModal, closeAllModals, showConfirm,
  buildTable, filterData, toggleSidebar, setActiveNav,
  exportTableToExcel, showLoading, hideLoading, CHART_COLORS, CHART_DEFAULTS
});
document.addEventListener('DOMContentLoaded', () => {
  if (typeof flatpickr !== 'undefined') {
    flatpickr(".flatpickr-input", {
      dateFormat: "Y-m-d",
      altInput: true,
      altFormat: "d/m/Y",
      locale: "id"
    });
  }
});
