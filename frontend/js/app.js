/* ════ STATE ════ */
let _userId = "", _userName = "", _theme = "dark", _sidebarCollapsed = false, _authMode = "login";

/* ════ AUTH ════ */
document.getElementById('inp-email').addEventListener('keydown',e=>{if(e.key==='Enter')doLogin();});
document.getElementById('inp-pass').addEventListener('keydown',e=>{if(e.key==='Enter')doLogin();});
document.getElementById('inp-name').addEventListener('keydown',e=>{if(e.key==='Enter')doLogin();});

function toggleAuthMode(event){
  if(event) event.preventDefault();
  _authMode = _authMode === 'login' ? 'signup' : 'login';
  const signup = _authMode === 'signup';
  document.getElementById('auth-name-group').style.display = signup ? 'block' : 'none';
  document.getElementById('auth-subtitle').textContent = signup ? 'Create your Wealth OS account' : 'Sign in to your wealth dashboard';
  document.getElementById('btn-login').textContent = signup ? 'Create Account' : 'Sign In';
  document.getElementById('btn-auth-toggle').textContent = signup ? 'Back To Sign In' : 'Create Account';
  hideErr('err-auth');
}

async function doLogin(){
  const email = document.getElementById('inp-email').value.trim();
  const pass = document.getElementById('inp-pass').value;
  const fullName = document.getElementById('inp-name').value.trim();
  if(!email) return showErr('err-auth','Enter your email');
  if(!pass) return showErr('err-auth','Enter your password');
  if(_authMode === 'signup' && !fullName) return showErr('err-auth','Enter your full name');

  const btn = document.getElementById('btn-login');
  const defaultText = _authMode === 'signup' ? 'Create Account' : 'Sign In';
  btn.disabled = true;
  btn.innerHTML = _authMode === 'signup' ? '<span class="spinner"></span>Creating account...' : '<span class="spinner"></span>Signing in...';

  try {
    if(_authMode === 'signup') {
      const signup = await window.wealthSupabase.signUp(email, pass, fullName);
      if(!signup.session) {
        btn.disabled = false;
        btn.textContent = defaultText;
        showErr('err-auth','Account created. Confirm your email if required, then sign in.');
        if(_authMode === 'signup') toggleAuthMode();
        return;
      }
    } else {
      await window.wealthSupabase.signIn(email, pass);
    }

    const profile = await window.wealthSupabase.getCurrentProfile(true);
    btn.disabled = false;
    btn.textContent = defaultText;
    clearAuthForm();
    hideErr('err-auth');
    bootApp(profile);
  } catch(error) {
    btn.disabled = false;
    btn.textContent = defaultText;
    showErr('err-auth', error && error.message ? error.message : 'Authentication failed');
  }
}

function clearAuthForm(){
  ['inp-name','inp-email','inp-pass'].forEach(id => {
    const el = document.getElementById(id);
    if(el) el.value = '';
  });
}

function showLoggedOutState(){
  document.getElementById('app-wrapper').classList.remove('show');
  document.getElementById('auth-wrapper').style.display='flex';
}

function showErr(id,msg){const e=document.getElementById(id);e.textContent=msg;e.style.display='block';}
function hideErr(id){const e=document.getElementById(id);if(e)e.style.display='none';}

/* ════ BOOT APP ════ */
function bootApp(profile){
  if(profile){
    _userId = profile.id;
    _userName = profile.full_name || 'User';
    _theme = profile.theme || 'dark';
    sessionStorage.setItem('wos_uid',_userId);
    sessionStorage.setItem('wos_name',_userName);
    sessionStorage.setItem('wos_theme',_theme);
  } else {
    _userId=sessionStorage.getItem('wos_uid')||_userId;
    _userName=sessionStorage.getItem('wos_name')||_userName;
    _theme=sessionStorage.getItem('wos_theme')||'dark';
  }
  document.getElementById('auth-wrapper').style.display='none';
  document.getElementById('app-wrapper').classList.add('show');
  document.getElementById('user-name-display').textContent=_userName;
  document.getElementById('user-avatar').textContent=(_userName||'U')[0].toUpperCase();
  applyTheme(_theme);
  updateTopbarDate();
  checkMobile();
  showPage('dashboard');
}

/* ════ THEME ════ */
function updateThemeControl(t){
  const icon = document.getElementById('settings-theme-icon');
  const label = document.getElementById('settings-theme-label');
  if (icon) icon.className = t === 'light' ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
  if (label) label.textContent = t === 'light' ? 'Light Mode' : 'Dark Mode';
}
function applyTheme(t){
  _theme=t;
  document.body.classList.toggle('light-mode',t==='light');
  updateThemeControl(t);
  sessionStorage.setItem('wos_theme',t);
}
function toggleTheme(){
  const next=_theme==='dark'?'light':'dark';
  applyTheme(next);
  if(_userId) window.wealthData.saveTheme(next).catch(()=>toast('Theme sync failed','error'));
}

/* ════ SIDEBAR ════ */
function toggleSidebar(){
  _sidebarCollapsed=!_sidebarCollapsed;
  document.getElementById('sidebar').classList.toggle('collapsed',_sidebarCollapsed);
  document.getElementById('toggle-icon').className=_sidebarCollapsed?'fa-solid fa-right-left':'fa-solid fa-left-right';
}
function toggleMobileMenu(){
  const sb=document.getElementById('sidebar');
  const ov=document.getElementById('mob-overlay');
  sb.classList.toggle('mobile-open');
  ov.classList.toggle('show');
}
function checkMobile(){
  const mob=window.innerWidth<=768;
  document.getElementById('mob-menu-btn').style.display=mob?'flex':'none';
}
window.addEventListener('resize',checkMobile);

/* ════ NAVIGATION ════ */
function showPage(name) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  const pg = document.getElementById('page-' + name);
  if (pg) pg.classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n => {
    if (n.getAttribute('onclick') && n.getAttribute('onclick').includes("'" + name + "'"))
      n.classList.add('active');
  });
  document.getElementById('sidebar').classList.remove('mobile-open');
  document.getElementById('mob-overlay').classList.remove('show');

  if (name === 'dashboard' && _dashData === null) loadDashboard();
  if (name === 'assets') loadAssetsPage();
  if (name === 'transactions') loadTransactionsPage();
  if (name === 'wallets') loadWalletsPage();
  if (name === 'goals') loadGoalsPage();
  if (name === 'budget') loadBudgetPage();
  if (name === 'recurring') loadRecurringPage();
  if (name === 'analytics') loadAnalyticsPage();
  if (name === 'notifications') loadNotificationsPage();
  if (name === 'documents') loadDocumentsPage();
  if (name === 'reports') loadReportsPage();
  if (name === 'exports') loadExportCenterPage();
}

/* ════ FAB ════ */
let fabOpen=false;
function toggleFab(){
  fabOpen=!fabOpen;
  document.getElementById('fab-menu').classList.toggle('open',fabOpen);
  document.getElementById('fab-icon').className=fabOpen?'fa-solid fa-xmark':'fa-solid fa-plus';
}
document.addEventListener('click',e=>{
  if(fabOpen&&!e.target.closest('#fab')&&!e.target.closest('#fab-menu')){
    fabOpen=false;
    document.getElementById('fab-menu').classList.remove('open');
    document.getElementById('fab-icon').className='fa-solid fa-plus';
  }
});

/* ════ MODAL ════ */
function openModal(id){
  document.getElementById(id).classList.add('open');
  if(fabOpen) toggleFab();
}
function closeModal(id){document.getElementById(id).classList.remove('open');}
document.querySelectorAll('.modal-overlay').forEach(m=>{
  m.addEventListener('click',e=>{if(e.target===m)m.classList.remove('open');});
});

/* ════ TOAST ════ */
function toast(msg,type='info',dur=3000){
  const t=document.createElement('div');
  t.className='toast '+type; t.textContent=msg;
  document.getElementById('toast-container').appendChild(t);
  setTimeout(()=>t.remove(),dur);
}

/* ════ DATE ════ */
function updateTopbarDate(){
  const now=new Date();
  const opts={weekday:'short',month:'short',day:'numeric'};
  document.getElementById('topbar-date').textContent=now.toLocaleDateString('en-US',opts);
}

/* ════ SEARCH ════ */
let _globalSearchTimer = null;
let _globalSearchResults = [];
let _globalSearchToken = 0;

const GLOBAL_SEARCH_GROUPS = [
  ['asset', 'Assets'],
  ['wallet', 'Wallets'],
  ['transaction', 'Transactions'],
  ['goal', 'Goals'],
  ['recurring_rule', 'Recurring Rules'],
  ['budget', 'Budgets'],
  ['notification', 'Notifications'],
  ['activity', 'Activity Log']
];
const GLOBAL_SEARCH_ICONS = {
  asset: 'fa-coins',
  wallet: 'fa-wallet',
  transaction: 'fa-receipt',
  goal: 'fa-bullseye',
  recurring_rule: 'fa-arrows-rotate',
  budget: 'fa-scale-balanced',
  notification: 'fa-bell',
  activity: 'fa-clock-rotate-left'
};

function escapeHTML(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function searchPanel() {
  return document.getElementById('global-search-panel');
}

function closeGlobalSearch() {
  const panel = searchPanel();
  if (panel) panel.classList.remove('open');
}

function setGlobalSearchState(message) {
  const panel = searchPanel();
  if (!panel) return;
  panel.innerHTML = `<div class="global-search-state">${escapeHTML(message)}</div>`;
  panel.classList.add('open');
}

function matchesSearchText(item, query) {
  const q = String(query || '').toLowerCase();
  return [
    item.title,
    item.message,
    item.category,
    item.type,
    item.actionLabel,
    item.createdAt
  ].some(value => String(value || '').toLowerCase().includes(q));
}

function normalizeRoutePayload(result) {
  const routeParts = String(result.route || '').split(':');
  return {
    page: routeParts[0] || '',
    periodType: routeParts[1] || ''
  };
}

function normalizeGlobalSearchResult(result) {
  const route = normalizeRoutePayload(result);
  return Object.assign({}, result, {
    id: result.id || `${result.resultType || 'result'}-${result.resultId || result.targetId || Math.random()}`,
    resultType: result.resultType || '',
    title: result.title || '',
    subtitle: result.subtitle || '',
    description: result.description || '',
    actionType: result.actionType || (route.page ? 'page' : ''),
    targetId: result.targetId || result.resultId || '',
    fallbackPage: route.page || '',
    periodType: result.periodType || route.periodType || ''
  });
}

async function generatedGlobalSearchResults(query) {
  const [notifications, activity] = await Promise.all([
    window.wealthData.getNotifications ? window.wealthData.getNotifications() : Promise.resolve([]),
    window.wealthData.getActivityLog ? window.wealthData.getActivityLog() : Promise.resolve([])
  ]);
  const notificationResults = (notifications || [])
    .filter(item => matchesSearchText(item, query))
    .slice(0, 12)
    .map(item => normalizeGlobalSearchResult({
      id: 'notification-' + item.id,
      resultType: 'notification',
      title: item.title,
      subtitle: [item.category || item.type, item.createdAt].filter(Boolean).join(' · '),
      description: item.message || '',
      actionType: item.actionType || '',
      targetId: item.targetId || '',
      fallbackPage: item.fallbackPage || 'notifications',
      periodType: item.periodType || '',
      originalItem: item
    }));
  const activityResults = (activity || [])
    .filter(item => matchesSearchText(item, query))
    .slice(0, 12)
    .map(item => normalizeGlobalSearchResult({
      id: 'activity-' + item.id,
      resultType: 'activity',
      title: item.title,
      subtitle: item.createdAt || '',
      description: item.message || '',
      actionType: item.actionType || '',
      targetId: item.targetId || '',
      fallbackPage: 'notifications',
      periodType: item.periodType || '',
      originalItem: item
    }));
  return notificationResults.concat(activityResults);
}

function renderGlobalSearchResults(results, query) {
  const panel = searchPanel();
  if (!panel) return;
  _globalSearchResults = results;
  if (!query || query.trim().length < 2) {
    closeGlobalSearch();
    return;
  }
  if (!results.length) {
    setGlobalSearchState('No matching results');
    return;
  }
  const html = GLOBAL_SEARCH_GROUPS.map(([type, label]) => {
    const rows = results.filter(item => item.resultType === type);
    if (!rows.length) return '';
    return `
      <div class="global-search-group">
        <div class="global-search-group-title">${label}</div>
        ${rows.map(item => `
          <button type="button" class="global-search-result" data-search-id="${escapeHTML(item.id)}" onclick="handleGlobalSearchSelect(this.dataset.searchId)">
            <span class="global-search-icon"><i class="fa-solid ${GLOBAL_SEARCH_ICONS[item.resultType] || 'fa-magnifying-glass'}"></i></span>
            <span class="global-search-main">
              <span class="global-search-title">${escapeHTML(item.title)}</span>
              ${item.subtitle ? `<span class="global-search-subtitle">${escapeHTML(item.subtitle)}</span>` : ''}
              ${item.description ? `<span class="global-search-description">${escapeHTML(item.description)}</span>` : ''}
            </span>
          </button>`).join('')}
      </div>`;
  }).join('');
  panel.innerHTML = html;
  panel.classList.add('open');
}

async function performGlobalSearch(query, token) {
  if (!query || query.trim().length < 2) {
    _globalSearchResults = [];
    closeGlobalSearch();
    return;
  }
  setGlobalSearchState('Searching...');
  try {
    const [rpcResults, generatedResults] = await Promise.all([
      window.wealthData.globalSearch(query, 50),
      generatedGlobalSearchResults(query)
    ]);
    if (token !== _globalSearchToken) return;
    const normalized = (rpcResults || []).map(normalizeGlobalSearchResult).concat(generatedResults);
    renderGlobalSearchResults(normalized, query);
  } catch (error) {
    if (token !== _globalSearchToken) return;
    setGlobalSearchState(error && error.message ? error.message : 'Search failed');
  }
}

function globalSearch(q) {
  const query = String(q || '');
  clearTimeout(_globalSearchTimer);
  if (query.trim().length < 2) {
    _globalSearchResults = [];
    closeGlobalSearch();
    return;
  }
  const token = ++_globalSearchToken;
  _globalSearchTimer = setTimeout(() => performGlobalSearch(query, token), 220);
}

async function handleGlobalSearchSelect(resultId) {
  const item = (_globalSearchResults || []).find(result => result.id === resultId);
  if (!item) return;
  closeGlobalSearch();
  const input = document.getElementById('global-search');
  if (input) input.value = '';
  if (item.resultType === 'notification' && item.originalItem) {
    await handleRoutedAction(item.originalItem);
    return;
  }
  if (item.resultType === 'activity' && item.originalItem) {
    if (!_activityLogData.find(activity => activity.id === item.originalItem.id)) {
      _activityLogData = _activityLogData.concat([item.originalItem]);
    }
    handleActivityAction(item.originalItem.id);
    return;
  }
  await handleRoutedAction({
    actionType: item.actionType,
    targetId: item.targetId,
    fallbackPage: item.fallbackPage,
    periodType: item.periodType,
    id: item.id
  });
}

document.addEventListener('click', e => {
  if (!e.target.closest('.search-wrap')) closeGlobalSearch();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeGlobalSearch();
});

/* ════ LOGOUT ════ */
function doLogout(){
  window.wealthSupabase.signOut().catch(()=>null);
  sessionStorage.clear();
  _userId = "";
  _userName = "";
  _theme = "dark";
  clearAuthForm();
  hideErr('err-auth');
  showLoggedOutState();
  toast('Logged out','info');
}

/* ════ DASHBOARD ════ */
let _dashData = null;
let _chartAlloc = null, _chartTrend = null, _chartIncExp = null;

async function loadDashboard() {
  try {
    const data = await window.wealthData.getDashboardData();
    if (data.error) { toast('Dashboard error: ' + data.error, 'error'); return; }
    _dashData = data;
    renderDashboard(data);
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed to load dashboard', 'error');
  }
}

function renderDashboard(d) {
  
  const kpi = d.kpi;

  // ── HERO ──
  const hr = new Date().getHours();
  let greet = 'Good Evening 🌙';
  if (hr < 12) {
    greet = 'Good Morning ☀️';
  } else if (hr < 17) {
    greet = 'Good Afternoon 🌤️';
  }
  
  document.getElementById('hero-greeting').textContent = greet;
  document.getElementById('hero-name').textContent = _userName || 'User';
  document.getElementById('hero-networth').textContent = '৳ ' + fmt(kpi.netWorth);
  const mg = parseFloat(kpi.monthlyGrowth);
  document.getElementById('hero-growth').innerHTML =
    `<span style="color:${mg>=0?'#86EFAC':'#FCA5A5'}">${mg>=0?'▲':'▼'} ${Math.abs(mg)}%</span> vs last month`;
  document.getElementById('hero-best').textContent  = d.topAssets[0]   ? d.topAssets[0].name   : 'N/A';
  document.getElementById('hero-worst').textContent = d.worstAssets[0] ? d.worstAssets[0].name : 'N/A';
  document.getElementById('hero-cash').textContent  = '৳ ' + fmt(kpi.totalCash);

  // ── KPI CARDS ──
  syncWalletCacheFromDashboard(d.wallets);
  renderFirstTimeSetup(d);

  const kpis = [
    { label: 'Net Worth',      val: kpi.netWorth,      icon: '💎', color: '#6366F1', change: kpi.monthlyGrowth + '%', up: mg >= 0 },
    { label: 'Portfolio Value',val: kpi.totalPortfolio, icon: '📊', color: '#8B5CF6', change: '', up: true },
    { label: 'Cash Available', val: kpi.totalCash,      icon: '💵', color: '#22C55E', change: '', up: true },
    { label: 'Total Invested', val: kpi.totalInvested,  icon: '💰', color: '#F59E0B', change: '', up: true },
    { label: 'Total Profit', val: kpi.totalProfit, icon: '📈', color: '#22C55E', change: '', up: kpi.totalProfit >= 0 },
    { label: 'ROI',            val: kpi.roi + '%',      icon: '🎯', color: '#EF4444', change: '', up: kpi.roi >= 0, raw: true },
    { label: 'Passive Income', val: kpi.passiveIncome,  icon: '🔄', color: '#06B6D4', change: '', up: true },
    { label: 'Withdrawn',      val: kpi.totalWithdrawn, icon: '📤', color: '#94A3B8', change: '', up: true }
  ];
  const grid = document.getElementById('kpi-grid');
  grid.innerHTML = kpis.map(k => `
    <div class="kpi-card" onclick="">
      <div class="kpi-icon" style="background:${k.color}22; color:${k.color};">${k.icon}</div>
      <div class="kpi-label">${k.label}</div>
      <div class="kpi-value">${k.raw ? k.val : '৳ ' + fmt(k.val)}</div>
      ${k.change ? `<div class="kpi-change ${k.up?'up':'down'}">${k.up?'▲':'▼'} ${k.change}</div>` : '<div class="kpi-change neutral">—</div>'}
    </div>`).join('');

  // ── ALLOCATION CHART ──
  const allocLabels = Object.keys(d.allocation);
  const allocVals   = Object.values(d.allocation);
  const colors = ['#6366F1','#8B5CF6','#22C55E','#F59E0B','#EF4444','#06B6D4','#F97316','#A855F7','#14B8A6','#64748B'];
  if (_chartAlloc) _chartAlloc.destroy();
  if (allocLabels.length) {
    const allocCanvas = ensureChartCanvas('chart-alloc');
    if (allocCanvas) _chartAlloc = new Chart(allocCanvas, {
      type: 'doughnut',
      data: {
        labels: allocLabels,
        datasets: [{ data: allocVals, backgroundColor: colors, borderWidth: 0, hoverOffset: 8 }]
      },
      options: {
        responsive: true, maintainAspectRatio: false, cutout: '65%',
        plugins: {
          legend: { position: 'right', labels: { color: getComputedStyle(document.documentElement).getPropertyValue('--text').trim() || '#fff', padding: 12, font: { size: 12 } } },
          tooltip: { callbacks: { label: ctx => ` ${ctx.label}: ৳${fmt(ctx.raw)} (${((ctx.raw / allocVals.reduce((a,b)=>a+b,0))*100).toFixed(1)}%)` } }
        }
      }
    });
  } else {
    showChartEmptyState('chart-alloc', '<i class="fa-solid fa-chart-pie"></i>' + emptyStateInner('No portfolio allocation yet', 'Add your first asset after creating a wallet.'));
  }

  // ── TREND CHART ──
  if (_chartTrend) _chartTrend.destroy();
  _chartTrend = new Chart(document.getElementById('chart-trend'), {
    type: 'line',
    data: {
      labels: d.trend.map(t => t.label),
      datasets: [{
        label: 'Net Worth', data: d.trend.map(t => t.value),
        borderColor: '#6366F1', backgroundColor: 'rgba(99,102,241,.1)',
        tension: 0.4, fill: true, pointRadius: 4, pointBackgroundColor: '#6366F1'
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: ctx => '৳ ' + fmt(ctx.raw) } } },
      scales: {
        x: { grid: { color: 'rgba(255,255,255,.05)' }, ticks: { color: '#64748B' } },
        y: { grid: { color: 'rgba(255,255,255,.05)' }, ticks: { color: '#64748B', callback: v => '৳' + fmt(v) } }
      }
    }
  });

  // ── INCOME vs EXPENSE ──
  if (_chartIncExp) _chartIncExp.destroy();
  _chartIncExp = new Chart(document.getElementById('chart-incexp'), {
    type: 'bar',
    data: {
      labels: d.incExpLabels,
      datasets: [
        { label: 'Income',  data: d.incData, backgroundColor: 'rgba(34,197,94,.7)',  borderRadius: 6 },
        { label: 'Expense', data: d.expData, backgroundColor: 'rgba(239,68,68,.7)',  borderRadius: 6 }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { labels: { color: '#94A3B8' } }, tooltip: { callbacks: { label: ctx => ctx.dataset.label + ': ৳' + fmt(ctx.raw) } } },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#64748B' } },
        y: { grid: { color: 'rgba(255,255,255,.05)' }, ticks: { color: '#64748B', callback: v => '৳' + fmt(v) } }
      }
    }
  });

  // ── WALLETS ──
  const wIcons = { Cash:'💵', Bank:'🏦', Broker:'📊', MFS:'📱' };
  
  document.getElementById('wallet-list').innerHTML = d.wallets.length
    ? d.wallets.map(w => `
      <div class="wallet-item">
        <div class="wallet-icon">${wIcons[w.type] || '💳'}</div>
        <div class="wallet-info">
          <div class="wallet-name">${w.name}</div>
          <div class="wallet-type">${w.type}${w.custodyAssetCount ? ` · ${w.custodyAssetCount} held asset${w.custodyAssetCount > 1 ? 's' : ''}` : ''}</div>
          <div class="wallet-type">Cash: ৳ ${fmt(w.cashBalance || w.balance)}${w.custodyCurrentValue ? ` · Held: ৳ ${fmt(w.custodyCurrentValue)}` : ''}</div>
          <div class="wallet-type">${w.type}${w.custodyAssetCount ? ` · ${w.custodyAssetCount} held asset${w.custodyAssetCount > 1 ? 's' : ''}` : ''}</div>
        </div>
        <div class="wallet-bal">৳ ${fmt(w.balance)}</div>
      </div>`).join('')
    : emptyStateHTML('fa-wallet', 'Create your first wallet', 'Wallets hold your cash, bank, MFS, or broker balances.', '<button class="btn-primary btn-sm" onclick="openModal(\'modal-add-wallet\')"><i class="fa-solid fa-plus"></i> Add Wallet</button>');
  document.getElementById('wallet-list').innerHTML = d.wallets.length
    ? d.wallets.map(renderWalletSummaryListItem).join('')
    : emptyStateHTML('fa-wallet', 'Create your first wallet', 'Wallets hold your cash, bank, MFS, or broker balances.', '<button class="btn-primary btn-sm" onclick="openModal(\'modal-add-wallet\')"><i class="fa-solid fa-plus"></i> Add Wallet</button>');

  document.getElementById('broker-exposure-list').innerHTML = d.brokerExposure.length
    ? d.brokerExposure.map(w => `
      <div class="wallet-item">
        <div class="wallet-icon">${wIcons[w.type] || '💳'}</div>
        <div class="wallet-info">
          <div class="wallet-name">${w.name}</div>
          <div class="wallet-type">Cash ${fmtCurrency(w.cashBalance)} · Held ${fmtCurrency(w.custodyCurrentValue)} · Total ${fmtCurrency(w.totalEconomicValue)}</div>
        </div>
      </div>`).join('')
    : emptyStateHTML('fa-building-columns', 'No broker or custody exposure yet', 'Assign a custody wallet or add a broker wallet to see exposure here.');
  document.getElementById('broker-exposure-list').innerHTML = d.brokerExposure.length
    ? d.brokerExposure.map(w => `
      <div class="wallet-item">
        <div class="wallet-icon">${wIcons[w.type] || '💳'}</div>
        <div class="wallet-info">
          <div class="wallet-name">${w.name}</div>
          <div class="wallet-type">Cash ${fmtCurrency(w.cashBalance)} · Held ${fmtCurrency(w.custodyCurrentValue)} · Total ${fmtCurrency(w.totalEconomicValue)}</div>
        </div>
      </div>`).join('')
    : emptyStateHTML('fa-building-columns', 'No broker or custody exposure yet', 'Assign a custody wallet or add a broker wallet to see exposure here.');

  document.getElementById('custody-gap-list').innerHTML = d.custodyExceptions.length
    ? d.custodyExceptions.map(a => `
      <div class="wallet-item">
        <div class="wallet-icon">⚠️</div>
        <div class="wallet-info">
          <div class="wallet-name">${a.name}</div>
          <div class="wallet-type">${a.categoryName} · ${fmtCurrency(a.currentValue)}</div>
        </div>
      </div>`).join('')
    : emptyStateHTML('fa-shield-check', 'No custody gaps', 'All custody-required active holdings are linked to a wallet.');
  document.getElementById('custody-gap-list').innerHTML = d.custodyExceptions.length
    ? d.custodyExceptions.map(a => `
      <div class="wallet-item">
        <div class="wallet-icon">⚠️</div>
        <div class="wallet-info">
          <div class="wallet-name">${a.name}</div>
          <div class="wallet-type">${a.categoryName} · ${fmtCurrency(a.currentValue)}</div>
        </div>
      </div>`).join('')
    : emptyStateHTML('fa-shield-check', 'No custody gaps', 'All custody-required active holdings are linked to a wallet.');

  // ── RECENT TXN ──
  const incTypes = ['Dividend','Interest','Profit','Income','Sell','Asset Sale'];
  document.getElementById('recent-txn-list').innerHTML = d.recentTxn.length
    ? d.recentTxn.map(t => {
        const isInc = incTypes.includes(t.type);
        return `
        <div class="txn-item">
          <div class="txn-dot" style="background:${isInc?'#22C55E':'#EF4444'}"></div>
          <div class="txn-info">
            <div class="txn-desc">${t.desc}${t.assetName?' — '+t.assetName:''}</div>
            <div class="txn-date">${t.date} · ${t.type}</div>
          </div>
          <div class="txn-amount ${isInc?'income':'expense'}">৳${fmt(t.amount)}</div>
        </div>`;}).join('')
    : emptyStateHTML('fa-receipt', 'No transactions yet', 'Record deposits, transfers, purchases, and income once a wallet exists.', '<button class="btn-secondary btn-sm" onclick="openTxnForm()"><i class="fa-solid fa-plus"></i> Add Transaction</button>');

  // ── TOP / WORST ──
  function assetPerfHTML(list) {
    if (!list.length) return emptyStateHTML('fa-chart-bar', 'No performance data yet', 'Asset performance appears after you add assets and transactions.', '<button class="btn-secondary btn-sm" onclick="openAssetForm(\'\')"><i class="fa-solid fa-plus"></i> Add Asset</button>');
    return list.map((a, i) => `
      <div class="asset-perf-item">
        <div class="asset-rank">${i+1}</div>
        <div class="asset-perf-info">
          <div class="asset-perf-name">${a.name}</div>
          <div class="asset-perf-val">Profit: ৳ ${fmt(a.profit)}</div>
        </div>
        <div class="asset-perf-roi" style="color:${a.roi>=0?'#22C55E':'#EF4444'}">${a.roi>=0?'+':''}${parseFloat(a.roi).toFixed(1)}%</div>
      </div>`).join('');
  }
  document.getElementById('top-assets-list').innerHTML   = assetPerfHTML(d.topAssets);
  document.getElementById('worst-assets-list').innerHTML = assetPerfHTML(d.worstAssets);

  // ── GOALS ──
  document.getElementById('goals-list').innerHTML = d.goalsProgress.length
    ? d.goalsProgress.map(g => `
      <div class="goal-card">
        <div class="goal-name">${g.name}</div>
        <div class="goal-amounts">
          <span>৳ ${fmt(g.current)}</span>
          <span>৳ ${fmt(g.target)}</span>
        </div>
        <div class="goal-bar-bg"><div class="goal-bar-fill" style="width:${g.pct}%"></div></div>
        <div class="goal-pct">${g.pct}% complete</div>
      </div>`).join('')
    : emptyStateHTML('fa-bullseye', 'Set your first goal', 'Track targets like emergency funds, land, education, or debt payoff.', '<button class="btn-secondary btn-sm" onclick="openGoalForm(\'\')"><i class="fa-solid fa-plus"></i> Add Goal</button>');

  // ── NOTIF BADGE ──
  document.getElementById('notif-count').textContent = d.unreadNotif || 0;
  document.getElementById('notif-dot').style.display = d.unreadNotif > 0 ? 'block' : 'none';
}

