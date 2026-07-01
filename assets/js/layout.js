/**
 * Shared layout — sidebar, topbar, modals
 */
function renderLayout(pageName, pageTitle) {
  loadSession();
  if (!isLoggedIn()) { window.location.href = 'index.html'; return; }
  const user = APP.session;
  const isAdmin = user.level && user.level.toLowerCase() === 'admin';

  document.getElementById('sidebar').innerHTML = `
    <style>
      :root {
        --sb-bg: #11101d;
        --sb-bg-hover: #1d1b31;
        --sb-active: #ffffff;
        --sb-text: #ffffff;
        --sb-text-muted: #8b8c9d;
        --sb-radius: 12px;
      }
      .sidebar {
        background: var(--sb-bg); color: var(--sb-text);
        width: 260px; display: flex; flex-direction: column;
        transition: all 0.4s ease; z-index: 100;
        box-shadow: 4px 0 15px rgba(0,0,0,0.05);
      }
      .sidebar.collapsed { width: 78px; }
      
      .sb-logo-details {
        height: 60px; display: flex; align-items: center; padding: 0 20px;
        margin-top: 10px; margin-bottom: 20px;
      }
      .sb-logo-details .icon {
        font-size: 28px; min-width: 45px; text-align: center; line-height: 50px;
        background: #fff; color: #11101d; border-radius: 8px; height: 35px; width: 35px;
        display: flex; align-items: center; justify-content: center;
        font-weight: 700; font-family: 'Plus Jakarta Sans', sans-serif;
      }
      .sb-logo-details .logo_name {
        font-size: 20px; font-weight: 600; margin-left: 14px;
        font-family: 'Plus Jakarta Sans', sans-serif; opacity: 1; transition: 0.3s;
      }
      
      .sb-nav-links {
        height: 100%; padding: 0 16px; overflow: auto;
      }
      .sb-nav-links::-webkit-scrollbar { display: none; }
      
      .sb-nav-links li {
        position: relative; list-style: none; transition: all 0.4s ease; margin-bottom: 8px;
      }
      
      .sb-nav-links li .icon-link {
        display: flex; align-items: center; justify-content: space-between;
      }
      
      .sb-nav-links li a {
        display: flex; align-items: center; text-decoration: none;
        padding: 12px 14px; border-radius: var(--sb-radius);
        color: var(--sb-text); transition: all 0.3s ease; white-space: nowrap;
      }
      .sb-nav-links li a:hover {
        background: var(--sb-bg-hover);
      }
      .sb-nav-links li.active > a,
      .sb-nav-links li.active > .icon-link > a {
        background: var(--sb-active); color: #11101d; font-weight: 600;
      }
      
      .sb-nav-links li a .sb-icon {
        min-width: 32px; font-size: 18px; text-align: center;
      }
      .sb-nav-links li a .link_name {
        font-size: 14px; margin-left: 10px; flex: 1;
      }
      .sb-nav-links li.active > a .sb-icon,
      .sb-nav-links li.active > .icon-link > a .sb-icon {
        color: #11101d;
      }
      
      .sb-nav-links li .arrow {
        min-width: 30px; text-align: center; font-size: 12px; color: var(--sb-text);
        transition: all 0.3s ease; cursor: pointer; padding: 12px 0; border-radius: var(--sb-radius);
      }
      .sb-nav-links li .arrow:hover { background: var(--sb-bg-hover); }
      .sb-nav-links li.showMenu .arrow { transform: rotate(-180deg); }
      
      .sb-sub-menu {
        padding: 6px 0 6px 48px; margin-top: -4px;
        background: var(--sb-bg); display: none;
      }
      .sb-nav-links li.showMenu .sb-sub-menu { display: block; }
      .sb-sub-menu a {
        padding: 8px 12px !important; font-size: 13.5px !important; margin-bottom: 4px;
        color: var(--sb-text-muted) !important;
      }
      .sb-sub-menu a:hover {
        color: #fff !important; background: transparent !important; opacity: 1;
      }
      .sb-sub-menu a.active {
        color: #11101d !important; background: #fff !important; font-weight: 600; opacity: 1;
      }
      
      .sb-profile-details {
        position: relative; bottom: 0; display: flex; align-items: center; justify-content: space-between;
        background: var(--sb-bg-hover); padding: 12px; margin: 16px; border-radius: var(--sb-radius);
      }
      .sb-profile-content { display: flex; align-items: center; gap: 12px; }
      .sb-profile-content .avatar {
        height: 38px; width: 38px; border-radius: 10px; background: #475569;
        display: flex; align-items: center; justify-content: center;
        font-size: 16px; font-weight: 700; color: #fff;
      }
      .sb-name-job .profile_name { color: #fff; font-size: 14px; font-weight: 600; white-space: nowrap; }
      .sb-name-job .job { color: var(--sb-text-muted); font-size: 11px; font-weight: 500; text-transform: capitalize; }
      .sb-profile-details .logout-btn {
        color: #fff; font-size: 20px; cursor: pointer; transition: 0.3s;
        background: none; border: none; padding: 6px; border-radius: 8px;
      }
      .sb-profile-details .logout-btn:hover { background: rgba(255,255,255,0.1); color: #ef4444; }
      
      /* Active state for sub-items parent */
      .sb-nav-links li.has-active-child > .icon-link > a {
        background: rgba(255,255,255,0.1); color: #fff;
      }
      .sb-nav-links li.has-active-child > .icon-link > a .sb-icon { color: #fff; }
    </style>
    
    <div class="sb-logo-details">
      <div class="icon">AS</div>
      <span class="logo_name">ASW Foods</span>
    </div>
    
    <ul class="sb-nav-links">
      <li data-group="dashboard">
        <a href="dashboard.html" data-page="dashboard">
          <i class="sb-icon">📊</i>
          <span class="link_name">Dashboard</span>
        </a>
      </li>
      
      <li data-group="import">
        <div class="icon-link">
          <a href="#" onclick="toggleMenu(this.parentElement.parentElement); return false;">
            <i class="sb-icon">📥</i>
            <span class="link_name">Import Data</span>
          </a>
          <i class="arrow" onclick="toggleMenu(this.parentElement.parentElement)">▼</i>
        </div>
        <ul class="sb-sub-menu">
          <li><a href="import_inquiry.html" data-page="import-inquiry">Import Inquiry</a></li>
          <li><a href="import_sellout.html" data-page="import-sellout">Import Sell Out</a></li>
        </ul>
      </li>
      
      <li data-group="monitoring">
        <div class="icon-link">
          <a href="#" onclick="toggleMenu(this.parentElement.parentElement); return false;">
            <i class="sb-icon">🖥️</i>
            <span class="link_name">Monitoring</span>
          </a>
          <i class="arrow" onclick="toggleMenu(this.parentElement.parentElement)">▼</i>
        </div>
        <ul class="sb-sub-menu">
          <li><a href="mon_distributor.html" data-page="mon-distributor">Distributor</a></li>
          <li><a href="mon_salesman.html" data-page="mon-salesman">Salesman</a></li>
          <li><a href="mon_produk.html" data-page="mon-produk">Produk</a></li>
          <li><a href="mon_customer.html" data-page="mon-customer">Customer</a></li>
        </ul>
      </li>

      <li data-group="master">
        <div class="icon-link">
          <a href="#" onclick="toggleMenu(this.parentElement.parentElement); return false;">
            <i class="sb-icon">📁</i>
            <span class="link_name">Master Data</span>
          </a>
          <i class="arrow" onclick="toggleMenu(this.parentElement.parentElement)">▼</i>
        </div>
        <ul class="sb-sub-menu">
          <li><a href="master_distributor.html" data-page="master-distributor">Distributor</a></li>
          <li><a href="master_produk.html" data-page="master-produk">Produk</a></li>
          <li><a href="master_salesman.html" data-page="master-salesman">Salesman</a></li>
          <li><a href="master_customer.html" data-page="master-customer">Customer</a></li>
          ${isAdmin ? `<li><a href="master_user.html" data-page="master-user">User / Login</a></li>` : ''}
        </ul>
      </li>
    </ul>
    
    <div class="sb-profile-details">
      <div class="sb-profile-content">
        <div class="avatar">${(user.nama||'U')[0].toUpperCase()}</div>
        <div class="sb-name-job">
          <div class="profile_name">${user.username}</div>
          <div class="job">${user.level||'User'}</div>
        </div>
      </div>
      <button class="logout-btn" onclick="doLogout()" title="Logout">🚪</button>
    </div>
  `;

  document.getElementById('topbar').innerHTML = `
    <div class="topbar-left">
      <button class="menu-toggle" onclick="toggleSidebar()" style="display:flex">☰</button>
      <div class="page-title">${pageTitle}</div>
    </div>
    <div class="topbar-right">
      <div class="topbar-user-section" style="display:flex;align-items:center;gap:12px;margin-left:12px;padding-left:16px;border-left:1px solid #e2e8f0">
        <span class="topbar-user" style="font-weight:600;color:#334155">👤 ${user.nama||user.username}</span>
      </div>
    </div>
  `;

  setActiveNav(pageName);

  // Confirm modal
  document.body.insertAdjacentHTML('beforeend', `
    <div class="modal-overlay" id="confirm-modal">
      <div class="modal confirm-modal">
        <div class="modal-header">
          <div class="modal-title" id="confirm-title">Konfirmasi</div>
          <button class="modal-close" onclick="closeModal('confirm-modal')">×</button>
        </div>
        <div class="modal-body">
          <div class="confirm-icon">⚠️</div>
          <div class="confirm-message" id="confirm-msg">Apakah Anda yakin?</div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-secondary" id="confirm-no">Batal</button>
          <button class="btn btn-danger" id="confirm-yes">Ya, Hapus</button>
        </div>
      </div>
    </div>
  `);

  // Mobile overlay close
  document.addEventListener('click', e => {
    const s=document.getElementById('sidebar'), t=document.querySelector('.menu-toggle');
    if(window.innerWidth<=768 && s && !s.contains(e.target) && t && !t.contains(e.target))
      s.classList.remove('mobile-open');
  });
}

function toggleMenu(li) {
  li.classList.toggle("showMenu");
}

function setActiveNav(page) {
  document.querySelectorAll('.sb-nav-links a').forEach(a => {
    if (a.dataset.page === page) {
      if (a.parentElement.tagName === 'LI' && a.parentElement.parentElement.classList.contains('sb-sub-menu')) {
        a.classList.add('active');
        a.parentElement.parentElement.parentElement.classList.add('showMenu');
        a.parentElement.parentElement.parentElement.classList.add('has-active-child');
      } else {
        a.parentElement.classList.add('active');
      }
    }
  });
}

async function doLogout() {
  const sure = await showConfirm('Konfirmasi Logout', 'Apakah Anda yakin ingin logout dari sistem?');
  if (!sure) return;
  clearSession();
  window.location.href = 'index.html';
}

window.renderLayout = renderLayout;
window.doLogout     = doLogout;
window.toggleMenu   = toggleMenu;
window.setActiveNav = setActiveNav;