function filterTrend(btn, range) {
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  toast('Filter: ' + range, 'info');
}

function fmt(n) {
  if (!n && n !== 0) return '0';
  const num = parseFloat(n);
  if (isNaN(num)) return n;
  if (num >= 10000000) return (num/10000000).toFixed(2) + 'Cr';
  if (num >= 100000)   return (num/100000).toFixed(2)   + 'L';
  if (num >= 1000)     return (num/1000).toFixed(1)     + 'K';
  return num.toFixed(0);
}

const CURRENCY_SYMBOL = String.fromCharCode(2547);
function fmtCurrency(n, options = {}) {
  const space = options.space === false ? '' : ' ';
  return `${CURRENCY_SYMBOL}${space}${fmt(n)}`;
}

const COMING_SOON_MODULES = {
  recurring: {
    name: 'Recurring Rules',
    phase: 'Phase 14',
    description: 'Automated, scheduled financial activity will arrive after the production schema is hardened.',
    features: [
      'Monthly DPS automation',
      'Recurring feed costs',
      'Auto rent collection',
      'Scheduled maintenance fees'
    ]
  },
  documents: {
    name: 'Documents',
    phase: 'Phase 16',
    description: 'A secure document vault and search layer for receipts, statements, contracts, and asset files.',
    features: [
      'Receipt and statement uploads',
      'Asset-linked document storage',
      'Searchable file metadata',
      'Document review reminders'
    ]
  },
  exports: {
    name: 'Export Center',
    phase: 'Phase 13.3',
    description: 'Production-safe exports will return after the backup contract is aligned with the Supabase schema.',
    features: [
      'Full JSON backup',
      'Transactions CSV export',
      'Portfolio snapshot export',
      'Audit-ready report bundle'
    ]
  },
  assetNotes: {
    name: 'Asset Notes',
    phase: 'Phase 16',
    description: 'Structured notes will be connected to the future documents and search module.',
    features: [
      'Asset-level notes',
      'Valuation commentary',
      'Maintenance history',
      'Searchable note timeline'
    ]
  }
};

const COMING_SOON_ROADMAP = [
  ['Phase 13.3', 'Production Hardening'],
  ['Phase 14', 'Recurring Transactions'],
  ['Phase 15', 'Budget & Forecast'],
  ['Phase 16', 'Documents & Search']
];

function renderRoadmapHTML() {
  return `
    <div class="coming-roadmap">
      <div class="coming-roadmap-title">Roadmap</div>
      <div class="coming-roadmap-grid">
        ${COMING_SOON_ROADMAP.map(([phase, label]) => `
          <div class="coming-roadmap-item">
            <div class="coming-roadmap-phase">${phase}</div>
            <div class="coming-roadmap-label">${label}</div>
          </div>`).join('')}
      </div>
    </div>`;
}

function comingSoonHTML(key) {
  const item = COMING_SOON_MODULES[key] || COMING_SOON_MODULES.documents;
  return `
    <section class="coming-soon-panel">
      <div class="coming-soon-head">
        <div>
          <h2 class="coming-title">${item.name}</h2>
          <div class="coming-status">Status: Coming Soon</div>
        </div>
        <div class="coming-phase">${item.phase}</div>
      </div>
      <p class="coming-copy">${item.description}</p>
      <div class="coming-section-title">Planned Features</div>
      <div class="coming-feature-grid">
        ${item.features.map(feature => `
          <div class="coming-feature"><i class="fa-solid fa-circle-check"></i><span>${feature}</span></div>`).join('')}
      </div>
      <div class="coming-planned">Planned Phase: <strong>${item.phase}</strong></div>
      ${renderRoadmapHTML()}
    </section>`;
}

function renderComingSoon(targetId, key) {
  const target = document.getElementById(targetId);
  if (target) target.innerHTML = comingSoonHTML(key);
}

function showComingSoon(key) {
  const item = COMING_SOON_MODULES[key] || { name: 'This module' };
  toast(`${item.name} is coming soon`, 'info');
}

function ensureChartCanvas(canvasId) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return null;
  canvas.style.display = '';
  const parent = canvas.parentElement;
  if (!parent) return canvas;
  const emptyState = parent.querySelector(`[data-chart-empty="${canvasId}"]`);
  if (emptyState) emptyState.remove();
  return canvas;
}

function showChartEmptyState(canvasId, html) {
  const canvas = document.getElementById(canvasId);
  if (!canvas || !canvas.parentElement) return;
  canvas.style.display = 'none';
  let emptyState = canvas.parentElement.querySelector(`[data-chart-empty="${canvasId}"]`);
  if (!emptyState) {
    emptyState = document.createElement('div');
    emptyState.className = 'empty-state';
    emptyState.setAttribute('data-chart-empty', canvasId);
    canvas.parentElement.appendChild(emptyState);
  }
  emptyState.innerHTML = html;
}

function emptyStateInner(title, copy, actions) {
  return `<div class="empty-state-title">${title}</div><div class="empty-state-copy">${copy}</div>${actions ? `<div class="empty-state-actions">${actions}</div>` : ''}`;
}

function emptyStateHTML(icon, title, copy, actions, extraStyle) {
  return `<div class="empty-state" ${extraStyle ? `style="${extraStyle}"` : ''}><i class="fa-solid ${icon}"></i>${emptyStateInner(title, copy, actions)}</div>`;
}

function syncWalletCacheFromDashboard(wallets) {
  if (!Array.isArray(wallets) || !wallets.length || _wallets.length) return;
  _wallets = wallets.map(w => ({
    id: w.id,
    name: w.name,
    type: w.type,
    typeKey: w.typeKey || w.walletTypeKey || '',
    balance: w.balance,
    currency: 'BDT'
  }));
  populateWalletSelects();
}

function renderWalletSummaryListItem(wallet) {
  const countText = wallet.custodyAssetCount ? `${wallet.custodyAssetCount} held asset${wallet.custodyAssetCount > 1 ? 's' : ''}` : 'No held assets';
  return `
    <button class="wallet-item wallet-item-button" onclick="openWalletDetail('${wallet.id}')">
      <div class="wallet-icon">${W_ICONS[wallet.type] || '💳'}</div>
      <div class="wallet-info">
        <div class="wallet-name">${wallet.name}</div>
        <div class="wallet-type">${wallet.type} · ${countText}</div>
        <div class="wallet-type">Invested ${fmtCurrency(wallet.custodyCostBasis || 0)} · Market ${fmtCurrency(wallet.custodyCurrentValue || 0)} · Exposure ${fmtCurrency(wallet.totalEconomicValue || 0)}</div>
      </div>
      <div class="wallet-bal">৳ ${fmt(wallet.totalEconomicValue || 0)}</div>
    </button>`;
}

function renderWalletSummaryCard(wallet) {
  const countText = wallet.custodyAssetCount ? `${wallet.custodyAssetCount} held asset${wallet.custodyAssetCount > 1 ? 's' : ''}` : 'No held assets';
  return `
    <button class="wallet-card wallet-card-button" onclick="openWalletDetail('${wallet.id}')">
      <div class="wallet-card-icon">${W_ICONS[wallet.type] || '💳'}</div>
      <div class="wallet-card-name">${wallet.name}</div>
      <div class="wallet-card-type">${wallet.type} · ${countText}</div>
      <div class="wallet-card-type">Invested ${fmtCurrency(wallet.custodyCostBasis || 0)} · Market ${fmtCurrency(wallet.custodyCurrentValue || 0)}</div>
      <div class="wallet-card-balance">৳ ${fmt(wallet.totalEconomicValue || 0)}</div>
    </button>`;
}

function renderWalletActivityItem(activity) {
  const directionClass = activity.direction === 'incoming' ? 'income' : 'expense';
  const directionColor = activity.direction === 'incoming' ? '#22C55E' : '#EF4444';
  const meta = [activity.date, activity.type];
  if (activity.assetName) meta.push(activity.assetName);
  if (activity.counterpartyWalletName) meta.push(activity.counterpartyWalletName);
  return `
    <div class="txn-item">
      <div class="txn-dot" style="background:${directionColor}"></div>
      <div class="txn-info">
        <div class="txn-desc">${activity.description || activity.type}</div>
        <div class="txn-date">${meta.join(' · ')}</div>
      </div>
      <div class="txn-amount ${directionClass}">৳ ${fmt(activity.amount || 0)}</div>
    </div>`;
}

async function openWalletDetail(walletId) {
  document.getElementById('wallet-detail-title').textContent = 'Loading...';
  document.getElementById('wallet-detail-body').innerHTML = `<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Loading...</div>`;
  openModal('modal-wallet-detail');
  try {
    const detail = await window.wealthData.getWalletDetail(walletId);
    if (detail.error) {
      toast(detail.error, 'error');
      return;
    }
    renderWalletDetail(detail);
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed to load wallet detail', 'error');
  }
}

function renderWalletDetail(detail) {
  const summary = detail.summary || {};
  const metrics = detail.metrics || {};
  const heldAssets = detail.heldAssets || [];
  const fundingActivity = detail.fundingActivity || [];

  document.getElementById('wallet-detail-title').textContent = summary.name || 'Wallet Detail';
  document.getElementById('wallet-detail-body').innerHTML = `
    <div class="wallet-detail-section">
      <div class="wallet-detail-head">
        <div>
          <div class="wallet-detail-kicker">Wallet Summary</div>
          <div class="wallet-detail-name">${summary.name || '—'}</div>
          <div class="wallet-detail-type">${summary.type || '—'}</div>
        </div>
        <div class="wallet-detail-exposure">৳ ${fmt(summary.totalExposure || 0)}</div>
      </div>
      <div class="wallet-detail-summary-grid">
        <div class="wallet-detail-summary-card">
          <div class="wallet-detail-summary-label">Cash Balance</div>
          <div class="wallet-detail-summary-value">৳ ${fmt(summary.cashBalance || 0)}</div>
        </div>
        <div class="wallet-detail-summary-card">
          <div class="wallet-detail-summary-label">Held Asset Value</div>
          <div class="wallet-detail-summary-value">৳ ${fmt(summary.heldAssetValue || 0)}</div>
        </div>
        <div class="wallet-detail-summary-card">
          <div class="wallet-detail-summary-label">Total Exposure</div>
          <div class="wallet-detail-summary-value">৳ ${fmt(summary.totalExposure || 0)}</div>
        </div>
      </div>
    </div>
    <div class="wallet-detail-section">
      <div class="panel-header"><span class="panel-title">Metrics</span></div>
      <div class="wallet-detail-metrics-grid">
        <div class="wallet-detail-metric-card">
          <div class="wallet-detail-metric-value">${metrics.heldAssetCount || 0}</div>
          <div class="wallet-detail-metric-label">Held Assets</div>
        </div>
        <div class="wallet-detail-metric-card">
          <div class="wallet-detail-metric-value">৳ ${fmt(metrics.totalInvestedAmount || 0)}</div>
          <div class="wallet-detail-metric-label">Total Invested</div>
        </div>
        <div class="wallet-detail-metric-card">
          <div class="wallet-detail-metric-value">৳ ${fmt(metrics.currentMarketValue || 0)}</div>
          <div class="wallet-detail-metric-label">Current Market Value</div>
        </div>
        <div class="wallet-detail-metric-card">
          <div class="wallet-detail-metric-value" style="color:${Number(metrics.unrealizedProfitLoss || 0) >= 0 ? '#22C55E' : '#EF4444'}">৳ ${fmt(metrics.unrealizedProfitLoss || 0)}</div>
          <div class="wallet-detail-metric-label">Unrealized P/L</div>
        </div>
      </div>
    </div>
    <div class="wallet-detail-section">
      <div class="panel-header"><span class="panel-title">Custody Holdings</span></div>
      <div class="wallet-holding-list">
        ${heldAssets.length ? heldAssets.map(asset => `
          <div class="wallet-holding-item">
            <div class="wallet-holding-main">
              <div class="wallet-holding-name">${asset.name}</div>
              <div class="wallet-holding-meta">${asset.assetType} · ${String(asset.acquisitionMode || 'imported').replace('_', ' ')}</div>
            </div>
            <div class="wallet-holding-value">৳ ${fmt(asset.currentValue || 0)}</div>
          </div>`).join('') : emptyStateHTML('fa-box-open', 'No custody holdings', 'No active assets are currently linked to this wallet as a custody location.')}
      </div>
    </div>
    <div class="wallet-detail-section">
      <div class="panel-header"><span class="panel-title">Funding Activity</span></div>
      <div class="wallet-activity-list">
        ${fundingActivity.length ? fundingActivity.map(renderWalletActivityItem).join('') : emptyStateHTML('fa-clock-rotate-left', 'No funding activity yet', 'Deposits, withdrawals, transfers, asset purchases, and asset sales will appear here.')}
      </div>
    </div>`;
}

function renderWalletSummaryListItem(wallet) {
  const countText = wallet.custodyAssetCount ? `${wallet.custodyAssetCount} held asset${wallet.custodyAssetCount > 1 ? 's' : ''}` : 'No held assets';
  return `
    <button class="wallet-item wallet-item-button" onclick="openWalletDetail('${wallet.id}')">
      <div class="wallet-icon">${W_ICONS[wallet.type] || '💳'}</div>
      <div class="wallet-info">
        <div class="wallet-name">${wallet.name}</div>
        <div class="wallet-type">${wallet.type} · ${countText}</div>
        <div class="wallet-type">Invested ${fmtCurrency(wallet.custodyCostBasis || 0)} · Market ${fmtCurrency(wallet.custodyCurrentValue || 0)} · Exposure ${fmtCurrency(wallet.totalEconomicValue || 0)}</div>
      </div>
      <div class="wallet-bal">${fmtCurrency(wallet.totalEconomicValue || 0)}</div>
    </button>`;
}

function renderWalletSummaryCard(wallet) {
  const countText = wallet.custodyAssetCount ? `${wallet.custodyAssetCount} held asset${wallet.custodyAssetCount > 1 ? 's' : ''}` : 'No held assets';
  return `
    <button class="wallet-card wallet-card-button" onclick="openWalletDetail('${wallet.id}')">
      <div class="wallet-card-icon">${W_ICONS[wallet.type] || '💳'}</div>
      <div class="wallet-card-name">${wallet.name}</div>
      <div class="wallet-card-type">${wallet.type} · ${countText}</div>
      <div class="wallet-card-type">Invested ${fmtCurrency(wallet.custodyCostBasis || 0)} · Market ${fmtCurrency(wallet.custodyCurrentValue || 0)}</div>
      <div class="wallet-card-balance">${fmtCurrency(wallet.totalEconomicValue || 0)}</div>
    </button>`;
}

function renderWalletActivityItem(activity) {
  const directionClass = activity.direction === 'incoming' ? 'income' : 'expense';
  const directionColor = activity.direction === 'incoming' ? '#22C55E' : '#EF4444';
  const meta = [activity.date, activity.type];
  if (activity.assetName) meta.push(activity.assetName);
  if (activity.counterpartyWalletName) meta.push(activity.counterpartyWalletName);
  return `
    <div class="txn-item">
      <div class="txn-dot" style="background:${directionColor}"></div>
      <div class="txn-info">
        <div class="txn-desc">${activity.description || activity.type}</div>
        <div class="txn-date">${meta.join(' · ')}</div>
      </div>
      <div class="txn-amount ${directionClass}">${fmtCurrency(activity.amount || 0)}</div>
    </div>`;
}

function renderWalletDetail(detail) {
  const summary = detail.summary || {};
  const metrics = detail.metrics || {};
  const heldAssets = detail.heldAssets || [];
  const fundingActivity = detail.fundingActivity || [];

  document.getElementById('wallet-detail-title').textContent = summary.name || 'Wallet Detail';
  document.getElementById('wallet-detail-body').innerHTML = `
    <div class="wallet-detail-section">
      <div class="wallet-detail-head">
        <div>
          <div class="wallet-detail-kicker">Wallet Summary</div>
          <div class="wallet-detail-name">${summary.name || '—'}</div>
          <div class="wallet-detail-type">${summary.type || '—'}</div>
        </div>
        <div class="wallet-detail-exposure">${fmtCurrency(summary.totalExposure || 0)}</div>
      </div>
      <div class="wallet-detail-summary-grid">
        <div class="wallet-detail-summary-card">
          <div class="wallet-detail-summary-label">Cash Balance</div>
          <div class="wallet-detail-summary-value">${fmtCurrency(summary.cashBalance || 0)}</div>
        </div>
        <div class="wallet-detail-summary-card">
          <div class="wallet-detail-summary-label">Held Asset Value</div>
          <div class="wallet-detail-summary-value">${fmtCurrency(summary.heldAssetValue || 0)}</div>
        </div>
        <div class="wallet-detail-summary-card">
          <div class="wallet-detail-summary-label">Invested Amount</div>
          <div class="wallet-detail-summary-value">${fmtCurrency(summary.investedAmount || 0)}</div>
        </div>
        <div class="wallet-detail-summary-card">
          <div class="wallet-detail-summary-label">Total Exposure</div>
          <div class="wallet-detail-summary-value">${fmtCurrency(summary.totalExposure || 0)}</div>
        </div>
      </div>
    </div>
    <div class="wallet-detail-section">
      <div class="panel-header"><span class="panel-title">Metrics</span></div>
      <div class="wallet-detail-metrics-grid">
        <div class="wallet-detail-metric-card">
          <div class="wallet-detail-metric-value">${metrics.heldAssetCount || 0}</div>
          <div class="wallet-detail-metric-label">Held Assets</div>
        </div>
        <div class="wallet-detail-metric-card">
          <div class="wallet-detail-metric-value">${fmtCurrency(metrics.totalInvestedAmount || 0)}</div>
          <div class="wallet-detail-metric-label">Total Invested</div>
        </div>
        <div class="wallet-detail-metric-card">
          <div class="wallet-detail-metric-value">${fmtCurrency(metrics.currentMarketValue || 0)}</div>
          <div class="wallet-detail-metric-label">Current Market Value</div>
        </div>
        <div class="wallet-detail-metric-card">
          <div class="wallet-detail-metric-value" style="color:${Number(metrics.unrealizedProfitLoss || 0) >= 0 ? '#22C55E' : '#EF4444'}">${fmtCurrency(metrics.unrealizedProfitLoss || 0)}</div>
          <div class="wallet-detail-metric-label">Unrealized P/L</div>
        </div>
      </div>
    </div>
    <div class="wallet-detail-section">
      <div class="panel-header"><span class="panel-title">Custody Holdings</span></div>
      <div class="wallet-holding-list">
        ${heldAssets.length ? heldAssets.map(asset => `
          <div class="wallet-holding-item">
            <div class="wallet-holding-main">
              <div class="wallet-holding-name">${asset.name}</div>
              <div class="wallet-holding-meta">${asset.assetType} · ${String(asset.acquisitionMode || 'imported').replace('_', ' ')}</div>
            </div>
            <div class="wallet-holding-value">${fmtCurrency(asset.currentValue || 0)}</div>
          </div>`).join('') : emptyStateHTML('fa-box-open', 'No custody holdings', 'No active assets are currently linked to this wallet as a custody location.')}
      </div>
    </div>
    <div class="wallet-detail-section">
      <div class="panel-header"><span class="panel-title">Funding Activity</span></div>
      <div class="wallet-activity-list">
        ${fundingActivity.length ? fundingActivity.map(renderWalletActivityItem).join('') : emptyStateHTML('fa-clock-rotate-left', 'No funding activity yet', 'Deposits, withdrawals, transfers, asset purchases, and asset sales will appear here.')}
      </div>
    </div>`;
}

function renderFirstTimeSetup(d) {
  const el = document.getElementById('first-time-setup');
  if (!el) return;
  const hasWallet = d.wallets && d.wallets.length > 0;
  const hasAsset = d.topAssets && d.topAssets.length > 0;
  const hasGoal = d.goalsProgress && d.goalsProgress.length > 0;
  const hasTxn = d.recentTxn && d.recentTxn.length > 0;
  if (hasWallet && hasAsset && hasGoal && hasTxn) {
    el.innerHTML = '';
    return;
  }

  el.innerHTML = `
    <div class="setup-panel">
      <div class="setup-panel-header">
        <div>
          <div class="setup-panel-title">Finish setting up Wealth OS</div>
          <div class="setup-panel-copy">Start with a wallet, then add assets, transactions, and goals as your records grow.</div>
        </div>
        <button class="btn-secondary btn-sm" onclick="showPage('wallets')"><i class="fa-solid fa-wallet"></i> Wallets</button>
      </div>
      <div class="setup-steps">
        <div class="setup-step ${hasWallet ? 'done' : ''}">
          <div class="setup-step-top"><div class="setup-step-icon"><i class="fa-solid ${hasWallet ? 'fa-check' : 'fa-wallet'}"></i></div><div class="setup-step-name">Create a wallet</div></div>
          <div class="setup-step-copy">Add your cash, bank, MFS, or broker account so money movement has a home.</div>
          <button class="${hasWallet ? 'btn-secondary' : 'btn-primary'} btn-sm" onclick="openModal('modal-add-wallet')"><i class="fa-solid fa-plus"></i> ${hasWallet ? 'Add Another' : 'Add Wallet'}</button>
        </div>
        <div class="setup-step ${hasAsset ? 'done' : ''}">
          <div class="setup-step-top"><div class="setup-step-icon"><i class="fa-solid ${hasAsset ? 'fa-check' : 'fa-coins'}"></i></div><div class="setup-step-name">Add an asset</div></div>
          <div class="setup-step-copy">Track stocks, DPS, FDR, gold, property, business, or custom investments.</div>
          <button class="btn-secondary btn-sm" onclick="openAssetForm('')"><i class="fa-solid fa-plus"></i> Add Asset</button>
        </div>
        <div class="setup-step ${hasGoal ? 'done' : ''}">
          <div class="setup-step-top"><div class="setup-step-icon"><i class="fa-solid ${hasGoal ? 'fa-check' : 'fa-bullseye'}"></i></div><div class="setup-step-name">Set a goal</div></div>
          <div class="setup-step-copy">Give your money a target, like emergency savings or a major purchase.</div>
          <button class="btn-secondary btn-sm" onclick="openGoalForm('')"><i class="fa-solid fa-plus"></i> Add Goal</button>
        </div>
      </div>
    </div>`;
}

/* ════ INIT ════ */
async function initAuthSession(){
  updateTopbarDate();
  checkMobile();
  showLoggedOutState();

  try {
    window.wealthSupabase.onAuthStateChange((event, session) => {
      if(!session){
        sessionStorage.clear();
        _dashData = null;
        showLoggedOutState();
      }
    });

    const session = await window.wealthSupabase.getSession();
    if(!session) return;
    const profile = await window.wealthSupabase.getCurrentProfile(true);
    if(profile) bootApp(profile);
  } catch(error) {
    showErr('err-auth', error && error.message ? error.message : 'Supabase configuration is incomplete');
  }
}

/* ════ ASSETS PAGE ════ */
let _assetsData = [], _categories = [], _wallets = [], _activeAssetCat = '';
async function loadAssetsPage() {
  try {
    await ensureAssetFormReady();
    renderAssetFilters();
    await loadAssetsList();
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed to load assets', 'error');
  }
}

async function loadWalletsForSelects() {
  try {
    _wallets = await window.wealthData.getWallets();
    populateWalletSelects();
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed to load wallets', 'error');
  }
}

function renderAssetFilters() {
  const html = ['<div class="chip active" onclick="filterAssetCat(\'\',this)">All</div>']
    .concat(_categories.map(c => `<div class="chip" onclick="filterAssetCat('${c.id}',this)">${c.icon} ${c.name}</div>`));
  document.getElementById('asset-cat-filters').innerHTML = html.join('');
}
function filterAssetCat(catId, el) {
  _activeAssetCat = catId;
  document.querySelectorAll('#asset-cat-filters .chip').forEach(c => c.classList.remove('active'));
  el.classList.add('active');
  renderAssets();
}

async function loadAssetsList() {
  document.getElementById('assets-grid').innerHTML = `<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Loading...</div>`;
  try {
    const data = await window.wealthData.getAssets();
    if (data.error) { toast(data.error,'error'); return; }
    _assetsData = data;
    renderAssets();
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed to load assets', 'error');
  }
}

function renderAssets() {
  let list = _assetsData.filter(a => a.status !== 'Archived');
  if (_activeAssetCat) list = list.filter(a => a.categoryId === _activeAssetCat);
  if (!list.length) {
    document.getElementById('assets-grid').innerHTML = emptyStateHTML('fa-coins', 'Add your first asset', 'Assets are the investments and holdings that make up your portfolio.', '<button class="btn-primary btn-sm" onclick="openAssetForm(\'\')"><i class="fa-solid fa-plus"></i> Add Asset</button><button class="btn-secondary btn-sm" onclick="openModal(\'modal-add-wallet\')"><i class="fa-solid fa-wallet"></i> Add Wallet</button>', 'grid-column:1/-1;');
    return;
  }
  document.getElementById('assets-grid').innerHTML = list.map(a => `
    <div class="asset-card" onclick="openAssetDetail('${a.id}')">
      <div class="asset-card-top">
        <span class="asset-cat-badge">${a.categoryIcon} ${a.categoryName}</span>
        <span class="asset-fav" style="margin-left:8px;" onclick="event.stopPropagation();openAssetForm('${a.id}')">
          <i class="fa-solid fa-pen"></i>
        </span>
        <span class="asset-fav ${a.favorite?'active':''}" onclick="event.stopPropagation();toggleFav('${a.id}',this)">
          <i class="fa-${a.favorite?'solid':'regular'} fa-star"></i>
        </span>
      </div>
      <div class="asset-card-name">${a.name}</div>
      <div class="asset-card-value">৳ ${fmt(a.currentValue)}</div>
      <div class="asset-card-roi" style="color:${a.roi>=0?'#22C55E':'#EF4444'}">
        ${a.roi>=0?'▲':'▼'} ${Math.abs(a.roi)}% &nbsp; ৳${fmt(a.profit)}
      </div>
      <span class="asset-status-badge status-${a.status}">${a.status}</span>
    </div>`).join('');
}

async function toggleFav(id, el) {
  try {
    const r = await window.wealthData.toggleFavorite(id);
    if (r.success) {
      el.classList.toggle('active', r.favorite);
      el.querySelector('i').className = `fa-${r.favorite?'solid':'regular'} fa-star`;
      const a = _assetsData.find(x=>x.id===id); if(a) a.favorite = r.favorite;
    }
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed', 'error');
  }
}

function populateAssetCategorySelect() {
  document.getElementById('asset-category').innerHTML =
    _categories.map(c => `<option value="${c.id}">${c.icon} ${c.name}</option>`).join('');
}

function updateAssetCostBasisPreview() {
  const typeMeta = getSelectedAssetTypeMeta();
  const isMarketAsset = isMarketAssetType(typeMeta);
  const quantity = Number(document.getElementById('asset-quantity').value || 0);
  const unitCost = Number(document.getElementById('asset-unit-cost').value || 0);
  const marketPrice = Number(document.getElementById('asset-market-price').value || 0);
  const purchasePrice = Number(document.getElementById('asset-purchase-price').value || 0);
  const acquisitionCosts = Number(document.getElementById('asset-acquisition-costs').value || 0);
  const totalCostBasisInput = document.getElementById('asset-total-cost-basis');
  const currentValueInput = document.getElementById('asset-current-value');

  if (isMarketAsset) {
    totalCostBasisInput.value = (quantity * unitCost).toFixed(2);
    currentValueInput.value = (quantity * marketPrice).toFixed(2);
    return;
  }

  totalCostBasisInput.value = (purchasePrice + acquisitionCosts).toFixed(2);
}

function getSelectedAssetTypeMeta() {
  const assetTypeId = document.getElementById('asset-category').value;
  return _categories.find(c => c.id === assetTypeId) || null;
}

function isMarketAssetType(typeMeta) {
  if (!typeMeta) return false;
  if (window.wealthData && typeof window.wealthData.isMarketAssetType === 'function') {
    return !!window.wealthData.isMarketAssetType(typeMeta);
  }
  return ['stock', 'dividend_stock', 'mutual_fund', 'bond', 'crypto'].includes(typeMeta.code || '');
}

function toggleAssetFieldGroup(groupId, visible) {
  const el = document.getElementById(groupId);
  if (!el) return;
  el.style.display = visible ? '' : 'none';
}

function getAllowedCustodyWalletTypes(typeMeta) {
  if (!window.wealthData || typeof window.wealthData.getAllowedCustodyWalletTypes !== 'function') return [];
  return window.wealthData.getAllowedCustodyWalletTypes(typeMeta) || [];
}

function isCustodyWalletAllowedForType(typeMeta, walletId) {
  if (!walletId) return true;
  const wallet = _wallets.find(w => w.id === walletId);
  if (!wallet) return false;
  if (!window.wealthData || typeof window.wealthData.isCustodyWalletTypeAllowed !== 'function') return true;
  return window.wealthData.isCustodyWalletTypeAllowed(typeMeta, wallet.typeKey || wallet.walletTypeKey || '');
}

function custodyWalletRuleText(typeMeta) {
  const allowedTypes = getAllowedCustodyWalletTypes(typeMeta);
  if (!allowedTypes.length) return '';
  const labels = allowedTypes.map(type => ({ broker: 'Broker', bank: 'Bank', mfs: 'MFS', cash: 'Cash' }[type] || type));
  return `${typeMeta.name} requires ${labels.join(' or ')} custody.`;
}

function updateCustodyWalletOptions() {
  const custodyEl = document.getElementById('asset-custody-wallet');
  if (!custodyEl) return;

  const typeMeta = getSelectedAssetTypeMeta();
  const allowedTypes = getAllowedCustodyWalletTypes(typeMeta);
  const currentValue = custodyEl.value || '';
  const placeholder = allowedTypes.length
    ? `Select ${allowedTypes.map(type => type.charAt(0).toUpperCase() + type.slice(1)).join(' or ')} custody wallet`
    : '� None �';
  const walletOptions = _wallets.filter(w => !allowedTypes.length || allowedTypes.includes(w.typeKey || w.walletTypeKey || ''));

  custodyEl.innerHTML = `<option value="">${placeholder}</option>` + walletOptions.map(w => `<option value="${w.id}">${w.name}</option>`).join('');
  if (currentValue && walletOptions.some(w => w.id === currentValue)) {
    custodyEl.value = currentValue;
  } else if (currentValue) {
    custodyEl.value = '';
    custodyEl.dataset.manualOverride = 'false';
  }

  const helper = document.getElementById('asset-custody-wallet-help');
  if (helper) helper.textContent = custodyWalletRuleText(typeMeta);
}

function syncCustodyWalletAutoFill(force) {
  const fundingEl = document.getElementById('asset-funding-wallet');
  const custodyEl = document.getElementById('asset-custody-wallet');
  if (!fundingEl || !custodyEl) return;

  const typeMeta = getSelectedAssetTypeMeta();
  const fundingWalletId = fundingEl.value || '';
  const fundingWallet = _wallets.find(w => w.id === fundingWalletId);
  const manualOverride = custodyEl.dataset.manualOverride === 'true';
  if (force || !manualOverride || !custodyEl.value) {
    custodyEl.value = fundingWallet && isCustodyWalletAllowedForType(typeMeta, fundingWalletId) ? fundingWalletId : '';
    custodyEl.dataset.manualOverride = 'false';
  }
}

function updateAssetPositionUI() {
  const typeMeta = getSelectedAssetTypeMeta();
  const isMarketAsset = isMarketAssetType(typeMeta);
  const quantityInput = document.getElementById('asset-quantity');
  const unitCostInput = document.getElementById('asset-unit-cost');
  const marketPriceInput = document.getElementById('asset-market-price');
  const purchasePriceInput = document.getElementById('asset-purchase-price');
  const acquisitionCostsInput = document.getElementById('asset-acquisition-costs');
  const totalCostBasisInput = document.getElementById('asset-total-cost-basis');
  const currentValueInput = document.getElementById('asset-current-value');

  toggleAssetFieldGroup('asset-position-row', isMarketAsset);
  toggleAssetFieldGroup('asset-market-price-row', isMarketAsset);
  toggleAssetFieldGroup('asset-value-entry-row', !isMarketAsset);

  if (quantityInput) quantityInput.placeholder = isMarketAsset ? '0.00' : 'Optional';
  if (unitCostInput) unitCostInput.placeholder = isMarketAsset ? '0.00' : 'Optional';
  if (marketPriceInput) marketPriceInput.placeholder = isMarketAsset ? '0.00' : 'Optional';
  if (purchasePriceInput) purchasePriceInput.closest('.form-group').querySelector('label').textContent = 'Purchase Price (BDT)';
  if (acquisitionCostsInput) acquisitionCostsInput.closest('.form-group').querySelector('label').textContent = isMarketAsset ? 'Acquisition Costs (Locked)' : 'Acquisition Costs (BDT)';
  if (totalCostBasisInput) totalCostBasisInput.closest('.form-group').querySelector('label').textContent = isMarketAsset ? 'Purchase Value (BDT)' : 'Total Cost Basis (BDT)';
  if (currentValueInput) currentValueInput.closest('.form-group').querySelector('label').textContent = 'Current Value (BDT)';
  updateAssetCostBasisPreview();
}

function updateAssetAcquisitionModeUI() {
  const acquisitionMode = document.getElementById('asset-acquisition-mode').value;
  const isEdit = !!document.getElementById('asset-id').value;
  const fundingGroup = document.getElementById('asset-funding-wallet-group');
  const fundingSelect = document.getElementById('asset-funding-wallet');
  const custodyGroup = document.getElementById('asset-custody-wallet-group');
  const custodyLabel = document.getElementById('asset-custody-wallet-label');
  const typeMeta = getSelectedAssetTypeMeta();
  const requiresCustody = !!(typeMeta && typeMeta.requiresCustodyWallet);

  if (fundingGroup) fundingGroup.style.display = !isEdit && acquisitionMode === 'wallet_funded' ? 'block' : 'none';
  if (fundingSelect) fundingSelect.disabled = isEdit || acquisitionMode !== 'wallet_funded';
  if (custodyGroup) custodyGroup.style.display = 'block';
  if (custodyLabel) custodyLabel.textContent = requiresCustody ? 'Custody Wallet (Required)' : 'Custody Wallet';
  updateAssetPositionUI();
  updateCustodyWalletOptions();
  if (!isEdit && acquisitionMode === 'wallet_funded') syncCustodyWalletAutoFill(false);
  updateAssetEditability();
}

function setInputLocked(id, locked) {
  const el = document.getElementById(id);
  if (!el) return;
  el.disabled = !!locked;
  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
    el.readOnly = !!locked;
  }
}

function updateAssetEditability() {
  const typeMeta = getSelectedAssetTypeMeta();
  const isMarketAsset = isMarketAssetType(typeMeta);
  const acquisitionMode = document.getElementById('asset-acquisition-mode').value;
  const isEdit = !!document.getElementById('asset-id').value;
  const isWalletFundedEdit = isEdit && acquisitionMode === 'wallet_funded';
  const isWalletFundedMarketEdit = isWalletFundedEdit && isMarketAsset;
  const helper = document.getElementById('asset-accounting-helper');

  setInputLocked('asset-name', isWalletFundedEdit);
  setInputLocked('asset-category', isWalletFundedEdit);
  setInputLocked('asset-date', isWalletFundedEdit);
  setInputLocked('asset-purchase-price', isWalletFundedEdit);
  setInputLocked('asset-acquisition-costs', isWalletFundedEdit || isMarketAsset);
  setInputLocked('asset-current-value', isMarketAsset);
  setInputLocked('asset-risk', isWalletFundedEdit);
  setInputLocked('asset-quantity', isWalletFundedMarketEdit);
  setInputLocked('asset-unit-cost', isWalletFundedMarketEdit);
  setInputLocked('asset-market-price', false);

  const totalCostBasisInput = document.getElementById('asset-total-cost-basis');
  if (totalCostBasisInput) totalCostBasisInput.readOnly = true;

  if (helper) {
    helper.style.display = isWalletFundedEdit ? 'block' : 'none';
    helper.textContent = isWalletFundedMarketEdit
      ? 'Wallet-funded market positions lock quantity and unit cost to stay aligned with the original purchase transaction.'
      : 'Cost basis is derived from purchase transactions and cannot be edited directly.';
  }
}

function normalizeAssetCostBasisLabels() {
  const purchasePriceInput = document.getElementById('asset-purchase-price');
  const acquisitionCostsInput = document.getElementById('asset-acquisition-costs');
  const totalCostBasisInput = document.getElementById('asset-total-cost-basis');
  const currentValueInput = document.getElementById('asset-current-value');

  if (purchasePriceInput) purchasePriceInput.closest('.form-group').querySelector('label').textContent = 'Purchase Price (BDT)';
  if (acquisitionCostsInput) acquisitionCostsInput.closest('.form-group').querySelector('label').textContent = 'Acquisition Costs (BDT)';
  if (totalCostBasisInput) totalCostBasisInput.closest('.form-group').querySelector('label').textContent = 'Total Cost Basis (BDT)';
  if (currentValueInput) currentValueInput.closest('.form-group').querySelector('label').textContent = 'Current Value (BDT)';
}
function populateWalletSelects() {
  const assetFundingOpts = '<option value="">Select funding wallet</option>' + (_wallets.length
    ? _wallets.map(w => `<option value="${w.id}">${w.name}</option>`).join('')
    : '');
  const txnRequiredOpts = _wallets.length
    ? _wallets.map(w => `<option value="${w.id}">${w.name}</option>`).join('')
    : '<option value="">Add a wallet first</option>';
  const optionalOpts = '<option value="">— None —</option>' + (_wallets.length
    ? _wallets.map(w => `<option value="${w.id}">${w.name}</option>`).join('')
    : '');

  const fundingEl = document.getElementById('asset-funding-wallet');
  const custodyEl = document.getElementById('asset-custody-wallet');
  const txnWalletEl = document.getElementById('txn-wallet');
  const txnToWalletEl = document.getElementById('txn-to-wallet');

  if (fundingEl) fundingEl.innerHTML = assetFundingOpts;
  if (custodyEl) custodyEl.innerHTML = optionalOpts;
  if (txnWalletEl) txnWalletEl.innerHTML = txnRequiredOpts;
  if (txnToWalletEl) txnToWalletEl.innerHTML = txnRequiredOpts;
  updateCustodyWalletOptions();
}

function populateTransactionTypeSelects() {
  document.getElementById('txn-type-filter').innerHTML =
    '<option value="">All Types</option>' + _txnTypes.map(t=>`<option value="${t}">${t}</option>`).join('');
  document.getElementById('txn-type').innerHTML = _txnTypes.map(t=>`<option value="${t}">${t}</option>`).join('');
}

function populateTransactionAssetSelect() {
  document.getElementById('txn-asset').innerHTML = '<option value="">— None —</option>' +
    _assetsData.filter(a=>a.status!=='Archived').map(a=>`<option value="${a.id}">${a.name}</option>`).join('');
}

async function ensureAssetFormReady() {
  if (!_categories.length) _categories = await window.wealthData.getCategories();
  populateAssetCategorySelect();
  if (!_wallets.length) await loadWalletsForSelects();
  else populateWalletSelects();
}

async function ensureTransactionFormReady() {
  if (!_txnTypes.length) _txnTypes = await window.wealthData.getTransactionTypes();
  populateTransactionTypeSelects();
  if (!_categories.length) _categories = await window.wealthData.getCategories();
  if (!_wallets.length) await loadWalletsForSelects();
  else populateWalletSelects();
  if (!_assetsData.length) _assetsData = await window.wealthData.getAssets();
  populateTransactionAssetSelect();
  populateTransactionAssetTypeSelect();
}

function populateTransactionAssetTypeSelect() {
  const assetTypeEl = document.getElementById('txn-asset-type');
  if (!assetTypeEl) return;
  assetTypeEl.innerHTML = '<option value="">Select asset category</option>' +
    _categories.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
}

function isAllocatedExpenseType(transactionType) {
  return transactionType === 'Expense' || transactionType === 'Maintenance Fee';
}

function formatAllocationMethodLabel(method) {
  return method === 'value_based' ? 'Value Based' : 'Equal';
}

function getAllocationTargetAssets(assetTypeId) {
  return _assetsData.filter(asset =>
    asset.assetTypeId === assetTypeId &&
    String(asset.status || '').toLowerCase() === 'active'
  );
}

function getAllocationEffectiveBasis(asset) {
  const currentValue = Number(asset.currentValue || 0);
  if (currentValue > 0) return currentValue;
  return Number(asset.totalCostBasis || asset.purchaseValue || 0);
}

function setAllocationPreviewState(statusText, summaryCopy, stats, note) {
  const statusEl = document.getElementById('txn-allocation-status');
  const previewEl = document.getElementById('txn-allocation-preview');
  const copyEl = document.getElementById('txn-allocation-preview-copy');
  const gridEl = document.getElementById('txn-allocation-preview-grid');
  if (!statusEl || !previewEl || !copyEl || !gridEl) return;

  statusEl.value = statusText;
  copyEl.textContent = summaryCopy;
  gridEl.innerHTML = (stats || []).map(stat => `
    <div class="txn-allocation-preview-stat">
      <div class="txn-allocation-preview-label">${stat.label}</div>
      <div class="txn-allocation-preview-value">${stat.value}</div>
    </div>
  `).join('') + (note ? `<div class="txn-allocation-preview-note" style="grid-column:1/-1;">${note}</div>` : '');
}

function updateTransactionAllocationPreview() {
  const previewEl = document.getElementById('txn-allocation-preview');
  const expenseMode = document.getElementById('txn-expense-mode');
  const assetTypeEl = document.getElementById('txn-asset-type');
  const methodEl = document.getElementById('txn-allocation-method');
  if (!previewEl || !expenseMode || expenseMode.value !== 'allocated') {
    if (previewEl) previewEl.style.display = 'none';
    return;
  }

  previewEl.style.display = 'block';
  const selectedCategory = _categories.find(c => c.id === assetTypeEl.value) || null;
  if (!selectedCategory) {
    setAllocationPreviewState(
      'Select target',
      'Choose an asset category target to preview the immutable allocation set.',
      [],
      'The allocation snapshot will freeze the active assets in the selected category on the transaction date.'
    );
    return;
  }

  const targetAssets = getAllocationTargetAssets(selectedCategory.id);
  const total = Number(document.getElementById('txn-amount').value || 0)
    + Number(document.getElementById('txn-fee').value || 0)
    + Number(document.getElementById('txn-tax').value || 0);
  const totalBasis = targetAssets.reduce((sum, asset) => sum + getAllocationEffectiveBasis(asset), 0);
  const method = methodEl ? methodEl.value : 'equal';
  const perAsset = targetAssets.length ? total / targetAssets.length : 0;
  const note = !targetAssets.length
    ? 'No active assets currently match this category.'
    : method === 'value_based'
      ? `Weighted by effective asset value. Basis fallback uses invested amount when current value is zero.`
      : `Equal distribution will split ${fmtCurrency(total, { space: false })} across ${targetAssets.length} active assets with remainder cents assigned deterministically.`;

  setAllocationPreviewState(
    !targetAssets.length ? 'No active targets' : 'Ready to allocate',
    `${selectedCategory.name} currently resolves to ${targetAssets.length} active asset${targetAssets.length === 1 ? '' : 's'}.`,
    [
      { label: 'Source Total', value: fmtCurrency(total, { space: false }) },
      { label: 'Targets', value: String(targetAssets.length) },
      { label: 'Method', value: formatAllocationMethodLabel(method) },
      { label: method === 'value_based' ? 'Basis Pool' : 'Est. Per Asset', value: method === 'value_based' ? fmtCurrency(totalBasis, { space: false }) : (targetAssets.length ? fmtCurrency(perAsset, { space: false }) : '—') }
    ],
    note
  );
}

function updateTransactionModeUI() {
  const typeEl = document.getElementById('txn-type');
  const expenseModeRow = document.getElementById('txn-expense-mode-row');
  const expenseModeEl = document.getElementById('txn-expense-mode');
  const allocationMethodGroup = document.getElementById('txn-allocation-method-group');
  const allocationTargetRow = document.getElementById('txn-allocation-target-row');
  const assetGroup = document.getElementById('txn-asset-group');
  const toWalletGroup = document.getElementById('txn-to-wallet-group');
  const previewEl = document.getElementById('txn-allocation-preview');
  if (!typeEl || !expenseModeRow || !expenseModeEl || !allocationMethodGroup || !allocationTargetRow || !assetGroup || !toWalletGroup) return;

  const transactionType = typeEl.value;
  const isTransfer = transactionType === 'Transfer';
  const supportsAllocation = isAllocatedExpenseType(transactionType);
  if (!supportsAllocation) expenseModeEl.value = 'direct';

  const isAllocated = supportsAllocation && expenseModeEl.value === 'allocated';
  expenseModeRow.style.display = supportsAllocation ? 'grid' : 'none';
  allocationMethodGroup.style.display = isAllocated ? 'block' : 'none';
  allocationTargetRow.style.display = isAllocated ? 'grid' : 'none';
  toWalletGroup.style.display = isTransfer ? 'block' : 'none';
  assetGroup.style.display = isTransfer || isAllocated ? 'none' : 'block';
  if (isAllocated) {
    document.getElementById('txn-asset').value = '';
  }
  if (!isAllocated && previewEl) previewEl.style.display = 'none';
  updateTransactionAllocationPreview();
}

function renderAllocatedExpenseHistory(list) {
  const container = document.getElementById('txn-allocation-history');
  if (!container) return;
  if (!list.length) {
    container.innerHTML = `<div class="empty-state"><i class="fa-solid fa-layer-group"></i>No allocated expenses yet</div>`;
    return;
  }

  container.className = 'txn-allocation-history-list';
  container.innerHTML = list.map(item => `
    <div class="txn-allocation-history-item">
      <div class="txn-allocation-history-top">
        <div>
          <div class="txn-allocation-history-name">${item.targetLabel}</div>
          <div class="txn-allocation-history-meta">
            ${item.dateDisplay} · ${item.transactionType} · ${formatAllocationMethodLabel(item.allocationMethod)} · ${item.lineCount} assets · ${item.walletName}
          </div>
        </div>
        <div class="txn-allocation-history-amount">${fmtCurrency(item.totalAmount, { space: false })}</div>
      </div>
      <div>${item.description || 'Allocated expense source transaction'}</div>
      <div class="txn-allocation-history-assets">
        ${item.assetNamesPreview.length ? `Targets: ${item.assetNamesPreview.join(', ')}${item.lineCount > item.assetNamesPreview.length ? ` +${item.lineCount - item.assetNamesPreview.length} more` : ''}` : 'Targets captured in immutable snapshot.'}
      </div>
    </div>
  `).join('');
}

async function openAssetForm(assetId) {
  try {
    await ensureAssetFormReady();
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed to load asset form','error');
    return;
  }
  normalizeAssetCostBasisLabels();
  document.getElementById('asset-modal-title').textContent = assetId ? 'Edit Asset' : 'Add Asset';
  document.getElementById('asset-id').value = assetId || '';
  document.getElementById('asset-acquisition-mode').disabled = !!assetId;
  document.getElementById('asset-custody-wallet').dataset.manualOverride = 'false';

  if (assetId) {
    const a = _assetsData.find(x => x.id === assetId);
    document.getElementById('asset-name').value = a.name;
    document.getElementById('asset-category').value = a.assetTypeId || a.categoryId;
    document.getElementById('asset-acquisition-mode').value = a.acquisitionMode || 'imported';
    document.getElementById('asset-custody-wallet').value = a.custodyWalletId || '';
    document.getElementById('asset-date').value = a.purchaseDate;
    document.getElementById('asset-purchase-price').value = a.purchasePrice;
    document.getElementById('asset-acquisition-costs').value = a.acquisitionCosts;
    document.getElementById('asset-current-value').value = a.currentValue;
    document.getElementById('asset-quantity').value = a.quantity;
    document.getElementById('asset-unit-cost').value = a.unitCost;
    document.getElementById('asset-market-price').value = a.marketPrice;
    document.getElementById('asset-risk').value = a.riskLevel;
    document.getElementById('asset-status').value = a.status;
    document.getElementById('asset-tags').value = a.tags;
    document.getElementById('asset-notes').value = a.notes;
    document.getElementById('asset-funding-wallet').value = a.fundingWalletId || '';
  } else {
    ['asset-name','asset-purchase-price','asset-acquisition-costs','asset-current-value','asset-quantity','asset-unit-cost','asset-market-price','asset-tags','asset-notes'].forEach(id => document.getElementById(id).value = '');
    document.getElementById('asset-date').value = new Date().toISOString().split('T')[0];
    document.getElementById('asset-risk').value = 'Medium';
    document.getElementById('asset-status').value = 'Active';
    document.getElementById('asset-acquisition-mode').value = 'wallet_funded';
    if (_categories.length) document.getElementById('asset-category').value = _categories[0].id;
    if (_wallets.length) {
      document.getElementById('asset-funding-wallet').value = _wallets[0].id;
    }
    syncCustodyWalletAutoFill(true);
  }
  const selectedType = getSelectedAssetTypeMeta();
  if (!assetId && document.getElementById('asset-acquisition-mode').value === 'wallet_funded' && !_wallets.length) {
    toast('Create a wallet before adding wallet-funded assets','info');
    openModal('modal-add-wallet');
    return;
  }
  if ((selectedType && selectedType.requiresCustodyWallet) && !_wallets.length) {
    toast('Create a wallet before adding custody-tracked assets','info');
    openModal('modal-add-wallet');
    return;
  }
  updateAssetPositionUI();
  updateAssetCostBasisPreview();
  updateAssetAcquisitionModeUI();
  openModal('modal-add-asset');
}

function validateMarketAssetPayload(payload, selectedType) {
  if (!isMarketAssetType(selectedType)) return null;

  const quantity = Number(payload.quantity || 0);
  const unitCost = Number(payload.unitCost || 0);
  const marketPrice = Number(payload.marketPrice || 0);

  if (!(quantity > 0)) return 'Market assets require quantity greater than zero.';
  if (unitCost < 0) return 'Unit cost cannot be negative.';
  if (marketPrice < 0) return 'Market price cannot be negative.';

  payload.purchasePrice = quantity * unitCost;
  payload.acquisitionCosts = 0;
  payload.totalCostBasis = payload.purchasePrice;
  payload.currentValue = quantity * marketPrice;
  return null;
}

async function saveAsset() {
  const id = document.getElementById('asset-id').value;
  const selectedType = getSelectedAssetTypeMeta();
  const payload = {
    id: id,
    name: document.getElementById('asset-name').value.trim(),
    assetTypeId: document.getElementById('asset-category').value,
    acquisitionMode: document.getElementById('asset-acquisition-mode').value,
    purchaseDate: document.getElementById('asset-date').value,
    purchasePrice: Number(document.getElementById('asset-purchase-price').value || 0),
    acquisitionCosts: Number(document.getElementById('asset-acquisition-costs').value || 0),
    totalCostBasis: Number(document.getElementById('asset-total-cost-basis').value || 0),
    currentValue: Number(document.getElementById('asset-current-value').value || 0),
    quantity: document.getElementById('asset-quantity').value,
    unitCost: document.getElementById('asset-unit-cost').value,
    marketPrice: document.getElementById('asset-market-price').value,
    riskLevel: document.getElementById('asset-risk').value,
    status: document.getElementById('asset-status').value,
    tags: document.getElementById('asset-tags').value,
    notes: document.getElementById('asset-notes').value,
    fundingWalletId: document.getElementById('asset-funding-wallet').value,
    custodyWalletId: document.getElementById('asset-custody-wallet').value,
    requiresCustodyWallet: !!(selectedType && selectedType.requiresCustodyWallet),
    originalAcquisitionMode: id ? ((_assetsData.find(x => x.id === id) || {}).acquisitionMode || '') : '',
    logValuation: !!id
  };
  if (!payload.name) return toast('Asset name required','error');
  if (!id && payload.acquisitionMode === 'wallet_funded' && !_wallets.length) {
    toast('Create a wallet before adding assets','error');
    openModal('modal-add-wallet');
    return;
  }
  if (!payload.assetTypeId) return toast('Asset type required','error');
  if (!id && payload.acquisitionMode === 'wallet_funded' && !payload.fundingWalletId) return toast('Wallet-funded assets require funding wallet','error');
  if (payload.requiresCustodyWallet && !payload.custodyWalletId) return toast('Selected asset type requires custody wallet','error');
  if (payload.custodyWalletId && !isCustodyWalletAllowedForType(selectedType, payload.custodyWalletId)) {
    return toast(custodyWalletRuleText(selectedType) || 'Selected custody wallet is not valid for this asset type.', 'error');
  }

  const marketValidationError = validateMarketAssetPayload(payload, selectedType);
  if (marketValidationError) return toast(marketValidationError, 'error');

  if (!id && payload.acquisitionMode === 'wallet_funded') {
    try {
      const walletsDetailed = await window.wealthData.getWalletsDetailed();
      const fundingWallet = walletsDetailed.find(w => w.id === payload.fundingWalletId);
      const availableBalance = Number(fundingWallet ? fundingWallet.balance : 0);
      const requiredAmount = Number(payload.totalCostBasis || 0);
      if (requiredAmount > availableBalance) {
        return toast(`Insufficient funds in the selected funding wallet. Available: BDT ${availableBalance.toFixed(2)}, required: BDT ${requiredAmount.toFixed(2)}.`, 'error');
      }
    } catch (error) {
      return toast(error && error.message ? error.message : 'Failed to validate wallet balance','error');
    }
  }

  const btn = document.getElementById('save-asset-btn');
  btn.disabled = true; btn.textContent = 'Saving...';
  const fn = id ? 'updateAsset' : 'addAsset';
  try {
    const r = await window.wealthData[fn](payload);
    btn.disabled = false; btn.textContent = 'Save Asset';
    if (r.success) {
      toast(id ? 'Asset updated' : 'Asset added','success');
      closeModal('modal-add-asset');
      loadAssetsList();
      _dashData = null;
    } else toast(r.message || 'Failed','error');
  } catch (error) {
    btn.disabled = false; btn.textContent = 'Save Asset';
    toast(error && error.message ? error.message : 'Error saving','error');
  }
}
/* ════ TRANSACTIONS PAGE ════ */
let _txnTypes = [];
function loadTransactionsPage() {
  google.script.run.withSuccessHandler(types => {
    _txnTypes = types;
    document.getElementById('txn-type-filter').innerHTML =
      '<option value="">All Types</option>' + types.map(t=>`<option value="${t}">${t}</option>`).join('');
    document.getElementById('txn-type').innerHTML = types.map(t=>`<option value="${t}">${t}</option>`).join('');
  }).getTransactionTypes();
  if (!_categories.length) {
    google.script.run.withSuccessHandler(cats => { _categories = cats; }).getCategories();
  }
  if (!_wallets.length) loadWalletsForSelects();
  if (!_assetsData.length) {
    google.script.run.withSuccessHandler(d => {
      _assetsData = d;
      document.getElementById('txn-asset').innerHTML = '<option value="">— None —</option>' +
        d.filter(a=>a.status!=='Archived').map(a=>`<option value="${a.id}">${a.name}</option>`).join('');
    }).getAssets();
  } else {
    document.getElementById('txn-asset').innerHTML = '<option value="">— None —</option>' +
      _assetsData.filter(a=>a.status!=='Archived').map(a=>`<option value="${a.id}">${a.name}</option>`).join('');
  }

  loadTransactionsList();
}

function loadTransactionsList() {
  const filters = {
    type: document.getElementById('txn-type-filter').value,
    search: document.getElementById('txn-search').value
  };
  document.getElementById('txn-table-body').innerHTML = `<tr><td colspan="7" class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Loading...</td></tr>`;
  google.script.run.withSuccessHandler(data => {
    if (data.error) { toast(data.error,'error'); return; }
    renderTransactions(data);
  }).getTransactions(filters);
}

const INCOME_TYPES = ['Deposit','Income','Dividend','Interest','Profit','Asset Sale','Sell','Bonus Share'];
function renderTransactions(list) {
  if (!list.length) {
    document.getElementById('txn-table-body').innerHTML = `<tr><td colspan="7">${emptyStateHTML('fa-receipt', 'No transactions yet', 'Transactions connect wallets, assets, income, and transfers.', '<button class="btn-primary btn-sm" onclick="openTxnForm()"><i class="fa-solid fa-plus"></i> Add Transaction</button><button class="btn-secondary btn-sm" onclick="openModal(\'modal-add-wallet\')"><i class="fa-solid fa-wallet"></i> Add Wallet</button>')}</td></tr>`;
    return;
  }
  document.getElementById('txn-table-body').innerHTML = list.map(t => {
    const isInc = INCOME_TYPES.includes(t.type);
    const focused = _transactionFocusId && t.id === _transactionFocusId;
    return `<tr class="${focused ? 'txn-row-focus' : ''}" data-transaction-id="${t.id}">
      <td>${t.dateDisplay}</td>
      <td><span class="txn-type-badge">${t.type}</span></td>
      <td>${t.assetName !== '—' ? t.assetName : t.walletName}</td>
      <td>${t.description || '—'}</td>
      <td class="${isInc?'amt-pos':'amt-neg'}">${isInc?'+':'-'}৳${fmt(t.amount)}</td>
      <td>${t.fee ? '৳'+fmt(t.fee) : '—'}</td>
      <td><button class="row-action-btn" onclick="removeTxn('${t.id}')"><i class="fa-solid fa-trash"></i></button></td>
    </tr>`;
  }).join('');
  if (_transactionFocusId) {
    setTimeout(() => {
      const row = document.querySelector(`[data-transaction-id="${_transactionFocusId}"]`);
      if (!row) return;
      row.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => {
        row.classList.remove('txn-row-focus');
        _transactionFocusId = '';
      }, 2400);
    }, 80);
  }
}

function removeTxn(id) {
  if (!confirm('Delete this transaction? This will also reverse the wallet balance.')) return;
  google.script.run.withSuccessHandler(r => {
    if (r.success) { toast('Deleted','success'); loadTransactionsList(); _dashData = null; }
    else toast(r.message||'Failed','error');
  }).deleteTransaction(id);
}

document.getElementById('txn-type') && document.getElementById('txn-type').addEventListener('change', function() {
  document.getElementById('txn-to-wallet-group').style.display = this.value === 'Transfer' ? 'block' : 'none';
});

function openTxnForm() {
  if (!_wallets.length) {
    toast('Create a wallet before recording transactions','info');
    openModal('modal-add-wallet');
    return;
  }
  document.getElementById('txn-date').value = new Date().toISOString().split('T')[0];
  document.getElementById('txn-amount').value = '';
  document.getElementById('txn-fee').value = 0;
  document.getElementById('txn-tax').value = 0;
  document.getElementById('txn-desc').value = '';
  document.getElementById('txn-asset').value = '';
  if (_wallets.length) document.getElementById('txn-wallet').value = _wallets[0].id;
  openModal('modal-add-txn');
}

function saveTransaction() {
  const payload = {
    transactionDate: document.getElementById('txn-date').value,
    assetId: document.getElementById('txn-asset').value,
    walletId: document.getElementById('txn-wallet').value,
    toWalletId: document.getElementById('txn-to-wallet').value,
    transactionType: document.getElementById('txn-type').value,
    amount: document.getElementById('txn-amount').value || 0,
    fee: document.getElementById('txn-fee').value || 0,
    tax: document.getElementById('txn-tax').value || 0,
    description: document.getElementById('txn-desc').value
  };
  if (!payload.amount || payload.amount <= 0) return toast('Enter a valid amount','error');
  if (!_wallets.length || !payload.walletId) return toast('Create a wallet before recording transactions','error');

  const btn = document.getElementById('save-txn-btn');
  btn.disabled = true; btn.textContent = 'Saving...';
  google.script.run.withSuccessHandler(r => {
    btn.disabled = false; btn.textContent = 'Save Transaction';
    if (r.success) {
      toast('Transaction saved','success');
      closeModal('modal-add-txn');
      loadTransactionsList();
      _dashData = null;
    } else toast(r.message||'Failed','error');
  }).withFailureHandler(()=>{btn.disabled=false;btn.textContent='Save Transaction';toast('Error','error');}).addTransaction(payload);
}

/* ════ WALLETS PAGE ════ */
function loadWalletsPage() {
  document.getElementById('wallets-grid').innerHTML = `<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Loading...</div>`;
  google.script.run.withSuccessHandler(data => {
    if (data.error) { toast(data.error,'error'); return; }
    renderWallets(data);
    loadWalletsForSelects();
  }).getWalletsDetailed();
}

const W_ICONS = { Cash:'💵', Bank:'🏦', Broker:'📊', MFS:'📱' };
function renderWallets(list) {
  if (!list.length) {
    document.getElementById('wallets-grid').innerHTML = emptyStateHTML('fa-wallet', 'Create your first wallet', 'Add a bank, cash, MFS, or broker wallet before recording assets and transactions.', '<button class="btn-primary btn-sm" onclick="openModal(\'modal-add-wallet\')"><i class="fa-solid fa-plus"></i> Add Wallet</button>', 'grid-column:1/-1;');
    return;
  }
  document.getElementById('wallets-grid').innerHTML = list.map(w => `
    <div class="wallet-card">
      <div class="wallet-card-icon">${W_ICONS[w.type]||'💳'}</div>
      <div class="wallet-card-name">${w.name}</div>
      <div class="wallet-card-type">Cash: ৳ ${fmt(w.cashBalance || w.balance)}</div>
      <div class="wallet-card-type">${w.custodyAssetCount ? `${w.custodyAssetCount} held asset${w.custodyAssetCount > 1 ? 's' : ''} · Held ৳ ${fmt(w.custodyCurrentValue)} · Total ৳ ${fmt(w.totalEconomicValue)}` : `Held ৳ 0 · Total ৳ ${fmt(w.totalEconomicValue || w.balance)}`}</div>
      <div class="wallet-card-type">${w.type} · ${w.currency}</div>
      <div class="wallet-card-balance">৳ ${fmt(w.balance)}</div>
      <div class="wallet-flows">
        <span class="wallet-flow-in">▲ ৳${fmt(w.inFlow)}</span>
        <span class="wallet-flow-out">▼ ৳${fmt(w.outFlow)}</span>
      </div>
    </div>`).join('');
}

function saveWallet() {
  const payload = {
    name: document.getElementById('wallet-name').value.trim(),
    type: document.getElementById('wallet-type').value,
    balance: document.getElementById('wallet-balance').value || 0,
    notes: document.getElementById('wallet-notes').value
  };
  if (!payload.name) return toast('Wallet name required','error');
  google.script.run.withSuccessHandler(r => {
    if (r.success) {
      toast('Wallet added','success');
      closeModal('modal-add-wallet');
      ['wallet-name','wallet-balance','wallet-notes'].forEach(id=>document.getElementById(id).value='');
      loadWalletsPage();
      _dashData = null;
    } else toast(r.message||'Failed','error');
  }).addWallet(payload);
}

/* ════ GOALS PAGE ════ */
let _goalsData = [];
function loadGoalsPage() {
  document.getElementById('goals-page-grid').innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><i class="fa-solid fa-spinner fa-spin"></i>Loading...</div>`;
  google.script.run.withSuccessHandler(data => {
    if (data.error) { toast(data.error,'error'); return; }
    _goalsData = data;
    renderGoalsPage();
  }).getGoals();
}

function renderGoalsPage() {
  if (!_goalsData.length) {
    document.getElementById('goals-page-grid').innerHTML = emptyStateHTML('fa-bullseye', 'Set your first goal', 'Goals help connect your portfolio to specific outcomes.', '<button class="btn-primary btn-sm" onclick="openGoalForm(\'\')"><i class="fa-solid fa-plus"></i> Add Goal</button>', 'grid-column:1/-1;');
    return;
  }
  document.getElementById('goals-page-grid').innerHTML = _goalsData.map(g => `
    <div class="goal-page-card">
      <div class="goal-name">${g.name}<span class="goal-priority priority-${g.priority}">${g.priority}</span></div>
      <div class="goal-amounts">
        <span>৳ ${fmt(g.current)}</span>
        <span>৳ ${fmt(g.target)}</span>
      </div>
      <div class="goal-bar-bg"><div class="goal-bar-fill" style="width:${g.pct}%"></div></div>
      <div class="goal-pct">${g.pct}% complete ${g.status==='Completed'?'🎉':''}</div>
      ${g.targetDate ? `<div class="goal-target-date"><i class="fa-regular fa-calendar"></i> Target: ${new Date(g.targetDate).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})}</div>` : ''}
      <div class="goal-card-actions">
        <button class="btn-secondary" onclick="quickAddToGoal('${g.id}')"><i class="fa-solid fa-plus"></i> Add Funds</button>
        <button class="btn-secondary" onclick="openGoalForm('${g.id}')"><i class="fa-solid fa-pen"></i> Edit</button>
      </div>
    </div>`).join('');
}

function quickAddToGoal(goalId) {
  const amt = prompt('Add amount to this goal (৳):');
  if (!amt || isNaN(amt) || amt<=0) return;
  google.script.run.withSuccessHandler(r => {
    if (r.success) { toast('Goal updated','success'); loadGoalsPage(); }
    else toast('Failed','error');
  }).addToGoal(goalId, amt);
}

function openGoalForm(goalId) {
  document.getElementById('goal-modal-title').textContent = goalId ? 'Edit Goal' : 'Add Goal';
  document.getElementById('goal-id').value = goalId || '';
  if (goalId) {
    const g = _goalsData.find(x=>x.id===goalId);
    if (!g) {
      toast('Goal record was not found', 'error');
      return;
    }
    document.getElementById('goal-name').value = g.name;
    document.getElementById('goal-priority').value = g.priority;
    document.getElementById('goal-target').value = g.target;
    document.getElementById('goal-current').value = g.current;
    document.getElementById('goal-date').value = g.targetDate;
    document.getElementById('goal-notes').value = g.notes;
  } else {
    ['goal-name','goal-target','goal-current','goal-notes'].forEach(id=>document.getElementById(id).value='');
    document.getElementById('goal-priority').value = 'Medium';
    document.getElementById('goal-current').value = 0;
    const d = new Date(); d.setFullYear(d.getFullYear()+1);
    document.getElementById('goal-date').value = d.toISOString().split('T')[0];
  }
  openModal('modal-add-goal');
}

function saveGoal() {
  const id = document.getElementById('goal-id').value;
  const payload = {
    id: id,
    name: document.getElementById('goal-name').value.trim(),
    target: document.getElementById('goal-target').value || 0,
    current: document.getElementById('goal-current').value || 0,
    targetDate: document.getElementById('goal-date').value,
    priority: document.getElementById('goal-priority').value,
    notes: document.getElementById('goal-notes').value
  };
  if (!payload.name) return toast('Goal name required','error');
  const fn = id ? 'updateGoal' : 'addGoal';
  google.script.run.withSuccessHandler(r => {
    if (r.success) {
      toast(id?'Goal updated':'Goal added','success');
      closeModal('modal-add-goal');
      loadGoalsPage();
      _dashData = null;
    } else toast(r.message||'Failed','error');
  })[fn](payload);
}

/* ════ BUDGET PAGE ════ */
let _budgetPeriodType = 'monthly';
let _budgetTracking = [];
let _budgetSummary = null;
let _budgetMeta = { periods: [], lines: [] };

function budgetStatusBadge(status) {
  const normalized = String(status || 'healthy').toLowerCase();
  return `<span class="budget-status ${normalized}">${normalized.charAt(0).toUpperCase() + normalized.slice(1)}</span>`;
}

function budgetScopeLabel(scope) {
  const labels = {
    overall: 'Overall Budget',
    category: 'Category Budget',
    asset_type: 'Asset Type Budget',
    wallet: 'Wallet Budget'
  };
  return labels[scope] || scope || 'Budget';
}

function budgetCategoryValue(label) {
  return String(label || '').trim().toLowerCase().replace(/\s+/g, '_');
}

function budgetDateDisplay(value) {
  if (!value) return '';
  return new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function localDateString(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function normalizedBudgetPeriodStart(periodType, startValue) {
  const d = new Date(startValue + 'T00:00:00');
  if (periodType === 'yearly') return `${d.getFullYear()}-01-01`;
  return localDateString(new Date(d.getFullYear(), d.getMonth(), 1));
}

function budgetLineMeta(id) {
  return (_budgetMeta.lines || []).find(line => line.id === id) || null;
}

function budgetPeriodMeta(id) {
  return (_budgetMeta.periods || []).find(period => period.id === id) || null;
}

function syncBudgetPeriodButtons() {
  document.querySelectorAll('#page-budget .filter-btn').forEach(btn => btn.classList.remove('active'));
  const active = document.getElementById(`budget-period-${_budgetPeriodType}`);
  if (active) active.classList.add('active');
}

async function setBudgetPeriod(periodType, btn) {
  _budgetPeriodType = periodType === 'yearly' ? 'yearly' : 'monthly';
  if (btn) {
    document.querySelectorAll('#page-budget .filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  }
  await loadBudgetPage();
}

async function loadBudgetPage() {
  const summaryEl = document.getElementById('budget-summary');
  const contentEl = document.getElementById('budget-content');
  if (!summaryEl || !contentEl) return;
  syncBudgetPeriodButtons();
  summaryEl.innerHTML = '';
  contentEl.innerHTML = `<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Loading budgets...</div>`;
  try {
    const [tracking, summary, meta] = await Promise.all([
      window.wealthData.getBudgetTracking(_budgetPeriodType),
      window.wealthData.getBudgetTrackingSummary(_budgetPeriodType),
      window.wealthData.getBudgetMetadata(_budgetPeriodType)
    ]);
    _budgetTracking = tracking || [];
    _budgetSummary = summary || null;
    _budgetMeta = meta || { periods: [], lines: [] };
    renderBudgetPage();
  } catch (error) {
    contentEl.innerHTML = emptyStateHTML('fa-triangle-exclamation', 'Unable to load budgets', error && error.message ? error.message : 'Please try again.');
  }
}

function renderBudgetPage() {
  const summaryEl = document.getElementById('budget-summary');
  const contentEl = document.getElementById('budget-content');
  if (!_budgetTracking.length) {
    summaryEl.innerHTML = '';
    contentEl.innerHTML = emptyStateHTML(
      'fa-scale-balanced',
      'No budgets yet',
      'Create monthly or yearly budgets for overall spend, transaction categories, asset types, or wallets.',
      '<button class="btn-primary btn-sm" onclick="openBudgetForm()"><i class="fa-solid fa-plus"></i> Add Budget</button>'
    );
    return;
  }

  const summary = _budgetSummary || {};
  summaryEl.innerHTML = `
    <div class="budget-summary-grid">
      <div class="budget-summary-card">
        <span>Budget Amount</span>
        <strong>${fmtCurrency(summary.totalBudgetAmount || 0)}</strong>
      </div>
      <div class="budget-summary-card">
        <span>Actual Amount</span>
        <strong>${fmtCurrency(summary.totalActualAmount || 0)}</strong>
      </div>
      <div class="budget-summary-card ${Number(summary.totalRemainingAmount || 0) < 0 ? 'danger' : ''}">
        <span>Remaining Amount</span>
        <strong>${fmtCurrency(summary.totalRemainingAmount || 0)}</strong>
      </div>
      <div class="budget-summary-card">
        <span>Utilization</span>
        <strong>${Number(summary.averageUtilizationPercent || 0).toFixed(1)}%</strong>
        ${budgetStatusBadge(summary.budgetStatus || 'healthy')}
      </div>
    </div>`;

  const groups = [
    ['overall', 'Overall Budget'],
    ['category', 'Category Budgets'],
    ['asset_type', 'Asset Type Budgets'],
    ['wallet', 'Wallet Budgets']
  ];
  contentEl.innerHTML = groups.map(([scope, title]) => {
    const rows = _budgetTracking.filter(row => row.scopeType === scope);
    if (!rows.length) return '';
    return `
      <section class="budget-section">
        <div class="budget-section-title">${title}</div>
        <div class="budget-card-grid">
          ${rows.map(renderBudgetCard).join('')}
        </div>
      </section>`;
  }).join('');
}

function renderBudgetCard(row) {
  const remaining = Number(row.remainingAmount || 0);
  const utilization = Math.max(0, Number(row.utilizationPercent || 0));
  const barWidth = Math.min(100, utilization);
  const period = budgetPeriodMeta(row.budgetPeriodId);
  const rangeText = row.periodStart && row.periodEnd
    ? `${budgetDateDisplay(row.periodStart)} - ${budgetDateDisplay(row.periodEnd)}`
    : '';
  return `
    <div class="budget-card budget-${row.budgetStatus}" data-budget-line-id="${row.budgetLineId}">
      <div class="budget-card-top">
        <div>
          <div class="budget-card-name">${row.scopeLabel || budgetScopeLabel(row.scopeType)}</div>
          <div class="budget-card-meta">${budgetScopeLabel(row.scopeType)}${period && period.name ? ` · ${period.name}` : ''}</div>
        </div>
        ${budgetStatusBadge(row.budgetStatus)}
      </div>
      <div class="budget-amount-row">
        <div><span>Budget</span><strong>${fmtCurrency(row.budgetAmount || 0)}</strong></div>
        <div><span>Actual</span><strong>${fmtCurrency(row.actualAmount || 0)}</strong></div>
        <div><span>Remaining</span><strong class="${remaining < 0 ? 'amt-neg' : 'amt-pos'}">${fmtCurrency(remaining)}</strong></div>
      </div>
      <div class="budget-progress">
        <div class="budget-progress-fill ${row.budgetStatus}" style="width:${barWidth}%"></div>
      </div>
      <div class="budget-card-footer">
        <span>${utilization.toFixed(1)}% used${rangeText ? ` · ${rangeText}` : ''}</span>
        <div class="budget-card-actions">
          <button class="row-action-btn" title="Edit" onclick="openBudgetForm('${row.budgetLineId}')"><i class="fa-solid fa-pen"></i></button>
          <button class="row-action-btn" title="Archive" onclick="archiveBudget('${row.budgetLineId}')"><i class="fa-solid fa-box-archive"></i></button>
        </div>
      </div>
    </div>`;
}

function focusBudgetCard(lineId) {
  if (!lineId) return;
  const card = document.querySelector(`[data-budget-line-id="${lineId}"]`);
  if (!card) return;
  card.classList.add('budget-card-focus');
  card.scrollIntoView({ behavior: 'smooth', block: 'center' });
  setTimeout(() => card.classList.remove('budget-card-focus'), 2200);
}

async function prepareBudgetFormSelects() {
  if (!_txnTypes.length) _txnTypes = await window.wealthData.getTransactionTypes();
  if (!_categories.length) _categories = await window.wealthData.getCategories();
  if (!_wallets.length) await loadWalletsForSelects();

  document.getElementById('budget-category').innerHTML = _txnTypes
    .map(type => `<option value="${budgetCategoryValue(type)}">${type}</option>`)
    .join('');
  document.getElementById('budget-asset-type').innerHTML = _categories.length
    ? _categories.map(type => `<option value="${type.id}">${type.name}</option>`).join('')
    : '<option value="">No asset types</option>';
  document.getElementById('budget-wallet').innerHTML = _wallets.length
    ? _wallets.map(wallet => `<option value="${wallet.id}">${wallet.name}</option>`).join('')
    : '<option value="">No wallets</option>';
}

function updateBudgetScopeUI() {
  const scope = document.getElementById('budget-scope').value;
  document.getElementById('budget-category-group').style.display = scope === 'category' ? 'block' : 'none';
  document.getElementById('budget-asset-type-group').style.display = scope === 'asset_type' ? 'block' : 'none';
  document.getElementById('budget-wallet-group').style.display = scope === 'wallet' ? 'block' : 'none';
}

function updateBudgetEndDate() {
  const startEl = document.getElementById('budget-start');
  const endEl = document.getElementById('budget-end');
  const period = document.getElementById('budget-period').value;
  if (!startEl.value) {
    endEl.value = '';
    return;
  }
  const start = new Date(startEl.value + 'T00:00:00');
  if (period === 'yearly') {
    endEl.value = `${start.getFullYear()}-12-31`;
  } else {
    const end = new Date(start.getFullYear(), start.getMonth() + 1, 0);
    endEl.value = localDateString(end);
  }
}

async function openBudgetForm(lineId = '') {
  try {
    await prepareBudgetFormSelects();
    const line = lineId ? budgetLineMeta(lineId) : null;
    const period = line ? budgetPeriodMeta(line.budget_period_id) : null;
    document.getElementById('budget-modal-title').textContent = line ? 'Edit Budget' : 'Add Budget';
    document.getElementById('budget-line-id').value = line ? line.id : '';
    document.getElementById('budget-name').value = period ? (period.name || '') : '';
    document.getElementById('budget-scope').value = line ? line.scope_type : 'overall';
    document.getElementById('budget-category').value = line && line.scope_key ? line.scope_key : (document.getElementById('budget-category').value || '');
    document.getElementById('budget-asset-type').value = line && line.asset_type_id ? line.asset_type_id : (document.getElementById('budget-asset-type').value || '');
    document.getElementById('budget-wallet').value = line && line.wallet_id ? line.wallet_id : (document.getElementById('budget-wallet').value || '');
    document.getElementById('budget-amount').value = line ? Number(line.budget_amount || 0) : '';
    document.getElementById('budget-period').value = period ? period.period_type : _budgetPeriodType;
    document.getElementById('budget-start').value = period ? period.period_start : new Date().toISOString().split('T')[0];
    document.getElementById('budget-period').onchange = updateBudgetEndDate;
    document.getElementById('budget-start').onchange = updateBudgetEndDate;
    updateBudgetScopeUI();
    updateBudgetEndDate();
    openModal('modal-add-budget');
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed to prepare budget form', 'error');
  }
}

function budgetPayloadFromForm() {
  const scope = document.getElementById('budget-scope').value;
  return {
    name: document.getElementById('budget-name').value.trim(),
    scopeType: scope,
    scopeKey: scope === 'category' ? document.getElementById('budget-category').value : '',
    assetTypeId: scope === 'asset_type' ? document.getElementById('budget-asset-type').value : '',
    walletId: scope === 'wallet' ? document.getElementById('budget-wallet').value : '',
    budgetAmount: Number(document.getElementById('budget-amount').value || 0),
    periodType: document.getElementById('budget-period').value,
    periodStart: document.getElementById('budget-start').value,
    direction: 'expense',
    alertThresholdPct: 80
  };
}

function budgetScopeChanged(original, payload, targetPeriodStart, targetPeriodType) {
  if (!original) return false;
  const period = budgetPeriodMeta(original.budget_period_id);
  if (!period) return true;
  if (period.period_type !== targetPeriodType) return true;
  if (period.period_start !== targetPeriodStart) return true;
  if (original.scope_type !== payload.scopeType) return true;
  if ((original.scope_key || '') !== (payload.scopeKey || '')) return true;
  if ((original.asset_type_id || '') !== (payload.assetTypeId || '')) return true;
  if ((original.wallet_id || '') !== (payload.walletId || '')) return true;
  return false;
}

async function saveBudget() {
  const lineId = document.getElementById('budget-line-id').value;
  const original = lineId ? budgetLineMeta(lineId) : null;
  const payload = budgetPayloadFromForm();
  if (!payload.name) return toast('Budget name required', 'error');
  if (!(payload.budgetAmount >= 0)) return toast('Enter a valid budget amount', 'error');
  if (!payload.periodStart) return toast('Start date required', 'error');
  if (payload.scopeType === 'asset_type' && !payload.assetTypeId) return toast('Select an asset type', 'error');
  if (payload.scopeType === 'wallet' && !payload.walletId) return toast('Select a wallet', 'error');
  if (payload.scopeType === 'category' && !payload.scopeKey) return toast('Select a category', 'error');

  const targetPeriodStart = normalizedBudgetPeriodStart(payload.periodType, payload.periodStart);
  if (original && budgetScopeChanged(original, payload, targetPeriodStart, payload.periodType)) {
    payload.replaceBudgetLineId = original.id;
  }

  const btn = document.getElementById('save-budget-btn');
  btn.disabled = true;
  btn.textContent = 'Saving...';
  try {
    const result = await window.wealthData.saveBudgetLine(payload);
    btn.disabled = false;
    btn.textContent = 'Save Budget';
    if (result.success) {
      toast(lineId ? 'Budget updated' : 'Budget created', 'success');
      closeModal('modal-add-budget');
      _budgetPeriodType = payload.periodType;
      await loadBudgetPage();
    }
  } catch (error) {
    btn.disabled = false;
    btn.textContent = 'Save Budget';
    toast(error && error.message ? error.message : 'Failed to save budget', 'error');
  }
}

async function archiveBudget(lineId) {
  if (!confirm('Archive this budget?')) return;
  try {
    const result = await window.wealthData.archiveBudgetLine(lineId);
    if (result.success) {
      toast('Budget archived', 'success');
      await loadBudgetPage();
    }
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed to archive budget', 'error');
  }
}

/* ════ RECURRING PAGE ════ */
function loadRecurringPage() {
  const target = document.getElementById('rules-list');
  if (target) target.innerHTML = `<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Loading recurring rules...</div>`;
}

function renderRules(list) {
  if (!list.length) {
    document.getElementById('rules-table-body').innerHTML = `<tr><td colspan="8" class="empty-state"><i class="fa-solid fa-arrows-rotate"></i>No recurring rules yet.</td></tr>`;
    return;
  }
  document.getElementById('rules-table-body').innerHTML = list.map(r => `
    <tr>
      <td>${r.name}</td>
      <td><span class="txn-type-badge">${r.type}</span></td>
      <td>৳${fmt(r.amount)}</td>
      <td>${r.frequency}</td>
      <td>${r.nextRunDate ? new Date(r.nextRunDate).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}) : '—'}</td>
      <td>${r.autoConfirm ? '🤖 Auto-Confirm' : '👁 Approval'}</td>
      <td><span class="status-toggle ${r.status==='Active'?'active':'inactive'}" onclick="toggleRule('${r.id}',this)"></span></td>
      <td><button class="row-action-btn" onclick="removeRule('${r.id}')"><i class="fa-solid fa-trash"></i></button></td>
    </tr>`).join('');
}

function toggleRule(id, el) {
  toast('Loading recurring rule actions...', 'info');
}

function removeRule(id) {
  toast('Loading recurring rule actions...', 'info');
}

function openRuleForm() {
  openModal('modal-add-rule');
}

function saveRule() {
  toast('Loading recurring rule actions...', 'info');
}

function runAutomationNow() {
  toast('Use Run Once on an individual recurring rule for now.', 'info');
}

/* ════ ASSET DETAIL MODAL ════ */
function openAssetDetail(assetId) {
  document.getElementById('ad-title').textContent = 'Loading...';
  document.getElementById('ad-body').innerHTML = `<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Loading...</div>`;
  openModal('modal-asset-detail');
  google.script.run.withSuccessHandler(d => {
    if (d.error) { toast(d.error,'error'); return; }
    renderAssetDetail(d);
  }).getAssetDetail(assetId);
}

function renderAssetDetail(d) {
  const a = d.asset;
  document.getElementById('ad-title').textContent = a.name;
  const directExpense = Number(a.directExpense || 0);
  const allocatedExpense = Number(a.allocatedExpense || 0);
  const totalExpense = Number(a.totalExpense || 0);
  const profit = Number(a.profit || 0);
  const roi = Number(a.roi || 0);
  const positionRows = a.isMarketAsset ? `
      <div class="report-list-item"><span>Quantity</span><span>${a.quantity}</span></div>
      <div class="report-list-item"><span>Unit Cost</span><span>BDT ${fmt(a.unitCost || 0)}</span></div>
      <div class="report-list-item"><span>Market Price</span><span>BDT ${fmt(a.marketPrice || 0)}</span></div>
    ` : '';

  document.getElementById('ad-body').innerHTML = `
    <div class="ad-stat-row">
      <div class="ad-stat"><div class="ad-stat-val">BDT ${fmt(a.currentValue)}</div><div class="ad-stat-label">Current Value</div></div>
      <div class="ad-stat"><div class="ad-stat-val">BDT ${fmt(a.purchaseValue)}</div><div class="ad-stat-label">Purchase Value</div></div>
      <div class="ad-stat"><div class="ad-stat-val">BDT ${fmt(totalExpense)}</div><div class="ad-stat-label">Total Expense</div></div>
      <div class="ad-stat"><div class="ad-stat-val" style="color:${profit >= 0 ? '#22C55E' : '#EF4444'}">BDT ${fmt(profit)}</div><div class="ad-stat-label">Profit</div></div>
      <div class="ad-stat"><div class="ad-stat-val" style="color:${roi >= 0 ? '#22C55E' : '#EF4444'}">${roi.toFixed(1)}%</div><div class="ad-stat-label">ROI</div></div>
    </div>
    <div class="card-panel" style="margin-bottom:16px;padding:16px;">
      <div class="report-list-item"><span>Acquisition Mode</span><span>${a.acquisitionMode || 'imported'}</span></div>
      <div class="report-list-item"><span>Funding Wallet</span><span>${a.fundingWalletName || 'Not derivable'}</span></div>
      <div class="report-list-item"><span>Custody Wallet</span><span>${a.custodyWalletName || 'Not assigned'}</span></div>
      ${positionRows}
      <div class="report-list-item"><span>Direct Expense</span><span>BDT ${fmt(directExpense)}</span></div>
      <div class="report-list-item"><span>Allocated Expense</span><span>BDT ${fmt(allocatedExpense)}</span></div>
      <div class="report-list-item"><span>Total Expense</span><span>BDT ${fmt(totalExpense)}</span></div>
      <div class="report-list-item"><span>Purchase Value</span><span>BDT ${fmt(a.purchaseValue)}</span></div>
      <div class="report-list-item"><span>Current Value</span><span>BDT ${fmt(a.currentValue)}</span></div>
      <div class="report-list-item"><span>Profit</span><span style="color:${profit >= 0 ? '#22C55E' : '#EF4444'}">BDT ${fmt(profit)}</span></div>
      <div class="report-list-item"><span>ROI</span><span style="color:${roi >= 0 ? '#22C55E' : '#EF4444'}">${roi.toFixed(1)}%</span></div>
    </div>
    <div class="ad-tabs">
      <div class="ad-tab active" onclick="adTab(this,'transactions')">Transactions</div>
      <div class="ad-tab" onclick="adTab(this,'notes')">Notes</div>
      <div class="ad-tab" onclick="adTab(this,'valuation')">Valuation History</div>
    </div>
    <div class="ad-tab-content active" id="ad-transactions">
      ${d.transactions.length ? d.transactions.map(t=>`
        <div class="txn-item">
          <div class="txn-dot" style="background:${INCOME_TYPES.includes(t.type)?'#22C55E':'#EF4444'}"></div>
          <div class="txn-info"><div class="txn-desc">${t.description||t.type}</div><div class="txn-date">${t.date} � ${t.type}</div></div>
          <div class="txn-amount ${INCOME_TYPES.includes(t.type)?'income':'expense'}">BDT ${fmt(t.amount)}</div>
        </div>`).join('') : '<div class="empty-state">No transactions yet</div>'}
    </div>
    <div class="ad-tab-content" id="ad-notes">
      ${comingSoonHTML('assetNotes')}
    </div>
    <div class="ad-tab-content" id="ad-valuation">
      ${d.valuations.length ? `<div class="chart-wrap" style="height:200px;"><canvas id="ad-val-chart"></canvas></div>` : '<div class="empty-state">No valuation history yet</div>'}
    </div>
  `;

  if (d.valuations.length) {
    setTimeout(() => {
      new Chart(document.getElementById('ad-val-chart'), {
        type: 'line',
        data: { labels: d.valuations.map(v=>v.date), datasets:[{label:'Value',data:d.valuations.map(v=>v.value),borderColor:'#6366F1',backgroundColor:'rgba(99,102,241,.1)',tension:.4,fill:true}] },
        options: { responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}}, scales:{x:{ticks:{color:'#64748B'},grid:{display:false}},y:{ticks:{color:'#64748B'},grid:{color:'rgba(255,255,255,.05)'}}} }
      });
    }, 50);
  }
}
function adTab(el, name) {
  document.querySelectorAll('.ad-tab').forEach(t=>t.classList.remove('active'));
  document.querySelectorAll('.ad-tab-content').forEach(t=>t.classList.remove('active'));
  el.classList.add('active');
  document.getElementById('ad-'+name).classList.add('active');
}

function addAssetNoteFn(assetId) {
  showComingSoon('assetNotes');
}

/* ════ NOTIFICATIONS PAGE ════ */
let _notifData = [];
let _activityLogData = [];
let _notifTab = 'alerts';
let _activityFocusId = '';
let _transactionFocusId = '';
let _activityFilterType = 'all';
let _activitySearchTerm = '';
function loadNotificationsPage() {
  document.getElementById('notif-list').innerHTML = `<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Loading...</div>`;
  google.script.run.withSuccessHandler(data => {
    if (data.error) { toast(data.error,'error'); return; }
    _notifData = data;
    renderNotifications();
  }).getNotifications();
}

const NOTIF_ICONS = { Critical:'fa-triangle-exclamation', Due:'fa-calendar-day', Insight:'fa-lightbulb', Milestone:'fa-trophy', Recurring:'fa-arrows-rotate', Goal:'fa-bullseye', Financial:'fa-coins', Asset:'fa-chart-line', Budget:'fa-scale-balanced', System:'fa-gear' };
const ACTIVITY_ICONS = { asset:'fa-chart-line', wallet:'fa-wallet', transaction:'fa-receipt', allocation:'fa-layer-group', goal:'fa-bullseye', recurring:'fa-arrows-rotate', budget:'fa-scale-balanced' };
const ACTIVITY_FILTERS = [
  { type: 'all', label: 'All' },
  { type: 'asset', label: 'Assets' },
  { type: 'transaction', label: 'Transactions' },
  { type: 'allocation', label: 'Allocations' },
  { type: 'recurring', label: 'Recurring' },
  { type: 'budget', label: 'Budgets' },
  { type: 'goal', label: 'Goals' },
  { type: 'wallet', label: 'Wallets' }
];
function openNotificationsCenter(tab) {
  if (tab) _notifTab = tab;
  showPage('notifications');
}
function setNotificationTab(tab) {
  _notifTab = tab;
  document.querySelectorAll('#page-notifications .notif-tab').forEach(btn => btn.classList.toggle('active', btn.dataset.tab === tab));
  renderNotifications();
}
function focusActivityEntry() {
  if (!_activityFocusId) return;
  setTimeout(() => {
    const el = document.querySelector(`[data-activity-id="${_activityFocusId}"]`);
    if (!el) return;
    el.classList.add('activity-focus');
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => el.classList.remove('activity-focus'), 2200);
    _activityFocusId = '';
  }, 80);
}
async function openTransactionView(transactionId) {
  _transactionFocusId = transactionId || '';
  showPage('transactions');
  const searchEl = document.getElementById('txn-search');
  if (transactionId && searchEl) searchEl.value = transactionId;
  if (typeof loadTransactionsList === 'function') await loadTransactionsList();
}
function activityTypeLabel(type) {
  const found = ACTIVITY_FILTERS.find(item => item.type === type);
  return found ? found.label.replace(/s$/, '') : 'Activity';
}
function activityActionHint(item) {
  const actionType = item.actionType || '';
  if (actionType === 'allocation') return 'Open source transaction';
  if (actionType === 'recurring_rule') return item.sourceTransactionId ? 'Open recurring rule' : 'Open rule';
  if (actionType === 'transaction') return 'Open transaction';
  if (actionType === 'asset') return 'Open asset';
  if (actionType === 'wallet') return 'Open wallet';
  if (actionType === 'goal') return 'Open goal';
  if (actionType === 'budget') return 'View budget';
  if (actionType === 'edit_budget') return 'Edit budget';
  return 'Open';
}
function filteredActivityLog() {
  const term = (_activitySearchTerm || '').trim().toLowerCase();
  return (_activityLogData || []).filter(item => {
    const matchesType = _activityFilterType === 'all' || item.type === _activityFilterType;
    if (!matchesType) return false;
    if (!term) return true;
    const haystack = [
      item.title,
      item.message,
      item.type,
      item.createdAt,
      item.targetId,
      item.sourceTransactionId,
      item.allocationId
    ].filter(Boolean).join(' ').toLowerCase();
    return haystack.includes(term);
  });
}
function setActivityFilter(type) {
  _activityFilterType = type || 'all';
  renderNotifications();
}
function setActivitySearch(value) {
  _activitySearchTerm = value || '';
  renderNotifications();
}
function inferNotificationAction(item) {
  const text = `${item.title || ''} ${item.category || ''} ${item.type || ''}`.toLowerCase();
  if (item.actionType) return item;
  if (text.includes('allocation')) return Object.assign({}, item, { actionType: 'allocation', targetId: item.targetId || String(item.id || '').replace(/^allocation-/, ''), fallbackPage: 'transactions' });
  if (text.includes('cash') || text.includes('wallet') || text.includes('balance')) return Object.assign({}, item, { actionType: 'page', targetId: 'wallets' });
  if (text.includes('goal')) return Object.assign({}, item, { actionType: 'page', targetId: 'goals' });
  if (text.includes('budget')) return Object.assign({}, item, { actionType: 'budget', targetId: item.targetId || '', fallbackPage: 'budget' });
  if (text.includes('fixed deposit') || text.includes('matur')) return Object.assign({}, item, { actionType: item.targetId ? 'asset' : 'page', targetId: item.targetId || 'assets' });
  if (text.includes('recurring') || text.includes('due soon')) return Object.assign({}, item, { actionType: 'page', targetId: 'transactions' });
  return Object.assign({}, item, { actionType: 'page', targetId: item.fallbackPage || 'notifications' });
}
async function handleRoutedAction(item) {
  if (!item) return;
  item = inferNotificationAction(item);
  const actionType = item.actionType || '';
  const targetId = item.targetId || '';
  if (actionType === 'page') {
    showPage(targetId || item.fallbackPage || 'dashboard');
    return;
  }
  if (actionType === 'asset' && targetId) {
    showPage('assets');
    setTimeout(() => openAssetDetail(targetId), 80);
    return;
  }
  if (actionType === 'wallet' && targetId) {
    showPage('wallets');
    setTimeout(() => openWalletDetail(targetId), 80);
    return;
  }
  if ((actionType === 'goal' || actionType === 'forecast_goal') && targetId) {
    showPage('goals');
    setTimeout(async () => {
      try {
        if (typeof loadGoalsPage === 'function') await loadGoalsPage();
        openGoalForm(targetId);
      } catch (error) {
        toast(error && error.message ? error.message : 'Unable to open goal', 'error');
      }
    }, 120);
    return;
  }
  if (actionType === 'transaction' && targetId) {
    await openTransactionView(targetId);
    return;
  }
  if (actionType === 'recurring_rule' && targetId) {
    showPage('recurring');
    setTimeout(() => openRuleForm(targetId), 120);
    return;
  }
  if (actionType === 'run_recurring' && targetId) {
    showPage('recurring');
    setTimeout(() => runRuleOnce(targetId), 180);
    return;
  }
  if (actionType === 'budget') {
    if (item.periodType) _budgetPeriodType = item.periodType;
    showPage('budget');
    await loadBudgetPage();
    if (targetId) {
      focusBudgetCard(targetId);
    }
    return;
  }
  if (actionType === 'edit_budget' && targetId) {
    if (item.periodType) _budgetPeriodType = item.periodType;
    showPage('budget');
    await loadBudgetPage();
    openBudgetForm(targetId);
    return;
  }
  if (actionType === 'allocation') {
    const activityId = item.id && String(item.id).indexOf('allocation-') === 0 ? item.id : ('allocation-' + targetId);
    const activity = (_activityLogData || []).find(a => a.id === activityId);
    if (activity) {
      _activityFocusId = activity.id;
      setNotificationTab('activity');
      focusActivityEntry();
      return;
    }
    await openTransactionView(item.sourceTransactionId || targetId || '');
    return;
  }
  if (item.fallbackPage) showPage(item.fallbackPage);
}
function handleNotificationAction(notificationId) {
  const item = (_notifData || []).find(n => n.id === notificationId);
  handleRoutedAction(item);
}
function handleActivityAction(activityId) {
  const item = (_activityLogData || []).find(a => a.id === activityId);
  if (!item) return;
  if (item.actionType === 'allocation') {
    if (item.sourceTransactionId) openTransactionView(item.sourceTransactionId);
    else toast('Source transaction is not available for this allocation', 'info');
    return;
  }
  handleRoutedAction(item);
}
function updateNotificationBadge() {
  const unread = (_notifData || []).filter(n => n.readStatus === 'Unread').length;
  const badge = document.getElementById('notif-count');
  const dot = document.getElementById('notif-dot');
  if (badge) badge.textContent = unread;
  if (dot) dot.style.display = unread > 0 ? 'block' : 'none';
}
function renderNotifications() {
  updateNotificationBadge();
  const listEl = document.getElementById('notif-list');
  if (_notifTab === 'activity') {
    if (!_activityLogData.length) {
      listEl.innerHTML = emptyStateHTML('fa-clock-rotate-left', 'No activity yet', 'Create assets, wallets, transactions, allocations, or goals to build the log.');
      return;
    }
    const activityItems = filteredActivityLog();
    const toolbar = `
      <div class="activity-toolbar">
        <div class="activity-filter-chips">
          ${ACTIVITY_FILTERS.map(filter => `
            <button type="button" class="activity-filter-btn ${_activityFilterType === filter.type ? 'active' : ''}" onclick="setActivityFilter('${filter.type}')">${filter.label}</button>
          `).join('')}
        </div>
        <div class="activity-search-wrap">
          <i class="fa-solid fa-magnifying-glass"></i>
          <input class="activity-search-input" value="${escapeHTML(_activitySearchTerm)}" placeholder="Search activity" oninput="setActivitySearch(this.value)">
        </div>
      </div>`;
    if (!activityItems.length) {
      listEl.innerHTML = toolbar + emptyStateHTML('fa-filter', 'No matching activity', 'Adjust the filter or search term to inspect another part of the timeline.');
      return;
    }
    listEl.innerHTML = toolbar + `<div class="activity-timeline">` + activityItems.map(a => `
      <button type="button" class="notif-item activity-item activity-timeline-item" data-activity-id="${a.id}" onclick="handleActivityAction('${a.id}')">
        <div class="notif-icon Activity"><i class="fa-solid ${ACTIVITY_ICONS[a.type]||'fa-clock-rotate-left'}"></i></div>
        <div class="notif-body">
          <div class="activity-item-head">
            <div class="notif-title">${escapeHTML(a.title || 'Activity')}</div>
            <span class="activity-type-pill">${activityTypeLabel(a.type)}</span>
          </div>
          <div class="notif-msg">${escapeHTML(a.message || '')}</div>
          <div class="notif-meta">${escapeHTML(a.createdAt || '')}</div>
          <div class="activity-route-hint"><i class="fa-solid fa-arrow-up-right-from-square"></i>${activityActionHint(a)}</div>
        </div>
      </button>`).join('') + `</div>`;
    focusActivityEntry();
    return;
  }
  if (!_notifData.length) {
    listEl.innerHTML = emptyStateHTML('fa-bell', 'No alerts right now', 'Run a portfolio scan to refresh financial health alerts.', '<button class="btn-secondary btn-sm" onclick="genSmartNotifs()"><i class="fa-solid fa-magnifying-glass-chart"></i> Scan Portfolio</button>');
    return;
  }
  listEl.innerHTML = _notifData.map(n => `
    <div class="notif-item ${n.readStatus==='Unread'?'unread':''}">
      <div class="notif-icon ${n.category || n.type}"><i class="fa-solid ${NOTIF_ICONS[n.category]||NOTIF_ICONS[n.type]||'fa-bell'}"></i></div>
      <div class="notif-body">
        <div class="notif-title">${n.title}</div>
        <div class="notif-msg">${n.message || ''}</div>
        <div class="notif-meta">${n.createdAt}${n.dueDate ? ' · Due: '+new Date(n.dueDate).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}) : ''}</div>
        <div class="notif-card-foot">
          <span class="notif-category ${n.category || n.type}">${n.category || n.type}</span>
          <button type="button" class="notif-action-btn" onclick="handleNotificationAction('${n.id}')">${n.actionLabel || 'Review'}</button>
        </div>
      </div>
      <div class="notif-actions">
        ${n.readStatus==='Unread'?`<button class="row-action-btn" onclick="markRead('${n.id}')"><i class="fa-solid fa-check"></i></button>`:''}
        <button class="row-action-btn" onclick="removeNotif('${n.id}')"><i class="fa-solid fa-trash"></i></button>
      </div>
    </div>`).join('');
}

function markRead(id) {
  google.script.run.withSuccessHandler(r => { if(r.success) loadNotificationsPage(); }).markNotificationRead(id);
}
function markAllNotifRead() {
  google.script.run.withSuccessHandler(r => { if(r.success){ toast('All marked read','success'); loadNotificationsPage(); _dashData=null;} }).markAllRead();
}
function removeNotif(id) {
  google.script.run.withSuccessHandler(r => { if(r.success) loadNotificationsPage(); }).deleteNotification(id);
}
function genSmartNotifs() {
  toast('Scanning portfolio...','info');
  google.script.run.withSuccessHandler(r => {
    if (r.success) { toast(`${r.created} unread alert(s) found`,'success'); loadNotificationsPage(); }
    else toast(r.message||'Failed','error');
  }).generateSmartNotifications();
}

/* ════ DOCUMENTS PAGE ════ */
let _docsData = [];
const DOC_ICONS = {
  'Land Deed':'fa-file-signature',
  'FD Certificate':'fa-certificate',
  'Bank Statement':'fa-building-columns',
  'BO Statement':'fa-chart-line',
  'Tax Document':'fa-file-invoice-dollar',
  Receipt:'fa-receipt',
  Invoice:'fa-file-invoice',
  Contract:'fa-file-contract',
  Photo:'fa-image',
  PDF:'fa-file-pdf',
  Statement:'fa-file-lines',
  General:'fa-file'
};

async function loadDocumentsPage() {
  const grid = document.getElementById('docs-grid');
  if (grid) grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><i class="fa-solid fa-spinner fa-spin"></i>Loading documents...</div>`;
  try {
    _docsData = await window.wealthData.getDocuments();
    syncDocumentCategoryFilter();
    renderDocuments();
  } catch (error) {
    if (grid) grid.innerHTML = emptyStateHTML('fa-triangle-exclamation', 'Unable to load documents', error && error.message ? error.message : 'Please try again.', '', 'grid-column:1/-1;');
  }
}

function titleFromEntityType(type) {
  const labels = { asset: 'Asset', wallet: 'Wallet', goal: 'Goal', general: 'General' };
  return labels[type] || 'General';
}

function syncDocumentCategoryFilter() {
  const filter = document.getElementById('doc-category-filter');
  if (!filter) return;
  const current = filter.value;
  const categories = Array.from(new Set((_docsData || []).map(d => d.category).filter(Boolean))).sort();
  filter.innerHTML = '<option value="">All Categories</option>' + categories.map(category => `<option value="${escapeHTML(category)}">${escapeHTML(category)}</option>`).join('');
  filter.value = categories.includes(current) ? current : '';
}

function documentEntityLabel(doc) {
  if (!doc || doc.linkedEntityType === 'general') return 'General';
  return `${doc.linkedEntityLabel || titleFromEntityType(doc.linkedEntityType)} · ${titleFromEntityType(doc.linkedEntityType)}`;
}

function renderDocuments() {
  const search = (document.getElementById('doc-search')?.value || '').toLowerCase();
  const category = document.getElementById('doc-category-filter')?.value || '';
  let list = _docsData;
  if (category) list = list.filter(d => d.category === category);
  if (search) {
    list = list.filter(d => [
      d.title,
      d.category,
      d.linkedEntityLabel,
      d.fileName,
      d.notes
    ].some(value => String(value || '').toLowerCase().includes(search)));
  }

  if (!list.length) {
    document.getElementById('docs-grid').innerHTML = emptyStateHTML(
      'fa-folder-open',
      search || category ? 'No matching documents' : 'No documents yet',
      search || category ? 'Try a different search or category.' : 'Upload deeds, certificates, statements, tax files, and other important records.',
      search || category ? '' : '<button class="btn-primary btn-sm" onclick="openDocumentUpload()"><i class="fa-solid fa-upload"></i> Upload Document</button>',
      'grid-column:1/-1;'
    );
    return;
  }
  document.getElementById('docs-grid').innerHTML = list.map(d => `
    <div class="doc-card">
      <div class="doc-icon"><i class="fa-solid ${DOC_ICONS[d.category]||'fa-file'}"></i></div>
      <div class="doc-name">${escapeHTML(d.title)}</div>
      <div class="doc-meta">${escapeHTML(d.category)} · ${escapeHTML(d.uploadDate)}<br>${escapeHTML(documentEntityLabel(d))}</div>
      <div class="doc-actions">
        <button class="doc-link" onclick="viewDocument('${d.id}')">View</button>
        <button class="doc-link" onclick="downloadDocument('${d.id}')">Download</button>
        <button class="row-action-btn" title="Delete" onclick="removeDoc('${d.id}')"><i class="fa-solid fa-trash"></i></button>
      </div>
    </div>`).join('');
}

async function openDocumentUpload() {
  try {
    await prepareDocumentEntitySelects();
    document.getElementById('doc-title').value = '';
    document.getElementById('doc-file').value = '';
    document.getElementById('doc-type').value = 'General';
    document.getElementById('doc-entity-type').value = 'general';
    document.getElementById('doc-notes').value = '';
    document.getElementById('doc-upload-date').value = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    updateDocumentEntitySelect();
    openModal('modal-upload-doc');
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed to prepare document upload', 'error');
  }
}

async function prepareDocumentEntitySelects() {
  if (!_assetsData.length) _assetsData = await window.wealthData.getAssets();
  if (!_wallets.length) await loadWalletsForSelects();
  if (!_goalsData.length) _goalsData = await window.wealthData.getGoals();
  const legacyAsset = document.getElementById('doc-asset');
  if (legacyAsset) {
    legacyAsset.innerHTML = '<option value="">&mdash; None &mdash;</option>' + _assetsData.map(asset => `<option value="${asset.id}">${escapeHTML(asset.name)}</option>`).join('');
  }
}

function updateDocumentEntitySelect() {
  const type = document.getElementById('doc-entity-type').value;
  const group = document.getElementById('doc-entity-group');
  const select = document.getElementById('doc-entity-id');
  group.style.display = type === 'general' ? 'none' : 'block';
  if (type === 'asset') {
    select.innerHTML = _assetsData.length
      ? _assetsData.map(asset => `<option value="${asset.id}">${escapeHTML(asset.name)}</option>`).join('')
      : '<option value="">No assets</option>';
  } else if (type === 'wallet') {
    select.innerHTML = _wallets.length
      ? _wallets.map(wallet => `<option value="${wallet.id}">${escapeHTML(wallet.name)}</option>`).join('')
      : '<option value="">No wallets</option>';
  } else if (type === 'goal') {
    select.innerHTML = _goalsData.length
      ? _goalsData.map(goal => `<option value="${goal.id}">${escapeHTML(goal.name)}</option>`).join('')
      : '<option value="">No goals</option>';
  } else {
    select.innerHTML = '';
  }
}

async function uploadDocFn() {
  const file = document.getElementById('doc-file').files[0];
  const entityType = document.getElementById('doc-entity-type').value;
  const entityId = entityType === 'general' ? '' : document.getElementById('doc-entity-id').value;
  const title = document.getElementById('doc-title').value.trim() || (file ? file.name : '');
  const payload = {
    title,
    category: document.getElementById('doc-type').value,
    linkedEntityType: entityType,
    linkedEntityId: entityId,
    notes: document.getElementById('doc-notes').value
  };
  if (!file) return toast('Choose a file to upload', 'error');
  if (!payload.title) return toast('Document title is required', 'error');
  if (entityType !== 'general' && !entityId) return toast(`Select a ${titleFromEntityType(entityType).toLowerCase()} to link`, 'error');

  const btn = document.getElementById('upload-doc-btn');
  btn.disabled = true;
  btn.textContent = 'Uploading...';
  try {
    const result = await window.wealthData.uploadDocument(file, payload);
    btn.disabled = false;
    btn.textContent = 'Upload';
    if (result.success) {
      toast('Document uploaded', 'success');
      closeModal('modal-upload-doc');
      await loadDocumentsPage();
    }
  } catch (error) {
    btn.disabled = false;
    btn.textContent = 'Upload';
    toast(error && error.message ? error.message : 'Upload failed', 'error');
  }
}

async function viewDocument(id) {
  try {
    const result = await window.wealthData.getDocumentUrl(id, false);
    window.open(result.url, '_blank', 'noopener');
  } catch (error) {
    toast(error && error.message ? error.message : 'Unable to open document', 'error');
  }
}

async function downloadDocument(id) {
  try {
    const doc = _docsData.find(item => item.id === id);
    const result = await window.wealthData.getDocumentUrl(id, true);
    const link = document.createElement('a');
    link.href = result.url;
    link.download = doc ? doc.fileName : 'document';
    document.body.appendChild(link);
    link.click();
    link.remove();
  } catch (error) {
    toast(error && error.message ? error.message : 'Unable to download document', 'error');
  }
}

async function removeDoc(id) {
  if (!confirm('Delete this document?')) return;
  try {
    const result = await window.wealthData.deleteDocument(id);
    if (result.success) {
      toast('Document deleted', 'success');
      await loadDocumentsPage();
    }
  } catch (error) {
    toast(error && error.message ? error.message : 'Delete failed', 'error');
  }
}

/* ════ REPORTS PAGE ════ */
function loadReportsPage() {
  const monthSel = document.getElementById('report-month');
  const yearSel = document.getElementById('report-year');
  if (!monthSel.options.length) {
    const months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
    monthSel.innerHTML = months.map((m,i)=>`<option value="${i+1}">${m}</option>`).join('');
    monthSel.value = new Date().getMonth()+1;
    const yr = new Date().getFullYear();
    yearSel.innerHTML = [yr,yr-1,yr-2].map(y=>`<option value="${y}">${y}</option>`).join('');
  }
  loadMonthlyReport();
}

function loadMonthlyReport() {
  const month = document.getElementById('report-month').value;
  const year = document.getElementById('report-year').value;
  document.getElementById('report-content').innerHTML = `<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Generating...</div>`;
  google.script.run.withSuccessHandler(r => {
    if (r.error) { toast(r.error,'error'); return; }
    renderReport(r);
  }).generateMonthlyReport(year, month);
}

function renderReport(r) {
  document.getElementById('report-content').innerHTML = `
    <div class="report-hero">
      <div style="font-size:13px;opacity:.8;">${r.period} Report</div>
      <div style="font-size:32px;font-weight:800;margin-top:6px;">৳ ${fmt(r.netWorth)}</div>
      <div style="font-size:13px;opacity:.8;">Current net worth snapshot</div>
    </div>
    <div class="report-stat-grid">
      <div class="report-stat"><div class="report-stat-val" style="color:#22C55E;">৳${fmt(r.income)}</div><div class="report-stat-label">Income</div></div>
      <div class="report-stat"><div class="report-stat-val" style="color:#EF4444;">৳${fmt(r.expense)}</div><div class="report-stat-label">Expenses</div></div>
      <div class="report-stat"><div class="report-stat-val" style="color:${r.profit>=0?'#22C55E':'#EF4444'}">৳${fmt(r.profit)}</div><div class="report-stat-label">Net Profit</div></div>
      <div class="report-stat"><div class="report-stat-val">৳${fmt(r.passiveIncome)}</div><div class="report-stat-label">Passive Income</div></div>
    </div>
    <div class="dash-row">
      <div class="card-panel">
        <div class="panel-header"><span class="panel-title">🏆 Top Asset Activity</span></div>
        ${r.topAssets.length ? r.topAssets.map(a=>`<div class="report-list-item"><span>${a.name}</span><span style="color:${a.net>=0?'#22C55E':'#EF4444'}">৳${fmt(a.net)}</span></div>`).join('') : '<div class="empty-state">No activity</div>'}
      </div>
      <div class="card-panel">
        <div class="panel-header"><span class="panel-title">Goal Progress</span></div>
        ${r.goals.length ? r.goals.map(g=>`<div class="report-list-item"><span>${g.name}</span><span>${g.pct}%</span></div>`).join('') : '<div class="empty-state">No goals</div>'}
      </div>
    </div>
    <div class="dash-row">
      <div class="card-panel">
        <div class="panel-header"><span class="panel-title">Broker Exposure</span></div>
        ${r.brokerExposure && r.brokerExposure.length ? r.brokerExposure.map(w=>`<div class="report-list-item"><span>${w.name}</span><span>Cash ${fmtCurrency(w.cashBalance)} · Held ${fmtCurrency(w.custodyCurrentValue)}</span></div>`).join('') : '<div class="empty-state">No broker or custody exposure yet</div>'}
      </div>
      <div class="card-panel">
        <div class="panel-header"><span class="panel-title">Custody Holdings</span></div>
        ${r.custodyWallets && r.custodyWallets.length ? r.custodyWallets.map(w=>`<div class="report-list-item"><span>${w.name}</span><span>${w.custodyAssetCount} assets · ${fmtCurrency(w.custodyCurrentValue)}</span></div>`).join('') : '<div class="empty-state">No custody-linked holdings yet</div>'}
      </div>
    </div>
    <div class="card-panel">
      <div class="panel-header"><span class="panel-title">Summary</span></div>
      <div class="report-list-item"><span>Total Transactions</span><span>${r.transactionCount}</span></div>
      <div class="report-list-item"><span>Custody Exceptions</span><span>${r.custodyExceptions ? r.custodyExceptions.length : 0}</span></div>
      ${r.custodyExceptions && r.custodyExceptions.length ? r.custodyExceptions.map(a=>`<div class="report-list-item"><span>${a.name}</span><span>${a.categoryName} · ${fmtCurrency(a.currentValue)}</span></div>`).join('') : ''}
    </div>
  `;
}

function renderReport(r) {
  document.getElementById('report-content').innerHTML = `
    <div class="report-hero">
      <div style="font-size:13px;opacity:.8;">${r.period} Report</div>
      <div style="font-size:32px;font-weight:800;margin-top:6px;">${fmtCurrency(r.netWorth)}</div>
      <div style="font-size:13px;opacity:.8;">Current net worth snapshot</div>
    </div>
    <div class="report-stat-grid">
      <div class="report-stat"><div class="report-stat-val" style="color:#22C55E;">${fmtCurrency(r.income, { space: false })}</div><div class="report-stat-label">Income</div></div>
      <div class="report-stat"><div class="report-stat-val" style="color:#EF4444;">${fmtCurrency(r.expense, { space: false })}</div><div class="report-stat-label">Expenses</div></div>
      <div class="report-stat"><div class="report-stat-val" style="color:${r.profit>=0?'#22C55E':'#EF4444'}">${fmtCurrency(r.profit, { space: false })}</div><div class="report-stat-label">Net Profit</div></div>
      <div class="report-stat"><div class="report-stat-val">${fmtCurrency(r.passiveIncome, { space: false })}</div><div class="report-stat-label">Passive Income</div></div>
    </div>
    <div class="dash-row">
      <div class="card-panel">
        <div class="panel-header"><span class="panel-title">Top Asset Activity</span></div>
        ${r.topAssets.length ? r.topAssets.map(a=>`<div class="report-list-item"><span>${a.name}</span><span style="color:${a.net>=0?'#22C55E':'#EF4444'}">${fmtCurrency(a.net, { space: false })}</span></div>`).join('') : '<div class="empty-state">No activity</div>'}
      </div>
      <div class="card-panel">
        <div class="panel-header"><span class="panel-title">Goal Progress</span></div>
        ${r.goals.length ? r.goals.map(g=>`<div class="report-list-item"><span>${g.name}</span><span>${g.pct}%</span></div>`).join('') : '<div class="empty-state">No goals</div>'}
      </div>
    </div>
    <div class="dash-row">
      <div class="card-panel">
        <div class="panel-header"><span class="panel-title">Broker Exposure</span></div>
        ${r.brokerExposure && r.brokerExposure.length ? r.brokerExposure.map(w=>`<div class="report-list-item"><span>${w.name}</span><span>Cash ${fmtCurrency(w.cashBalance, { space: false })} · Held ${fmtCurrency(w.custodyCurrentValue, { space: false })}</span></div>`).join('') : '<div class="empty-state">No broker or custody exposure yet</div>'}
      </div>
      <div class="card-panel">
        <div class="panel-header"><span class="panel-title">Custody Holdings</span></div>
        ${r.custodyWallets && r.custodyWallets.length ? r.custodyWallets.map(w=>`<div class="report-list-item"><span>${w.name}</span><span>${w.custodyAssetCount} assets · ${fmtCurrency(w.custodyCurrentValue, { space: false })}</span></div>`).join('') : '<div class="empty-state">No custody-linked holdings yet</div>'}
      </div>
    </div>
    <div class="card-panel">
      <div class="panel-header"><span class="panel-title">Summary</span></div>
      <div class="report-list-item"><span>Total Transactions</span><span>${r.transactionCount}</span></div>
      <div class="report-list-item"><span>Custody Exceptions</span><span>${r.custodyExceptions ? r.custodyExceptions.length : 0}</span></div>
      ${r.custodyExceptions && r.custodyExceptions.length ? r.custodyExceptions.map(a=>`<div class="report-list-item"><span>${a.name}</span><span>${a.categoryName} · ${fmtCurrency(a.currentValue, { space: false })}</span></div>`).join('') : ''}
    </div>
  `;
}

/* ════ BACKUP/EXPORT ════ */
function downloadBackup(type) {
  showComingSoon('exports');
}

function downloadFile(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  toast('Downloaded!','success');
}

/* ════ ANALYTICS PAGE ════ */
let _anCharts = {};
function loadAnalyticsPage() { loadAnalytics(180); }

function loadAnalytics(days, btn) {
  if (btn) {
    document.querySelectorAll('#page-analytics .filter-btn').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
  }
  google.script.run.withSuccessHandler(d => {
    if (d.error) { toast(d.error,'error'); return; }
    renderAnalytics(d);
  }).getAnalyticsData(days);
}

function renderAnalytics(d) {
  // Health Score
  const circle = document.getElementById('health-score-circle');
  circle.style.setProperty('--pct', d.health.score);
  circle.innerHTML = `<span>${d.health.score}</span>`;

  const bars = [
    ['Diversification', d.health.diversification],
    ['Liquidity', d.health.liquidity],
    ['Cash Reserve', d.health.cashReserve],
    ['Profitability', d.health.profitability],
    ['Growth Trend', d.health.growthTrend]
  ];
  document.getElementById('health-bars').innerHTML = bars.map(([l,v])=>`
    <div class="health-bar-row">
      <div class="health-bar-label">${l}</div>
      <div class="health-bar-bg"><div class="health-bar-fill" style="width:${v}%"></div></div>
      <div class="health-bar-val">${v}</div>
    </div>`).join('');

  document.getElementById('health-recommendations').innerHTML =
    d.health.recommendations.map(r=>`<div class="rec-item"><i class="fa-solid fa-lightbulb"></i> ${r}</div>`).join('');

  const colors = ['#6366F1','#8B5CF6','#22C55E','#F59E0B','#EF4444','#06B6D4','#F97316','#A855F7','#14B8A6','#64748B'];

  // Allocation
  destroyChart('alloc');
  const allocLabels = Object.keys(d.allocation), allocVals = Object.values(d.allocation);
  if (allocLabels.length) {
    const allocCanvas = ensureChartCanvas('an-chart-alloc');
    if (allocCanvas) _anCharts.alloc = new Chart(allocCanvas, {
      type:'doughnut',
      data:{labels:allocLabels, datasets:[{data:allocVals, backgroundColor:colors, borderWidth:0}]},
      options:{responsive:true,maintainAspectRatio:false,cutout:'65%',plugins:{legend:{position:'right',labels:{color:'#94A3B8',font:{size:11}}}}}
    });
  } else showChartEmptyState('an-chart-alloc', '<i class="fa-solid fa-chart-pie"></i>' + emptyStateInner('No allocation data', 'Add assets to see portfolio mix.'));

  // Cash Flow
  destroyChart('cashflow');
  _anCharts.cashflow = new Chart(document.getElementById('an-chart-cashflow'), {
    type:'bar',
    data:{labels:d.cashFlow.map(m=>m.label), datasets:[
      {label:'Inflow',data:d.cashFlow.map(m=>m.inflow),backgroundColor:'rgba(34,197,94,.7)',borderRadius:6},
      {label:'Outflow',data:d.cashFlow.map(m=>m.outflow),backgroundColor:'rgba(239,68,68,.7)',borderRadius:6}
    ]},
    options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{labels:{color:'#94A3B8'}}},
      scales:{x:{grid:{display:false},ticks:{color:'#64748B'}},y:{grid:{color:'rgba(255,255,255,.05)'},ticks:{color:'#64748B',callback:v=>'৳'+fmt(v)}}}}
  });

  // Income breakdown
  destroyChart('income');
  const incLabels=Object.keys(d.incomeBreak), incVals=Object.values(d.incomeBreak);
  if(incLabels.length){
    const incomeCanvas = ensureChartCanvas('an-chart-income');
    if (incomeCanvas) _anCharts.income = new Chart(incomeCanvas,{
      type:'pie',
      data:{labels:incLabels,datasets:[{data:incVals,backgroundColor:colors,borderWidth:0}]},
      options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom',labels:{color:'#94A3B8',font:{size:11}}}}}
    });
  } else showChartEmptyState('an-chart-income', '<i class="fa-solid fa-coins"></i>' + emptyStateInner('No income data', 'Income breakdown appears after income, dividend, interest, or profit transactions.'));

  // Expense breakdown
  destroyChart('expense');
  const expLabels=Object.keys(d.expenseBreak), expVals=Object.values(d.expenseBreak);
  if(expLabels.length){
    const expenseCanvas = ensureChartCanvas('an-chart-expense');
    if (expenseCanvas) _anCharts.expense = new Chart(expenseCanvas,{
      type:'pie',
      data:{labels:expLabels,datasets:[{data:expVals,backgroundColor:colors,borderWidth:0}]},
      options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom',labels:{color:'#94A3B8',font:{size:11}}}}}
    });
  } else showChartEmptyState('an-chart-expense', '<i class="fa-solid fa-receipt"></i>' + emptyStateInner('No expense data', 'Expense breakdown appears after withdrawals, purchases, fees, or expense transactions.'));

  // Asset Ranking
  document.getElementById('an-asset-ranking').innerHTML = d.ranking.length
    ? d.ranking.map((a,i)=>`
      <div class="rank-item">
        <div class="rank-num">${i+1}</div>
        <div class="rank-info"><div class="rank-name">${a.name}</div><div class="rank-sub">${a.category} · Profit ৳${fmt(a.value)}</div></div>
        <div class="rank-val" style="color:${a.roi>=0?'#22C55E':'#EF4444'}">${a.roi>=0?'+':''}${a.roi}%</div>
      </div>`).join('')
    : emptyStateHTML('fa-chart-bar', 'No asset ranking yet', 'Add assets to compare performance here.', '<button class="btn-secondary btn-sm" onclick="openAssetForm(\'\')"><i class="fa-solid fa-plus"></i> Add Asset</button>');

  // Wallet Ranking
  document.getElementById('an-wallet-ranking').innerHTML = d.walletRank.length
    ? d.walletRank.map((w,i)=>`
      <div class="rank-item">
        <div class="rank-num">${i+1}</div>
        <div class="rank-info"><div class="rank-name">${w.name}</div><div class="rank-sub">${w.type}</div></div>
        <div class="rank-val">৳${fmt(w.balance)}</div>
      </div>`).join('')
    : emptyStateHTML('fa-wallet', 'No wallet ranking yet', 'Create a wallet to see cash and account balances here.', '<button class="btn-secondary btn-sm" onclick="openModal(\'modal-add-wallet\')"><i class="fa-solid fa-plus"></i> Add Wallet</button>');
}

function destroyChart(key) {
  if (_anCharts[key]) { _anCharts[key].destroy(); _anCharts[key]=null; }
}

/* Supabase override layer */
function showErr(id,msg){const e=document.getElementById(id);if(e){e.textContent=msg;e.style.display='block';}}
function hideErr(id){const e=document.getElementById(id);if(e)e.style.display='none';}

function toggleAuthMode(event){
  if(event) event.preventDefault();
  _authMode = _authMode === 'login' ? 'signup' : 'login';
  const signup = _authMode === 'signup';
  document.getElementById('auth-name-group').style.display = signup ? 'block' : 'none';
  document.getElementById('auth-subtitle').textContent = signup ? 'Create your Wealth OS account' : 'Sign in to your wealth dashboard';
  document.getElementById('btn-login').textContent = signup ? 'Create Account' : 'Sign In';
  document.getElementById('btn-auth-toggle').textContent = signup ? 'Back To Sign In' : 'Create Account';
  hideErr('err-auth');
}

function clearAuthForm(){
  ['inp-name','inp-email','inp-pass'].forEach(id => {
    const el = document.getElementById(id);
    if(el) el.value = '';
  });
}

function showLoggedOutState(){
  document.getElementById('app-wrapper').classList.remove('show');
  document.getElementById('auth-wrapper').style.display = 'flex';
}

async function doLogin(){
  const email = document.getElementById('inp-email').value.trim();
  const pass = document.getElementById('inp-pass').value;
  const fullName = document.getElementById('inp-name').value.trim();
  if(!email) return showErr('err-auth','Enter your email');
  if(!pass) return showErr('err-auth','Enter your password');
  if(_authMode === 'signup' && !fullName) return showErr('err-auth','Enter your full name');

  const btn = document.getElementById('btn-login');
  const defaultText = _authMode === 'signup' ? 'Create Account' : 'Sign In';
  btn.disabled = true;
  btn.innerHTML = _authMode === 'signup' ? '<span class="spinner"></span>Creating account...' : '<span class="spinner"></span>Signing in...';

  try {
    if(_authMode === 'signup') {
      const signup = await window.wealthSupabase.signUp(email, pass, fullName);
      if(!signup.session) {
        btn.disabled = false;
        btn.textContent = defaultText;
        showErr('err-auth','Account created. Confirm your email if required, then sign in.');
        if(_authMode === 'signup') toggleAuthMode();
        return;
      }
    } else {
      await window.wealthSupabase.signIn(email, pass);
    }
    const profile = await window.wealthSupabase.getCurrentProfile(true);
    btn.disabled = false;
    btn.textContent = defaultText;
    clearAuthForm();
    hideErr('err-auth');
    bootApp(profile);
  } catch(error) {
    btn.disabled = false;
    btn.textContent = defaultText;
    showErr('err-auth', error && error.message ? error.message : 'Authentication failed');
  }
}

function bootApp(profile){
  if(profile){
    _userId = profile.id;
    _userName = profile.full_name || 'User';
    _theme = profile.theme || 'dark';
    sessionStorage.setItem('wos_uid',_userId);
    sessionStorage.setItem('wos_name',_userName);
    sessionStorage.setItem('wos_theme',_theme);
  } else {
    _userId=sessionStorage.getItem('wos_uid')||_userId;
    _userName=sessionStorage.getItem('wos_name')||_userName;
    _theme=sessionStorage.getItem('wos_theme')||'dark';
  }
  document.getElementById('auth-wrapper').style.display='none';
  document.getElementById('app-wrapper').classList.add('show');
  document.getElementById('user-name-display').textContent=_userName;
  document.getElementById('user-avatar').textContent=(_userName||'U')[0].toUpperCase();
  applyTheme(_theme);
  updateTopbarDate();
  checkMobile();
  showPage('dashboard');
}

function toggleTheme(){
  const next=_theme==='dark'?'light':'dark';
  applyTheme(next);
  if(_userId) window.wealthData.saveTheme(next).catch(()=>toast('Theme sync failed','error'));
}

function doLogout(){
  window.wealthSupabase.signOut().catch(()=>null);
  sessionStorage.clear();
  _userId = "";
  _userName = "";
  _theme = "dark";
  clearAuthForm();
  hideErr('err-auth');
  showLoggedOutState();
  toast('Logged out','info');
}

async function loadDashboard() {
  try {
    const data = await window.wealthData.getDashboardData();
    if (data.error) { toast('Dashboard error: ' + data.error, 'error'); return; }
    _dashData = data;
    renderDashboard(data);
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed to load dashboard', 'error');
  }
}

async function loadAssetsPage() {
  try {
    await ensureAssetFormReady();
    renderAssetFilters();
    await loadAssetsList();
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed to load assets','error');
  }
}

async function loadWalletsForSelects() {
  try {
    _wallets = await window.wealthData.getWallets();
    populateWalletSelects();
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed to load wallets','error');
  }
}

async function loadAssetsList() {
  document.getElementById('assets-grid').innerHTML = `<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Loading...</div>`;
  try {
    const data = await window.wealthData.getAssets();
    if (data.error) { toast(data.error,'error'); return; }
    _assetsData = data;
    renderAssets();
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed to load assets','error');
  }
}

async function toggleFav(id, el) {
  try {
    const r = await window.wealthData.toggleFavorite(id);
    if (r.success) {
      el.classList.toggle('active', r.favorite);
      el.querySelector('i').className = `fa-${r.favorite?'solid':'regular'} fa-star`;
      const a = _assetsData.find(x=>x.id===id); if(a) a.favorite = r.favorite;
    }
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed','error');
  }
}

async function loadTransactionsPage() {
  try {
    _txnTypes = await window.wealthData.getTransactionTypes();
    document.getElementById('txn-type-filter').innerHTML =
      '<option value="">All Types</option>' + _txnTypes.map(t=>`<option value="${t}">${t}</option>`).join('');
    document.getElementById('txn-type').innerHTML = _txnTypes.map(t=>`<option value="${t}">${t}</option>`).join('');
    if (!_categories.length) _categories = await window.wealthData.getCategories();
    if (!_wallets.length) await loadWalletsForSelects();
    if (!_assetsData.length) _assetsData = await window.wealthData.getAssets();
    document.getElementById('txn-asset').innerHTML = '<option value="">&mdash; None &mdash;</option>' +
      _assetsData.filter(a=>a.status!=='Archived').map(a=>`<option value="${a.id}">${a.name}</option>`).join('');
    loadTransactionsList();
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed to load transactions','error');
  }
}

async function loadTransactionsList() {
  const filters = {
    type: document.getElementById('txn-type-filter').value,
    search: document.getElementById('txn-search').value
  };
  document.getElementById('txn-table-body').innerHTML = `<tr><td colspan="7" class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Loading...</td></tr>`;
  const historyEl = document.getElementById('txn-allocation-history');
  if (historyEl) historyEl.innerHTML = `<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Loading allocation history...</div>`;

  const [transactionsResult, historyResult] = await Promise.allSettled([
    window.wealthData.getTransactions(filters),
    window.wealthData.getAllocatedExpenseHistory(12)
  ]);

  if (transactionsResult.status === 'fulfilled') {
    const data = transactionsResult.value;
    if (data.error) {
      toast(data.error, 'error');
    } else {
      renderTransactions(data);
    }
  } else {
    toast(transactionsResult.reason && transactionsResult.reason.message ? transactionsResult.reason.message : 'Failed to load transactions', 'error');
  }

  if (historyResult.status === 'fulfilled') {
    renderAllocatedExpenseHistory(historyResult.value || []);
  } else if (historyEl) {
    historyEl.innerHTML = `<div class="empty-state"><i class="fa-solid fa-circle-exclamation"></i>Unable to load allocation history</div>`;
  }
}

async function removeTxn(id) {
  if (!confirm('Delete this transaction? This will also reverse the wallet balance.')) return;
  try {
    const r = await window.wealthData.deleteTransaction(id);
    if (r.success) { toast('Deleted','success'); loadTransactionsList(); _dashData = null; }
    else toast(r.message||'Failed','error');
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed','error');
  }
}

async function saveTransaction() {
  const expenseMode = document.getElementById('txn-expense-mode').value;
  const assetTypeId = document.getElementById('txn-asset-type').value;
  const allocationMethod = document.getElementById('txn-allocation-method').value;
  const payload = {
    transactionDate: document.getElementById('txn-date').value,
    assetId: document.getElementById('txn-asset').value,
    walletId: document.getElementById('txn-wallet').value,
    toWalletId: document.getElementById('txn-to-wallet').value,
    transactionType: document.getElementById('txn-type').value,
    amount: document.getElementById('txn-amount').value || 0,
    fee: document.getElementById('txn-fee').value || 0,
    tax: document.getElementById('txn-tax').value || 0,
    description: document.getElementById('txn-desc').value,
    targetScope: 'asset_type',
    assetTypeId: assetTypeId,
    allocationMethod: allocationMethod
  };
  if (!payload.walletId) return toast('Select a wallet', 'error');
  if (!payload.transactionDate) return toast('Select a transaction date', 'error');
  if (Number(payload.amount || 0) <= 0) return toast('Enter a valid amount', 'error');
  if (Number(payload.fee || 0) < 0 || Number(payload.tax || 0) < 0) return toast('Fee and tax cannot be negative', 'error');

  const isAllocated = expenseMode === 'allocated';
  if (isAllocated && !isAllocatedExpenseType(payload.transactionType)) {
    return toast('Allocated expenses are supported only for Expense and Maintenance Fee', 'error');
  }
  if (isAllocated && !payload.assetTypeId) {
    return toast('Select an asset category target for the allocation', 'error');
  }
  if (isAllocated) {
    const targetAssets = getAllocationTargetAssets(payload.assetTypeId);
    const sourceTotal = Number(payload.amount || 0) + Number(payload.fee || 0) + Number(payload.tax || 0);
    const totalBasis = targetAssets.reduce((sum, asset) => sum + getAllocationEffectiveBasis(asset), 0);
    if (!targetAssets.length) return toast('The selected asset category has no active assets to allocate against', 'error');
    if (Math.round(sourceTotal * 100) < targetAssets.length) {
      return toast('Source total is too small to allocate positive immutable lines across all target assets', 'error');
    }
    if (payload.allocationMethod === 'value_based' && totalBasis <= 0) {
      return toast('Value-based allocation requires positive effective basis across the target assets', 'error');
    }
    payload.assetId = '';
    payload.toWalletId = '';
  }

  const btn = document.getElementById('save-txn-btn');
  btn.disabled = true; btn.textContent = 'Saving...';
  try {
    const r = isAllocated
      ? await window.wealthData.createAllocatedExpense(payload)
      : await window.wealthData.addTransaction(payload);
    btn.disabled = false; btn.textContent = 'Save Transaction';
    if (r.success) {
      if (isAllocated) {
        toast(`Allocated expense created across ${r.allocatedAssetCount} assets`, 'success');
      } else {
        toast('Transaction saved','success');
      }
      closeModal('modal-add-txn');
      loadTransactionsList();
      _dashData = null;
    } else toast(r.message||'Failed','error');
  } catch (error) {
    btn.disabled = false; btn.textContent = 'Save Transaction';
    toast(error && error.message ? error.message : 'Error','error');
  }
}

async function openTxnForm() {
  try {
    await ensureTransactionFormReady();
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed to load transaction form','error');
    return;
  }
  if (!_wallets.length) {
    toast('Create a wallet before recording transactions','info');
    openModal('modal-add-wallet');
    return;
  }
  document.getElementById('txn-date').value = new Date().toISOString().split('T')[0];
  document.getElementById('txn-amount').value = '';
  document.getElementById('txn-fee').value = 0;
  document.getElementById('txn-tax').value = 0;
  document.getElementById('txn-desc').value = '';
  document.getElementById('txn-expense-mode').value = 'direct';
  document.getElementById('txn-allocation-method').value = 'equal';
  document.getElementById('txn-allocation-status').value = 'Waiting for allocation inputs';
  document.getElementById('txn-asset').value = '';
  document.getElementById('txn-asset-type').value = '';
  if (_wallets.length) document.getElementById('txn-wallet').value = _wallets[0].id;
  updateTransactionModeUI();
  openModal('modal-add-txn');
}

document.getElementById('txn-type') && document.getElementById('txn-type').addEventListener('change', updateTransactionModeUI);
document.getElementById('txn-expense-mode') && document.getElementById('txn-expense-mode').addEventListener('change', updateTransactionModeUI);
document.getElementById('txn-allocation-method') && document.getElementById('txn-allocation-method').addEventListener('change', updateTransactionAllocationPreview);
document.getElementById('txn-asset-type') && document.getElementById('txn-asset-type').addEventListener('change', updateTransactionAllocationPreview);
document.getElementById('txn-amount') && document.getElementById('txn-amount').addEventListener('input', updateTransactionAllocationPreview);
document.getElementById('txn-fee') && document.getElementById('txn-fee').addEventListener('input', updateTransactionAllocationPreview);
document.getElementById('txn-tax') && document.getElementById('txn-tax').addEventListener('input', updateTransactionAllocationPreview);

document.getElementById('asset-purchase-price') && document.getElementById('asset-purchase-price').addEventListener('input', updateAssetCostBasisPreview);
document.getElementById('asset-acquisition-costs') && document.getElementById('asset-acquisition-costs').addEventListener('input', updateAssetCostBasisPreview);
document.getElementById('asset-quantity') && document.getElementById('asset-quantity').addEventListener('input', updateAssetCostBasisPreview);
document.getElementById('asset-unit-cost') && document.getElementById('asset-unit-cost').addEventListener('input', updateAssetCostBasisPreview);
document.getElementById('asset-market-price') && document.getElementById('asset-market-price').addEventListener('input', updateAssetCostBasisPreview);
document.getElementById('asset-acquisition-mode') && document.getElementById('asset-acquisition-mode').addEventListener('change', updateAssetAcquisitionModeUI);
document.getElementById('asset-category') && document.getElementById('asset-category').addEventListener('change', updateAssetAcquisitionModeUI);
document.getElementById('asset-funding-wallet') && document.getElementById('asset-funding-wallet').addEventListener('change', function () {
  syncCustodyWalletAutoFill(false);
});
document.getElementById('asset-custody-wallet') && document.getElementById('asset-custody-wallet').addEventListener('change', function () {
  const fundingEl = document.getElementById('asset-funding-wallet');
  const custodyEl = document.getElementById('asset-custody-wallet');
  if (!fundingEl || !custodyEl) return;
  custodyEl.dataset.manualOverride = custodyEl.value && custodyEl.value !== fundingEl.value ? 'true' : 'false';
});

async function loadTransactionsPage() {
  try {
    await ensureTransactionFormReady();
    updateTransactionModeUI();
    loadTransactionsList();
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed to load transactions','error');
  }
}

async function loadWalletsPage() {
  document.getElementById('wallets-grid').innerHTML = `<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Loading...</div>`;
  try {
    const data = await window.wealthData.getWalletsDetailed();
    if (data.error) { toast(data.error,'error'); return; }
    renderWallets(data);
    loadWalletsForSelects();
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed to load wallets','error');
  }
}

function renderWallets(list) {
  if (!list.length) {
    document.getElementById('wallets-grid').innerHTML = emptyStateHTML('fa-wallet', 'Create your first wallet', 'Add a bank, cash, MFS, or broker wallet before recording assets and transactions.', '<button class="btn-primary btn-sm" onclick="openModal(\'modal-add-wallet\')"><i class="fa-solid fa-plus"></i> Add Wallet</button>', 'grid-column:1/-1;');
    return;
  }
  document.getElementById('wallets-grid').innerHTML = list.map(renderWalletSummaryCard).join('');
}

async function saveWallet() {
  const payload = {
    name: document.getElementById('wallet-name').value.trim(),
    type: document.getElementById('wallet-type').value,
    balance: document.getElementById('wallet-balance').value || 0,
    notes: document.getElementById('wallet-notes').value
  };
  if (!payload.name) return toast('Wallet name required','error');
  try {
    const r = await window.wealthData.addWallet(payload);
    if (r.success) {
      toast('Wallet added','success');
      closeModal('modal-add-wallet');
      ['wallet-name','wallet-balance','wallet-notes'].forEach(id=>document.getElementById(id).value='');
      loadWalletsPage();
      _dashData = null;
    } else toast(r.message||'Failed','error');
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed','error');
  }
}

async function loadGoalsPage() {
  document.getElementById('goals-page-grid').innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><i class="fa-solid fa-spinner fa-spin"></i>Loading...</div>`;
  try {
    const data = await window.wealthData.getGoals();
    if (data.error) { toast(data.error,'error'); return; }
    _goalsData = data;
    renderGoalsPage();
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed to load goals','error');
  }
}

async function quickAddToGoal(goalId) {
  const amt = prompt('Add amount to this goal (BDT):');
  if (!amt || isNaN(amt) || amt<=0) return;
  try {
    const r = await window.wealthData.addToGoal(goalId, amt);
    if (r.success) { toast('Goal updated','success'); loadGoalsPage(); }
    else toast('Failed','error');
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed','error');
  }
}

async function saveGoal() {
  const id = document.getElementById('goal-id').value;
  const payload = {
    id: id,
    name: document.getElementById('goal-name').value.trim(),
    target: document.getElementById('goal-target').value || 0,
    current: document.getElementById('goal-current').value || 0,
    targetDate: document.getElementById('goal-date').value,
    priority: document.getElementById('goal-priority').value,
    notes: document.getElementById('goal-notes').value
  };
  if (!payload.name) return toast('Goal name required','error');
  const fn = id ? 'updateGoal' : 'addGoal';
  try {
    const r = await window.wealthData[fn](payload);
    if (r.success) {
      toast(id?'Goal updated':'Goal added','success');
      closeModal('modal-add-goal');
      loadGoalsPage();
      _dashData = null;
    } else toast(r.message||'Failed','error');
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed','error');
  }
}

let _recurringRules = [];
const RULE_TYPE_LABELS = {
  monthly_dps_contribution: 'Monthly DPS Contribution',
  monthly_feed_cost: 'Monthly Feed Cost',
  monthly_rent_income: 'Monthly Rent Income',
  monthly_maintenance_fee: 'Monthly Maintenance Fee',
  monthly_brokerage_charge: 'Monthly Brokerage Charge',
  generic_income: 'Generic Income',
  generic_expense: 'Generic Expense'
};
const ALLOCATION_RULE_TYPES = ['monthly_feed_cost', 'monthly_maintenance_fee', 'monthly_brokerage_charge', 'generic_expense'];

function isAllocationSupportedRuleType(ruleType, transactionType) {
  return ALLOCATION_RULE_TYPES.includes(ruleType) && ['Expense', 'Maintenance Fee'].includes(transactionType);
}

function defaultTransactionTypeForRuleType(ruleType) {
  const defaults = {
    monthly_dps_contribution: 'Deposit',
    monthly_rent_income: 'Income',
    generic_income: 'Income',
    monthly_maintenance_fee: 'Maintenance Fee',
    monthly_feed_cost: 'Expense',
    monthly_brokerage_charge: 'Expense',
    generic_expense: 'Expense'
  };
  return defaults[ruleType] || 'Expense';
}

function syncRuleTypeDefaultTransaction() {
  const ruleTypeEl = document.getElementById('rule-rule-type');
  const typeEl = document.getElementById('rule-type');
  const nextType = defaultTransactionTypeForRuleType(ruleTypeEl.value);
  if ([...typeEl.options].some(option => option.value === nextType)) {
    typeEl.value = nextType;
  }
  updateRuleTransferUI();
}

function ruleStatusBadge(status) {
  const normalized = String(status || 'active').toLowerCase();
  const label = normalized.charAt(0).toUpperCase() + normalized.slice(1);
  return `<span class="rule-status ${normalized}">${label}</span>`;
}

function rulePayloadFromForm() {
  const allocationEnabled = document.getElementById('rule-allocation-enabled').checked;
  return {
    name: document.getElementById('rule-name').value.trim(),
    ruleType: document.getElementById('rule-rule-type').value,
    transactionType: document.getElementById('rule-type').value,
    walletId: document.getElementById('rule-wallet').value,
    toWalletId: document.getElementById('rule-to-wallet').value,
    assetId: document.getElementById('rule-asset').value,
    amount: document.getElementById('rule-amount').value || 0,
    fee: document.getElementById('rule-fee').value || 0,
    tax: document.getElementById('rule-tax').value || 0,
    frequency: document.getElementById('rule-frequency').value,
    intervalCount: document.getElementById('rule-interval').value || 1,
    startDate: document.getElementById('rule-start').value,
    endDate: document.getElementById('rule-end').value,
    descriptionTemplate: document.getElementById('rule-description').value,
    allocationEnabled,
    allocationMethod: allocationEnabled ? document.getElementById('rule-allocation-method').value : '',
    allocationTargetScope: allocationEnabled ? 'asset_type' : '',
    allocationTargetAssetTypeId: allocationEnabled ? document.getElementById('rule-allocation-asset-type').value : ''
  };
}

function updateRuleAllocationUI() {
  const checkbox = document.getElementById('rule-allocation-enabled');
  const enabled = checkbox.checked;
  const supported = isAllocationSupportedRuleType(
    document.getElementById('rule-rule-type').value,
    document.getElementById('rule-type').value
  );
  if (enabled && !supported) {
    checkbox.checked = false;
    document.getElementById('rule-allocation-fields').style.display = 'none';
    return toast('Allocation is only available for feed cost, maintenance fee, brokerage charge, and generic expense rules.', 'info');
  }
  document.getElementById('rule-allocation-fields').style.display = enabled ? 'grid' : 'none';
}

function updateRuleTransferUI() {
  const type = document.getElementById('rule-type').value;
  document.getElementById('rule-to-wallet-group').style.display = type === 'Transfer' ? 'block' : 'none';
  updateRuleAllocationUI();
}

function renderRules(list) {
  const target = document.getElementById('rules-list');
  if (!target) return;
  if (!list.length) {
    target.innerHTML = emptyStateHTML(
      'fa-arrows-rotate',
      'No recurring rules yet.',
      'Create recurring DPS, rent income, feed costs, maintenance fees, and more.',
      '<button class="btn-primary btn-sm" onclick="openRuleForm()"><i class="fa-solid fa-plus"></i> Create Rule</button>'
    );
    return;
  }
  target.innerHTML = `
    <div class="card-panel" style="padding:0;">
      <div class="table-wrap">
        <table class="data-table rules-table">
          <thead>
            <tr><th>Rule Name</th><th>Rule Type</th><th>Transaction Type</th><th>Amount</th><th>Frequency</th><th>Next Run Date</th><th>Status</th><th></th></tr>
          </thead>
          <tbody>
            ${list.map(rule => `
              <tr>
                <td>${rule.name}</td>
                <td>${rule.ruleTypeLabel || RULE_TYPE_LABELS[rule.ruleType] || rule.ruleType || '—'}</td>
                <td><span class="txn-type-badge">${rule.transactionType}</span></td>
                <td>${fmtCurrency(rule.amount || 0, { space: false })}</td>
                <td>${rule.intervalCount > 1 ? `${rule.intervalCount}x ` : ''}${rule.frequencyLabel || rule.frequency || '—'}</td>
                <td>${rule.nextRunDisplay || '—'}</td>
                <td>${ruleStatusBadge(rule.status)}</td>
                <td>
                  <div class="rule-actions">
                    <button class="row-action-btn" title="Run Once" ${rule.status === 'active' ? `onclick="runRuleOnce('${rule.id}')"` : 'disabled'}><i class="fa-solid fa-play"></i></button>
                    <button class="row-action-btn" title="Edit" onclick="openRuleForm('${rule.id}')"><i class="fa-solid fa-pen"></i></button>
                    <button class="row-action-btn" title="${rule.status === 'active' ? 'Pause' : 'Resume'}" onclick="toggleRule('${rule.id}')"><i class="fa-solid ${rule.status === 'active' ? 'fa-pause' : 'fa-rotate-left'}"></i></button>
                    <button class="row-action-btn" title="Archive" ${rule.status === 'archived' ? 'disabled' : `onclick="removeRule('${rule.id}')"`}><i class="fa-solid fa-box-archive"></i></button>
                  </div>
                </td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>`;
}

async function prepareRuleFormSelects() {
  if (!_txnTypes.length) _txnTypes = await window.wealthData.getTransactionTypes();
  if (!_wallets.length) await loadWalletsForSelects();
  if (!_assetsData.length) _assetsData = await window.wealthData.getAssets();
  if (!_categories.length) _categories = await window.wealthData.getCategories();

  const walletOptions = _wallets.length
    ? _wallets.map(w => `<option value="${w.id}">${w.name}</option>`).join('')
    : '<option value="">Add a wallet first</option>';
  document.getElementById('rule-type').innerHTML = _txnTypes.map(t => `<option value="${t}">${t}</option>`).join('');
  document.getElementById('rule-wallet').innerHTML = walletOptions;
  document.getElementById('rule-to-wallet').innerHTML = walletOptions;
  document.getElementById('rule-asset').innerHTML = '<option value="">&mdash; None &mdash;</option>' +
    _assetsData.filter(a => a.status !== 'Archived').map(a => `<option value="${a.id}">${a.name}</option>`).join('');
  document.getElementById('rule-allocation-asset-type').innerHTML =
    '<option value="">Select asset type</option>' + _categories.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
}

async function loadRecurringPage() {
  const target = document.getElementById('rules-list');
  if (target) target.innerHTML = `<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Loading recurring rules...</div>`;
  try {
    _recurringRules = await window.wealthData.getRecurringRules();
    renderRules(_recurringRules);
  } catch (error) {
    if (target) target.innerHTML = emptyStateHTML('fa-triangle-exclamation', 'Unable to load recurring rules', error && error.message ? error.message : 'Please try again.');
  }
}

async function openRuleForm(id) {
  try {
    await prepareRuleFormSelects();
    if (id && !_recurringRules.find(r => r.id === id)) {
      _recurringRules = await window.wealthData.getRecurringRules();
      renderRules(_recurringRules);
    }
    const rule = id ? _recurringRules.find(r => r.id === id) : null;
    document.getElementById('rule-modal-title').textContent = rule ? 'Edit Recurring Rule' : 'Add Recurring Rule';
    document.getElementById('rule-id').value = rule ? rule.id : '';
    document.getElementById('rule-name').value = rule ? rule.name : '';
    document.getElementById('rule-rule-type').value = rule ? (rule.ruleType || 'generic_expense') : 'monthly_dps_contribution';
    document.getElementById('rule-type').value = rule ? rule.transactionType : defaultTransactionTypeForRuleType(document.getElementById('rule-rule-type').value);
    document.getElementById('rule-wallet').value = rule ? rule.walletId : (_wallets[0] ? _wallets[0].id : '');
    document.getElementById('rule-to-wallet').value = rule ? rule.toWalletId : (_wallets[0] ? _wallets[0].id : '');
    document.getElementById('rule-asset').value = rule ? rule.assetId : '';
    document.getElementById('rule-amount').value = rule ? rule.amount : '';
    document.getElementById('rule-fee').value = rule ? rule.fee : 0;
    document.getElementById('rule-tax').value = rule ? rule.tax : 0;
    document.getElementById('rule-frequency').value = rule ? String(rule.frequency || 'monthly').toLowerCase() : 'monthly';
    document.getElementById('rule-interval').value = rule ? rule.intervalCount : 1;
    document.getElementById('rule-start').value = rule ? rule.startDate : new Date().toISOString().split('T')[0];
    document.getElementById('rule-end').value = rule ? rule.endDate : '';
    document.getElementById('rule-description').value = rule ? rule.descriptionTemplate : '';
    document.getElementById('rule-allocation-enabled').checked = !!(rule && rule.allocationEnabled);
    document.getElementById('rule-allocation-method').value = rule && rule.allocationMethod ? rule.allocationMethod : 'equal';
    document.getElementById('rule-allocation-asset-type').value = rule ? rule.allocationTargetAssetTypeId : '';
    document.getElementById('rule-preview').innerHTML = '';
    document.getElementById('rule-type').onchange = updateRuleTransferUI;
    document.getElementById('rule-rule-type').onchange = syncRuleTypeDefaultTransaction;
    updateRuleTransferUI();
    updateRuleAllocationUI();
    openModal('modal-add-rule');
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed to prepare rule form', 'error');
  }
}

async function toggleRule(id) {
  const rule = _recurringRules.find(r => r.id === id);
  if (!rule) return;
  const nextStatus = rule.status === 'active' ? 'paused' : 'active';
  try {
    const r = await window.wealthData.toggleRuleStatus(id, nextStatus);
    if (r.success) {
      toast(nextStatus === 'active' ? 'Rule resumed' : 'Rule paused', 'success');
      loadRecurringPage();
    }
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed to update rule', 'error');
  }
}

async function removeRule(id) {
  if (!confirm('Archive this recurring rule?')) return;
  try {
    const r = await window.wealthData.deleteRecurringRule(id);
    if (r.success) {
      toast('Rule archived', 'success');
      loadRecurringPage();
    }
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed to archive rule', 'error');
  }
}

async function saveRule() {
  const id = document.getElementById('rule-id').value;
  const payload = rulePayloadFromForm();
  if (!payload.name) return toast('Rule name required', 'error');
  if (!payload.amount || Number(payload.amount) <= 0) return toast('Enter a valid amount', 'error');
  if (!_wallets.length || !payload.walletId) return toast('Create a wallet before creating recurring rules', 'error');
  if (payload.allocationEnabled && !isAllocationSupportedRuleType(payload.ruleType, payload.transactionType)) {
    return toast('Allocation is not supported for income, transfer, DPS, or capital injection rules.', 'error');
  }
  if (payload.allocationEnabled && !payload.allocationMethod) return toast('Select allocation method', 'error');
  if (payload.allocationEnabled && !payload.allocationTargetAssetTypeId) return toast('Select allocation asset type', 'error');

  const btn = document.getElementById('save-rule-btn');
  btn.disabled = true; btn.textContent = 'Previewing...';
  try {
    const preview = await window.wealthData.previewRecurringRule(payload);
    const allocation = preview.allocation_preview || null;
    document.getElementById('rule-preview').innerHTML = `Next run: <strong>${preview.next_run_date || '—'}</strong>` +
      (allocation ? ` · Allocation: <strong>${allocation.active_asset_count || 0} asset${Number(allocation.active_asset_count || 0) === 1 ? '' : 's'}</strong>` : '');
    btn.textContent = 'Saving...';
    const r = id
      ? await window.wealthData.updateRecurringRule(id, payload)
      : await window.wealthData.addRecurringRule(payload);
    btn.disabled = false; btn.textContent = 'Save Rule';
    if (r.success) {
      toast(id ? 'Rule updated' : 'Rule created', 'success');
      closeModal('modal-add-rule');
      loadRecurringPage();
      _dashData = null;
    }
  } catch (error) {
    btn.disabled = false; btn.textContent = 'Save Rule';
    toast(error && error.message ? error.message : 'Failed to save rule', 'error');
  }
}

async function runRuleOnce(id) {
  if (id && !_recurringRules.find(r => r.id === id)) {
    _recurringRules = await window.wealthData.getRecurringRules();
    renderRules(_recurringRules);
  }
  const rule = _recurringRules.find(r => r.id === id);
  if (!rule) return;
  if (!confirm(`Run ${rule.name} for ${rule.nextRunDisplay || 'the next due date'}?`)) return;
  try {
    const r = await window.wealthData.runRecurringRuleOnce(id, rule.nextRunDate || new Date().toISOString().split('T')[0]);
    if (r.success) {
      const created = r.allocationId ? 'Allocation created' : 'Transaction created';
      toast(`${created}. Next run: ${r.nextRunDate || '—'}`, 'success');
      loadRecurringPage();
      _dashData = null;
    }
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed to run rule', 'error');
  }
}

async function runAutomationNow() {
  toast('Use Run Once on an individual recurring rule for now.', 'info');
}

async function openAssetDetail(assetId) {
  document.getElementById('ad-title').textContent = 'Loading...';
  document.getElementById('ad-body').innerHTML = `<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Loading...</div>`;
  openModal('modal-asset-detail');
  try {
    const d = await window.wealthData.getAssetDetail(assetId);
    if (d.error) { toast(d.error,'error'); return; }
    renderAssetDetail(d);
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed to load asset detail','error');
  }
}

async function addAssetNoteFn(assetId) {
  showComingSoon('assetNotes');
}

async function loadNotificationsPage() {
  document.getElementById('notif-list').innerHTML = `<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Loading...</div>`;
  const [data, activity] = await Promise.all([
    window.wealthData.getNotifications(),
    window.wealthData.getActivityLog ? window.wealthData.getActivityLog() : Promise.resolve([])
  ]);
  if (data.error) { toast(data.error,'error'); return; }
  _notifData = data;
  _activityLogData = activity && !activity.error ? activity : [];
  renderNotifications();
}

async function markRead(id) {
  const r = await window.wealthData.markNotificationRead(id);
  if(r.success) { await loadNotificationsPage(); _dashData=null; } else if(r.message) toast(r.message,'error');
}
async function markAllNotifRead() {
  const r = await window.wealthData.markAllRead();
  if(r.success){ toast('All marked read','success'); loadNotificationsPage(); _dashData=null;} else if(r.message) toast(r.message,'error');
}
async function removeNotif(id) {
  const r = await window.wealthData.deleteNotification(id);
  if(r.success) { await loadNotificationsPage(); _dashData=null; } else if(r.message) toast(r.message,'error');
}
async function genSmartNotifs() {
  toast('Scanning portfolio...','info');
  const r = await window.wealthData.generateSmartNotifications();
  if (r.success) { toast(`${r.created} unread alert(s) found`,'success'); loadNotificationsPage(); _dashData=null; }
  else toast(r.message||'Failed','error');
}

async function loadDocumentsPage() {
  const grid = document.getElementById('docs-grid');
  if (grid) grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><i class="fa-solid fa-spinner fa-spin"></i>Loading documents...</div>`;
  try {
    _docsData = await window.wealthData.getDocuments();
    syncDocumentCategoryFilter();
    renderDocuments();
  } catch (error) {
    if (grid) grid.innerHTML = emptyStateHTML('fa-triangle-exclamation', 'Unable to load documents', error && error.message ? error.message : 'Please try again.', '', 'grid-column:1/-1;');
  }
}

async function removeDoc(id) {
  if (!confirm('Delete this document?')) return;
  try {
    const result = await window.wealthData.deleteDocument(id);
    if (result.success) {
      toast('Document deleted', 'success');
      await loadDocumentsPage();
    }
  } catch (error) {
    toast(error && error.message ? error.message : 'Delete failed', 'error');
  }
}

async function uploadDocFn() {
  const file = document.getElementById('doc-file').files[0];
  const entityType = document.getElementById('doc-entity-type').value;
  const entityId = entityType === 'general' ? '' : document.getElementById('doc-entity-id').value;
  const title = document.getElementById('doc-title').value.trim() || (file ? file.name : '');
  const payload = {
    title,
    category: document.getElementById('doc-type').value,
    linkedEntityType: entityType,
    linkedEntityId: entityId,
    notes: document.getElementById('doc-notes').value
  };
  if (!file) return toast('Choose a file to upload', 'error');
  if (!payload.title) return toast('Document title is required', 'error');
  if (entityType !== 'general' && !entityId) return toast(`Select a ${titleFromEntityType(entityType).toLowerCase()} to link`, 'error');

  const btn = document.getElementById('upload-doc-btn');
  btn.disabled = true;
  btn.textContent = 'Uploading...';
  try {
    const result = await window.wealthData.uploadDocument(file, payload);
    btn.disabled = false;
    btn.textContent = 'Upload';
    if (result.success) {
      toast('Document uploaded', 'success');
      closeModal('modal-upload-doc');
      await loadDocumentsPage();
    }
  } catch (error) {
    btn.disabled = false;
    btn.textContent = 'Upload';
    toast(error && error.message ? error.message : 'Upload failed', 'error');
  }
}

async function loadMonthlyReport() {
  const month = document.getElementById('report-month').value;
  const year = document.getElementById('report-year').value;
  document.getElementById('report-content').innerHTML = `<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Generating...</div>`;
  const r = await window.wealthData.generateMonthlyReport(year, month);
  if (r.error) { toast(r.error,'error'); return; }
  renderReport(r);
}

async function downloadBackup(type) {
  await downloadExport(type);
}

const EXPORT_CENTER_ITEMS = [
  { type: 'transactions_csv', title: 'Transactions CSV', description: 'Transaction ledger with dates, wallets, assets, references, fees, and tax.', icon: 'fa-receipt', group: 'Exports' },
  { type: 'assets_csv', title: 'Assets CSV', description: 'Portfolio holdings, categories, values, risk, tags, and notes.', icon: 'fa-coins', group: 'Exports' },
  { type: 'wallets_csv', title: 'Wallets CSV', description: 'Wallet balances, account types, notes, and status.', icon: 'fa-wallet', group: 'Exports' },
  { type: 'budgets_csv', title: 'Budgets CSV', description: 'Budget periods, scopes, amounts, thresholds, and status.', icon: 'fa-scale-balanced', group: 'Exports' },
  { type: 'recurring_rules_csv', title: 'Recurring Rules CSV', description: 'Recurring rule configuration, frequency, next run, and allocation settings.', icon: 'fa-arrows-rotate', group: 'Exports' },
  { type: 'full_json_backup', title: 'Full JSON Backup', description: 'Complete Wealth OS data backup for recovery and portability.', icon: 'fa-database', group: 'Backup' },
  { type: 'net_worth_snapshot', title: 'Net Worth Snapshot', description: 'Cash, portfolio value, goals, and top-level net worth summary.', icon: 'fa-chart-pie', group: 'Reports' },
  { type: 'budget_summary', title: 'Budget Summary', description: 'Monthly and yearly budget utilization summary.', icon: 'fa-chart-column', group: 'Reports' },
  { type: 'profitability_summary', title: 'Profitability Summary', description: 'Asset profitability, ROI, income, and expense summary.', icon: 'fa-arrow-trend-up', group: 'Reports' }
];

function loadExportCenterPage() {
  renderExportCenter();
}

function renderExportCenter() {
  const target = document.getElementById('export-center');
  if (!target) return;
  const groups = ['Exports', 'Backup', 'Reports'];
  target.innerHTML = `
    <div class="export-hero">
      <div>
        <div class="export-kicker">Phase 18.0</div>
        <div class="export-title">Backup and export your Wealth OS data</div>
        <div class="export-copy">Download clean CSV files, a full JSON backup, and report snapshots from the data already in your workspace.</div>
      </div>
      <button class="btn-primary export-primary" onclick="downloadExport('full_json_backup')"><i class="fa-solid fa-database"></i> Full Backup</button>
    </div>
    ${groups.map(group => `
      <section class="export-section">
        <div class="export-section-title">${group}</div>
        <div class="export-grid">
          ${EXPORT_CENTER_ITEMS.filter(item => item.group === group).map(item => `
            <div class="export-card">
              <div class="export-card-top">
                <div class="export-icon"><i class="fa-solid ${item.icon}"></i></div>
                <div>
                  <div class="export-card-title">${item.title}</div>
                  <div class="export-card-copy">${item.description}</div>
                </div>
              </div>
              <button class="btn-secondary export-download" onclick="downloadExport('${item.type}')">
                <i class="fa-solid fa-download"></i> Download
              </button>
            </div>`).join('')}
        </div>
      </section>`).join('')}`;
}

function triggerDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType || 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename || 'wealth-os-export.txt';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function downloadExport(type) {
  try {
    toast('Preparing export...', 'info');
    const file = await window.wealthData.exportData(type);
    triggerDownload(file.filename, file.content, file.mimeType);
    toast('Export downloaded', 'success');
  } catch (error) {
    toast(error && error.message ? error.message : 'Export failed', 'error');
  }
}

async function loadAnalytics(days, btn) {
  if (btn) {
    document.querySelectorAll('#page-analytics .filter-btn').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
  }
  const d = await window.wealthData.getAnalyticsData(days);
  if (d.error) { toast(d.error,'error'); return; }
  renderAnalytics(d);
}

window.addEventListener('load', async () => {
  updateTopbarDate();
  checkMobile();
  showLoggedOutState();
  try {
    window.wealthSupabase.onAuthStateChange((event, session) => {
      if(!session){
        sessionStorage.clear();
        _dashData = null;
        showLoggedOutState();
      }
    });
    const session = await window.wealthSupabase.getSession();
    if(!session) return;
    const profile = await window.wealthSupabase.getCurrentProfile(true);
    if(profile) bootApp(profile);
  } catch (error) {
    showErr('err-auth', error && error.message ? error.message : 'Supabase configuration is incomplete');
  }
});





