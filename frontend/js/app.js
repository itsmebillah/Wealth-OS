/* ════ STATE ════ */
let _userId = "", _userName = "", _theme = "dark", _sidebarCollapsed = false, _authMode = "login", _profileData = null, _profileAvatarFile = null;

// Custom system: every module can be turned on/off per user in
// Settings > Feature Management. Off hides it, data is kept.
// Dashboard + Settings are core and always on.
const FEATURE_FLAGS = [
  { key: 'assets', label: 'Assets', labelBn: 'সম্পদ', page: 'assets', icon: 'fa-coins' },
  { key: 'investments', label: 'Share / Investments', labelBn: 'শেয়ার / বিনিয়োগ', page: 'investments', icon: 'fa-chart-simple' },
  { key: 'shareAnalysis', label: 'Share Analysis', labelBn: 'শেয়ার বিশ্লেষণ', page: 'investments', icon: 'fa-magnifying-glass-chart' },
  { key: 'sip', label: 'SIP Plans', labelBn: 'SIP পরিকল্পনা', page: 'investments', icon: 'fa-calendar-check' },
  { key: 'transactions', label: 'Transactions', labelBn: 'লেনদেন', page: 'transactions', icon: 'fa-right-left' },
  { key: 'accounts', label: 'Accounts', labelBn: 'অ্যাকাউন্ট', page: 'wallets', icon: 'fa-building-columns' },
  { key: 'contracts', label: 'Contracts', labelBn: 'চুক্তি', page: 'contracts', icon: 'fa-file-signature' },
  { key: 'analytics', label: 'Analytics', labelBn: 'বিশ্লেষণ', page: 'analytics', icon: 'fa-chart-line' },
  { key: 'valuations', label: 'Valuations', labelBn: 'মূল্যায়ন', page: 'valuations', icon: 'fa-scale-balanced' },
  { key: 'goals', label: 'Goals', labelBn: 'লক্ষ্য', page: 'goals', icon: 'fa-bullseye' },
  { key: 'budgets', label: 'Budgets', labelBn: 'বাজেট', page: 'budget', icon: 'fa-scale-balanced' },
  { key: 'daan', label: 'Daan Fund', labelBn: 'দান ফান্ড', page: 'daan', icon: 'fa-hand-holding-heart' },
  { key: 'loans', label: 'Loans', labelBn: 'লোন', page: 'loans', icon: 'fa-handshake' },
  { key: 'apiEntry', label: 'API Entry', labelBn: 'API এন্ট্রি', page: 'loans', icon: 'fa-key' },
  { key: 'reports', label: 'Reports', labelBn: 'রিপোর্ট', page: 'reports', icon: 'fa-file-chart-column' },
  { key: 'recurring', label: 'Recurring Rules', labelBn: 'পুনরাবৃত্তি', page: 'recurring', icon: 'fa-arrows-rotate' },
  { key: 'documents', label: 'Documents', labelBn: 'ডকুমেন্ট', page: 'documents', icon: 'fa-folder-open' },
  { key: 'notifications', label: 'Notifications', labelBn: 'নোটিফিকেশন', page: 'notifications', icon: 'fa-bell' }
];
const FEATURE_PAGE_MAP = { assets: 'assets', investments: 'investments', transactions: 'transactions', wallets: 'accounts', contracts: 'contracts', analytics: 'analytics', valuations: 'valuations', goals: 'goals', budget: 'budgets', daan: 'daan', loans: 'loans', reports: 'reports', recurring: 'recurring', documents: 'documents', notifications: 'notifications' };
const FEATURE_NAV_SELECTORS = {
  assets: "[onclick=\"showPage('assets')\"]",
  investments: "[onclick=\"showPage('investments')\"]",
  shareAnalysis: "#share-analysis-panel",
  sip: "#sip-panel",
  transactions: "[onclick=\"showPage('transactions')\"]",
  accounts: "[onclick=\"showPage('wallets')\"]",
  contracts: "[onclick=\"showPage('contracts')\"]",
  analytics: "[onclick=\"showPage('analytics')\"]",
  valuations: "[onclick=\"showPage('valuations')\"]",
  goals: "[onclick=\"showPage('goals')\"], [onclick=\"openGoalForm()\"], [onclick=\"openGoalForm('')\"]",
  budgets: "[onclick=\"showPage('budget')\"]",
  daan: "[onclick=\"showPage('daan')\"]",
  loans: "[onclick=\"showPage('loans')\"]",
  apiEntry: "#api-entry-section",
  reports: "[onclick=\"showPage('reports')\"]",
  recurring: "[onclick=\"showPage('recurring')\"], [onclick=\"openRuleForm()\"]",
  documents: "[onclick=\"showPage('documents')\"], [onclick=\"openDocumentUpload()\"]",
  notifications: "[onclick=\"showPage('notifications')\"]"
};
let _featurePrefs = {};
let _manualLanguage = 'en';
let _manualSearch = '';
let _backupPrefs = null;
let _settingsSection = 'home';

const BACKUP_SCOPE = ['Assets', 'Wallets', 'Transactions', 'Goals', 'Budgets', 'Recurring Rules', 'Notifications', 'User Settings', 'Profile Data'];

const WEALTH_MILESTONES = [
  { value: 100000, label: '100K', title: '🎉 First 100K Achieved!', historyTitle: '🎉 First 100K', message: 'Congratulations!\n\nYour net worth has crossed 100K.\n\nKeep building your wealth journey.' },
  { value: 500000, label: '500K', title: '🚀 500K Milestone Unlocked!', historyTitle: '🚀 500K Milestone', message: 'Excellent progress.\n\nYour net worth has crossed 500K.' },
  { value: 1000000, label: '1M', title: '🏆 1M Milestone Achieved!', historyTitle: '🏆 1M Milestone', message: 'You have entered the millionaire milestone.\n\nKeep growing.' },
  { value: 5000000, label: '5M', title: '💎 5M Milestone Unlocked!', historyTitle: '💎 5M Milestone', message: 'Your financial journey is accelerating.' },
  { value: 10000000, label: '10M', title: '👑 10M Milestone Achieved!', historyTitle: '👑 10M Milestone', message: 'An incredible accomplishment.' },
  { value: 50000000, label: '50M', title: '🔥 50M Wealth Milestone!', historyTitle: '🔥 50M Wealth Milestone', message: 'Outstanding wealth growth.' },
  { value: 100000000, label: '100M', title: '🌟 Wealth Titan Achievement Unlocked!', historyTitle: '🌟 Wealth Titan Achievement', message: 'Your net worth has crossed 100M.' }
];
let _achievementModalQueue = [];
let _achievementModalOpen = false;

const SETTINGS_SECTIONS = [
  { key: 'profile', title: 'Profile', icon: 'fa-user', copy: 'Name, profile photo, phone number, and personal information.' },
  { key: 'security', title: 'Security & Privacy', icon: 'fa-shield-halved', copy: 'Passwords, recovery help, sessions, and account deletion.' },
  { key: 'features', title: 'Feature Management', icon: 'fa-sliders', copy: 'Enable or hide Wealth OS modules without deleting data.' },
  { key: 'backup', title: 'Backup & Restore', icon: 'fa-box-archive', copy: 'Create backups, review history, configure auto backup, and prepare restore.' },
  { key: 'notifications', title: 'Notifications', icon: 'fa-bell', copy: 'In-app alerts and native browser/PWA delivery controls.' },
  { key: 'manual', title: 'User Manual', icon: 'fa-book-open', copy: 'Bangla and English guidance with manual search.' },
  { key: 'about', title: 'About', icon: 'fa-circle-info', copy: 'Version, release details, developer contact, privacy, and terms.' },
  { key: 'appearance', title: 'Appearance', icon: 'fa-palette', copy: 'Light, dark, or system theme preference.' }
];

const APP_METADATA = Object.freeze({
  appName: 'Wealth OS', version: 'v1.2.13', buildVersion: '2026.07.19', sourceCommit: '9a28d09',
  lastUpdated: '2026-07-19', releaseDate: '2026-07-19', releaseStatus: 'Stable', releaseName: 'Runtime Stability Recovery',
  architecture: 'Static modular SPA with canonical Supabase PostgreSQL engines, Auth, PostgREST, RPC, RLS, and Storage.',
  technologyStack: 'HTML, CSS, JavaScript, Supabase, PostgreSQL, Vercel, Font Awesome, Chart.js',
  developer: 'Md. Masum Billah', repository: 'https://github.com/itsmebillah/Wealth-OS',
  github: 'https://github.com/itsmebillah', portfolio: 'https://itsmebillah.github.io',
  license: 'Proprietary — no repository license has been granted.',
  acknowledgements: 'Supabase, PostgreSQL, Vercel, Font Awesome, Chart.js, and the open-source web platform.'
});

const RELEASE_NOTES = Object.freeze({
  whatsNew: ['Authenticated production runtime verification now covers every primary page and canonical read service.'],
  fixed: ['Maintenance Fee and Expense allocation now convert production text tags into immutable text-array snapshots without changing allocation math.'],
  improved: ['Allocation regression and database verification protect the production schema contract.'],
  knownIssues: ['Canonical ownership compatibility blockers remain intentionally unchanged.', 'Authenticated browser E2E automation is not configured.', 'Automated market-price feeds remain planned.'],
  upcoming: ['Canonical Ownership Refactor.', 'Market-data integration.', 'Authenticated browser regression coverage.'],
  older: ['v1.2.11 — Canonical Number Display.', 'v1.2.10 — Executive Dashboard Simplification.', 'v1.2.9 — Wallet-funded Asset Purchase Recovery.', 'v1.2.8 — Investment Buy Recovery.', 'v1.2.7 — Investment & Asset Valuation UX.', 'v1.2.6 — Native Browser/PWA Notifications.', 'v1.2.5 — Dashboard Financial Products Integration.', 'v1.2.4 — Mutual Fund Creation Recovery.', 'v1.2.3 — Dashboard KPI Drill-downs.', 'v1.2.2 — Smart Valuation Engine.', 'v1.2.1 — Asset-aware Valuation UX.', 'v1.2.0 — Brokerage-style Investment Position Engine Upgrade.', 'v1.1.1 — Simplified Financial Products creation and synchronized documentation.', 'v1.1 — Financial Products Engine, projection-versus-reality, premium CRUD, Dashboard, Analytics, banking UX, reports, and reminders.', 'v1.0 — Canonical accounts, contracts, investments, valuations, performance, portfolio, analytics, and release hardening.']
});

const HELP_MANUAL = {
  en: [
    { key: 'getting-started', title: 'Getting Started', tags: ['start', 'setup', 'dashboard'], body: 'Start with Financial Accounts, then add assets and transactions. The executive Dashboard summarizes Net Worth, Portfolio Value, Cash Available, Portfolio Performance, Passive Income, allocation, upcoming product events, recent activity, and goals.' },
    { key: 'wallets', title: 'Financial Accounts', tags: ['account', 'wallet', 'cash', 'savings', 'bank', 'mfs', 'broker'], body: 'Financial Accounts represent cash locations such as savings, mobile financial service, cash, or broker accounts. Deposits increase cash, expenses reduce cash, and transfers move money between accounts without changing wealth except for fees.' },
    { key: 'assets', title: 'Assets', tags: ['asset', 'portfolio', 'investment', 'valuation'], body: 'Assets are holdings such as DPS, FDR, stocks, land, gold, livestock, or business investments. Current value drives portfolio value, while purchase value and activity drive profitability.' },
    { key: 'valuations', title: 'Valuations', tags: ['valuation', 'price', 'nav', 'gold', 'bond', 'crypto', 'property', 'business', 'history'], body: 'Enter share price, Mutual Fund NAV, unit price, Gold price per gram, or Crypto coin price. The backend uses canonical quantity and cost basis to preview value, profit, ROI, gain, and portfolio contribution. Investment Price History and Asset Valuation History show previous/current values, movement, source, notes, and elapsed time.' },
    { key: 'investments', title: 'Investments', tags: ['stock', 'mutual fund', 'etf', 'gold', 'buy', 'sell', 'brokerage'], body: 'Choose an asset and enter trade date, quantity, unit price, broker fee, optional buy tax, and notes. Exchange-traded products require a symbol. Mutual Fund Code is optional; Wealth OS assigns a stable internal identifier when the fund has no ticker. Backend calculations own trade value, weighted average cost, cost basis, position value, gains, return, ROI, day gain, and portfolio contribution; sells cannot exceed available quantity.' },
    { key: 'contracts', title: 'Contracts', tags: ['contract', 'dps', 'fdr', 'closure'], body: 'Contracts govern DPS and Fixed Deposit lifecycle records. Create, edit governed terms, record deposits, archive, attach documents, review history, and close products from the Contracts page.' },
    { key: 'transactions', title: 'Transactions', tags: ['transaction', 'income', 'expense', 'transfer'], body: 'Transactions connect wallets and assets. Use deposits for new cash, expenses for spending, asset purchases and sales for investments, and transfers for moving cash between wallets.' },
    { key: 'budgets', title: 'Budgets', tags: ['budget', 'actual', 'remaining', 'warning'], body: 'Budgets track planned vs actual spending by overall, category, asset type, or wallet. Healthy, warning, and exceeded states are based on utilization.' },
    { key: 'recurring', title: 'Recurring Rules', tags: ['recurring', 'automation', 'dps', 'rent'], body: 'Recurring rules define repeating income, expense, transfer, DPS, feed cost, rent, maintenance, brokerage, and generic workflows. Use Run Once for manual execution before scheduled automation is enabled.' },
    { key: 'forecasts', title: 'Forecasts', tags: ['forecast', 'cash flow', 'goal', 'net worth'], body: 'Forecasts estimate future cash, savings, goals, and net worth from transactions, budgets, recurring rules, wallets, assets, and goals. Forecasts are planning tools, not guarantees.' },
    { key: 'reports', title: 'Reports', tags: ['report', 'monthly', 'profitability'], body: 'Reports summarize monthly income, expenses, profit, goal progress, custody exposure, and asset activity using existing Wealth OS data.' },
    { key: 'dashboard', title: 'Dashboard', tags: ['dashboard', 'summary', 'kpi', 'portfolio', 'net worth', 'cash', 'financial products', 'health', 'upcoming'], body: 'Dashboard cards summarize canonical wealth. Select Portfolio Value, Net Worth, Cash Available, or Financial Products to open canonical breakdowns. DPS/FDR contribute once to investable wealth and Net Worth, while Cash Available remains restricted to liquid accounts. The product drill-down shows institution, current/expected/actual values, health, tenure, next deposit, ROI, and status.' },
    { key: 'analytics', title: 'Analytics', tags: ['analytics', 'roi', 'trend', 'allocation'], body: 'Analytics compares expected and actual results, institutions, deposit trends, allocation, ROI, wealth contribution, maturity, interest, and cash commitments.' },
    { key: 'financial-products', title: 'Financial Products', tags: ['dps', 'fdr', 'projection', 'schedule', 'maturity'], body: 'Enter Basic Information for DPS or FDR and Wealth OS calculates total deposit, expected profit, maturity amount/date, remaining deposits/days, and the monthly schedule live. Advanced Settings contains optional tax, fees, schedule, and institution details.' },
    { key: 'settings', title: 'Settings', tags: ['settings', 'profile', 'features', 'numbers', 'compact', 'about', 'release notes'], body: 'Settings manages profile, security, feature visibility, backups, notifications, appearance, and Number Display. Full Numbers always expands amounts; Compact abbreviates amounts from BDT 100,000; Auto keeps amounts full below BDT 1 crore and compacts larger values.' },
    { key: 'faq', title: 'Frequently Asked Questions', tags: ['faq', 'help'], body: 'Why can’t I type maturity value? It is derived by the canonical projection engine. Are forecasts guaranteed? No. Where should I create DPS/FDR? Financial Products only. Where should I create stocks? Investments only.' },
    { key: 'tips', title: 'Tips', tags: ['tips', 'best practice'], body: 'Record deposits when confirmed, keep institution details in Advanced Settings, review projection-versus-reality regularly, export backups before account lifecycle actions, and never count transfers as income.' },
    { key: 'troubleshooting', title: 'Troubleshooting', tags: ['troubleshoot', 'error', 'loading', 'search'], body: 'Refresh once, confirm your session and connection, inspect validation messages, and retry only safe reads. If data is missing, check the correct canonical module and filters. Use manual search to find terms; report persistent console or network failures with reproduction steps.' },
    { key: 'backup-restore', title: 'Backup & Restore', tags: ['backup', 'export', 'csv', 'restore'], body: 'Use Full Backup JSON before risky account actions. CSV exports are available for transactions, assets, wallets, budgets, and recurring rules. Restore is prepared as a future feature.' },
    { key: 'security', title: 'Security', tags: ['security', 'password', 'delete', 'recovery'], body: 'Security tools include password recovery, change password, logout, and protected account deletion. Account deletion requires password confirmation, DELETE confirmation, and a final warning confirmation.' },
    { key: 'account-management', title: 'Account Management', tags: ['account', 'profile', 'settings', 'delete'], body: 'Manage profile details from the header avatar. Manage app preferences, feature toggles, backup, privacy, and account lifecycle from Settings.' }
  ],
  bn: [
    { key: 'getting-started', title: 'শুরু করুন', tags: ['শুরু', 'সেটআপ', 'ড্যাশবোর্ড'], body: 'প্রথমে Wallet তৈরি করুন, তারপর Asset ও Transaction যোগ করুন। Dashboard net worth, cash, portfolio value, goals, alerts এবং recent activity দেখায়।' },
    { key: 'wallets', title: 'Wallets', tags: ['ওয়ালেট', 'cash', 'bank', 'mfs', 'broker'], body: 'Wallet হলো আপনার টাকা রাখার জায়গা, যেমন bank, MFS, cash বা broker account। Deposit cash বাড়ায়, expense cash কমায়, আর transfer wallet-এর মধ্যে টাকা সরায়।' },
    { key: 'assets', title: 'Assets', tags: ['asset', 'portfolio', 'investment'], body: 'Assets হলো আপনার holding, যেমন DPS, FDR, stock, land, gold, livestock বা business investment। Current value portfolio value নির্ধারণ করে।' },
    { key: 'transactions', title: 'Transactions', tags: ['transaction', 'income', 'expense', 'transfer'], body: 'Transactions wallet ও asset-এর activity ধরে। Deposit, expense, asset purchase, asset sale এবং transfer সঠিকভাবে ব্যবহার করুন।' },
    { key: 'budgets', title: 'Budgets', tags: ['budget', 'actual', 'remaining'], body: 'Budget planned spending এবং actual spending তুলনা করে। Overall, category, asset type বা wallet ভিত্তিক budget ব্যবহার করা যায়।' },
    { key: 'recurring', title: 'Recurring Rules', tags: ['recurring', 'automation', 'dps', 'rent'], body: 'Recurring Rules repeating income, expense, transfer, DPS, feed cost, rent, maintenance এবং brokerage workflow তৈরি করে। এখন Run Once দিয়ে manual execution করা যায়।' },
    { key: 'forecasts', title: 'Forecasts', tags: ['forecast', 'cash flow', 'goal', 'net worth'], body: 'Forecast future cash, savings, goal completion এবং net worth অনুমান করে। এটি planning tool, নিশ্চয়তা নয়।' },
    { key: 'reports', title: 'Reports', tags: ['report', 'monthly', 'profitability'], body: 'Reports monthly income, expense, profit, goal progress, custody exposure এবং asset activity দেখায়।' },
    { key: 'backup-restore', title: 'Backup & Restore', tags: ['backup', 'export', 'csv', 'restore'], body: 'গুরুত্বপূর্ণ কাজের আগে Full Backup JSON ডাউনলোড করুন। Transactions, Assets, Wallets, Budgets এবং Recurring Rules CSV export করা যায়। Restore ভবিষ্যৎ ফিচার।' },
    { key: 'security', title: 'Security', tags: ['security', 'password', 'delete', 'recovery'], body: 'Security tools-এর মধ্যে password recovery, change password, logout এবং protected account deletion আছে। Delete করতে password, DELETE confirmation এবং final warning confirmation লাগে।' },
    { key: 'account-management', title: 'Account Management', tags: ['account', 'profile', 'settings', 'delete'], body: 'Header avatar থেকে profile manage করুন। Settings থেকে feature toggles, backup, privacy এবং account lifecycle manage করুন।' }
  ]
};

const ABOUT_CENTER = {
  en: {
    ...APP_METADATA,
    email: 'itsmbillah@gmail.com',
    phone: '01915966721',
    website: APP_METADATA.portfolio,
    changelog: RELEASE_NOTES.whatsNew,
    privacy: 'Wealth OS stores your financial records in your Supabase project. Export your data before deleting your account. Account deletion removes user-owned data and keeps only an anonymous deletion audit hash when enabled.',
    terms: 'Use Wealth OS as a personal finance and wealth tracking tool. Forecasts and reports are informational and should not be treated as financial advice.',
    updates: 'Manual content is stored in a structured in-app registry so future manual or automated documentation updates can be added without redesigning the Help Center.'
  },
  bn: {
    ...APP_METADATA,
    email: 'itsmbillah@gmail.com',
    phone: '01915966721',
    website: APP_METADATA.portfolio,
    changelog: ['Help & About Center যোগ করা হয়েছে।', 'দুই ভাষার user manual যোগ করা হয়েছে।', 'Manual search এবং documentation registry যোগ করা হয়েছে।'],
    privacy: 'Wealth OS আপনার Supabase project-এ financial records সংরক্ষণ করে। Account delete করার আগে data export করুন। Account deletion user-owned data মুছে দেয় এবং enabled থাকলে শুধু anonymous deletion audit hash রাখে।',
    terms: 'Wealth OS personal finance ও wealth tracking tool হিসেবে ব্যবহার করুন। Forecasts ও reports informational, financial advice নয়।',
    updates: 'Manual content structured in-app registry-তে রাখা হয়েছে, যাতে ভবিষ্যতে manual বা automated documentation update যোগ করা যায়।'
  }
};

function featurePrefsKey(){
  return 'wealthos_feature_prefs_' + (_userId || 'anonymous');
}

function backupPrefsKey(){
  return 'wealthos_backup_prefs_' + (_userId || 'anonymous');
}

function backupHistoryKey(){
  return 'wealthos_backup_history_' + (_userId || 'anonymous');
}

function themePrefsKey(){
  return 'wealthos_theme_mode_' + (_userId || 'anonymous');
}

function numberDisplayMode(){
  return window.wealthNumberFormat ? window.wealthNumberFormat.getPreference() : 'auto';
}

function loadFeaturePrefs(){
  try {
    _featurePrefs = JSON.parse(localStorage.getItem(featurePrefsKey()) || '{}') || {};
  } catch(error) {
    _featurePrefs = {};
  }
  FEATURE_FLAGS.forEach(feature => {
    if (typeof _featurePrefs[feature.key] !== 'boolean') _featurePrefs[feature.key] = true;
  });
  return _featurePrefs;
}

function saveFeaturePrefs(){
  localStorage.setItem(featurePrefsKey(), JSON.stringify(_featurePrefs || {}));
  // Sync to the user's own account so every device shows the same setup.
  if (window.wealthCustom && _userId) {
    window.wealthCustom.saveFeaturePrefs(_featurePrefs).catch(function(){});
  }
}

async function syncFeaturePrefsFromDb(){
  if (!window.wealthCustom || !_userId) return;
  try {
    const remote = await window.wealthCustom.loadFeaturePrefs();
    if (remote && typeof remote === 'object') {
      _featurePrefs = Object.assign({}, _featurePrefs, remote);
      FEATURE_FLAGS.forEach(feature => {
        if (typeof _featurePrefs[feature.key] !== 'boolean') _featurePrefs[feature.key] = true;
      });
      localStorage.setItem(featurePrefsKey(), JSON.stringify(_featurePrefs));
      applyFeatureVisibility();
      renderFeatureToggles();
    } else {
      saveFeaturePrefs();
    }
  } catch(error) { /* offline / migration not applied yet: local prefs stay */ }
}

function isFeatureEnabled(key){
  if (!_featurePrefs || Object.keys(_featurePrefs).length === 0) loadFeaturePrefs();
  return _featurePrefs[key] !== false;
}

window.isFeatureEnabled = isFeatureEnabled;

function loadBackupPreferences(){
  if(_backupPrefs) return _backupPrefs;
  try {
    _backupPrefs = JSON.parse(localStorage.getItem(backupPrefsKey()) || '{}') || {};
  } catch(error) {
    _backupPrefs = {};
  }
  _backupPrefs.frequency = _backupPrefs.frequency || 'off';
  _backupPrefs.retention = Number(_backupPrefs.retention || 5);
  if (![3,5,10,20].includes(_backupPrefs.retention)) _backupPrefs.retention = 5;
  return _backupPrefs;
}

function loadBackupHistory(){
  try {
    return JSON.parse(localStorage.getItem(backupHistoryKey()) || '[]') || [];
  } catch(error) {
    return [];
  }
}

function saveBackupHistory(history){
  localStorage.setItem(backupHistoryKey(), JSON.stringify(history || []));
}

function estimateTextSize(value){
  return new Blob([String(value || '')]).size;
}

function formatBytes(bytes){
  const size = Number(bytes || 0);
  if(size >= 1024 * 1024) return (size / (1024 * 1024)).toFixed(2) + ' MB';
  if(size >= 1024) return (size / 1024).toFixed(1) + ' KB';
  return size + ' B';
}

function recordBackupHistory(file, status){
  const prefs = loadBackupPreferences();
  const history = loadBackupHistory();
  const item = EXPORT_CENTER_ITEMS.find(x => x.type === file.type);
  history.unshift({
    id: Date.now().toString(),
    date: new Date().toISOString(),
    type: item ? item.title : file.type,
    size: estimateTextSize(file.content),
    status: status || 'Completed'
  });
  saveBackupHistory(history.slice(0, prefs.retention));
}

function pruneBackupHistory(){
  const prefs = loadBackupPreferences();
  saveBackupHistory(loadBackupHistory().slice(0, prefs.retention));
}

/* ════ AUTH ════ */
document.getElementById('inp-email').addEventListener('keydown',e=>{if(e.key==='Enter')doLogin();});
document.getElementById('inp-pass').addEventListener('keydown',e=>{if(e.key==='Enter')doLogin();});
function updateThemeControl(t){
  const icon = document.getElementById('settings-theme-icon');
  const label = document.getElementById('settings-theme-label');
  const effective = effectiveTheme(t);
  if (icon) icon.className = effective === 'light' ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
  if (label) label.textContent = t === 'system' ? 'System' : (effective === 'light' ? 'Light Mode' : 'Dark Mode');
  document.querySelectorAll('.settings-theme-option').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.theme === t);
  });
}
function effectiveTheme(t){
  if(t === 'system') {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return t === 'light' ? 'light' : 'dark';
}
function applyTheme(t){
  _theme = ['light','dark','system'].includes(t) ? t : 'dark';
  document.body.classList.toggle('light-mode', effectiveTheme(_theme) === 'light');
  updateThemeControl(_theme);
  sessionStorage.setItem('wos_theme',_theme);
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
if(window.matchMedia) {
  const systemThemeQuery = window.matchMedia('(prefers-color-scheme: light)');
  const handleSystemThemeChange = () => {
    if(_theme === 'system') applyTheme('system');
  };
  if(systemThemeQuery.addEventListener) systemThemeQuery.addEventListener('change', handleSystemThemeChange);
  else if(systemThemeQuery.addListener) systemThemeQuery.addListener(handleSystemThemeChange);
}

/* ════ NAVIGATION ════ */
function showPage(name) {
  if (name === 'exports') {
    _settingsSection = 'backup';
    name = 'settings';
  }
  const requiredFeature = FEATURE_PAGE_MAP[name];
  if (requiredFeature && !isFeatureEnabled(requiredFeature)) {
    toast('This feature is turned off in Settings', 'info');
    _settingsSection = 'features';
    name = 'settings';
  }
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  const pg = document.getElementById('page-' + name);
  if (pg) pg.classList.add('active');
  if (pg && location.hash !== '#' + name) history.pushState(null, '', '#' + name);
  document.querySelectorAll('.nav-item').forEach(n => {
    const action = n.getAttribute('onclick') || '';
    if (action.includes("'" + name + "'") || (name === 'settings' && action.includes('showSettingsHome')))
      n.classList.add('active');
  });
  document.getElementById('sidebar').classList.remove('mobile-open');
  document.getElementById('mob-overlay').classList.remove('show');

  if (name === 'dashboard') { _dashData = null; loadDashboard(); }
  if (name === 'assets') loadAssetsPage();
  if (name === 'investments') loadInvestmentsPage();
  if (name === 'transactions') loadTransactionsPage();
  if (name === 'wallets') loadWalletsPage();
  if (name === 'contracts') loadContractsPage();
  if (name === 'goals') loadGoalsPage();
  if (name === 'budget') loadBudgetPage();
  if (name === 'daan') loadDaanPage();
  if (name === 'loans') loadLoansPage();
  if (name === 'recurring') loadRecurringPage();
  if (name === 'analytics') loadAnalyticsPage();
  if (name === 'valuations') loadValuationsPage();
  if (name === 'notifications') loadNotificationsPage();
  if (name === 'documents') loadDocumentsPage();
  if (name === 'reports') loadReportsPage();
  if (name === 'settings') { renderSettingsPage(); loadApiKeys(); }
  syncAppMenu(name);
}

function renderFeatureToggles(){
  const target = document.getElementById('feature-toggle-list');
  if(!target) return;
  loadFeaturePrefs();
  target.innerHTML = FEATURE_FLAGS.map(feature => `
    <label class="settings-toggle-row">
      <span class="settings-toggle-copy">
        <i class="fa-solid ${feature.icon}"></i>
        <span>${feature.label}${feature.labelBn ? ' / ' + feature.labelBn : ''}</span>
      </span>
      <input type="checkbox" ${isFeatureEnabled(feature.key) ? 'checked' : ''} onchange="setFeatureEnabled('${feature.key}', this.checked)">
    </label>
  `).join('');
}

function applyFeatureVisibility(){
  loadFeaturePrefs();
  Object.keys(FEATURE_NAV_SELECTORS).forEach(key => {
    document.querySelectorAll(FEATURE_NAV_SELECTORS[key]).forEach(el => {
      el.style.display = isFeatureEnabled(key) ? '' : 'none';
    });
  });
  const bell = document.querySelector('.topbar-btn[title="Notifications"]');
  if(bell) bell.style.display = isFeatureEnabled('notifications') ? 'flex' : 'none';
  if(!isFeatureEnabled('notifications')) {
    const badge = document.getElementById('notif-count');
    const dot = document.getElementById('notif-dot');
    if(badge) badge.textContent = '0';
    if(dot) dot.style.display = 'none';
  }
  const activePage = document.querySelector('.page.active');
  if(activePage) {
    const activeName = activePage.id.replace('page-', '');
    const requiredFeature = FEATURE_PAGE_MAP[activeName];
    if(requiredFeature && !isFeatureEnabled(requiredFeature)) {
      _settingsSection = 'features';
      showPage('settings');
    }
  }
}

function setFeatureEnabled(key, enabled){
  _featurePrefs[key] = !!enabled;
  saveFeaturePrefs();
  applyFeatureVisibility();
  renderFeatureToggles();
  if(key === 'notifications' && typeof updateNotificationBadge === 'function') updateNotificationBadge();
  toast((enabled ? 'Enabled ' : 'Disabled ') + (FEATURE_FLAGS.find(f => f.key === key)?.label || 'feature'), 'success');
}

function renderSettingsPage(){
  const target = document.getElementById('settings-content');
  if(!target) return;
  const section = SETTINGS_SECTIONS.find(item => item.key === _settingsSection);
  if(!section || _settingsSection === 'home') {
    renderSettingsHome(target);
  } else if(_settingsSection === 'profile') {
    renderSettingsProfile(target);
  } else if(_settingsSection === 'security') {
    renderSettingsSecurity(target);
  } else if(_settingsSection === 'features') {
    renderSettingsFeatures(target);
  } else if(_settingsSection === 'backup') {
    renderSettingsBackup(target);
  } else if(_settingsSection === 'notifications') {
    renderSettingsNotifications(target);
  } else if(_settingsSection === 'manual') {
    renderSettingsManual(target);
  } else if(_settingsSection === 'release-notes') {
    renderSettingsReleaseNotes(target);
  } else if(_settingsSection === 'about') {
    renderSettingsAbout(target);
  } else if(_settingsSection === 'appearance') {
    renderSettingsAppearance(target);
  }
  updateThemeControl(_theme);
}

function showSettingsHome(){
  _settingsSection = 'home';
  showPage('settings');
}

function openSettingsSection(section){
  _settingsSection = section || 'home';
  showPage('settings');
}

function settingsSectionHeader(title, copy){
  return `
    <div class="settings-subhead">
      <button class="settings-back-btn" onclick="openSettingsSection('home')" title="Back to Settings">
        <i class="fa-solid fa-arrow-left"></i>
      </button>
      <div>
        <h2 class="settings-title">${title}</h2>
        <p class="settings-subtitle">${copy || ''}</p>
      </div>
    </div>
  `;
}

function renderSettingsHome(target){
  target.innerHTML = `
    <div class="settings-home-head">
      <div>
        <h2 class="settings-title">Settings</h2>
        <p class="settings-subtitle">Manage your account, privacy, features, backups, manual, and app details.</p>
      </div>
    </div>
    <div class="settings-hub-grid">
      ${SETTINGS_SECTIONS.map(section => `
        <button class="settings-hub-card" onclick="openSettingsSection('${section.key}')">
          <span class="settings-hub-icon"><i class="fa-solid ${section.icon}"></i></span>
          <span class="settings-hub-body">
            <strong>${section.title}</strong>
            <small>${section.copy}</small>
          </span>
          <i class="fa-solid fa-chevron-right settings-hub-arrow"></i>
        </button>
      `).join('')}
    </div>
    <section class="settings-home-panel settings-logout-panel">
      <div>
        <div class="settings-section-title">Account Session</div>
        <p class="settings-copy">Sign out from this browser. Your Wealth OS data remains saved.</p>
        ${window.AndroidApp && window.AndroidApp.canUpdate() ? '<button class="btn-secondary btn-sm" style="margin-bottom:10px;" onclick="window.AndroidApp.checkUpdate()">Check for update</button>' : ''}
      </div>
      <button class="btn-secondary settings-logout-btn" onclick="confirmLogout()">
        <i class="fa-solid fa-right-from-bracket"></i> Logout
      </button>
    </section>
  `;
  updateThemeControl(_theme);
}

function renderSettingsProfile(target){
  const p = _profileData || {};
  target.innerHTML = `
    ${settingsSectionHeader('Profile', 'Name, profile photo, phone number, and personal information.')}
    <div class="settings-card settings-profile-card">
      <div class="settings-profile-summary">
        <div class="profile-avatar-preview" id="settings-profile-avatar"></div>
        <div>
          <div class="settings-profile-name">${escapeHTML(p.full_name || _userName || 'User')}</div>
          <div class="settings-copy">${escapeHTML(p.email || '')}</div>
        </div>
      </div>
      <button class="btn-primary settings-open-btn" onclick="openProfileCenter()"><i class="fa-solid fa-pen"></i> Edit Profile</button>
    </div>
    <div class="settings-detail-grid">
      ${settingsInfoTile('Phone Number', p.phone_number || 'Not set')}
      ${settingsInfoTile('Date of Birth', p.date_of_birth || 'Not set')}
      ${settingsInfoTile('Occupation', p.occupation || 'Not set')}
      ${settingsInfoTile('Address', p.address || 'Not set')}
      ${settingsInfoTile('Bio / Notes', p.bio || 'Not set', true)}
    </div>
    <div class="settings-card">
      <div>
        <div class="settings-section-title">AI Token / AI টোকেন</div>
        <div class="settings-copy">Apnar alada AI token — AI diye entry, share buy/sell sob hobe, shudhu apnar account-e. Token ekbar-i dekhabe, copy kore rakhun.</div>
      </div>
      <div id="ai-token-list"></div>
      <div class="form-grid">
        <div class="form-group"><label>Label / নাম</label>
          <input class="form-input" id="ai-token-label" maxlength="60" placeholder="e.g. My AI"></div>
        <div class="form-group"><label>Scope / ক্ষমতা</label>
          <select class="form-input" id="ai-token-scope">
            <option value="entry,share,read">Sob (Entry + Share + Read)</option>
            <option value="entry,share">Entry + Share</option>
            <option value="entry">Shudhu Entry</option>
            <option value="share">Shudhu Share</option>
            <option value="read">Shudhu Read</option>
          </select></div>
        <div class="form-group"><label>Expiry / মেয়াদ</label>
          <select class="form-input" id="ai-token-expiry">
            <option value="30">30 din</option>
            <option value="90" selected>90 din</option>
            <option value="365">365 din</option>
            <option value="">Never</option>
          </select></div>
      </div>
      <button class="btn-primary btn-sm" id="create-ai-token-btn" onclick="createAiTokenUI()"><i class="fa-solid fa-key"></i> Create AI Token</button>
      <div id="ai-token-result" style="display:none;margin-top:12px;">
        <div class="form-group"><label>Token (ekbar-i dekhabe)</label>
          <input class="form-input" id="ai-token-raw" readonly></div>
        <button class="btn-secondary btn-sm" onclick="copyAiTokenUI()">Copy Token</button>
        <button class="btn-primary btn-sm" onclick="copyForAiUI()">Copy for AI</button>
      </div>
    </div>
  `;
  renderAvatar('settings-profile-avatar', p);
  loadAiTokensUI();
}

function settingsInfoTile(label, value, wide){
  return `
    <div class="settings-info-tile ${wide ? 'wide' : ''}">
      <span>${label}</span>
      <strong>${escapeHTML(value)}</strong>
    </div>
  `;
}

function renderSettingsSecurity(target){
  target.innerHTML = `
    ${settingsSectionHeader('Security & Privacy', 'Passwords, recovery help, sessions, and secure account deletion.')}
    <div class="settings-action-page-grid">
      <div class="settings-action-card">
        <i class="fa-solid fa-key"></i>
        <div><strong>Change Password</strong><p>Update your password from the profile security section.</p></div>
        <button class="btn-secondary btn-sm" onclick="openProfileCenter()">Open</button>
      </div>
      <div class="settings-action-card">
        <i class="fa-solid fa-envelope-circle-check"></i>
        <div><strong>Forgot Password Help</strong><p>Use the login screen recovery flow to receive a secure reset link.</p></div>
        <button class="btn-secondary btn-sm" onclick="showPasswordRecoveryHelp()">View Help</button>
      </div>
      <div class="settings-action-card">
        <i class="fa-solid fa-laptop"></i>
        <div><strong>Active Sessions</strong><p>Future-ready session review and device management.</p></div>
        <button class="btn-secondary btn-sm" disabled>Coming Soon</button>
      </div>
      <div class="settings-action-card settings-danger-card">
        <i class="fa-solid fa-triangle-exclamation"></i>
        <div><strong>Delete Account</strong><p>Permanent deletion remains protected by password confirmation, DELETE confirmation, and a final warning.</p></div>
        <button class="btn-danger btn-sm" onclick="openDeleteAccountFlow()">Delete Account</button>
      </div>
    </div>
  `;
}

function renderSettingsFeatures(target){
  target.innerHTML = `
    ${settingsSectionHeader('Feature Management', 'Turn modules on or off. Disabled features are hidden but their data is kept.')}
    <div class="settings-card">
      <div>
        <div class="settings-section-title">Available Modules / মডিউল</div>
        <div class="settings-copy">Assets, Share/Investments, Transactions, Accounts, Contracts, Analytics, Valuations, Goals, Budget, Daan Fund, Loans, API Entry, Reports, Recurring, Documents, and Notifications — jeta lagbe na, off kore din. Data muche na.</div>
      </div>
      <div class="settings-toggle-list" id="feature-toggle-list"></div>
    </div>
    <div class="settings-card">
      <div>
        <div class="settings-section-title">My Categories / আমার ক্যাটাগরি</div>
        <div class="settings-copy">Nijer moto category banan — transaction, asset, budget, daan section.</div>
      </div>
      <div id="custom-category-list"></div>
      <div class="form-grid">
        <div class="form-group"><label>Type / ধরন</label>
          <select class="form-input" id="custom-category-kind">
            <option value="transaction">Transaction</option>
            <option value="asset">Asset</option>
            <option value="budget">Budget</option>
            <option value="daan_section">Daan Section</option>
          </select></div>
        <div class="form-group"><label>Category name / ক্যাটাগরির নাম</label>
          <input class="form-input" id="custom-category-name" maxlength="80" placeholder="e.g. Bazar"></div>
      </div>
      <button class="btn-primary btn-sm" onclick="addCustomCategoryUI()"><i class="fa-solid fa-plus"></i> Add Category</button>
      <div class="settings-copy" style="margin-top:12px;">Accounts nijer moto: Accounts page theke nijer account/wallet banano jay.</div>
      <button onclick="dismissSetup(this)" style="background:none;border:none;color:#888">×</button><button class="btn-secondary btn-sm" onclick="showPage('wallets')">Open Accounts</button>
    </div>
  `;
  renderFeatureToggles();
  loadCustomCategoriesUI();
}

async function loadCustomCategoriesUI(){
  const el = document.getElementById('custom-category-list');
  if (!el || !window.wealthCustom) return;
  try {
    const rows = await window.wealthCustom.listCategories();
    el.innerHTML = rows.length ? rows.map(row => `
      <div class="settings-toggle-row">
        <span class="settings-toggle-copy"><span>${escapeHTML(row.name)}</span>
        <span class="budget-card-meta">${escapeHTML(row.kind)}</span></span>
        <button class="btn-secondary btn-sm" onclick="hideCustomCategoryUI('${row.id}')">Hide</button>
      </div>`).join('')
      : '<div class="settings-copy">No custom category yet.</div>';
  } catch(error) {
    el.innerHTML = '<div class="settings-copy">Custom categories unavailable (migration pending).</div>';
  }
}

async function addCustomCategoryUI(){
  const kind = document.getElementById('custom-category-kind').value;
  const name = document.getElementById('custom-category-name').value.trim();
  if (!name) return toast('Category name din', 'info');
  try {
    await window.wealthCustom.addCategory(kind, name);
    document.getElementById('custom-category-name').value = '';
    toast('Category added', 'success');
    loadCustomCategoriesUI();
  } catch(error) { toast(error.message || 'Category add failed', 'error'); }
}

async function hideCustomCategoryUI(id){
  try {
    await window.wealthCustom.hideCategory(id);
    loadCustomCategoriesUI();
  } catch(error) { toast(error.message || 'Hide failed', 'error'); }
}

async function loadAiTokensUI(){
  const el = document.getElementById('ai-token-list');
  if (!el || !window.wealthAiToken) return;
  try {
    const rows = await window.wealthAiToken.listTokens();
    el.innerHTML = rows.length ? rows.map(row => `
      <div class="settings-toggle-row">
        <span class="settings-toggle-copy"><span>${escapeHTML(row.label || 'AI Token')}</span>
        <span class="budget-card-meta">${escapeHTML(row.token_prefix || '')}… · ${escapeHTML((row.scopes || []).join(', '))} · ${row.is_active ? 'Active' : 'Revoked'}${row.expires_at ? ' · Expires ' + escapeHTML(String(row.expires_at).slice(0, 10)) : ''}${row.last_used_at ? ' · Last used ' + escapeHTML(String(row.last_used_at).slice(0, 10)) : ' · Never used'}</span></span>
        ${row.is_active ? `<button class="btn-secondary btn-sm" onclick="revokeAiTokenUI('${escapeHTML(row.id)}')">Revoke</button>` : ''}
      </div>`).join('')
      : '<div class="settings-copy">No AI token yet. / এখনো AI টোকেন নেই।</div>';
  } catch(error) {
    el.innerHTML = '<div class="settings-copy">AI token unavailable (migration pending).</div>';
  }
}

function aiInstructionText(token) {
  const base = window.WEALTH_OS_CONFIG.supabaseUrl + '/functions/v1/ai-entry?token=' + encodeURIComponent(token);
  return `You are my bookkeeping assistant for Wealth OS. You work only through the links below; no login is needed. Reply in my language.

STEP 1 - READ FIRST
Accounts: ${base}&action=accounts
Open shares: ${base}&action=positions
This month's report: ${base}&action=report   (other month: &month=YYYY-MM)
Recent entries with ids: ${base}&action=transactions   (older: &from=YYYY-MM-DD)
If you cannot open links, give me the accounts link and ask me to paste the reply or tell you my exact account names.

STEP 2 - DECIDE, DO NOT CONFIRM
- A clear entry is saved right away. Never ask for "yes".
- No account mentioned: use the account named Cash. If there is none, use the one used most in recent entries. Use only names returned by the links.
- No date mentioned: today. Convert "yesterday" and other days to YYYY-MM-DD.
- Ask ONE short question only if the amount or type is unclear, or a required detail (such as loan person, share symbol or transfer destination) is missing. Never invent them.

STEP 3 - WRITE WITH ONE LINK PER ACTION
Build: ${base}&type=TYPE&date=YYYY-MM-DD&ref=UNIQUE plus the parameters below. URL-encode values (space = %20).
Example: ${base}&type=expense&date=YYYY-MM-DD&amount=250&wallet=Cash&note=Lunch&ref=k7q2

- expense, income, deposit, withdrawal, profit, interest, maintenance_fee, adjustment: amount, wallet, note
- transfer: amount, wallet, to_wallet
- daan: amount, daan_type (deposit|donation|fee|adjustment), section, wallet
- loan: amount, loan_type (lent|repayment|borrowed|repaid), person
- share_buy, share_sell: symbol, quantity, unitPrice, account, fees, taxes
- share_dividend: symbol, amount, account
- share_price: symbol, marketPrice
- sip_new: symbol, amount, frequency (weekly|monthly|quarterly); date is the start date
- sip_pay: symbol, price; only after I confirm the money was debited
- new_account: name, account_type (cash|savings_account|broker_account|mobile_financial_service|credit_card), opening_balance
- new_category: name, kind (transaction|asset|budget|daan_section)
- edit: id (from recent entries), record (transaction|daan|loan), and only what changes: amount, date_new, note, wallet, section

You CANNOT delete anything. If I ask, tell me to delete it inside the app.

STEP 4 - SAVE
Always try to open the link yourself first, once. It is saved only if the reply has "ok":true. Only if you truly cannot open it, give me the link as a clickable link and say it is not saved until I tap it.
After saving, report each entry in one short line in my language, naming the account, amount and what it was. No other text. Examples in Bengali:
"Cash account থেকে ৳250 খরচ entry হয়েছে (Lunch)।"
"QA Bank account-এ ৳10,000 income entry হয়েছে (Salary)।"
"Cash থেকে QA Bank-এ ৳2,000 transfer হয়েছে।"
For several entries, give one line for each. Add the date only if it is not today. If the reply has "duplicate":true, say it was already saved. If you only gave me a link, say it will be saved after I tap it.
Use a new ref for every new action; reuse it only to retry the same one. To fix a mistake, use edit.

These links contain my secret token. Never share them elsewhere.`;
}
async function copyForAiUI() {
  const token = document.getElementById('ai-token-raw').value;
  if (!token) return toast('Create a token first.', 'info');
  try {
    await navigator.clipboard.writeText(aiInstructionText(token));
    toast('Instructions copied. Paste them into your AI.', 'success');
  } catch (error) { toast('Could not copy. Please try again.', 'error'); }
}

async function createAiTokenUI(){
  if (!window.wealthAiToken) return toast('AI token service unavailable', 'error');
  const label = document.getElementById('ai-token-label').value.trim();
  const scopes = document.getElementById('ai-token-scope').value.split(',');
  const expiryRaw = document.getElementById('ai-token-expiry').value;
  const btn = document.getElementById('create-ai-token-btn');
  btn.disabled = true;
  try {
    const raw = await window.wealthAiToken.createToken(
      label, scopes, expiryRaw === '' ? null : Number(expiryRaw));
    document.getElementById('ai-token-raw').value = raw || '';
    document.getElementById('ai-token-result').style.display = 'block';
    toast('AI token created — copy it now, it will not be shown again', 'success');
    loadAiTokensUI();
  } catch(error) { toast(error.message || 'AI token create failed', 'error'); }
  finally { btn.disabled = false; }
}

async function copyAiTokenUI(){
  const input = document.getElementById('ai-token-raw');
  if (!input || !input.value) return;
  try { await navigator.clipboard.writeText(input.value); toast('Token copied', 'success'); }
  catch(error) { input.select(); toast('Copy manually', 'info'); }
}

async function revokeAiTokenUI(id){
  if (!confirm('Revoke this AI token? AI using it will stop working.')) return;
  try {
    await window.wealthAiToken.revokeToken(id);
    toast('AI token revoked', 'success');
    loadAiTokensUI();
  } catch(error) { toast(error.message || 'Revoke failed', 'error'); }
}

function renderSettingsNotifications(target){
  const native = window.wealthNativeNotifications;
  const supported = native && native.supported();
  const permission = supported ? native.permission() : 'unsupported';
  const prefs = native ? native.preferences() : {enabled:false,sound:true,vibration:true};
  const history = native ? native.history(_userId) : [];
  const last = history[0];
  const status = permission === 'granted' ? (prefs.enabled ? 'Enabled' : 'Disabled in Wealth OS') : permission === 'denied' ? 'Blocked by browser' : permission === 'default' ? 'Permission required' : 'Unsupported';
  const historyRows=history.map(row=>`<tr><td><strong>${escapeHTML(row.title)}</strong></td><td>${escapeHTML(new Date(row.date).toLocaleString())}</td><td class="status-${escapeHTML(row.status)}">${row.delivered?'Yes':'No'}</td><td>${row.read?'Yes':'No'}</td><td>${row.clicked?'Yes':'No'}</td></tr>`).join('');
  target.innerHTML = `
    ${settingsSectionHeader('Notifications', 'In-app alerts and native browser/PWA delivery controls.')}
    <div class="settings-card">
      <div>
        <div class="settings-section-title">Browser & PWA Notifications</div>
        <div class="settings-copy">Wealth OS uses each existing in-app alert once and also delivers it through your operating system. Sound and vibration follow device settings and browser support.</div>
      </div>
      <div class="notification-settings-grid">
        <div class="notification-status-card"><span>Permission Status</span><strong>${status}</strong></div>
        <div class="notification-status-card"><span>Browser Support</span><strong>${supported?'Supported':'Not supported'}</strong></div>
        <div class="notification-status-card"><span>Service Worker Status</span><strong id="notification-sw-status">Checking…</strong></div>
        <div class="notification-status-card"><span>Last Notification</span><strong>${last?escapeHTML(new Date(last.lastAttempt||last.date).toLocaleString()):'None delivered yet'}</strong></div>
      </div>
      ${permission==='denied'?'<div class="contract-form-note">Notifications are blocked by your browser.</div>':''}
      <div class="notification-settings-actions">
        ${permission==='default'?'<button class="btn-primary btn-sm" type="button" onclick="enableNativeNotifications()">Enable</button>':''}
        ${permission==='granted'?`<button class="btn-secondary btn-sm" type="button" onclick="setNativeNotificationEnabled(${prefs.enabled?'false':'true'})">${prefs.enabled?'Disable':'Enable'}</button>`:''}
        ${permission==='denied'?'<button class="btn-secondary btn-sm" type="button" onclick="openBrowserNotificationSettings()">Open Browser Settings</button><button class="btn-secondary btn-sm" type="button" onclick="showNotificationHelp()">Learn More</button>':''}
        <button class="btn-primary btn-sm" type="button" onclick="sendNativeTestNotification()" ${permission!=='granted'||!prefs.enabled?'disabled':''}>Send Test Notification</button>
      </div>
      <div class="settings-theme-options" role="group" aria-label="Notification preferences" style="margin-top:16px;">
        <button class="settings-theme-option ${prefs.sound?'active':''}" onclick="toggleNativeNotificationPreference('sound',${prefs.sound?'false':'true'})"><i class="fa-solid fa-volume-high"></i><span>Sound ${prefs.sound?'On':'Off'}</span></button>
        <button class="settings-theme-option ${prefs.vibration?'active':''}" onclick="toggleNativeNotificationPreference('vibration',${prefs.vibration?'false':'true'})"><i class="fa-solid fa-mobile-screen"></i><span>Vibration ${prefs.vibration?'On':'Off'}</span></button>
      </div>
    </div>
    <div class="settings-card"><div><div class="settings-section-title">Delivery History</div><div class="settings-copy">The latest 30 native delivery attempts on this device. Failed items retry during the next canonical notification session.</div></div><div class="table-wrap"><table class="data-table notification-history-table"><thead><tr><th>Title</th><th>Date</th><th>Delivered</th><th>Read</th><th>Clicked</th></tr></thead><tbody>${historyRows||'<tr><td colspan="5">No native delivery history yet.</td></tr>'}</tbody></table></div></div>
  `;
  if(native)native.serviceWorkerStatus().then(value=>{const el=document.getElementById('notification-sw-status');if(el)el.textContent=value==='active'?'Active':value==='registered'?'Registered':'Unavailable';});
}
function updateNumberDisplayControl(){
  const mode=numberDisplayMode();
  document.querySelectorAll('[data-number-display]').forEach(button=>button.classList.toggle('active',button.dataset.numberDisplay===mode));
}

function renderSettingsAppearance(target){
  const numberMode=numberDisplayMode();
  target.innerHTML = `
    ${settingsSectionHeader('Appearance', 'Choose how Wealth OS looks and displays financial amounts on this device.')}
    <div class="settings-card">
      <div>
        <div class="settings-section-title">Theme</div>
        <div class="settings-copy">Use light mode, dark mode, or follow your system preference.</div>
      </div>
      <div class="settings-theme-options" role="group" aria-label="Appearance">
        <button class="settings-theme-option" data-theme="light" onclick="setThemeMode('light')">
          <i class="fa-solid fa-sun"></i>
          <span>Light</span>
        </button>
        <button class="settings-theme-option" data-theme="dark" onclick="setThemeMode('dark')">
          <i class="fa-solid fa-moon"></i>
          <span>Dark</span>
        </button>
        <button class="settings-theme-option" data-theme="system" onclick="setThemeMode('system')">
          <i class="fa-solid fa-laptop"></i>
          <span>System</span>
        </button>
      </div>
    </div>
    <div class="settings-card">
      <div>
        <div class="settings-section-title">Number Display</div>
        <div class="settings-copy">Amounts below BDT 100,000 are always shown in full. Choose how larger amounts appear.</div>
      </div>
      <div class="settings-theme-options" role="group" aria-label="Number display">
        <button class="settings-theme-option ${numberMode==='full'?'active':''}" data-number-display="full" onclick="setNumberDisplayMode('full')"><i class="fa-solid fa-list-ol"></i><span>Full Numbers</span></button>
        <button class="settings-theme-option ${numberMode==='compact'?'active':''}" data-number-display="compact" onclick="setNumberDisplayMode('compact')"><i class="fa-solid fa-compress"></i><span>Compact</span></button>
        <button class="settings-theme-option ${numberMode==='auto'?'active':''}" data-number-display="auto" onclick="setNumberDisplayMode('auto')"><i class="fa-solid fa-wand-magic-sparkles"></i><span>Auto</span></button>
      </div>
    </div>
  `;
  updateThemeControl(_theme);
  updateNumberDisplayControl();
}

function renderSettingsBackup(target){
  const prefs = loadBackupPreferences();
  target.innerHTML = `
    ${settingsSectionHeader('Backup & Restore', 'Create backups, review history, configure auto backup, and prepare restore.')}
    <div class="settings-backup-grid">
      <div class="backup-panel">
        <div class="settings-section-title">Create Backup</div>
        <p class="settings-copy">Generate a complete JSON backup covering your Wealth OS records.</p>
        <div class="backup-scope-grid">${BACKUP_SCOPE.map(item => `<span><i class="fa-solid fa-check"></i>${item}</span>`).join('')}</div>
        <button class="btn-primary" onclick="createFullBackup()"><i class="fa-solid fa-download"></i> Full Backup JSON</button>
      </div>
      <div class="backup-panel">
        <div class="settings-section-title">Auto Backup Settings</div>
        <div class="form-group">
          <label>Frequency</label>
          <select class="form-input" id="settings-backup-frequency" onchange="saveSettingsBackupPreferences()">
            <option value="off">Off</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </div>
        <div class="form-group">
          <label>Retention</label>
          <select class="form-input" id="settings-backup-retention" onchange="saveSettingsBackupPreferences()">
            <option value="3">Keep 3 backups</option>
            <option value="5">Keep 5 backups</option>
            <option value="10">Keep 10 backups</option>
            <option value="20">Keep 20 backups</option>
          </select>
        </div>
      </div>
      <div class="backup-panel settings-export-panel">
        <div class="settings-section-title">CSV Exports & Report Snapshots</div>
        <p class="settings-copy">Download CSV exports and report snapshots from your existing Wealth OS data.</p>
        ${['Exports', 'Reports'].map(group => `
          <section class="export-section compact">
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
                </div>
              `).join('')}
            </div>
          </section>
        `).join('')}
      </div>
      <div class="backup-panel">
        <div class="settings-section-title">Backup History</div>
        <div id="settings-backup-history-list"></div>
      </div>
      <div class="backup-panel">
        <div class="settings-section-title">Restore Backup</div>
        <div class="restore-soon">
          <i class="fa-solid fa-clock"></i>
          <div><strong>Coming Soon</strong><span>Restore architecture is prepared for future backup imports.</span></div>
        </div>
      </div>
    </div>
  `;
  document.getElementById('settings-backup-frequency').value = prefs.frequency;
  document.getElementById('settings-backup-retention').value = String(prefs.retention);
  renderSettingsBackupHistory();
}

function saveSettingsBackupPreferences(){
  const frequencyEl = document.getElementById('settings-backup-frequency');
  const retentionEl = document.getElementById('settings-backup-retention');
  _backupPrefs = {
    frequency: frequencyEl ? frequencyEl.value : loadBackupPreferences().frequency,
    retention: retentionEl ? Number(retentionEl.value || 5) : loadBackupPreferences().retention
  };
  localStorage.setItem(backupPrefsKey(), JSON.stringify(_backupPrefs));
  pruneBackupHistory();
  renderSettingsBackupHistory();
  toast('Backup preferences saved', 'success');
}

function renderSettingsBackupHistory(){
  const historyEl = document.getElementById('settings-backup-history-list');
  if(!historyEl) return;
  const history = loadBackupHistory();
  historyEl.innerHTML = history.length ? history.map(item => `
    <div class="backup-history-row">
      <div><strong>${new Date(item.date).toLocaleString()}</strong><span>${item.type}</span></div>
      <span>${formatBytes(item.size)}</span>
      <em>${item.status}</em>
    </div>
  `).join('') : emptyStateHTML('fa-clock-rotate-left', 'No backups yet', 'Create your first full backup to start history tracking.');
}

function renderSettingsManual(target){
  target.innerHTML = `
    ${settingsSectionHeader('User Manual', 'Bangla and English documentation with quick search.')}
    <div class="help-toolbar settings-manual-toolbar">
      <div class="panel-filters">
        <button class="filter-btn" id="settings-manual-lang-en" onclick="setManualLanguage('en')">English</button>
        <button class="filter-btn" id="settings-manual-lang-bn" onclick="setManualLanguage('bn')">Bangla</button>
      </div>
      <div class="help-search-wrap">
        <i class="fa-solid fa-magnifying-glass"></i>
        <input class="form-input" id="settings-manual-search" placeholder="Search manual..." oninput="setManualSearch(this.value)">
      </div>
    </div>
    <div id="settings-manual-content" class="manual-content"></div>
  `;
  const search = document.getElementById('settings-manual-search');
  if(search) search.value = _manualSearch;
  renderSettingsManualContent();
}

function renderSettingsManualContent(){
  const manualEl = document.getElementById('settings-manual-content');
  if(!manualEl) return;
  document.getElementById('settings-manual-lang-en')?.classList.toggle('active', _manualLanguage === 'en');
  document.getElementById('settings-manual-lang-bn')?.classList.toggle('active', _manualLanguage === 'bn');
  const sections = (HELP_MANUAL[_manualLanguage] || HELP_MANUAL.en).filter(section => manualMatches(section, _manualSearch.trim()));
  manualEl.innerHTML = sections.length ? sections.map(section => `
    <details class="manual-section" open>
      <summary>${section.title}</summary>
      <p>${section.body}</p>
      <div class="manual-tags">${(section.tags || []).map(tag => `<span>${tag}</span>`).join('')}</div>
    </details>
  `).join('') : emptyStateHTML('fa-magnifying-glass', 'No manual results', 'Try another keyword.');
}

function renderSettingsAbout(target){
  const about = ABOUT_CENTER.en;
  target.innerHTML = `
    ${settingsSectionHeader('About', 'Version, release details, developer contact, privacy, and terms.')}
    <div class="settings-about-grid">
      <div class="about-kv"><span>App Name</span><strong>${about.appName}</strong></div>
      <div class="about-kv"><span>Version</span><strong>${about.version}</strong></div>
      <div class="about-kv"><span>Release Date</span><strong>${about.releaseDate}</strong></div>
      <div class="about-kv"><span>Last Updated</span><strong>${about.lastUpdated}</strong></div>
      <div class="about-kv"><span>Release Status</span><strong>${about.releaseStatus} · ${about.releaseName}</strong></div>
      <div class="about-kv"><span>Build Version</span><strong>${about.buildVersion}</strong></div>
      <div class="about-kv"><span>Source Commit</span><strong>${about.sourceCommit}</strong></div>
      <div class="about-kv"><span>Developer</span><strong>${about.developer}</strong></div>
      <div class="about-kv"><span>Email</span><strong><a href="mailto:${about.email}">${about.email}</a></strong></div>
      <div class="about-kv"><span>Phone</span><strong>${about.phone}</strong></div>
      <div class="about-kv"><span>Portfolio</span><strong><a href="${about.portfolio}" target="_blank" rel="noopener">${about.portfolio}</a></strong></div>
      <div class="about-kv"><span>GitHub</span><strong><a href="${about.github}" target="_blank" rel="noopener">${about.github}</a></strong></div>
      <div class="about-kv"><span>Repository</span><strong><a href="${about.repository}" target="_blank" rel="noopener">Wealth OS</a></strong></div>
      <div class="about-block"><strong>Architecture</strong><p>${about.architecture}</p></div>
      <div class="about-block"><strong>Technology Stack</strong><p>${about.technologyStack}</p></div>
      <div class="about-block"><strong>License</strong><p>${about.license}</p></div>
      <div class="about-block"><strong>Acknowledgements</strong><p>${about.acknowledgements}</p></div>
      <div class="about-block"><strong>Changelog</strong><ul>${about.changelog.map(item => `<li>${item}</li>`).join('')}</ul></div>
      <div class="about-block"><strong>Privacy Policy</strong><p>${about.privacy}</p></div>
      <div class="about-block"><strong>Terms of Use</strong><p>${about.terms}</p></div>
      <div class="about-block"><strong>Future Updates</strong><p>${about.updates}</p></div>
    </div>
  `;
}

function releaseList(title,items){return `<div class="about-block"><strong>${title}</strong><ul>${items.map(item=>`<li>${item}</li>`).join('')}</ul></div>`;}

function renderSettingsReleaseNotes(target){
  target.innerHTML=`${settingsSectionHeader('Release Notes','Current release, improvements, known issues, and release history.')}
    <div class="settings-about-grid"><div class="about-kv"><span>Current Version</span><strong>${APP_METADATA.version}</strong></div><div class="about-kv"><span>Release Date</span><strong>${APP_METADATA.releaseDate}</strong></div><div class="about-kv"><span>Build</span><strong>${APP_METADATA.buildVersion} · ${APP_METADATA.sourceCommit}</strong></div>
    ${releaseList("What's New",RELEASE_NOTES.whatsNew)}${releaseList('Fixed',RELEASE_NOTES.fixed)}${releaseList('Improved',RELEASE_NOTES.improved)}${releaseList('Known Issues',RELEASE_NOTES.knownIssues)}${releaseList('Upcoming Features',RELEASE_NOTES.upcoming)}${releaseList('Older Releases',RELEASE_NOTES.older)}</div>`;
}

function createFullBackup(){
  downloadExport('full_json_backup');
}

function showPasswordRecoveryHelp(){
  toast('If you cannot sign in, use Forgot Password on the login screen to receive a secure reset link.', 'info');
}

function manualMatches(section, term){
  if(!term) return true;
  const haystack = [section.title, section.body].concat(section.tags || []).join(' ').toLowerCase();
  return haystack.includes(term.toLowerCase());
}

function renderHelpAboutCenter(){
  const manualEl = document.getElementById('manual-content');
  const aboutEl = document.getElementById('about-content');
  if(!manualEl || !aboutEl) return;

  document.getElementById('manual-lang-en').classList.toggle('active', _manualLanguage === 'en');
  document.getElementById('manual-lang-bn').classList.toggle('active', _manualLanguage === 'bn');

  const sections = (HELP_MANUAL[_manualLanguage] || HELP_MANUAL.en).filter(section => manualMatches(section, _manualSearch.trim()));
  manualEl.innerHTML = sections.length ? sections.map(section => `
    <details class="manual-section" open>
      <summary>${section.title}</summary>
      <p>${section.body}</p>
      <div class="manual-tags">${(section.tags || []).map(tag => `<span>${tag}</span>`).join('')}</div>
    </details>
  `).join('') : emptyStateHTML('fa-magnifying-glass', _manualLanguage === 'bn' ? 'কোন ফলাফল পাওয়া যায়নি' : 'No manual results', _manualLanguage === 'bn' ? 'অন্য শব্দ দিয়ে খুঁজে দেখুন।' : 'Try another keyword.');

  const about = ABOUT_CENTER[_manualLanguage] || ABOUT_CENTER.en;
  aboutEl.innerHTML = `
    <div class="about-kv"><span>App Name</span><strong>${about.appName}</strong></div>
    <div class="about-kv"><span>Version</span><strong>${about.version}</strong></div>
    <div class="about-kv"><span>Release Date</span><strong>${about.releaseDate}</strong></div>
    <div class="about-kv"><span>Last Updated</span><strong>${about.lastUpdated}</strong></div>
    <div class="about-kv"><span>Release</span><strong>${about.releaseStatus} · ${about.releaseName}</strong></div>
    <div class="about-kv"><span>Build</span><strong>${about.buildVersion} · ${about.sourceCommit}</strong></div>
    <div class="about-block"><strong>Architecture</strong><p>${about.architecture}</p></div>
    <div class="about-block"><strong>Technology Stack</strong><p>${about.technologyStack}</p></div>
    <div class="about-block"><strong>Developer Information</strong><p>${about.developer} · <a href="${about.portfolio}" target="_blank" rel="noopener">Portfolio</a> · <a href="${about.github}" target="_blank" rel="noopener">GitHub</a> · <a href="${about.repository}" target="_blank" rel="noopener">Repository</a></p></div>
    <div class="about-block"><strong>License</strong><p>${about.license}</p></div>
    <div class="about-block"><strong>Acknowledgements</strong><p>${about.acknowledgements}</p></div>
    <div class="about-block"><strong>Changelog</strong><ul>${about.changelog.map(item => `<li>${item}</li>`).join('')}</ul></div>
    <div class="about-block"><strong>Privacy Policy</strong><p>${about.privacy}</p></div>
    <div class="about-block"><strong>Terms of Use</strong><p>${about.terms}</p></div>
    <div class="about-block"><strong>Future Updates</strong><p>${about.updates}</p></div>
  `;
}

function setManualLanguage(lang){
  _manualLanguage = lang === 'bn' ? 'bn' : 'en';
  renderHelpAboutCenter();
  renderSettingsManualContent();
}

function setManualSearch(value){
  _manualSearch = value || '';
  renderHelpAboutCenter();
  renderSettingsManualContent();
}

function openHelpAboutCenter(){
  _manualSearch = '';
  const search = document.getElementById('manual-search');
  if(search) search.value = '';
  renderHelpAboutCenter();
  openModal('modal-help-about');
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

document.querySelectorAll('.modal-overlay').forEach(m=>{
  m.addEventListener('click',e=>{if(e.target===m)m.classList.remove('open');});
});

/* ════ DATE ════ */
function updateTopbarDate(){
  const now=new Date();
  const opts={weekday:'short',month:'short',day:'numeric'};
  document.getElementById('topbar-date').textContent=now.toLocaleDateString('en-US',opts);
}

/* ════ CELEBRATIONS & ACHIEVEMENTS ════ */
function achievementStorageKey(){
  const profileId = (_profileData && _profileData.id) || _userId || sessionStorage.getItem('wos_user') || 'anonymous';
  return 'wealthos_achievements_' + profileId;
}

function loadAchievementHistory(){
  try {
    const items = JSON.parse(localStorage.getItem(achievementStorageKey()) || '[]');
    return Array.isArray(items) ? items : [];
  } catch(error) {
    return [];
  }
}

function saveAchievementHistory(items){
  localStorage.setItem(achievementStorageKey(), JSON.stringify(items || []));
}

function findAchievement(key){
  return loadAchievementHistory().find(item => item.key === key);
}

function recordAchievement(item){
  if (!item || !item.key || findAchievement(item.key)) return null;
  const unlockedAt = new Date().toISOString();
  const entry = Object.assign({
    type: 'milestone',
    title: item.title || 'Achievement Unlocked',
    historyTitle: item.historyTitle || item.title || 'Achievement',
    notificationTitle: item.notificationTitle || item.title || 'Achievement Unlocked',
    notificationMessage: item.notificationMessage || item.message || '',
    message: item.message || '',
    unlockedAt: unlockedAt
  }, item, { unlockedAt: unlockedAt });
  const history = loadAchievementHistory();
  history.push(entry);
  saveAchievementHistory(history);
  renderProfileAchievementHistory();
  return entry;
}

function parseProfileBirthday(value){
  const raw = String(value || '').trim();
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return { month: Number(match[2]), day: Number(match[3]) };
  const date = raw ? new Date(raw) : null;
  if (!date || Number.isNaN(date.getTime())) return null;
  return { month: date.getMonth() + 1, day: date.getDate() };
}

function isBirthdayToday(){
  const birthday = parseProfileBirthday(_profileData && _profileData.date_of_birth);
  if (!birthday) return false;
  const today = new Date();
  return birthday.month === today.getMonth() + 1 && birthday.day === today.getDate();
}

function renderBirthdayBanner(show){
  const hero = document.getElementById('dash-hero');
  if (!hero || !hero.parentNode) return;
  let banner = document.getElementById('birthday-dashboard-banner');
  if (!show) {
    if (banner) banner.remove();
    return;
  }
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'birthday-dashboard-banner';
    banner.className = 'birthday-dashboard-banner';
    hero.parentNode.insertBefore(banner, hero);
  }
  const name = _userName || (_profileData && _profileData.full_name) || 'User';
  banner.innerHTML = `
    <div class="birthday-banner-icon">🎉</div>
    <div>
      <div class="birthday-banner-title">Happy Birthday, ${escapeHTML(name)}!</div>
      <div class="birthday-banner-copy">Wishing you a prosperous and successful year ahead.</div>
    </div>`;
}

function ensureAchievementModal(){
  let modal = document.getElementById('modal-achievement-celebration');
  if (modal) return modal;
  modal = document.createElement('div');
  modal.className = 'modal-overlay';
  modal.id = 'modal-achievement-celebration';
  modal.innerHTML = `
    <div class="modal achievement-modal">
      <div class="modal-header">
        <h3 id="achievement-modal-title">Achievement</h3>
        <button class="modal-close" onclick="closeAchievementModal()">&times;</button>
      </div>
      <div class="modal-body">
        <div class="achievement-modal-message" id="achievement-modal-message"></div>
      </div>
      <div class="modal-footer">
        <button class="btn-primary" onclick="closeAchievementModal()" id="achievement-modal-button">Thank You</button>
      </div>
    </div>`;
  document.body.appendChild(modal);
  return modal;
}

function enqueueAchievementModal(item){
  if (!item) return;
  _achievementModalQueue.push(item);
  if (!_achievementModalOpen) showNextAchievementModal();
}

function showNextAchievementModal(){
  const item = _achievementModalQueue.shift();
  if (!item) {
    _achievementModalOpen = false;
    return;
  }
  _achievementModalOpen = true;
  const modal = ensureAchievementModal();
  document.getElementById('achievement-modal-title').textContent = item.title || 'Achievement Unlocked';
  document.getElementById('achievement-modal-message').innerHTML = escapeHTML(item.message || '').replace(/\n/g, '<br>');
  document.getElementById('achievement-modal-button').textContent = item.type === 'birthday' ? 'Thank You' : 'Nice';
  modal.classList.add('open');
}

function closeAchievementModal(){
  const modal = document.getElementById('modal-achievement-celebration');
  if (modal) modal.classList.remove('open');
  _achievementModalOpen = false;
  showNextAchievementModal();
}

function evaluateBirthdayCelebration(){
  const birthdayToday = isBirthdayToday();
  renderBirthdayBanner(birthdayToday);
  if (!birthdayToday) return;
  const year = new Date().getFullYear();
  const name = _userName || (_profileData && _profileData.full_name) || 'User';
  const entry = recordAchievement({
    key: 'birthday_' + year,
    type: 'birthday',
    title: '🎂 Happy Birthday, ' + name + '!',
    historyTitle: '🎂 Birthday Celebration',
    notificationTitle: '🎂 Happy Birthday!',
    notificationMessage: 'Wealth OS wishes you a prosperous year ahead.',
    message: 'Wealth OS wishes you a wonderful year ahead.\n\nMay your health, happiness, and wealth continue to grow.\n\nEnjoy your special day!'
  });
  enqueueAchievementModal(entry);
}

function evaluateWealthMilestones(data){
  const netWorth = Number(data && data.kpi ? data.kpi.netWorth : 0);
  if (!Number.isFinite(netWorth)) return;
  WEALTH_MILESTONES.forEach(milestone => {
    if (netWorth < milestone.value) return;
    const entry = recordAchievement({
      key: 'wealth_milestone_' + milestone.value,
      type: 'milestone',
      threshold: milestone.value,
      label: milestone.label,
      title: milestone.title,
      historyTitle: milestone.historyTitle,
      notificationTitle: milestone.historyTitle + ' Achieved',
      notificationMessage: 'Your net worth has crossed ' + milestone.label + '.',
      message: milestone.message
    });
    enqueueAchievementModal(entry);
  });
}

function evaluateEngagementFeatures(data){
  evaluateBirthdayCelebration();
  evaluateWealthMilestones(data || _dashData);
}

function renderProfileAchievementHistory(){
  const target = document.getElementById('profile-achievement-history');
  if (!target) return;
  const history = loadAchievementHistory()
    .slice()
    .sort((a, b) => new Date(b.unlockedAt || 0) - new Date(a.unlockedAt || 0));
  if (!history.length) {
    target.innerHTML = '<div class="settings-copy">No achievements unlocked yet.</div>';
    return;
  }
  target.innerHTML = history.map(item => {
    const date = item.unlockedAt ? new Date(item.unlockedAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Unknown date';
    return `
      <div class="achievement-history-item">
        <div class="achievement-history-title">${escapeHTML(item.historyTitle || item.title || 'Achievement')}</div>
        <div class="achievement-history-date">${escapeHTML(date)}</div>
      </div>`;
  }).join('');
}

/* ════ LOGOUT ════ */
/* ════ DASHBOARD ════ */
let _dashData = null;
let _chartAlloc = null, _chartTrend = null, _chartIncExp = null;
let _financialProductsAnalytics = null;
const _fpCharts = {};

function productTimelineHTML(items) {
  const icons={upcoming_deposit:'fa-calendar-plus',due_deposit:'fa-clock',missed_deposit:'fa-triangle-exclamation',maturity:'fa-flag-checkered',renewal:'fa-rotate'};
  const labels={upcoming_deposit:'DPS Deposit',due_deposit:'Deposit Due Today',missed_deposit:'Missed Deposit',maturity:'Product Maturity',renewal:'Renewal'};
  return items.length ? items.map(item=>`<div class="product-timeline-row ${escapeHTML(item.eventType)}"><i class="fa-solid ${icons[item.eventType]||'fa-circle'}"></i><div><strong>${escapeHTML(labels[item.eventType]||contractStatusLabel(item.eventType))}</strong><span>${escapeHTML(item.name)} · ${escapeHTML(item.eventDate||'')}</span></div><b>${fmtCurrency(item.amount)}</b></div>`).join('') : '<div class="contract-form-note">No upcoming product events.</div>';
}

function renderFinancialProductsDashboard(m) {
  const executiveEvents=[];
  if(m.upcomingDeposit)executiveEvents.push({eventType:'upcoming_deposit',name:m.upcomingDeposit.name,eventDate:m.upcomingDeposit.date,amount:m.upcomingDeposit.amount});
  if(m.todaysDueDeposits.count)executiveEvents.push({eventType:'due_deposit',name:`${m.todaysDueDeposits.count} DPS deposit${m.todaysDueDeposits.count===1?'':'s'}`,eventDate:m.asOfDate,amount:m.todaysDueDeposits.amount});
  if(m.missedDeposits)executiveEvents.push({eventType:'missed_deposit',name:`${m.missedDeposits} missed DPS deposit${m.missedDeposits===1?'':'s'}`,eventDate:'Needs attention',amount:0});
  if(m.upcomingMaturity){const product=String(m.upcomingMaturity.productType||'').toLowerCase();const prefix=product==='dps'?'DPS':product==='fixed_deposit'||product==='fdr'?'FDR':'Product';executiveEvents.push({eventType:'maturity',name:`${prefix} · ${m.upcomingMaturity.name}`,eventDate:m.upcomingMaturity.date,amount:m.upcomingMaturity.amount});}
  const executiveList=document.getElementById('upcoming-product-events-list');
  if(executiveList)executiveList.innerHTML=productTimelineHTML(executiveEvents);
}

function productChart(key,id,type,labels,datasets,unit) {
  if(_fpCharts[key])_fpCharts[key].destroy();
  const canvas=document.getElementById(id); if(!canvas)return;
  _fpCharts[key]=new Chart(canvas,{type,data:{labels,datasets},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{labels:{color:'#94A3B8'}}},scales:type==='doughnut'?{}:{x:{ticks:{color:'#64748B'},grid:{display:false}},y:{ticks:{color:'#64748B',callback:v=>unit==='percent'?v+'%':'৳'+fmt(v)},grid:{color:'rgba(255,255,255,.05)'}}}}});
}

function renderFinancialProductsAnalytics(model) {
  const roi=model.roiSummary;
  document.getElementById('product-analytics-roi').innerHTML=`<div class="product-kpi"><span>Interest Earned</span><strong>${fmtCurrency(model.interestEarned)}</strong></div><div class="product-kpi"><span>Expected Profit</span><strong>${fmtCurrency(roi.expectedProfit)}</strong></div><div class="product-kpi"><span>Invested Value</span><strong>${fmtCurrency(roi.investedValue)}</strong></div><div class="product-kpi"><span>ROI Summary</span><strong>${roi.expectedRoi==null?'N/A':roi.expectedRoi.toFixed(2)+'%'}</strong></div>`;
  document.getElementById('product-projection-reality-grid').innerHTML=model.products.length?model.products.map(p=>`<article class="product-comparison-card"><div class="contract-card-top"><div><div class="contract-card-type">${escapeHTML(contractStatusLabel(p.productType))}</div><div class="contract-card-title">${escapeHTML(p.name)}</div></div><span class="contract-status active">${p.projectionAccuracy.toFixed(1)}% accurate</span></div><div class="contract-metrics"><div class="contract-metric"><div class="contract-metric-label">Expected Value</div><div class="contract-metric-value">${fmtCurrency(p.expectedValue)}</div></div><div class="contract-metric"><div class="contract-metric-label">Actual Value</div><div class="contract-metric-value">${fmtCurrency(p.actualValue)}</div></div><div class="contract-metric"><div class="contract-metric-label">Difference</div><div class="contract-metric-value">${fmtCurrency(p.difference)}</div></div><div class="contract-metric"><div class="contract-metric-label">Deposit Health</div><div class="contract-metric-value">${p.depositHealth.toFixed(1)}%</div></div><div class="contract-metric"><div class="contract-metric-label">Expected Profit</div><div class="contract-metric-value">${fmtCurrency(p.expectedProfit)}</div></div><div class="contract-metric"><div class="contract-metric-label">Actual Profit</div><div class="contract-metric-value">${fmtCurrency(p.actualProfit)}</div></div><div class="contract-metric"><div class="contract-metric-label">Missed Deposit Impact</div><div class="contract-metric-value">${fmtCurrency(p.missedDepositImpact)}</div></div><div class="contract-metric"><div class="contract-metric-label">Partial Deposit Impact</div><div class="contract-metric-value">${fmtCurrency(p.partialDepositImpact)}</div></div><div class="contract-metric"><div class="contract-metric-label">Early Closure Impact</div><div class="contract-metric-value">${fmtCurrency(p.earlyClosureImpact)}</div></div></div></article>`).join(''):'<div class="contract-form-note">No active Financial Products analytics yet.</div>';
  const colors=['#6366F1','#22C55E','#F59E0B','#06B6D4','#8B5CF6','#EF4444'];
  productChart('expected','fp-chart-expected-actual','bar',model.expectedVsActual.map(x=>x.name),[{label:'Expected',data:model.expectedVsActual.map(x=>x.expected),backgroundColor:'#6366F1'},{label:'Actual',data:model.expectedVsActual.map(x=>x.actual),backgroundColor:'#22C55E'}]);
  productChart('institution','fp-chart-institution','doughnut',model.institutionDistribution.map(x=>x.label),[{data:model.institutionDistribution.map(x=>x.value),backgroundColor:colors,borderWidth:0}]);
  productChart('deposits','fp-chart-deposit-trend','line',model.monthlyDepositTrend.map(x=>String(x.month).slice(0,7)),[{label:'Deposits',data:model.monthlyDepositTrend.map(x=>x.value),borderColor:'#22C55E',backgroundColor:'rgba(34,197,94,.12)',fill:true,tension:.35}]);
  productChart('maturity','fp-chart-maturity','bar',model.maturityTimeline.map(x=>String(x.month).slice(0,7)),[{label:'Maturity Value',data:model.maturityTimeline.map(x=>x.value),backgroundColor:'#8B5CF6'}]);
  productChart('commitment','fp-chart-commitment','bar',model.cashCommitment.map(x=>String(x.month).slice(0,7)),[{label:'Cash Commitment',data:model.cashCommitment.map(x=>x.value),backgroundColor:'#F59E0B'}]);
  productChart('allocation','fp-chart-allocation','doughnut',model.productAllocation.map(x=>contractStatusLabel(x.label)),[{data:model.productAllocation.map(x=>x.value),backgroundColor:colors,borderWidth:0}]);
  productChart('roiTrend','fp-chart-roi-trend','line',model.roiTrend.map(x=>x.date),[{label:'ROI',data:model.roiTrend.map(x=>x.roi),borderColor:'#06B6D4',backgroundColor:'rgba(6,182,212,.12)',fill:true,tension:.35}],'percent');
  productChart('wealth','fp-chart-wealth-contribution','bar',model.wealthContribution.map(x=>x.name),[{label:'Future Wealth Contribution',data:model.wealthContribution.map(x=>x.futureWealthContribution),backgroundColor:'#8B5CF6'}]);
  document.getElementById('financial-products-analytics-timeline').innerHTML=productTimelineHTML(model.timeline);
}

async function loadFinancialProductsInsights(target) {
  if(!window.wealthProductAnalytics)return;
  try { _financialProductsAnalytics=target==='dashboard'?await window.wealthProductAnalytics.getDashboardMetrics():await window.wealthProductAnalytics.getDashboardAnalytics(); if(target==='dashboard')renderFinancialProductsDashboard(_financialProductsAnalytics); else renderFinancialProductsAnalytics(_financialProductsAnalytics); }
  catch(error){ const id=target==='dashboard'?'upcoming-product-events-list':'product-analytics-roi'; const el=document.getElementById(id); if(el)el.innerHTML=`<div class="contract-form-note">${escapeHTML(error.message||'Financial Products insights unavailable')}</div>`; }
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
  const hasMonthlyGrowth = Number.isFinite(mg);
  document.getElementById('hero-growth').innerHTML = hasMonthlyGrowth
    ? `<span style="color:${mg>=0?'#86EFAC':'#FCA5A5'}">${mg>=0?'▲':'▼'} ${Math.abs(mg)}%</span> vs last month`
    : '<span style="color:#CBD5E1">Not enough snapshot history</span>';
  document.getElementById('hero-best').textContent = d.bestAsset ? d.bestAsset.name : 'Not enough assets';
  document.getElementById('hero-worst').textContent = d.worstAsset ? d.worstAsset.name : 'Not enough assets';
  loadPaceCard();

  // ── KPI CARDS ──
  syncWalletCacheFromDashboard(d.wallets);
  renderFirstTimeSetup(d);
  evaluateEngagementFeatures(d);

  const kpis = [
    { label: 'Net Worth',      val: kpi.netWorth,      icon: '💎', color: '#6366F1', change: 'View breakdown', up: !hasMonthlyGrowth || mg >= 0, breakdown: 'netWorth' },
    { label: 'Portfolio Value',val: kpi.totalPortfolio, icon: '📊', color: '#8B5CF6', change: 'View breakdown', up: true, breakdown: 'portfolio' },
    { label: 'Cash Available', val: kpi.totalCash,      icon: '💵', color: '#22C55E', change: 'View breakdown', up: true, breakdown: 'cash' },
    { label: 'Portfolio Performance', val: kpi.roi == null ? 'N/A' : Number(kpi.roi).toFixed(2) + '%', icon: '🎯', color: '#EF4444', change: 'View breakdown', up: kpi.roi == null || kpi.roi >= 0, raw: true, breakdown: 'roi' },
    { label: 'Passive Income', val: kpi.passiveIncome,  icon: '🔄', color: '#06B6D4', change: '', up: true }
  ];
  const grid = document.getElementById('kpi-grid');
  grid.innerHTML = kpis.map(k => `
    <div style="--kc:${k.color}" class="kpi-card kpi-color ${k.breakdown ? 'kpi-card-clickable' : ''}" ${k.breakdown ? `onclick="openKpiBreakdown('${k.breakdown}')" role="button" tabindex="0" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openKpiBreakdown('${k.breakdown}');}" title="Open ${k.label} breakdown"` : ''}>
      <div class="kpi-icon" style="background:${k.color}22; color:${k.color};">${k.icon}</div>
      <div class="kpi-label">${k.label}</div>
      <div class="kpi-value">${k.raw ? k.val : '৳ ' + fmt(k.val)}</div>
      ${k.change ? `<div class="kpi-change ${k.breakdown ? 'neutral' : (k.up?'up':'down')}">${k.breakdown ? '<i class="fa-solid fa-circle-info"></i>' : (k.up?'▲':'▼')} ${k.change}</div>` : '<div class="kpi-change neutral">—</div>'}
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
          tooltip: { callbacks: { label: ctx => {
            const row = ((d.portfolio && d.portfolio.allocations && d.portfolio.allocations.assetClass) || []).find(item => item.bucket === ctx.label);
            return ` ${ctx.label}: ৳${fmt(ctx.raw)} (${row && row.percentage != null ? Number(row.percentage).toFixed(1) : 'N/A'}%)`;
          } } }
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
  const wIcons = { Cash:'💵', Bank:'🏦', Broker:'📊', MFS:'📱', 'Savings Account':'🏦', 'Broker Account':'📊', 'Mobile Financial Service':'📱' };
  
  document.getElementById('wallet-list').innerHTML = d.wallets.length
    ? d.wallets.map(renderWalletSummaryListItem).join('')
    : emptyStateHTML('fa-building-columns', 'Create your first account', 'Financial Accounts hold your cash, savings, mobile financial service, or broker balances.', '<button class="btn-primary btn-sm" onclick="openModal(\'modal-add-wallet\')"><i class="fa-solid fa-plus"></i> Add Account</button>');

  document.getElementById('broker-exposure-list').innerHTML = d.brokerExposure.length
    ? d.brokerExposure.map(w => `
      <div class="wallet-item">
        <div class="wallet-icon">${wIcons[w.type] || '💳'}</div>
        <div class="wallet-info">
          <div class="wallet-name">${escapeHTML(w.name)}</div>
          <div class="wallet-type">Cash ${fmtCurrency(w.cashBalance)} · Held ${fmtCurrency(w.custodyCurrentValue)} · Total ${fmtCurrency(w.totalEconomicValue)}</div>
        </div>
      </div>`).join('')
    : emptyStateHTML('fa-building-columns', 'No broker or custody exposure yet', 'Assign a custody account or add a broker account to see exposure here.');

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
  function assetPerfHTML(list, emptyTitle) {
    if (!list.length) return emptyStateHTML('fa-chart-bar', emptyTitle || 'No performance data yet', 'More distinct eligible assets are required for a non-overlapping performance list.', '<button class="btn-secondary btn-sm" onclick="openAssetForm(\'\')"><i class="fa-solid fa-plus"></i> Add Asset</button>');
    return list.map((a, i) => `
      <div class="asset-perf-item">
        <div class="asset-rank">${i+1}</div>
        <div class="asset-perf-info">
          <div class="asset-perf-name">${a.name}</div>
          <div class="asset-perf-val">Profit: ৳ ${fmt(a.profit)}</div>
        </div>
        <div class="asset-perf-roi" style="color:${a.rawROI == null ? '#94A3B8' : (a.rawROI >= 0 ? '#22C55E' : '#EF4444')}">${formatROI(a.rawROI, { signed: true })}</div>
      </div>`).join('');
  }
  document.getElementById('top-assets-list').innerHTML   = assetPerfHTML(d.topAssets);
  document.getElementById('worst-assets-list').innerHTML = assetPerfHTML(d.worstAssets, d.eligibleAssetCount < 2 ? 'Not enough assets' : 'No distinct bottom assets');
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
  const unreadNotif = isFeatureEnabled('notifications') ? (d.unreadNotif || 0) : 0;
  document.getElementById('notif-count').textContent = unreadNotif;
  document.getElementById('notif-dot').style.display = unreadNotif > 0 ? 'block' : 'none';
}

function filterTrend(btn, range) {
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  toast('Filter: ' + range, 'info');
}

let _kpiDrilldownChart = null;
async function openKpiBreakdown(type) {
  if (!_dashData || !_dashData.kpi) {
    toast('Dashboard data is still loading', 'info');
    return;
  }
  const title = document.getElementById('kpi-breakdown-title');
  const body = document.getElementById('kpi-breakdown-body');
  if (!title || !body) return;
  if (type === 'roi') {
    title.textContent = 'ROI Breakdown';
    body.innerHTML = renderRoiBreakdown();
  } else if (type === 'profit') {
    title.textContent = 'Profit Breakdown';
    body.innerHTML = renderProfitBreakdown();
  } else {
    const labels = { portfolio: 'Portfolio Value Breakdown', netWorth: 'Net Worth Breakdown', cash: 'Cash Available Breakdown', financialProducts: 'Financial Products Breakdown' };
    title.textContent = labels[type] || 'KPI Breakdown';
    body.innerHTML = '<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Loading canonical breakdown...</div>';
    openModal('modal-kpi-breakdown');
    try {
      const drilldown = _dashData.dashboardDrilldown || await window.wealthPortfolio.getDashboardDrilldowns();
      body.innerHTML = type === 'portfolio' ? renderPortfolioDrilldown(drilldown) : type === 'netWorth' ? renderNetWorthDrilldown(drilldown) : type === 'financialProducts' ? renderFinancialProductsDrilldown(drilldown) : renderCashDrilldown(drilldown);
      renderKpiDrilldownChart(type, drilldown);
    } catch (error) {
      body.innerHTML = emptyStateHTML('fa-circle-exclamation', 'Breakdown unavailable', escapeHTML(error.message || 'Unable to load canonical KPI details.'));
    }
    return;
  }
  openModal('modal-kpi-breakdown');
}

function drilldownValue(value, percent) {
  return `<strong>${fmtCurrency(value, { space: false })}</strong>${percent == null ? '' : `<span>${Number(percent).toFixed(1)}%</span>`}`;
}

function drilldownSummaryCard(label, row, metric) {
  const name = row && (row.subject_name || row.name);
  let value = 'Not applicable';
  if (name) value = metric === 'roi' && row.raw_roi != null ? `${escapeHTML(name)} · ${Number(row.raw_roi).toFixed(2)}%` : metric === 'profit' && row.raw_profit != null ? `${escapeHTML(name)} · ${fmtCurrency(row.raw_profit, { space:false })}` : escapeHTML(name);
  return `<div class="drilldown-insight"><span>${label}</span><strong>${value}</strong></div>`;
}

function renderDrilldownInsights(summary, cashOnly) {
  summary = summary || {};
  return `<div class="drilldown-insights">
    ${drilldownSummaryCard('Largest contributor', summary.largestContributor || summary.largest_contributor)}
    ${drilldownSummaryCard('Smallest contributor', summary.smallestContributor || summary.smallest_contributor)}
    ${cashOnly ? drilldownSummaryCard('Highest ROI', null) : drilldownSummaryCard('Highest ROI', summary.highestRoi || summary.highest_roi, 'roi')}
    ${cashOnly ? drilldownSummaryCard('Lowest ROI', null) : drilldownSummaryCard('Lowest ROI', summary.lowestRoi || summary.lowest_roi, 'roi')}
    ${cashOnly ? drilldownSummaryCard('Most profitable', null) : drilldownSummaryCard('Most profitable', summary.mostProfitable || summary.most_profitable, 'profit')}
    ${cashOnly ? drilldownSummaryCard('Least profitable', null) : drilldownSummaryCard('Least profitable', summary.leastProfitable || summary.least_profitable, 'profit')}
  </div>`;
}

function renderPortfolioDrilldown(model) {
  const rows = model.portfolio.rows || [];
  if (!rows.length) return emptyStateHTML('fa-chart-pie', 'No portfolio holdings yet', 'Create an asset, investment, financial account, or Financial Product to build your portfolio.', '<button class="btn-primary btn-sm" onclick="closeModal(\'modal-kpi-breakdown\');showPage(\'assets\')">View Assets</button>');
  const groups = model.portfolio.groups.map(row => `<div class="drilldown-group-row"><span>${escapeHTML(row.category)}</span>${drilldownValue(row.value,row.percentage)}</div>`).join('');
  const table = rows.map(row => `<button class="drilldown-table-row" onclick="openKpiSubject('${row.subjectType}','${row.assetId || row.subjectId}','${row.subjectId}')"><span><strong>${escapeHTML(row.name)}</strong><em>${escapeHTML(row.category)}</em></span><span>${fmtCurrency(row.currentValue,{space:false})}</span><span>${row.portfolioPercent==null?'N/A':Number(row.portfolioPercent).toFixed(1)+'%'}</span><span class="${row.profitLoss==null?'':Number(row.profitLoss)>=0?'positive':'negative'}">${row.profitLoss==null?'N/A':fmtCurrency(row.profitLoss,{space:false})}</span><span>${formatROI(row.roi)}</span><span>${row.currentPrice==null?'N/A':fmtCurrency(row.currentPrice,{space:false})}</span><span>${row.averageCost==null?'N/A':fmtCurrency(row.averageCost,{space:false})}</span><span>${row.quantity==null?'N/A':Number(row.quantity)}</span></button>`).join('');
  return `<div class="kpi-explain-summary">${renderMetricTile('Total Portfolio Value',fmtCurrency(model.portfolio.total,{space:false}))}</div>${renderDrilldownInsights(model.portfolio.summary)}<div class="drilldown-layout"><section class="kpi-breakdown-panel"><div class="settings-section-title">Allocation by asset class</div><div class="drilldown-chart"><canvas id="kpi-drilldown-chart"></canvas></div>${groups}</section><section class="kpi-breakdown-panel drilldown-table"><div class="drilldown-table-head"><span>Holding</span><span>Value</span><span>Portfolio</span><span>Profit/Loss</span><span>ROI</span><span>Price</span><span>Avg Cost</span><span>Qty</span></div>${table}</section></div>`;
}

function renderNetWorthDrilldown(model) {
  const groups = model.netWorth.groups || [];
  if (!groups.length) return emptyStateHTML('fa-scale-balanced','No Net Worth data yet','Add financial accounts, assets, products, or liabilities to build a reconciled Net Worth view.');
  const rows = groups.map(row => `<div class="drilldown-group-row"><span>${escapeHTML(row.category)}</span><strong>${fmtCurrency(row.currentValue,{space:false})}</strong><span>${row.percentage==null?'N/A':Number(row.percentage).toFixed(1)+'%'}</span><em class="${Number(row.contribution)>=0?'positive':'negative'}">${fmtCurrency(row.contribution,{space:false})}</em></div>`).join('');
  return `<div class="kpi-explain-summary">${renderMetricTile('Assets',fmtCurrency(model.netWorth.totalAssets,{space:false}))}${renderMetricTile('Liabilities',fmtCurrency(model.netWorth.totalLiabilities,{space:false}),'negative')}${renderMetricTile('Net Worth',fmtCurrency(model.netWorth.total,{space:false}),Number(model.netWorth.total)>=0?'positive':'negative')}</div>${renderDrilldownInsights(model.portfolio.summary)}<div class="drilldown-layout"><section class="kpi-breakdown-panel"><div class="settings-section-title">Net Worth allocation</div><div class="drilldown-chart"><canvas id="kpi-drilldown-chart"></canvas></div>${rows}</section><section class="kpi-formula-card"><strong>Reconciliation</strong><code>Net Worth = Assets (${fmtCurrency(model.netWorth.totalAssets,{space:false})}) − Liabilities (${fmtCurrency(model.netWorth.totalLiabilities,{space:false})}) = ${fmtCurrency(model.netWorth.total,{space:false})}</code><p>Cash and Financial Products are shown separately inside Assets so every contribution remains understandable without changing canonical accounting.</p></section></div>`;
}

function renderCashDrilldown(model) {
  const accounts = model.cash.accounts || [];
  if (!accounts.length) return emptyStateHTML('fa-wallet','No cash accounts yet','Create Cash, Savings, Broker Cash, MFS, Wallet, or Petty Cash accounts to see available cash.','<button class="btn-primary btn-sm" onclick="closeModal(\'modal-kpi-breakdown\');showPage(\'wallets\')">Add Financial Account</button>');
  const groups = model.cash.groups.map(row => `<div class="drilldown-group-row"><span>${escapeHTML(row.category)}</span>${drilldownValue(row.value,row.percentage)}</div>`).join('');
  const rows = accounts.map(row => `<button class="drilldown-account-row" onclick="openKpiCashAccount('${row.wallet_id || ''}')"><span><strong>${escapeHTML(row.name)}</strong><em>${escapeHTML(row.category)} · ${escapeHTML(row.institution || 'Not specified')}</em></span><strong>${fmtCurrency(row.balance,{space:false})}</strong><time>${row.last_updated ? new Date(row.last_updated).toLocaleString() : 'Not available'}</time></button>`).join('');
  return `<div class="kpi-explain-summary">${renderMetricTile('Total Cash',fmtCurrency(model.cash.total,{space:false}))}</div>${renderDrilldownInsights(model.cash.summary,true)}<div class="drilldown-layout"><section class="kpi-breakdown-panel"><div class="settings-section-title">Cash allocation</div><div class="drilldown-chart"><canvas id="kpi-drilldown-chart"></canvas></div>${groups}</section><section class="kpi-breakdown-panel"><div class="settings-section-title">Accounts</div>${rows}</section></div>`;
}

function renderFinancialProductsDrilldown(model) {
  const products = model.financialProducts;
  if (!products.rows.length) return emptyStateHTML('fa-building-columns','No Financial Products yet','Create a DPS or FDR in Contracts to include it in Dashboard wealth.','<button class="btn-primary btn-sm" onclick="closeModal(\'modal-kpi-breakdown\');showPage(\'contracts\')">Create Financial Product</button>');
  const rows = products.rows.map(row => `<button class="drilldown-product-row" onclick="openKpiFinancialProduct('${row.contractId}')"><span><strong>${escapeHTML(row.name)}</strong><em>${escapeHTML(contractStatusLabel(row.productType))} · ${escapeHTML(row.institution)}</em></span><span>${fmtCurrency(row.currentValue,{space:false})}<em>Current</em></span><span>${fmtCurrency(row.expectedMaturity,{space:false})}<em>Expected maturity</em></span><span>${fmtCurrency(row.actualValue,{space:false})}<em>Actual projection</em></span><span>${Number(row.health).toFixed(1)}%<em>Health</em></span><span>${row.remainingTenureDays} days<em>Remaining</em></span><span>${row.nextDeposit?escapeHTML(row.nextDeposit):'N/A'}<em>Next deposit</em></span><span>${formatROI(row.roi)}<em>ROI</em></span><span class="contract-status ${escapeHTML(row.status)}">${escapeHTML(contractStatusLabel(row.status))}</span></button>`).join('');
  return `<div class="kpi-explain-summary">${renderMetricTile('Financial Products',fmtCurrency(products.total,{space:false}))}${renderMetricTile('DPS',fmtCurrency(products.dpsTotal,{space:false}))}${renderMetricTile('FDR',fmtCurrency(products.fdrTotal,{space:false}))}</div><div class="drilldown-layout"><section class="kpi-breakdown-panel"><div class="settings-section-title">Product allocation</div><div class="drilldown-chart"><canvas id="kpi-drilldown-chart"></canvas></div></section><section class="kpi-breakdown-panel"><div class="settings-section-title">Canonical product details</div>${rows}</section></div>`;
}

function renderKpiDrilldownChart(type, model) {
  const canvas = document.getElementById('kpi-drilldown-chart');
  if (!canvas) return;
  if (_kpiDrilldownChart) _kpiDrilldownChart.destroy();
  const source = type === 'portfolio' ? model.portfolio.groups : type === 'netWorth' ? model.netWorth.groups : type === 'financialProducts' ? [{category:'DPS',value:model.financialProducts.dpsTotal},{category:'FDR',value:model.financialProducts.fdrTotal}].filter(row=>row.value>0) : model.cash.groups;
  _kpiDrilldownChart = new Chart(canvas,{type:'doughnut',data:{labels:source.map(row=>row.category),datasets:[{data:source.map(row=>Math.abs(Number(row.value||row.currentValue||0))),backgroundColor:['#6366F1','#8B5CF6','#22C55E','#F59E0B','#06B6D4','#EF4444','#F97316','#14B8A6','#64748B'],borderWidth:0}]},options:{responsive:true,maintainAspectRatio:false,cutout:'62%',plugins:{legend:{position:'bottom',labels:{color:getComputedStyle(document.documentElement).getPropertyValue('--text').trim()||'#fff',boxWidth:10}}}}});
}

function openKpiSubject(subjectType, assetId, subjectId) {
  closeModal('modal-kpi-breakdown');
  if (subjectType === 'asset' && assetId) return openAssetDetail(assetId);
  const account = (_dashData.wallets || []).find(row => row.id === subjectId);
  if (account) return openWalletDetail(account.id);
  showPage('wallets');
}

function openKpiCashAccount(walletId) {
  closeModal('modal-kpi-breakdown');
  if (walletId) return openWalletDetail(walletId);
  showPage('wallets');
}

function openKpiFinancialProduct(contractId) {
  closeModal('modal-kpi-breakdown');
  showPage('contracts');
}

function dashboardContributors() {
  return Array.isArray(_dashData && _dashData.assetContributors) ? _dashData.assetContributors : [];
}

function renderMetricTile(label, value, tone) {
  return `
    <div class="kpi-explain-metric ${tone || ''}">
      <span>${label}</span>
      <strong>${value}</strong>
    </div>
  `;
}

function renderContributorRows(list, emptyTitle) {
  if (!list.length) {
    return emptyStateHTML('fa-chart-simple', emptyTitle, 'No matching asset contributors yet.');
  }
  return list.map(asset => `
    <button class="kpi-contributor-row" onclick="openKpiAssetContributor('${asset.id}')">
      <div>
        <strong>${escapeHTML(asset.name || 'Unnamed Asset')}</strong>
        <span>${escapeHTML(asset.categoryName || 'Asset')} · ${formatROI(asset.rawROI)} ROI</span>
      </div>
      <div class="kpi-contributor-values">
        <em>${asset.contributionPct == null ? 'N/A' : Math.abs(Number(asset.contributionPct)).toFixed(1) + '%'}</em>
        <strong class="${asset.profit == null ? '' : (Number(asset.profit) >= 0 ? 'positive' : 'negative')}">${fmtPerformanceMoney(asset.profit, { space: false })}</strong>
      </div>
      <i class="fa-solid fa-chevron-right"></i>
    </button>
  `).join('');
}

function renderRoiBreakdown() {
  const kpi = _dashData.kpi;
  const contributors = dashboardContributors();
  const positive = contributors.filter(item => Number(item.profit || 0) > 0).sort((a,b) => Number(b.profit || 0) - Number(a.profit || 0));
  const negative = contributors.filter(item => Number(item.profit || 0) < 0).sort((a,b) => Number(a.profit || 0) - Number(b.profit || 0));
  const roiTone = Number(kpi.roi || 0) >= 0 ? 'positive' : 'negative';
  return `
    <div class="kpi-explain-summary">
      ${renderMetricTile('Total Invested', fmtCurrency(kpi.totalInvested, { space: false }))}
      ${renderMetricTile('Current Portfolio Value', fmtCurrency(kpi.totalPortfolio, { space: false }))}
      ${renderMetricTile('Total Profit', fmtCurrency(kpi.totalProfit, { space: false }), Number(kpi.totalProfit || 0) >= 0 ? 'positive' : 'negative')}
      ${renderMetricTile('Portfolio ROI', `${Number(kpi.roi || 0).toFixed(1)}%`, roiTone)}
    </div>
    <div class="kpi-formula-card">
      <strong>Formula</strong>
      <code>ROI = Total Profit / Total Invested × 100</code>
      <p>Wealth OS uses weighted portfolio ROI, so larger invested positions affect ROI more than smaller positions.</p>
    </div>
    <div class="kpi-explain-note ${roiTone}">
      <strong>${Number(kpi.roi || 0) >= 0 ? 'Why is ROI positive?' : 'Why is ROI negative?'}</strong>
      <p>${Number(kpi.roi || 0) >= 0 ? 'Your profitable assets outweigh assets with losses or costs.' : 'Losses and costs are currently larger than positive asset returns.'}</p>
    </div>
    <div class="kpi-breakdown-grid">
      <section class="kpi-breakdown-panel">
        <div class="settings-section-title">Top Positive Contributors</div>
        ${renderContributorRows(positive.slice(0, 8), 'No positive contributors')}
      </section>
      <section class="kpi-breakdown-panel">
        <div class="settings-section-title">Top Negative Contributors</div>
        ${renderContributorRows(negative.slice(0, 8), 'No negative contributors')}
      </section>
    </div>
  `;
}

function renderSourceRows(rows, emptyTitle) {
  if (!rows.length) return emptyStateHTML('fa-list-check', emptyTitle, 'No matching profit source rows yet.');
  return rows.map(row => `
    <button class="kpi-source-row" onclick="openProfitSourceTransactions('${encodeURIComponent(transactionSearchTermForSource(row.label))}')">
      <div>
        <strong>${escapeHTML(row.label)}</strong>
        <span>Canonical Performance Engine output</span>
      </div>
      <strong class="${Number(row.amount || 0) >= 0 ? 'positive' : 'negative'}">${fmtCurrency(row.amount, { space: false })}</strong>
    </button>
  `).join('');
}

function transactionSearchTermForSource(label) {
  const value = String(label || '').toLowerCase();
  if (value.includes('dps') || value.includes('interest')) return 'interest';
  if (value.includes('dividend') || value.includes('share')) return 'dividend';
  if (value.includes('rental') || value.includes('rent')) return 'rent';
  if (value.includes('livestock')) return 'livestock';
  if (value.includes('maintenance')) return 'maintenance';
  if (value.includes('allocated') || value.includes('direct') || value.includes('expense')) return 'expense';
  if (value.includes('capital')) return 'profit';
  return label || '';
}

function renderCostRows(kpi) {
  const direct = Number(kpi.directExpense || 0);
  const allocated = Number(kpi.allocatedExpense || 0);
  const otherCosts = Math.max(0, Number(kpi.totalExpense || 0) - direct - allocated);
  const rows = [
    { label: 'Direct Expenses', amount: direct },
    { label: 'Allocated Expenses', amount: allocated },
    { label: 'Maintenance Costs / Fees / Taxes', amount: otherCosts }
  ].filter(row => row.amount > 0);
  if (!rows.length) return emptyStateHTML('fa-receipt', 'No recorded costs', 'Direct and allocated costs will appear here when available.');
  return rows.map(row => `
    <div class="kpi-cost-row">
      <span>${row.label}</span>
      <strong class="negative">-${fmtCurrency(row.amount, { space: false })}</strong>
    </div>
  `).join('');
}

function renderProfitBreakdown() {
  const kpi = _dashData.kpi;
  const contributors = dashboardContributors();
  const positiveRows = [
    { label: 'Capital Gain', amount: Number(kpi.capitalGain || 0) },
    { label: 'Passive Income', amount: Number(kpi.passiveIncome || 0) }
  ].filter(row => row.amount > 0);
  const negativeRows = [
    { label: 'Capital Gain', amount: Number(kpi.capitalGain || 0) },
    { label: 'Direct Expenses', amount: -Number(kpi.directExpense || 0) },
    { label: 'Allocated Expenses', amount: -Number(kpi.allocatedExpense || 0) }
  ].filter(row => row.amount < 0);
  const positiveTotal = Number(kpi.positiveProfit || 0);
  const negativeTotal = Number(kpi.negativeProfit || 0);
  return `
    <div class="kpi-explain-summary">
      ${renderMetricTile('Positive Asset Profit', fmtCurrency(positiveTotal, { space: false }), 'positive')}
      ${renderMetricTile('Negative Asset Profit', fmtCurrency(negativeTotal, { space: false }), 'negative')}
      ${renderMetricTile('Net Total Profit', fmtCurrency(kpi.totalProfit, { space: false }), Number(kpi.totalProfit || 0) >= 0 ? 'positive' : 'negative')}
      ${renderMetricTile('Assets Reviewed', contributors.length)}
    </div>
    <div class="kpi-formula-card">
      <strong>Net Profit Calculation</strong>
      <code>Total Profit = Sum of canonical asset profits</code>
      <p>${fmtCurrency(positiveTotal, { space: false })} + ${fmtCurrency(negativeTotal, { space: false })} = ${fmtCurrency(kpi.totalProfit, { space: false })}</p>
    </div>
    <div class="kpi-explain-note ${Number(kpi.totalProfit || 0) >= 0 ? 'positive' : 'negative'}">
      <strong>${Number(kpi.totalProfit || 0) >= 0 ? 'Why is Total Profit positive?' : 'Why is Total Profit negative?'}</strong>
      <p>${Number(kpi.totalProfit || 0) >= 0 ? 'Positive asset profitability is currently larger than recorded losses and costs.' : 'Recorded losses and costs are currently larger than positive asset profitability.'}</p>
    </div>
    <div class="kpi-breakdown-grid">
      <section class="kpi-breakdown-panel">
        <div class="settings-section-title">Positive Sources</div>
        ${renderSourceRows(positiveRows, 'No positive sources')}
      </section>
      <section class="kpi-breakdown-panel">
        <div class="settings-section-title">Negative Sources</div>
        ${renderSourceRows(negativeRows, 'No negative sources')}
      </section>
    </div>
    <section class="kpi-breakdown-panel">
      <div class="settings-section-title">Costs Included In Asset Profit</div>
      ${renderCostRows(kpi)}
    </section>
    <section class="kpi-breakdown-panel">
      <div class="settings-section-title">What Contributes Most / Hurts Most</div>
      ${renderContributorRows(contributors.slice().sort((a,b) => Math.abs(Number(b.profit || 0)) - Math.abs(Number(a.profit || 0))).slice(0, 10), 'No asset contributors')}
    </section>
  `;
}

function openKpiAssetContributor(assetId) {
  closeModal('modal-kpi-breakdown');
  openAssetDetail(assetId);
}

function openProfitSourceTransactions(label) {
  closeModal('modal-kpi-breakdown');
  const decodedLabel = decodeURIComponent(label || '');
  showPage('transactions');
  setTimeout(() => {
    const search = document.getElementById('txn-search');
    const type = document.getElementById('txn-type-filter');
    if (search) search.value = decodedLabel;
    if (type) type.value = '';
    loadTransactionsList();
  }, 150);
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
function renderWalletSummaryListItem(wallet) {
  const countText = wallet.custodyAssetCount ? `${wallet.custodyAssetCount} held asset${wallet.custodyAssetCount > 1 ? 's' : ''}` : 'No held assets';
  return `
    <button class="wallet-item wallet-item-button" onclick="openWalletDetail('${wallet.id}')">
      <div class="wallet-icon">${W_ICONS[wallet.type] || '💳'}</div>
      <div class="wallet-info">
        <div class="wallet-name">${escapeHTML(wallet.name)}</div>
        <div class="wallet-type">${escapeHTML(wallet.type)} · ${countText}</div>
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
      <div class="wallet-card-name">${escapeHTML(wallet.name)}</div>
      <div class="wallet-card-type">${escapeHTML(wallet.type)} · ${countText}</div>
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

async function dismissSetup(btn) {
  btn.closest('.setup-panel').remove();
  const r = await window.wealthSupabase.client.auth.updateUser({ data: { setup_dismissed: true } });
  if (r.error) toast('Could not save that. The panel may show again.', 'error');
}

async function renderFirstTimeSetup(d) {
  const el = document.getElementById('first-time-setup');
  if (!el) return;
  const hasWallet = d.wallets && d.wallets.length > 0;
  const hasAsset = d.topAssets && d.topAssets.length > 0;
  const hasGoal = d.goalsProgress && d.goalsProgress.length > 0;
  const hasTxn = d.recentTxn && d.recentTxn.length > 0;
  const auth = await window.wealthSupabase.client.auth.getSession();
  const meta = auth.data.session ? auth.data.session.user.user_metadata || {} : {};
  if (meta.setup_dismissed||(hasWallet && hasAsset && hasTxn)) {
    el.innerHTML = '';
    return;
  }

  el.innerHTML = `
    <div class="setup-panel">
      <div class="setup-panel-header">
        <div>
          <div class="setup-panel-title">Finish setting up Wealth OS</div>
          <div class="setup-panel-copy">Start with a financial account, then add assets, transactions, and goals as your records grow.</div>
        </div>
        <button onclick="dismissSetup(this)" style="background:none;border:none;color:#888">×</button><button class="btn-secondary btn-sm" onclick="showPage('wallets')"><i class="fa-solid fa-building-columns"></i> Accounts</button>
      </div>
      <div class="setup-steps">
        <div class="setup-step ${hasWallet ? 'done' : ''}">
          <div class="setup-step-top"><div class="setup-step-icon"><i class="fa-solid ${hasWallet ? 'fa-check' : 'fa-building-columns'}"></i></div><div class="setup-step-name">Create an account</div></div>
          <div class="setup-step-copy">Add your cash, savings, mobile financial service, or broker account so money movement has a home.</div>
          <button class="${hasWallet ? 'btn-secondary' : 'btn-primary'} btn-sm" onclick="openModal('modal-add-wallet')"><i class="fa-solid fa-plus"></i> ${hasWallet ? 'Add Another' : 'Add Account'}</button>
        </div>
        <div class="setup-step ${hasAsset ? 'done' : ''}">
          <div class="setup-step-top"><div class="setup-step-icon"><i class="fa-solid ${hasAsset ? 'fa-check' : 'fa-coins'}"></i></div><div class="setup-step-name">Add an asset</div></div>
          <div class="setup-step-copy">Track property, land, farms, and other directly owned assets.</div>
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

/* ════ ASSETS PAGE ════ */
let _assetsData = [], _categories = [], _wallets = [], _activeAssetCat = '';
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
function renderAssets() {
  let list = window.wealthAssetRanking.rankAssets(_assetsData, {
    topLimit: 0,
    bottomLimit: 0
  }).ranked;
  if (_activeAssetCat) list = list.filter(a => a.categoryId === _activeAssetCat);
  if (!list.length) {
    document.getElementById('assets-grid').innerHTML = emptyStateHTML('fa-coins', 'Add your first asset', 'Track property, land, farms, and other directly owned assets.', '<button class="btn-primary btn-sm" onclick="openAssetForm(\'\')"><i class="fa-solid fa-plus"></i> Add Asset</button>', 'grid-column:1/-1;');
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
      <div class="asset-card-roi" style="color:${a.rawROI == null ? '#94A3B8' : (a.rawROI >= 0 ? '#22C55E' : '#EF4444')}">
        ${a.rawROI == null ? '—' : (a.rawROI >= 0 ? '▲' : '▼')} ${formatROI(a.rawROI)} &nbsp; ${fmtPerformanceMoney(a.profit, { space: false })}
      </div>
      <span class="asset-status-badge status-${a.status}">${a.status}</span>
    </div>`).join('');
}
const NON_ASSET_CREATION_TYPE_CODES = new Set([
  // Financial Accounts module
  'cash_savings', 'cash', 'savings_account', 'current_account',
  'broker_account', 'mobile_financial_service', 'mfs', 'credit_card',
  // Investments module
  'stock', 'dividend_stock', 'mutual_fund', 'etf', 'gold', 'crypto',
  'bond', 'business_investment', 'profit_sharing_investment',
  // Contracts module
  'dps', 'recurring_deposit', 'fixed_deposit', 'fdr', 'savings_certificate',
  'loan', 'loan_given', 'loan_taken', 'insurance', 'pension',
  'recurring_investment_plan'
]);

function isAssetModuleCreationType(category) {
  return !!category && !NON_ASSET_CREATION_TYPE_CODES.has(String(category.code || '').toLowerCase());
}

function populateAssetCategorySelect() {
  document.getElementById('asset-category').innerHTML =
    _categories
      .filter(isAssetModuleCreationType)
      .map(c => `<option value="${c.id}">${c.icon} ${c.name}</option>`)
      .join('');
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

  custodyEl.innerHTML = `<option value="">${placeholder}</option>` + walletOptions.map(w => `<option value="${w.id}">${escapeHTML(w.name)}</option>`).join('');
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
    ? _wallets.map(w => `<option value="${w.id}">${escapeHTML(w.name)}</option>`).join('')
    : '');
  const txnRequiredOpts = _wallets.length
    ? _wallets.map(w => `<option value="${w.id}">${escapeHTML(w.name)}</option>`).join('')
    : '<option value="">Add a wallet first</option>';
  const optionalOpts = '<option value="">— None —</option>' + (_wallets.length
    ? _wallets.map(w => `<option value="${w.id}">${escapeHTML(w.name)}</option>`).join('')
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
    if (a && String(a.tags || '').split(',').map(tag => tag.trim()).includes('investment-engine')) {
      toast('Position-linked investments are managed from Investments', 'info');
      showPage('investments');
      return;
    }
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
    const assetModuleType = _categories.find(isAssetModuleCreationType);
    if (assetModuleType) document.getElementById('asset-category').value = assetModuleType.id;
    if (_wallets.length) {
      document.getElementById('asset-funding-wallet').value = _wallets[0].id;
    }
    syncCustodyWalletAutoFill(true);
  }
  const selectedType = getSelectedAssetTypeMeta();
  if (!assetId && document.getElementById('asset-acquisition-mode').value === 'wallet_funded' && !_wallets.length) {
    toast('Create a financial account before adding account-funded assets','info');
    showPage('wallets');
    return;
  }
  if ((selectedType && selectedType.requiresCustodyWallet) && !_wallets.length) {
    toast('Create a financial account before adding custody-tracked assets','info');
    showPage('wallets');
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
    toast('Create a financial account before adding assets','error');
    showPage('wallets');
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
const INCOME_TYPES = ['Deposit','Income','Dividend','Interest','Profit','Asset Sale','Sell','Bonus Share'];
function renderTransactions(list) {
  if (!list.length) {
    document.getElementById('txn-table-body').innerHTML = `<tr><td colspan="7">${emptyStateHTML('fa-receipt', 'No transactions yet', 'Transactions connect financial accounts, assets, income, and transfers.', '<button class="btn-primary btn-sm" onclick="openTxnForm()"><i class="fa-solid fa-plus"></i> Add Transaction</button>')}</td></tr>`;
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
/* WALLETS PAGE */
let _goalsData = [];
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
function openGoalForm(goalId) {
  if(!isFeatureEnabled('goals')) return toast('Goals are turned off in Settings', 'info');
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

async function renderBudgetPage() {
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
  const periodIds = [...new Set(_budgetTracking.map(row => row.budgetPeriodId).filter(Boolean))];
  const periods = periodIds.length ? await window.wealthSupabase.client.from('budget_periods').select('name').in('id', periodIds) : { data: [] };
  const names = (periods.data || []).map(p => p.name).filter(Boolean);
  const heading = names.length ? `<div class="panel-title" style="margin-bottom:12px;">${names.map(escapeHTML).join(', ')}</div>` : '';
  contentEl.innerHTML = heading + groups.map(([scope, title]) => {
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
    ? _wallets.map(wallet => `<option value="${wallet.id}">${escapeHTML(wallet.name)}</option>`).join('')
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

/* ════ DAAN FUND + LOANS + API ENTRY KEYS ════
   UI wiring for window.wealthDaanLoanService (daan-loan.service.js).
   Daan stays separate from net worth; loan receivable/payable feed
   current_net_worth_with_loans(). Labels EN/BN via service labels(). */
function daanLoanServiceOrThrow() {
  if (!window.wealthDaanLoanService) throw new Error('Daan/Loan service not loaded');
  return window.wealthDaanLoanService;
}
function daanLoanLabels() {
  try { return daanLoanServiceOrThrow().labels(_manualLanguage); }
  catch (e) { return { daan: 'Daan Fund', loan: 'Loans', receivable: 'Owed to you', payable: 'You owe', balance: 'Balance' }; }
}
function daanTypeLabel(type) {
  return { deposit: 'Deposit', donation: 'Donation', fee: 'Fee', adjustment: 'Adjustment' }[type] || type || '';
}
function loanTypeLabel(type) {
  return { lent: 'Lent', repayment: 'Repayment received', borrowed: 'Borrowed', repaid: 'Repaid' }[type] || type || '';
}
function daanLoanSummaryCard(label, value, danger) {
  return `<div class="budget-summary-card${danger ? ' danger' : ''}"><span>${escapeHTML(label)}</span><strong>${fmtCurrency(value || 0)}</strong></div>`;
}
function daanLoanEntryRow(date, title, meta, amount, positive) {
  return `
    <div class="budget-card">
      <div class="budget-card-top">
        <div>
          <div class="budget-card-name">${escapeHTML(title)}</div>
          <div class="budget-card-meta">${escapeHTML(date || '')}${meta ? ` · ${escapeHTML(meta)}` : ''}</div>
        </div>
        <strong class="${positive ? 'amt-pos' : 'amt-neg'}">${positive ? '+' : '-'}${fmtCurrency(Math.abs(Number(amount || 0)))}</strong>
      </div>
    </div>`;
}

async function loadDaanPage() {
  const summaryEl = document.getElementById('daan-summary');
  const contentEl = document.getElementById('daan-content');
  if (!summaryEl || !contentEl) return;
  const L = daanLoanLabels();
  contentEl.innerHTML = `<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Loading ${escapeHTML(L.daan)}...</div>`;
  try {
    const svc = daanLoanServiceOrThrow();
    const [summary, entries] = await Promise.all([svc.summary(), svc.listDaan(100)]);
    const s = summary || {};
    summaryEl.innerHTML = `
      <div class="budget-summary-grid">
        ${daanLoanSummaryCard(`${L.daan} ${L.balance}`, s.daan_balance, Number(s.daan_balance || 0) < 0)}
        ${daanLoanSummaryCard('Deposited', s.daan_deposited)}
        ${daanLoanSummaryCard('Donated', s.daan_donated)}
      </div>
      <p class="budget-card-meta" style="margin:0 0 14px;">Daan fund is separate from net worth. / দান ফান্ড নেট ওয়ার্থ থেকে আলাদা।</p>`;
    contentEl.innerHTML = entries.length
      ? `<div class="budget-card-grid">${entries.map(e => daanLoanEntryRow(
          e.entry_date, daanTypeLabel(e.entry_type),
          [e.section, e.note].filter(Boolean).join(' · '), e.amount,
          e.entry_type === 'deposit' || e.entry_type === 'adjustment')).join('')}</div>`
      : emptyStateHTML('fa-hand-holding-heart', 'No daan entries yet',
          'Add a deposit or donation to start your daan fund ledger.',
          '<button class="btn-primary btn-sm" onclick="openDaanForm()"><i class="fa-solid fa-plus"></i> Add Daan Entry</button>');
  } catch (error) {
    summaryEl.innerHTML = '';
    contentEl.innerHTML = emptyStateHTML('fa-triangle-exclamation', 'Unable to load daan fund',
      error && error.message ? error.message : 'Please try again. If this is new, apply the daan/loan migration first.');
  }
}

function openDaanForm() {
  document.getElementById('daan-date').value = localDateString(new Date());
  document.getElementById('daan-type').value = 'deposit';
  document.getElementById('daan-amount').value = '';
  document.getElementById('daan-section').value = '';
  document.getElementById('daan-note').value = '';
  fillCashWallet('daan-wallet', 'city');
  openModal('modal-add-daan');
}

async function saveDaanEntry() {
  const payload = {
    date: document.getElementById('daan-date').value,
    type: document.getElementById('daan-type').value,
    amount: Number(document.getElementById('daan-amount').value),
    section: document.getElementById('daan-section').value.trim(),
    note: document.getElementById('daan-note').value.trim(),
    walletId: document.getElementById('daan-wallet').value
  };
  if (!payload.date) return toast('Date required', 'error');
  if (!(payload.amount > 0)) return toast('Enter a valid amount', 'error');
  const btn = document.getElementById('save-daan-btn');
  btn.disabled = true; btn.textContent = 'Saving...';
  try {
    await daanLoanServiceOrThrow().addDaan(payload);
    toast('Daan entry saved', 'success');
    closeModal('modal-add-daan');
    await loadDaanPage();
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed to save daan entry', 'error');
  } finally {
    btn.disabled = false; btn.textContent = 'Save Entry';
  }
}

async function loadLoansPage() {
  const summaryEl = document.getElementById('loans-summary');
  const balancesEl = document.getElementById('loans-balances');
  const contentEl = document.getElementById('loans-content');
  if (!summaryEl || !balancesEl || !contentEl) return;
  const L = daanLoanLabels();
  contentEl.innerHTML = `<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Loading ${escapeHTML(L.loan)}...</div>`;
  try {
    const svc = daanLoanServiceOrThrow();
    const [summary, balances, entries] = await Promise.all([
      svc.summary(), svc.loanBalances(), svc.listLoans(100)
    ]);
    const s = summary || {};
    summaryEl.innerHTML = `
      <div class="budget-summary-grid">
        ${daanLoanSummaryCard(L.receivable, s.loan_receivable)}
        ${daanLoanSummaryCard(L.payable, s.loan_payable, Number(s.loan_payable || 0) > 0)}
        ${daanLoanSummaryCard('Net', s.loan_net, Number(s.loan_net || 0) < 0)}
      </div>
      <p class="budget-card-meta" style="margin:0 0 14px;">Receivable counts as asset, payable as liability in net worth. / পাওনা সম্পদ, দেনা দায় হিসেবে নেট ওয়ার্থে যোগ হয়।</p>`;
    balancesEl.innerHTML = balances.filter(b=>Number(b.net||0)!==0).length
      ? `<section class="budget-section"><div class="budget-section-title">Per Person / ব্যক্তি অনুযায়ী</div>
          <div class="budget-card-grid">${balances.filter(b=>Number(b.net||0)!==0).map(b => `
            <div class="budget-card">
              <div class="budget-card-top"><div class="budget-card-name">${escapeHTML(b.person_name || '')}</div>
              <strong class="${Number(b.net || 0) >= 0 ? 'amt-pos' : 'amt-neg'}">${fmtCurrency(b.net || 0)}</strong></div>
              <div class="budget-amount-row">
                <div><span>${escapeHTML(L.receivable)}</span><strong>${fmtCurrency(b.owed_to_you || 0)}</strong></div>
                <div><span>${escapeHTML(L.payable)}</span><strong>${fmtCurrency(b.you_owe || 0)}</strong></div>
              </div>
            </div>`).join('')}</div></section>`
      : '';
    contentEl.innerHTML = entries.length
      ? `<section class="budget-section"><div class="budget-section-title">Entries</div>
          <div class="budget-card-grid">${entries.map(e => daanLoanEntryRow(
            e.entry_date, `${e.person_name || ''} — ${loanTypeLabel(e.entry_type)}`,
            e.note || '', e.amount,
            e.entry_type === 'repayment' || e.entry_type === 'borrowed')).join('')}</div></section>`
      : emptyStateHTML('fa-handshake', 'No loan entries yet',
          'Record money you lent or borrowed, person by person.',
          '<button class="btn-primary btn-sm" onclick="openLoanForm()"><i class="fa-solid fa-plus"></i> Add Loan Entry</button>');
  } catch (error) {
    summaryEl.innerHTML = ''; balancesEl.innerHTML = '';
    contentEl.innerHTML = emptyStateHTML('fa-triangle-exclamation', 'Unable to load loans',
      error && error.message ? error.message : 'Please try again. If this is new, apply the daan/loan migration first.');
  }
}

function openLoanForm() {
  document.getElementById('loan-person').value = '';
  document.getElementById('loan-date').value = localDateString(new Date());
  document.getElementById('loan-type').value = 'lent';
  document.getElementById('loan-amount').value = '';
  document.getElementById('loan-note').value = '';
  fillCashWallet('loan-wallet', '');
  openModal('modal-add-loan');
}

async function saveLoanEntry() {
  const payload = {
    person: document.getElementById('loan-person').value.trim(),
    date: document.getElementById('loan-date').value,
    type: document.getElementById('loan-type').value,
    amount: Number(document.getElementById('loan-amount').value),
    note: document.getElementById('loan-note').value.trim(),
    walletId: document.getElementById('loan-wallet').value
  };
  if (!payload.person) return toast('Person name required', 'error');
  if (!payload.date) return toast('Date required', 'error');
  if (!(payload.amount > 0)) return toast('Enter a valid amount', 'error');
  const btn = document.getElementById('save-loan-btn');
  btn.disabled = true; btn.textContent = 'Saving...';
  try {
    await daanLoanServiceOrThrow().addLoan(payload);
    toast('Loan entry saved', 'success');
    closeModal('modal-add-loan');
    await loadLoansPage();
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed to save loan entry', 'error');
  } finally {
    btn.disabled = false; btn.textContent = 'Save Entry';
  }
}

function renderApiKeys(keys) {
  const el = document.getElementById('api-keys-content');
  if (!el) return;
  el.innerHTML = keys.length
    ? `<div class="budget-card-grid">${keys.map(k => `
        <div class="budget-card">
          <div class="budget-card-top">
            <div>
              <div class="budget-card-name">${escapeHTML(k.label || 'API key')}</div>
              <div class="budget-card-meta">${k.is_active ? 'Active' : 'Revoked'}${k.last_used_at ? ` · Last used ${escapeHTML(String(k.last_used_at).slice(0, 10))}` : ' · Never used'}</div>
            </div>
            ${k.is_active ? `<button class="row-action-btn" title="Revoke" onclick="revokeApiKeyUI('${escapeHTML(k.id)}')"><i class="fa-solid fa-ban"></i></button>` : ''}
          </div>
        </div>`).join('')}</div>`
    : emptyStateHTML('fa-key', 'No API keys yet',
        'Create a key to add expense, income, daan or loan entries from outside the app. The raw key is shown only once.');
}

function openApiKeyForm() {
  document.getElementById('api-key-label').value = '';
  document.getElementById('api-key-result').style.display = 'none';
  document.getElementById('api-key-raw').value = '';
  openModal('modal-api-key');
}

async function createApiKeyUI() {
  const label = document.getElementById('api-key-label').value.trim();
  const btn = document.getElementById('create-api-key-btn');
  btn.disabled = true; btn.textContent = 'Creating...';
  try {
    const raw = await daanLoanServiceOrThrow().createApiKey(label);
    document.getElementById('api-key-raw').value = raw || '';
    document.getElementById('api-key-result').style.display = 'block';
    toast('API key created — copy it now, it will not be shown again', 'success');
    renderApiKeys(await daanLoanServiceOrThrow().listApiKeys().catch(() => []));
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed to create API key', 'error');
  } finally {
    btn.disabled = false; btn.textContent = 'Create Key';
  }
}

async function revokeApiKeyUI(id) {
  if (!confirm('Revoke this API key? Entries using it will stop working.')) return;
  try {
    await daanLoanServiceOrThrow().revokeApiKey(id);
    toast('API key revoked', 'success');
    renderApiKeys(await daanLoanServiceOrThrow().listApiKeys().catch(() => []));
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed to revoke API key', 'error');
  }
}

/* ════ ASSET DETAIL MODAL ════ */
function renderAssetDetail(d) {
  const a = d.asset;
  document.getElementById('ad-title').textContent = a.name;
  const directExpense = a.directExpense == null ? null : Number(a.directExpense);
  const allocatedExpense = a.allocatedExpense == null ? null : Number(a.allocatedExpense);
  const totalExpense = a.totalExpense == null ? null : Number(a.totalExpense);
  const profit = a.profit == null ? null : Number(a.profit);
  const roi = a.rawROI == null ? null : Number(a.rawROI);
  const positionRows = a.isMarketAsset ? `
      <div class="report-list-item"><span>Quantity</span><span>${a.quantity}</span></div>
      <div class="report-list-item"><span>Unit Cost</span><span>BDT ${fmt(a.unitCost || 0)}</span></div>
      <div class="report-list-item"><span>Market Price</span><span>BDT ${fmt(a.marketPrice || 0)}</span></div>
    ` : '';

  document.getElementById('ad-body').innerHTML = `
    <div class="ad-stat-row">
      <div class="ad-stat"><div class="ad-stat-val">BDT ${fmt(a.currentValue)}</div><div class="ad-stat-label">Current Value</div></div>
      <div class="ad-stat"><div class="ad-stat-val">BDT ${fmt(a.purchaseValue)}</div><div class="ad-stat-label">Purchase Value</div></div>
      <div class="ad-stat"><div class="ad-stat-val">${fmtPerformanceMoney(totalExpense)}</div><div class="ad-stat-label">Total Expense</div></div>
      <div class="ad-stat"><div class="ad-stat-val" style="color:${profit == null ? '#94A3B8' : (profit >= 0 ? '#22C55E' : '#EF4444')}">${fmtPerformanceMoney(profit)}</div><div class="ad-stat-label">Profit</div></div>
      <div class="ad-stat"><div class="ad-stat-val" style="color:${roi == null ? '#94A3B8' : (roi >= 0 ? '#22C55E' : '#EF4444')}">${formatROI(roi)}</div><div class="ad-stat-label">ROI</div></div>
    </div>
    <div class="card-panel" style="margin-bottom:16px;padding:16px;">
      <div class="report-list-item"><span>Acquisition Mode</span><span>${a.acquisitionMode || 'imported'}</span></div>
      <div class="report-list-item"><span>Funding Wallet</span><span>${a.fundingWalletName || 'Not derivable'}</span></div>
      <div class="report-list-item"><span>Custody Wallet</span><span>${a.custodyWalletName || 'Not assigned'}</span></div>
      ${positionRows}
      <div class="report-list-item"><span>Direct Expense</span><span>${fmtPerformanceMoney(directExpense)}</span></div>
      <div class="report-list-item"><span>Allocated Expense</span><span>${fmtPerformanceMoney(allocatedExpense)}</span></div>
      <div class="report-list-item"><span>Total Expense</span><span>${fmtPerformanceMoney(totalExpense)}</span></div>
      <div class="report-list-item"><span>Purchase Value</span><span>BDT ${fmt(a.purchaseValue)}</span></div>
      <div class="report-list-item"><span>Current Value</span><span>BDT ${fmt(a.currentValue)}</span></div>
      <div class="report-list-item"><span>Profit</span><span style="color:${profit == null ? '#94A3B8' : (profit >= 0 ? '#22C55E' : '#EF4444')}">${fmtPerformanceMoney(profit)}</span></div>
      <div class="report-list-item"><span>ROI</span><span style="color:${roi == null ? '#94A3B8' : (roi >= 0 ? '#22C55E' : '#EF4444')}">${formatROI(roi)}</span></div>
      <div class="report-list-item"><span>Annualized ROI</span><span>${formatROI(a.annualizedReturn)}</span></div>
      <div class="report-list-item"><span>Income Yield</span><span>${formatROI(a.incomeYield)}</span></div>
      <div class="report-list-item"><span>Realized Gain</span><span>${a.realizedGain == null ? 'Not Yet Available' : 'BDT ' + fmt(a.realizedGain)}</span></div>
      <div class="report-list-item"><span>Unrealized Gain</span><span>${a.unrealizedGain == null ? 'Not Yet Available' : 'BDT ' + fmt(a.unrealizedGain)}</span></div>
      <div class="report-list-item"><span>Calculation Version</span><span>${escapeHTML(a.calculationVersion || 'Unavailable')}</span></div>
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
function renderReport(r) {
  document.getElementById('report-content').innerHTML = `
    <div class="report-hero">
      <div style="font-size:13px;opacity:.8;">${r.period} Report</div>
      <div style="font-size:32px;font-weight:800;margin-top:6px;">${fmtCurrency(r.netWorth)}</div>
      <div style="font-size:13px;opacity:.8;">Canonical balance sheet as of period end</div>
    </div>
    <div class="report-stat-grid">
      <div class="report-stat"><div class="report-stat-val" style="color:#22C55E;">${fmtCurrency(r.income, { space: false })}</div><div class="report-stat-label">Income</div></div>
      <div class="report-stat"><div class="report-stat-val" style="color:#EF4444;">${fmtCurrency(r.expense, { space: false })}</div><div class="report-stat-label">Expenses</div></div>
      <div class="report-stat"><div class="report-stat-val" style="color:${r.netCashFlow>=0?'#22C55E':'#EF4444'}">${fmtCurrency(r.netCashFlow, { space: false })}</div><div class="report-stat-label">Net Cash Flow</div></div>
      <div class="report-stat"><div class="report-stat-val">${fmtCurrency(r.passiveIncome, { space: false })}</div><div class="report-stat-label">Passive Income</div></div>
    </div>
    <div class="report-stat-grid">
      <div class="report-stat"><div class="report-stat-val">${fmtCurrency(r.totalAssets, { space: false })}</div><div class="report-stat-label">Total Assets</div></div>
      <div class="report-stat"><div class="report-stat-val">${fmtCurrency(r.totalLiabilities, { space: false })}</div><div class="report-stat-label">Total Liabilities</div></div>
      <div class="report-stat"><div class="report-stat-val">${fmtCurrency(r.liquidAssets, { space: false })}</div><div class="report-stat-label">Liquid Assets</div></div>
      <div class="report-stat"><div class="report-stat-val">${fmtCurrency(r.illiquidAssets, { space: false })}</div><div class="report-stat-label">Illiquid Assets</div></div>
    </div>
    <div class="dash-row">
      <div class="card-panel">
        <div class="panel-header"><span class="panel-title">Income Performance Ranking</span></div>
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
        ${r.brokerExposure && r.brokerExposure.length ? r.brokerExposure.map(w=>`<div class="report-list-item"><span>${escapeHTML(w.name)}</span><span>Cash ${fmtCurrency(w.cashBalance, { space: false })} · Held ${fmtCurrency(w.custodyCurrentValue, { space: false })}</span></div>`).join('') : '<div class="empty-state">No broker or custody exposure yet</div>'}
      </div>
      <div class="card-panel">
        <div class="panel-header"><span class="panel-title">Custody Holdings</span></div>
        ${r.custodyWallets && r.custodyWallets.length ? r.custodyWallets.map(w=>`<div class="report-list-item"><span>${escapeHTML(w.name)}</span><span>${w.custodyAssetCount} assets · ${fmtCurrency(w.custodyCurrentValue, { space: false })}</span></div>`).join('') : '<div class="empty-state">No custody-linked holdings yet</div>'}
      </div>
    </div>
    <div class="card-panel">
      <div class="panel-header"><span class="panel-title">Summary</span></div>
      <div class="report-list-item"><span>Total Transactions</span><span>${r.transactionCount}</span></div>
      <div class="report-list-item"><span>Canonical Profit</span><span>${fmtCurrency(r.performanceSummary ? r.performanceSummary.rawProfit : 0, { space: false })}</span></div>
      <div class="report-list-item"><span>Canonical ROI</span><span>${r.performanceSummary && r.performanceSummary.rawROI != null ? Number(r.performanceSummary.rawROI).toFixed(2) + '%' : 'Not Yet Available'}</span></div>
      <div class="report-list-item"><span>Calculation Version</span><span>${escapeHTML(r.calculationVersion || 'Unavailable')}</span></div>
      <div class="report-list-item"><span>Custody Exceptions</span><span>${r.custodyExceptions ? r.custodyExceptions.length : 0}</span></div>
      ${r.custodyExceptions && r.custodyExceptions.length ? r.custodyExceptions.map(a=>`<div class="report-list-item"><span>${a.name}</span><span>${a.categoryName} · ${fmtCurrency(a.currentValue, { space: false })}</span></div>`).join('') : ''}
    </div>
    <div class="card-panel">
      <div class="panel-header"><span class="panel-title">Net Worth Timeline</span></div>
      ${r.netWorthTimeline && r.netWorthTimeline.length ? r.netWorthTimeline.slice(-12).map(point=>`<div class="report-list-item"><span>${escapeHTML(point.snapshotDate || point.periodStart || '')}</span><span>${fmtCurrency(point.netWorth, { space: false })}</span></div>`).join('') : '<div class="empty-state">No captured historical snapshots for this period</div>'}
    </div>
  `;
}

/* ════ BACKUP/EXPORT ════ */

/* ════ ANALYTICS PAGE ════ */
let _anCharts = {};
function loadAnalyticsPage() { loadAnalytics(180); }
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
  } else showChartEmptyState('an-chart-expense', '<i class="fa-solid fa-receipt"></i>' + emptyStateInner('No expense data', 'Expense breakdown appears after expense or maintenance-fee transactions. Purchases and withdrawals remain Cash Flow activity.'));

  // Asset Ranking
  document.getElementById('an-asset-ranking').innerHTML = d.ranking.length
    ? d.ranking.map((a,i)=>`
      <div class="rank-item">
        <div class="rank-num">${i+1}</div>
        <div class="rank-info"><div class="rank-name">${a.name}</div><div class="rank-sub">${a.category} · Profit ৳${fmt(a.value)}</div></div>
        <div class="rank-val" style="color:${a.rawROI == null ? '#94A3B8' : (a.rawROI >= 0 ? '#22C55E' : '#EF4444')}">${formatROI(a.rawROI, { signed: true })}</div>
      </div>`).join('')
    : emptyStateHTML('fa-chart-bar', 'No asset ranking yet', 'Add assets to compare performance here.', '<button class="btn-secondary btn-sm" onclick="openAssetForm(\'\')"><i class="fa-solid fa-plus"></i> Add Asset</button>');

  // Wallet Ranking
  document.getElementById('an-wallet-ranking').innerHTML = d.walletRank.length
    ? d.walletRank.map((w,i)=>`
      <div class="rank-item">
        <div class="rank-num">${i+1}</div>
        <div class="rank-info"><div class="rank-name">${escapeHTML(w.name)}</div><div class="rank-sub">${escapeHTML(w.type)}</div></div>
        <div class="rank-val">৳${fmt(w.balance)}</div>
      </div>`).join('')
    : emptyStateHTML('fa-wallet', 'No wallet ranking yet', 'Create a wallet to see cash and account balances here.', '<button class="btn-secondary btn-sm" onclick="openModal(\'modal-add-wallet\')"><i class="fa-solid fa-plus"></i> Add Wallet</button>');

  document.getElementById('an-income-ranking').innerHTML = d.incomeRanking && d.incomeRanking.length
    ? d.incomeRanking.map(item => `<div class="rank-item"><div class="rank-num">${item.rank}</div><div class="rank-info"><div class="rank-name">${escapeHTML(item.name)}</div><div class="rank-sub">Income ${fmtCurrency(item.passiveIncome, { space: false })} · Expenses ${fmtCurrency(item.totalExpense, { space: false })}</div></div><div class="rank-val" style="color:${item.netIncome >= 0 ? '#22C55E' : '#EF4444'}">${fmtCurrency(item.netIncome, { space: false })}</div></div>`).join('')
    : emptyStateHTML('fa-hand-holding-dollar', 'No income performance yet', 'Dividend, interest, profit, and governed asset expenses will appear here.');
}

function destroyChart(key) {
  if (_anCharts[key]) { _anCharts[key].destroy(); _anCharts[key]=null; }
}

/* Supabase override layer */
function showErr(id,msg){const e=document.getElementById(id);if(e){e.textContent=msg;e.style.display='block';}}
function hideErr(id){const e=document.getElementById(id);if(e)e.style.display='none';}
function showSuccess(id,msg){const e=document.getElementById(id);if(e){e.textContent=msg;e.style.display='block';}}
function hideSuccess(id){const e=document.getElementById(id);if(e)e.style.display='none';}

function isValidEmail(email){
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

function getPasswordResetRedirectUrl(){
  const resetPath = 'reset-password.html';
  const current = window.location.href.split('#')[0].split('?')[0];
  return new URL(resetPath, current).toString();
}

function pageFromHash(){
  const name = location.hash.slice(1);
  return /^[a-z-]+$/.test(name) && document.getElementById('page-' + name) ? name : '';
}
window.addEventListener('popstate', () => {
  if (document.getElementById('app-wrapper').classList.contains('show')) showPage(pageFromHash() || 'dashboard');
});

function showAuthScreen(id){
  document.querySelectorAll('.auth-screen').forEach(screen => screen.classList.remove('show'));
  const target = document.getElementById(id);
  if(target) target.classList.add('show');
}

function showForgotPassword(event){
  if(event) event.preventDefault();
  if(_authMode === 'signup') toggleAuthMode();
  hideErr('err-auth');
  hideErr('err-reset');
  hideSuccess('reset-success');
  const loginEmail = document.getElementById('inp-email');
  const resetEmail = document.getElementById('reset-email');
  if(loginEmail && resetEmail) resetEmail.value = loginEmail.value.trim();
  showAuthScreen('s-forgot');
  if(resetEmail) resetEmail.focus();
}

function showSignIn(event){
  if(event) event.preventDefault();
  hideErr('err-reset');
  hideSuccess('reset-success');
  showAuthScreen('s-pass');
}

let _deleteAccountIdentityVerified = false;

function resetDeleteAccountFlow(){
  _deleteAccountIdentityVerified = false;
  ['delete-current-password','delete-confirm-text'].forEach(id => {
    const el = document.getElementById(id);
    if(el) el.value = '';
  });
  const finalBtn = document.getElementById('btn-final-delete-account');
  if(finalBtn) {
    finalBtn.disabled = false;
    finalBtn.textContent = 'Delete Permanently';
  }
  hideErr('delete-account-error');
  hideErr('delete-final-error');
  hideSuccess('delete-account-success');
  hideSuccess('delete-final-success');
}

function openDeleteAccountFlow(){
  resetDeleteAccountFlow();
  openModal('modal-delete-account');
}

async function prepareAccountDeletionConfirmation(){
  const password = document.getElementById('delete-current-password').value;
  const confirmText = document.getElementById('delete-confirm-text').value;
  const btn = document.getElementById('btn-confirm-delete-identity');
  hideErr('delete-account-error');
  hideSuccess('delete-account-success');
  if(!password) return showErr('delete-account-error','Enter your current password');
  if(confirmText !== 'DELETE') return showErr('delete-account-error','Type DELETE exactly to continue');

  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span>Verifying...';
  try {
    await window.wealthSupabase.verifyCurrentPassword(password);
    _deleteAccountIdentityVerified = true;
    openModal('modal-delete-final-warning');
  } catch(error) {
    _deleteAccountIdentityVerified = false;
    showErr('delete-account-error', error && error.message ? error.message : 'Unable to verify account deletion request');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Verify & Continue';
  }
}

async function finalDeleteAccount(){
  if(!_deleteAccountIdentityVerified) {
    closeModal('modal-delete-final-warning');
    return showErr('delete-account-error','Verify your current password and type DELETE before deleting your account');
  }
  const btn = document.getElementById('btn-final-delete-account');
  hideErr('delete-final-error');
  hideSuccess('delete-final-success');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span>Deleting account...';
  try {
    showSuccess('delete-final-success','Deleting stored files...');
    await window.wealthSupabase.deleteCurrentUserStorageFiles();
    showSuccess('delete-final-success','Deleting account data...');
    await window.wealthSupabase.deleteCurrentUserAccount();
    localStorage.clear();
    sessionStorage.clear();
    _userId = '';
    _userName = '';
    _theme = 'dark';
    _profileData = null;
    _profileAvatarFile = null;
    window.location.href = 'index.html';
  } catch(error) {
    btn.disabled = false;
    btn.textContent = 'Delete Permanently';
    showErr('delete-final-error', error && error.message ? error.message : 'Account deletion failed. No database deletion was completed.');
  }
}

let _otpEmail = '';
function showSignupOtp(email){
  _otpEmail = email;
  document.getElementById('signup-otp').value = '';
  document.getElementById('otp-hint').textContent = 'Enter the code sent to ' + email;
  hideErr('err-otp');
  showAuthScreen('s-otp');
}
async function verifySignupOtp(){
  const code = document.getElementById('signup-otp').value.trim();
  if(!code) return showErr('err-otp','Enter the code from your email');
  try {
    await window.wealthSupabase.verifyOtp(_otpEmail, code, 'email');
    window.location.reload();
  } catch(error) {
    showErr('err-otp','That code is wrong or has expired. Try again or resend it.');
  }
}
async function resendSignupOtp(){
  const btn = document.getElementById('btn-resend-otp');
  btn.disabled = true;
  try {
    await window.wealthSupabase.resendSignupOtp(_otpEmail);
    toast('A new code has been sent','success');
  } catch(error) {
    showErr('err-otp','Could not resend yet. Wait a minute and try again.');
  }
  setTimeout(() => { btn.disabled = false; }, 60000);
}

function toggleAuthMode(event){
  if(event) event.preventDefault();
  _authMode = _authMode === 'login' ? 'signup' : 'login';
  const signup = _authMode === 'signup';
  document.getElementById('auth-name-group').style.display = signup ? 'block' : 'none';
  document.getElementById('auth-subtitle').textContent = signup ? 'Create your Wealth OS account' : 'Sign in to your wealth dashboard';
  document.getElementById('btn-login').textContent = signup ? 'Create Account' : 'Sign In';
  document.getElementById('btn-auth-toggle').textContent = signup ? 'Back To Sign In' : 'Create Account';
  const forgot = document.getElementById('btn-forgot-password');
  if(forgot) forgot.style.display = signup ? 'none' : 'block';
  hideErr('err-auth');
}

function clearAuthForm(){
  ['inp-name','inp-email','inp-pass'].forEach(id => {
    const el = document.getElementById(id);
    if(el) el.value = '';
  });
}

function renderAvatar(targetId, profile){
  const target = document.getElementById(targetId);
  if(!target) return;
  const name = (profile && profile.full_name) || _userName || 'User';
  const avatarUrl = profile && profile.avatar_url ? profile.avatar_url : '';
  if(avatarUrl) {
    target.innerHTML = `<img src="${avatarUrl}" alt="${name}">`;
  } else {
    target.textContent = (name || 'U')[0].toUpperCase();
  }
}

function applyProfileHeader(profile){
  _profileData = profile || _profileData;
  _userName = (_profileData && _profileData.full_name) || _userName || 'User';
  sessionStorage.setItem('wos_name', _userName);
  const nameEl = document.getElementById('user-name-display');
  if(nameEl) nameEl.textContent = _userName;
  renderAvatar('user-avatar', _profileData);
}

function resetProfileMessages(){
  hideErr('profile-error');
  hideErr('password-error');
  hideSuccess('profile-success');
  hideSuccess('password-success');
}

function fillProfileForm(profile){
  const p = profile || {};
  document.getElementById('profile-full-name').value = p.full_name || '';
  document.getElementById('profile-email').value = p.email || '';
  document.getElementById('profile-phone').value = p.phone_number || '';
  document.getElementById('profile-address').value = p.address || '';
  document.getElementById('profile-dob').value = p.date_of_birth || '';
  document.getElementById('profile-occupation').value = p.occupation || '';
  document.getElementById('profile-bio').value = p.bio || '';
  document.getElementById('profile-picture-input').value = '';
  _profileAvatarFile = null;
  renderAvatar('profile-avatar-preview', p);
}

async function openProfileCenter(){
  try {
    resetProfileMessages();
    const profile = await window.wealthSupabase.getCurrentProfile(true);
    _profileData = profile;
    fillProfileForm(profile);
    renderProfileAchievementHistory();
    openModal('modal-profile-center');
  } catch(error) {
    toast(error && error.message ? error.message : 'Unable to open profile', 'error');
  }
}

function previewProfilePicture(){
  const input = document.getElementById('profile-picture-input');
  const file = input && input.files ? input.files[0] : null;
  hideErr('profile-error');
  if(!file) return;
  if(!String(file.type || '').match(/^image\//)) {
    input.value = '';
    _profileAvatarFile = null;
    showErr('profile-error','Choose an image file');
    return;
  }
  if(file.size > 5 * 1024 * 1024) {
    input.value = '';
    _profileAvatarFile = null;
    showErr('profile-error','Profile picture must be under 5 MB');
    return;
  }
  _profileAvatarFile = file;
  const preview = document.getElementById('profile-avatar-preview');
  if(preview) preview.innerHTML = `<img src="${URL.createObjectURL(file)}" alt="Profile preview">`;
}

async function saveProfileCenter(){
  const btn = document.getElementById('btn-save-profile');
  const fullName = document.getElementById('profile-full-name').value.trim();
  resetProfileMessages();
  if(!fullName) return showErr('profile-error','Full name is required');

  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span>Saving profile...';
  try {
    let avatarPath = _profileData && _profileData.avatar_path ? _profileData.avatar_path : '';
    if(_profileAvatarFile) {
      const upload = await window.wealthSupabase.uploadProfilePicture(_profileAvatarFile);
      avatarPath = upload.path;
    }
    const profile = await window.wealthSupabase.updateProfile({
      fullName: fullName,
      phoneNumber: document.getElementById('profile-phone').value,
      address: document.getElementById('profile-address').value,
      dateOfBirth: document.getElementById('profile-dob').value,
      occupation: document.getElementById('profile-occupation').value,
      bio: document.getElementById('profile-bio').value,
      avatarPath: avatarPath
    });
    _profileAvatarFile = null;
    applyProfileHeader(profile);
    fillProfileForm(profile);
    evaluateEngagementFeatures(_dashData);
    showSuccess('profile-success','Profile saved.');
    toast('Profile updated','success');
  } catch(error) {
    showErr('profile-error', error && error.message ? error.message : 'Unable to save profile');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Save Profile';
  }
}

async function changeProfilePassword(){
  const currentPassword = document.getElementById('profile-current-password').value;
  const newPassword = document.getElementById('profile-new-password').value;
  const confirmPassword = document.getElementById('profile-confirm-password').value;
  const btn = document.getElementById('btn-change-password');
  hideErr('password-error');
  hideSuccess('password-success');
  if(!currentPassword) return showErr('password-error','Enter your current password');
  if(!newPassword || newPassword.length < 8) return showErr('password-error','New password must be at least 8 characters');
  if(newPassword !== confirmPassword) return showErr('password-error','Passwords do not match');

  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span>Changing password...';
  try {
    await window.wealthSupabase.changePassword(currentPassword, newPassword);
    ['profile-current-password','profile-new-password','profile-confirm-password'].forEach(id => {
      const el = document.getElementById(id);
      if(el) el.value = '';
    });
    showSuccess('password-success','Password changed.');
  } catch(error) {
    showErr('password-error', error && error.message ? error.message : 'Unable to change password');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Change Password';
  }
}

function showLoggedOutState(){
  document.getElementById('app-wrapper').classList.remove('show');
  document.getElementById('auth-wrapper').style.display = 'flex';
  showAuthScreen('s-pass');
}

async function sendPasswordReset(event){
  if(event) event.preventDefault();
  const emailEl = document.getElementById('reset-email');
  const btn = document.getElementById('btn-send-reset');
  const email = emailEl ? emailEl.value.trim() : '';
  hideErr('err-reset');
  hideSuccess('reset-success');
  if(!isValidEmail(email)) return showErr('err-reset','Enter a valid email address');

  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span>Sending link...';
  try {
    await window.wealthSupabase.sendPasswordResetEmail(email, getPasswordResetRedirectUrl());
    showSuccess('reset-success','Password reset link sent.');
  } catch(error) {
    showErr('err-reset','Unable to send reset link. Try again in a moment.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Send Reset Link';
  }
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
        showSignupOtp(email);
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
    if (/not confirmed/i.test(error && error.message)) showSignupOtp(email);
    else showErr('err-auth', error && error.message ? error.message : 'Authentication failed');
  }
}

function bootApp(profile){
  if(profile){
    _profileData = profile;
    _userId = profile.id;
    _userName = profile.full_name || 'User';
    _theme = localStorage.getItem('wealthos_theme_mode_' + profile.id) || profile.theme || 'dark';
    sessionStorage.setItem('wos_uid',_userId);
    sessionStorage.setItem('wos_name',_userName);
    sessionStorage.setItem('wos_theme',_theme);
  } else {
    _userId=sessionStorage.getItem('wos_uid')||_userId;
    _userName=sessionStorage.getItem('wos_name')||_userName;
    _theme=sessionStorage.getItem('wos_theme')||localStorage.getItem(themePrefsKey())||'dark';
  }
  document.getElementById('auth-wrapper').style.display='none';
  document.getElementById('app-wrapper').classList.add('show');
  applyProfileHeader(_profileData);
  applyTheme(_theme);
  loadFeaturePrefs();
  applyFeatureVisibility();
  syncFeaturePrefsFromDb();
  renderSettingsPage();
  updateTopbarDate();
  checkMobile();
  showPage(pageFromHash() || 'dashboard');
  setTimeout(()=>{if(typeof maybeShowNotificationOnboarding==='function')maybeShowNotificationOnboarding();},500);
}

function toggleTheme(){
  const next=_theme==='dark'?'light':'dark';
  setThemeMode(next);
}

function setThemeMode(mode){
  applyTheme(mode);
  localStorage.setItem(themePrefsKey(), mode);
  if(_userId && mode !== 'system') window.wealthData.saveTheme(mode).catch(()=>toast('Theme sync failed','error'));
}

function setNumberDisplayMode(mode){
  if(!window.wealthNumberFormat)return;
  window.wealthNumberFormat.setPreference(mode);
  updateNumberDisplayControl();
  const active=document.querySelector('.page.active');
  const page=active?active.id.replace('page-',''):'settings';
  toast(`Number display: ${mode==='full'?'Full Numbers':mode==='compact'?'Compact':'Auto'}`,'success');
  showPage(page);
}

function confirmLogout(){doLogout();}

async function doLogout(){
  try{await window.wealthSupabase.signOut();}catch(e){} localStorage.clear();
  sessionStorage.clear();
  _userId = "";
  _userName = "";
  _theme = "dark";
  _profileData = null;
  _profileAvatarFile = null;
  _featurePrefs = {};
  _backupPrefs = null;
  clearAuthForm();
  hideErr('err-auth');
  showLoggedOutState();
  toast('Logged out','info');
  setTimeout(() => { window.location.href = 'index.html'; }, 100);
}

let _dashSeq = 0;
async function loadDashboard() {
  const seq = ++_dashSeq;
  try {
    const results = await Promise.all([window.wealthData.getDashboardData(),window.wealthPortfolio.getDashboardDrilldowns().catch(e => { console.warn('dashboard drilldown failed', e); return null; }),
      window.wealthDaanLoanService.summary().catch(e => { console.warn('loan summary failed', e); return null; })]);
    const data = results[0];
    if (seq !== _dashSeq) return;
    if (data.error) { toast('Dashboard error: ' + data.error, 'error'); return; }
    data.dashboardDrilldown = results[1];
    // Lent money leaves cash but is still yours: count receivable minus payable.
    if (results[2]) data.kpi.netWorth = Number(data.kpi.netWorth || 0) + Number(results[2].loan_net || 0);
    _dashData = data;
    renderDashboard(data);
    await loadFinancialProductsInsights('dashboard');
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
  if (payload.transactionDate > new Date().toLocaleDateString('en-CA')) return toast('Date cannot be in the future. Use Recurring for planned entries.', 'error');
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
    toast('Create a financial account before recording transactions','info');
    showPage('wallets');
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
    const data = window.wealthFinancialAccounts
      ? await window.wealthFinancialAccounts.getFinancialAccountsDetailed()
      : await window.wealthData.getWalletsDetailed();
    if (data.error) { toast(data.error,'error'); return; }
    renderWallets(data);
    loadWalletsForSelects();
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed to load wallets','error');
  }
}

function renderWallets(list) {
  if (!list.length) {
    document.getElementById('wallets-grid').innerHTML = emptyStateHTML('fa-building-columns', 'Create your first account', 'Add a savings, cash, mobile financial service, or broker account before recording assets and transactions.', '<button class="btn-primary btn-sm" onclick="openModal(\'modal-add-wallet\')"><i class="fa-solid fa-plus"></i> Add Account</button>', 'grid-column:1/-1;');
    return;
  }
  document.getElementById('wallets-grid').innerHTML = list.map(renderWalletSummaryCard).join('');
}

async function saveFinancialAccount() {
  const payload = {
    name: document.getElementById('wallet-name').value.trim(),
    accountType: document.getElementById('wallet-type').value,
    openingBalance: document.getElementById('wallet-balance').value || 0,
    currencyCode: 'BDT',
    notes: document.getElementById('wallet-notes').value
  };
  if (!window.wealthFinancialAccounts) return toast('Financial Account service is unavailable','error');
  const validation = window.wealthFinancialAccounts.validateAccountPayload(payload);
  if (!validation.valid) return toast(validation.errors[0], 'error');
  try {
    const r = await window.wealthFinancialAccounts.createFinancialAccount(validation.value);
    if (r.success) {
      toast('Financial account added','success');
      closeModal('modal-add-wallet');
      ['wallet-name','wallet-balance','wallet-notes'].forEach(id=>document.getElementById(id).value='');
      _wallets = [];
      loadWalletsForSelects();
      loadWalletsPage();
      _dashData = null;
    } else toast(r.message||'Failed','error');
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed to create financial account','error');
  }
}

/* CONTRACT ENGINE */
let _contractsData = [];
let _contractFundingAccounts = [];
let _contractWizardStep = 1;
let _productHistoryId = '';

function contractStatusLabel(value) {
  return String(value || 'draft').split('_').map(part => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
}

function renderContractCard(contract) {
  const isDps = contract.contractType === 'dps';
  const primaryLabel = isDps ? 'Deposited' : 'Carrying Value';
  const primaryValue = isDps ? contract.currentDepositedAmount : contract.currentCarryingValue;
  const secondaryLabel = isDps ? 'Remaining' : 'Principal';
  const secondaryValue = isDps
    ? (contract.remainingInstallments == null ? 'Unknown' : `${contract.remainingInstallments} installments`)
    : fmtCurrency(contract.principal || 0);
  const canManage = contract.dataQualityStatus === 'complete' && contract.status === 'active';
  const reality = contract.reality;
  const comparison = reality ? `<div class="contract-metrics">
    <div class="contract-metric"><div class="contract-metric-label">Expected Maturity</div><div class="contract-metric-value">${fmtCurrency(reality.expectedMaturityValue)}</div></div>
    <div class="contract-metric"><div class="contract-metric-label">Current Projection</div><div class="contract-metric-value">${fmtCurrency(reality.currentProjection)}</div></div>
    <div class="contract-metric"><div class="contract-metric-label">Actual Projection</div><div class="contract-metric-value">${fmtCurrency(reality.actualProjection)}</div></div>
    <div class="contract-metric"><div class="contract-metric-label">Difference</div><div class="contract-metric-value">${fmtCurrency(reality.difference)}</div></div>
    <div class="contract-metric"><div class="contract-metric-label">Projection Accuracy</div><div class="contract-metric-value">${reality.projectionAccuracy.toFixed(1)}%</div></div>
    <div class="contract-metric"><div class="contract-metric-label">Deposit Health</div><div class="contract-metric-value">${reality.depositHealthScore.toFixed(1)}%</div></div>
    <div class="contract-metric"><div class="contract-metric-label">Missed Deposits</div><div class="contract-metric-value">${reality.missedDepositCount}</div></div>
    <div class="contract-metric"><div class="contract-metric-label">Early Closure Impact</div><div class="contract-metric-value">${fmtCurrency(reality.earlyClosureImpact)}</div></div>
    <div class="contract-metric"><div class="contract-metric-label">Future Wealth Impact</div><div class="contract-metric-value">${fmtCurrency(reality.futureWealthImpact)}</div></div>
  </div>` : '<div class="contract-form-note">Projection comparison will appear after the v1.1 engine is deployed.</div>';
  return `
    <article class="contract-card">
      <div class="contract-card-top">
        <div>
          <div class="contract-card-type">${escapeHTML(contract.contractTypeName)}</div>
          <div class="contract-card-title">${escapeHTML(contract.name)}</div>
        </div>
        <span class="contract-status ${escapeHTML(contract.status)}">${escapeHTML(contractStatusLabel(contract.status))}</span>
      </div>
      ${contract.dataQualityStatus !== 'complete' ? '<div class="contract-form-note">Imported contract. Contractual terms need review before editing.</div>' : ''}
      <div class="contract-metrics">
        <div class="contract-metric"><div class="contract-metric-label">${primaryLabel}</div><div class="contract-metric-value">${primaryValue == null ? 'Unavailable' : fmtCurrency(primaryValue)}</div></div>
        <div class="contract-metric"><div class="contract-metric-label">${secondaryLabel}</div><div class="contract-metric-value">${secondaryValue}</div></div>
        <div class="contract-metric"><div class="contract-metric-label">Maturity Date</div><div class="contract-metric-value">${contract.maturityDate ? escapeHTML(contract.maturityDate) : 'Needs review'}</div></div>
        <div class="contract-metric"><div class="contract-metric-label">Expected Maturity</div><div class="contract-metric-value">${contract.expectedMaturityAmount == null ? 'Unavailable' : fmtCurrency(contract.expectedMaturityAmount)}</div></div>
      </div>
      <div class="contract-card-type">Projection only · ${contract.expectedProfitRate == null ? 'Rate unavailable' : `${contract.expectedProfitRate}% expected rate`}</div>
      ${comparison}
      ${reality ? `<div class="contract-actions"><button class="btn-secondary btn-sm" onclick="openProductWhatIf('${contract.id}')">What-if Simulator</button></div>` : ''}
      <div class="contract-actions">${contract.status === 'draft' ? `<button class="btn-primary btn-sm" onclick="resumeContractDraft('${contract.id}')">Resume draft</button>` : ''}<button class="btn-secondary btn-sm" onclick="openProductHistory('${contract.id}')">Timeline</button>${contract.status !== 'draft' && contract.dataQualityStatus === 'complete' ? `<button class="btn-secondary btn-sm" onclick="duplicateContract('${contract.id}')">Duplicate</button>` : ''}${contract.status !== 'archived' ? `<button class="btn-secondary btn-sm" onclick="archiveContract('${contract.id}')">Archive</button>` : ''}</div>
      ${canManage ? `<div class="contract-actions">
        <button class="btn-secondary btn-sm" onclick="openContractForm('${contract.contractType}','${contract.id}')">Edit</button>
        <button class="btn-secondary btn-sm" onclick="openContractClosure('${contract.id}')">Close</button>
      </div>` : ''}
    </article>`;
}

let _financialProductReports=null;
let _financialProductReportTab='dps';
function productReportRow(label,value,meta){return `<div class="report-list-item product-report-row"><span><strong>${escapeHTML(label||'Product')}</strong>${meta?`<small>${escapeHTML(meta)}</small>`:''}</span><b>${value}</b></div>`;}
function setProductReportTab(tab,button){_financialProductReportTab=tab;document.querySelectorAll('.product-report-tabs .filter-btn').forEach(x=>x.classList.remove('active'));if(button)button.classList.add('active');renderFinancialProductReport();}
function renderFinancialProductReport(){const target=document.getElementById('financial-products-report-content');const r=_financialProductReports;if(!target||!r)return;
  if(_financialProductReportTab==='dps')target.innerHTML=r.dpsStatements.map(x=>productReportRow(x.name,fmtCurrency(Number(x.actualValue||0)),`${x.institution||'Institution not set'} · ${x.completedDeposits||0} deposits · Maturity ${x.maturityDate||'—'}`)).join('')||'<div class="contract-form-note">No DPS statements for this account.</div>';
  else if(_financialProductReportTab==='fdr')target.innerHTML=r.fdrStatements.map(x=>productReportRow(x.name,fmtCurrency(Number(x.actualValue||0)),`${x.institution||'Institution not set'} · Principal ${fmtCurrency(Number(x.principal||0))} · Maturity ${x.maturityDate||'—'}`)).join('')||'<div class="contract-form-note">No FDR statements for this account.</div>';
  else if(_financialProductReportTab==='deposits')target.innerHTML=r.depositHistory.map(x=>productReportRow(x.productName,fmtCurrency(Number(x.amount||0)),`${x.depositedOn||''} · ${contractStatusLabel(x.status)}`)).join('')||'<div class="contract-form-note">No deposits in the selected report period.</div>';
  else if(_financialProductReportTab==='interest')target.innerHTML=`<div class="product-kpi-grid"><div class="product-kpi"><span>Expected Interest</span><strong>${fmtCurrency(r.interestSummary.expectedInterest)}</strong></div><div class="product-kpi"><span>Actual Interest</span><strong>${fmtCurrency(r.interestSummary.actualInterest)}</strong></div></div>`+r.interestSummary.products.map(x=>productReportRow(x.name,fmtCurrency(Number(x.actualInterest||0)),`Expected ${fmtCurrency(Number(x.expectedInterest||0))}`)).join('');
  else target.innerHTML=r.upcomingMaturities.map(x=>productReportRow(x.name,fmtCurrency(Number(x.expectedValue||0)),`${x.maturityDate||''} · ${Number(x.daysRemaining||0)} days · ${x.autoRenewal?'Auto renewal on':'Manual maturity'}`)).join('')||'<div class="contract-form-note">No upcoming maturities.</div>';
}
async function loadFinancialProductReports(year,month){const target=document.getElementById('financial-products-report-content');if(!window.wealthProductCompletion||!target)return;target.innerHTML='<div class="contract-form-note">Loading Financial Products reports...</div>';try{_financialProductReports=await window.wealthProductCompletion.getReports(year,month);renderFinancialProductReport();}catch(error){target.innerHTML=`<div class="contract-form-note">${escapeHTML(error.message||'Financial Products reports unavailable')}</div>`;}}

function openProductWhatIf(contractId) {
  const contract = _contractsData.find(item => item.id === contractId);
  if (!contract || !contract.reality) return toast('Projection comparison is unavailable', 'info');
  document.getElementById('what-if-contract-id').value = contractId;
  ['what-if-missed','what-if-rate','what-if-penalty'].forEach(id => document.getElementById(id).value = 0);
  document.getElementById('what-if-closure').value = '';
  updateProductWhatIf();
  openModal('modal-product-what-if');
}

function updateProductWhatIf() {
  const contract = _contractsData.find(item => item.id === document.getElementById('what-if-contract-id').value);
  if (!contract || !contract.reality) return;
  const result = window.wealthContracts.simulateProjectionWhatIf(contract.reality, {
    remainingDeposits: contract.remainingInstallments || 0, monthlyDeposit: contract.monthlyInstallment || 0,
    missedFutureDeposits: document.getElementById('what-if-missed').value,
    interestRateChange: document.getElementById('what-if-rate').value,
    additionalPenalty: document.getElementById('what-if-penalty').value,
    earlyClosureValue: document.getElementById('what-if-closure').value
  });
  document.getElementById('what-if-results').innerHTML = `<div><span>Expected</span><strong>${fmtCurrency(result.expectedMaturityValue)}</strong></div><div><span>Simulated Actual</span><strong>${fmtCurrency(result.actualProjection)}</strong></div><div><span>Difference</span><strong>${fmtCurrency(result.difference)}</strong></div><div><span>Accuracy</span><strong>${result.projectionAccuracy.toFixed(1)}%</strong></div><div><span>Future Wealth Impact</span><strong>${fmtCurrency(result.futureWealthImpact)}</strong></div>`;
}

function renderContracts() {
  const target = document.getElementById('contracts-grid');
  if (!_contractsData.length) {
    target.innerHTML = emptyStateHTML('fa-file-signature', 'No contracts yet', 'Add a DPS or Fixed Deposit contract. Existing DPS/FDR assets will remain compatible.', '<button class="btn-primary btn-sm" onclick="openContractForm(\'dps\')"><i class="fa-solid fa-plus"></i> Add DPS</button>', 'grid-column:1/-1;');
    return;
  }
  target.innerHTML = _contractsData.map(renderContractCard).join('');
}

let _productBankingData=null;
function bankingStatusBadge(status){return `<span class="banking-status ${escapeHTML(status)}">${escapeHTML(contractStatusLabel(status))}</span>`;}
function bankingScheduleRow(item){return `<div class="banking-list-row"><div><strong>${escapeHTML(item.name)}</strong><span>${escapeHTML(item.dueDate)} · Installment ${item.sequence}</span></div><b>${fmtCurrency(item.amount)}</b>${bankingStatusBadge(item.status)}</div>`;}
function setProductScheduleView(view){const monthly=view!=='yearly';document.getElementById('product-monthly-schedule').style.display=monthly?'':'none';document.getElementById('product-yearly-schedule').style.display=monthly?'none':'';document.getElementById('product-schedule-monthly-btn').classList.toggle('active',monthly);document.getElementById('product-schedule-yearly-btn').classList.toggle('active',!monthly);}
function renderProductBankingExperience(data){
  const s=data.summary;
  const summaries=[['Products',s.productCount],['Current Value',fmtCurrency(s.currentValue)],['Expected Value',fmtCurrency(s.expectedValue)],['Monthly Commitment',fmtCurrency(s.monthlyCommitment)],['Due Today',s.dueToday],['Missed',s.missed],['Deposit Health',s.averageHealth.toFixed(1)+'%']];
  document.getElementById('product-banking-summary').innerHTML=summaries.map(x=>`<div class="product-kpi"><span>${x[0]}</span><strong>${x[1]}</strong></div>`).join('');
  document.getElementById('product-progress-circles').innerHTML=data.products.map(p=>`<article class="banking-progress-card"><div class="banking-progress-circle" style="--progress:${Math.max(0,Math.min(100,p.depositProgress))}"><span>${p.depositProgress.toFixed(0)}%</span></div><div><div class="contract-card-type">${escapeHTML(contractStatusLabel(p.productType))}</div><h4>${escapeHTML(p.name)}</h4><div class="banking-countdown"><strong>${p.daysRemaining}</strong> days remaining</div><div class="contract-form-note">${p.completedDeposits} paid · ${p.remainingDeposits} remaining · Maturity ${p.maturityProgress.toFixed(0)}%</div></div></article>`).join('')||'<div class="contract-form-note">No active products yet.</div>';
  const timeline=data.upcomingDeposits.map(x=>({type:'deposit',date:x.dueDate,name:x.name,amount:x.amount,status:x.status})).concat(data.upcomingMaturities.map(x=>({type:'maturity',date:x.maturityDate,name:x.name,amount:Number(x.expectedValue||0),status:'pending'}))).sort((a,b)=>String(a.date).localeCompare(String(b.date))).slice(0,10);
  document.getElementById('product-banking-timeline').innerHTML=timeline.map(x=>`<div class="banking-timeline-item"><i class="fa-solid ${x.type==='maturity'?'fa-flag-checkered':'fa-calendar-check'}"></i><div><strong>${escapeHTML(x.type==='maturity'?'Maturity':'Deposit')}</strong><span>${escapeHTML(x.name)} · ${escapeHTML(x.date)}</span></div><b>${fmtCurrency(x.amount)}</b></div>`).join('')||'<div class="contract-form-note">No upcoming timeline events.</div>';
  const calendar=data.depositCalendar.slice().sort((a,b)=>String(a.dueDate).localeCompare(String(b.dueDate))).slice(0,18);
  document.getElementById('product-deposit-calendar').innerHTML=`<div class="banking-status-legend">${['paid','pending','missed','late','skipped'].map(bankingStatusBadge).join('')}</div>`+(calendar.map(bankingScheduleRow).join('')||'<div class="contract-form-note">No deposit schedule.</div>');
  document.getElementById('product-upcoming-deposits').innerHTML=data.upcomingDeposits.map(bankingScheduleRow).join('')||'<div class="contract-form-note">No upcoming deposits.</div>';
  document.getElementById('product-upcoming-maturities').innerHTML=data.upcomingMaturities.map(x=>`<div class="banking-list-row"><div><strong>${escapeHTML(x.name||'Product')}</strong><span>${escapeHTML(x.maturityDate||'')} · ${Number(x.daysRemaining||0)} days</span></div><b>${fmtCurrency(Number(x.expectedValue||0))}</b></div>`).join('')||'<div class="contract-form-note">No upcoming maturities.</div>';
  document.getElementById('product-monthly-schedule').innerHTML=data.monthlySchedule.map(x=>`<div class="banking-schedule-summary"><strong>${escapeHTML(String(x.period||'').slice(0,7))}</strong><span>${Number(x.entries||0)} entries · ${Number(x.paid||0)} paid · ${Number(x.pending||0)} pending · ${Number(x.missed||0)} missed</span><b>${fmtCurrency(Number(x.amount||0))}</b></div>`).join('')||'<div class="contract-form-note">No monthly schedule.</div>';
  document.getElementById('product-yearly-schedule').innerHTML=data.yearlySchedule.map(x=>`<div class="banking-schedule-summary"><strong>${Number(x.year||0)}</strong><span>${Number(x.entries||0)} entries · ${Number(x.completed||0)} completed · ${Number(x.remaining||0)} remaining</span><b>${fmtCurrency(Number(x.amount||0))}</b></div>`).join('')||'<div class="contract-form-note">No yearly schedule.</div>';
  document.getElementById('product-activity-feed').innerHTML=data.activityFeed.map(x=>`<div class="banking-activity"><i class="fa-solid fa-clock-rotate-left"></i><div><strong>${escapeHTML(x.title||contractStatusLabel(x.activityType))}</strong><span>${escapeHTML(x.productName||'Product')} · ${escapeHTML(new Date(x.effectiveAt).toLocaleString())}</span></div></div>`).join('')||'<div class="contract-form-note">No product activity yet.</div>';
}
async function loadProductBankingExperience(){try{if(!window.wealthProductBanking)return;_productBankingData=await window.wealthProductBanking.getExperience();renderProductBankingExperience(_productBankingData);}catch(error){document.getElementById('product-banking-summary').innerHTML=`<div class="contract-form-note">${escapeHTML(error.message||'Banking experience unavailable')}</div>`;}}

async function loadContractsPage() {
  const target = document.getElementById('contracts-grid');
  target.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><i class="fa-solid fa-spinner fa-spin"></i>Loading contracts...</div>`;
  try {
    if (!window.wealthContracts) throw new Error('Contract service is unavailable');
    _contractsData = await window.wealthContracts.getContracts();
    renderContracts();
    await loadProductBankingExperience();
  } catch (error) {
    target.innerHTML = emptyStateHTML('fa-circle-exclamation', 'Contracts unavailable', escapeHTML(error && error.message ? error.message : 'Failed to load contracts'), '', 'grid-column:1/-1;');
  }
}

async function loadContractFundingAccounts() {
  if (!window.wealthFinancialAccounts) throw new Error('Financial Account service is unavailable');
  const rows = await window.wealthFinancialAccounts.getFinancialAccountRows();
  _contractFundingAccounts = rows.filter(row => row.account_type === 'savings_account' && row.status === 'active' && row.legacy_wallet_id);
  const select = document.getElementById('contract-funding-account');
  select.innerHTML = _contractFundingAccounts.length
    ? _contractFundingAccounts.map(account => `<option value="${account.id}">${escapeHTML(account.name)}</option>`).join('')
    : '<option value="">Create an active Savings Account first</option>';
}

function updateContractProjection() {
  if (!window.wealthContracts) return;
  const type=document.getElementById('contract-type').value;
  const startDate=document.getElementById('contract-start-date').value;
  const tenure=Number(document.getElementById('contract-tenure').value||0);
  const maturityDate=window.wealthContracts.calculateMaturityDate(startDate,tenure);
  document.getElementById('contract-maturity-date').value=maturityDate;
  const common={startDate,tenure,tenureUnit:'months',expectedInterestRate:document.getElementById('contract-profit-rate').value,
    interestRate:document.getElementById('contract-profit-rate').value,interestType:document.getElementById('contract-interest-type').value,
    compoundingFrequency:document.getElementById('contract-compounding').value,taxRate:document.getElementById('contract-tax-rate').value,
    exciseDuty:document.getElementById('contract-excise-duty').value,processingFee:document.getElementById('contract-processing-fee').value};
  const projection=type==='dps'
    ? window.wealthContracts.calculateDpsProjection(Object.assign({},common,{monthlyDepositAmount:document.getElementById('contract-monthly-installment').value,
      currentDepositedAmount:document.getElementById('contract-current-deposited').value,depositDay:document.getElementById('contract-deposit-day').value,
      depositMode:document.getElementById('contract-deposit-mode').value}))
    : window.wealthContracts.calculateFdrProjection(Object.assign({},common,{principal:document.getElementById('contract-principal').value,maturityDate}));
  const summary=document.getElementById('contract-live-summary');
  const schedule=document.getElementById('contract-live-schedule');
  if(!projection.valid){document.getElementById('contract-expected-profit').value='';document.getElementById('contract-expected-maturity').value='';summary.innerHTML='<div><span>Live projection</span><strong>Enter the basic details</strong></div>';schedule.innerHTML='<div class="contract-form-note">The monthly schedule will appear automatically.</div>';return;}
  const maturityValue=projection.expectedMaturityAmount==null?projection.expectedMaturityValue:projection.expectedMaturityAmount;
  document.getElementById('contract-expected-profit').value=projection.expectedProfit.toFixed(2);
  document.getElementById('contract-expected-maturity').value=maturityValue.toFixed(2);
  if(type==='fixed_deposit'&&!document.getElementById('contract-id').value)document.getElementById('contract-current-carrying').value=Number(document.getElementById('contract-principal').value||0).toFixed(2);
  summary.innerHTML=`<div><span>Total Deposit</span><strong>${fmtCurrency(projection.totalDeposited)}</strong></div><div><span>Expected Profit</span><strong>${fmtCurrency(projection.expectedProfit)}</strong></div><div><span>Expected Maturity Amount</span><strong>${fmtCurrency(maturityValue)}</strong></div><div><span>Maturity Date</span><strong>${escapeHTML(maturityDate)}</strong></div><div><span>Remaining Deposits</span><strong>${Number(projection.remainingDeposits||0)}</strong></div><div><span>Remaining Days</span><strong>${Number(projection.daysRemaining||0)}</strong></div>`;
  schedule.innerHTML=(projection.schedule||[]).map(row=>`<div class="banking-schedule-summary"><strong>${escapeHTML(row.dueDate)}</strong><span>${type==='dps'?`Deposit ${fmtCurrency(row.deposit)} · ${escapeHTML(contractStatusLabel(row.status))}`:`Projected value · ${fmtCurrency(row.runningBalance)}`}</span><b>${fmtCurrency(row.interest)} interest</b></div>`).join('')||'<div class="contract-form-note">No monthly schedule available.</div>';
}

function updateContractMaturityPreview(){updateContractProjection();}
function updateFdrMaturityAmount(){updateContractProjection();}

function resetExistingFlag(){ document.getElementById('contract-existing').checked = false; }
async function openContractForm(contractType, contractId) {
  resetExistingFlag();
  try {
    await loadContractFundingAccounts();
  } catch (error) {
    toast(error && error.message ? error.message : 'Unable to load funding accounts', 'error');
    return;
  }
  const contract = contractId ? _contractsData.find(item => item.id === contractId) : null;
  if (contractId && !contract) return toast('Contract not found', 'error');
  if (contract && contract.dataQualityStatus !== 'complete') return toast('This imported contract cannot be edited yet', 'info');
  const type = contract ? contract.contractType : contractType;
  const isEdit = !!contract;
  const isDps = type === 'dps';

  _contractWizardStep = 1;

  document.getElementById('contract-id').value = contract ? contract.id : '';
  document.getElementById('contract-type').value = type;
  document.getElementById('contract-draft-id').value = contract && contract.status === 'draft' ? contract.id : '';
  document.getElementById('contract-duplicate-source').value = '';
  document.getElementById('contract-modal-title').textContent = `${isEdit ? 'Edit' : 'Add'} ${isDps ? 'DPS' : 'Fixed Deposit'}`;
  document.getElementById('contract-name').value = contract ? contract.name : '';
  document.getElementById('contract-institution').value = contract ? (contract.institutionName || '') : '';
  document.getElementById('contract-branch').value = '';
  document.getElementById('contract-account-number').value = '';
  document.getElementById('contract-funding-account').value = contract ? contract.fundingAccountId : (_contractFundingAccounts[0] ? _contractFundingAccounts[0].id : '');
  document.getElementById('contract-start-date').value = contract ? contract.startDate : new Date().toISOString().slice(0, 10);
  document.getElementById('contract-tenure').value = contract && contract.tenureMonths != null ? contract.tenureMonths : '';
  document.getElementById('contract-monthly-installment').value = contract && contract.monthlyInstallment != null ? contract.monthlyInstallment : '';
  document.getElementById('contract-current-deposited').value = contract && contract.currentDepositedAmount != null ? contract.currentDepositedAmount : 0;
  document.getElementById('contract-principal').value = contract && contract.principal != null ? contract.principal : '';
  document.getElementById('contract-current-carrying').value = contract && contract.currentCarryingValue != null ? contract.currentCarryingValue : '';
  document.getElementById('contract-expected-profit').value = contract && contract.expectedProfitAmount != null ? contract.expectedProfitAmount : 0;
  document.getElementById('contract-profit-rate').value = contract && contract.expectedProfitRate != null ? contract.expectedProfitRate : '';
  document.getElementById('contract-expected-maturity').value = contract && contract.expectedMaturityAmount != null ? contract.expectedMaturityAmount : '';
  document.getElementById('contract-notes').value = contract ? contract.notes : '';
  document.getElementById('contract-deposit-day').value = contract && contract.startDate ? Number(contract.startDate.slice(-2)) : 1;
  ['contract-tax-rate','contract-excise-duty','contract-processing-fee','contract-grace-days'].forEach(id => document.getElementById(id).value = 0);
  document.getElementById('contract-dps-fields').style.display = isDps ? 'block' : 'none';
  document.getElementById('contract-fdr-fields').style.display = isDps ? 'none' : 'block';
  ['contract-name','contract-funding-account','contract-start-date','contract-tenure','contract-monthly-installment','contract-current-deposited','contract-principal'].forEach(id => {
    document.getElementById(id).disabled = isEdit;
  });
  document.getElementById('contract-form-note').textContent = isEdit
    ? 'Funded principal, installments, start date, and tenure are accounting-linked and cannot be rewritten. Expected terms and FDR carrying value may be updated.'
    : 'Maturity, profit, totals, remaining tenure, and schedule are calculated live by the canonical projection engine.';
  document.getElementById('save-contract-btn').textContent = isEdit ? 'Save Changes' : 'Create Contract';
  document.getElementById('contract-advanced-settings').open=false;
  updateContractProjection();
  openModal('modal-contract');
}

function showContractWizardStep() {
  updateContractProjection();
}

function moveContractWizard(direction) { _contractWizardStep = Math.max(1, Math.min(5, _contractWizardStep + direction)); showContractWizardStep(); }

function contractFormPayload() {
  return {
    id: document.getElementById('contract-id').value,
    contractType: document.getElementById('contract-type').value,
    name: document.getElementById('contract-name').value,
    institutionName: document.getElementById('contract-institution').value,
    branchName: document.getElementById('contract-branch').value,
    accountNumber: document.getElementById('contract-account-number').value,
    fundingAccountId: document.getElementById('contract-funding-account').value,
    startDate: document.getElementById('contract-start-date').value,
    tenureMonths: document.getElementById('contract-tenure').value,
    monthlyInstallment: document.getElementById('contract-monthly-installment').value,
    currentDepositedAmount: document.getElementById('contract-current-deposited').value,
    principal: document.getElementById('contract-principal').value,
    currentCarryingValue: document.getElementById('contract-current-carrying').value,
    expectedProfitAmount: document.getElementById('contract-expected-profit').value,
    expectedProfitRate: document.getElementById('contract-profit-rate').value,
    expectedMaturityAmount: document.getElementById('contract-expected-maturity').value,
    depositDay: document.getElementById('contract-deposit-day').value,
    interestType: document.getElementById('contract-interest-type').value,
    compoundingFrequency: document.getElementById('contract-compounding').value,
    taxRate: document.getElementById('contract-tax-rate').value,
    exciseDuty: document.getElementById('contract-excise-duty').value,
    processingFee: document.getElementById('contract-processing-fee').value,
    depositMode: document.getElementById('contract-deposit-mode').value,
    gracePeriodDays: document.getElementById('contract-grace-days').value,
    draftContractId: document.getElementById('contract-draft-id').value,
    duplicateSourceId: document.getElementById('contract-duplicate-source').value,
    notes: document.getElementById('contract-notes').value
  };
}

async function saveContractDraft() {
  try { const payload=contractFormPayload(); const result=await window.wealthContracts.saveDraft(payload, payload.draftContractId, _contractWizardStep); document.getElementById('contract-draft-id').value=result.id; toast('Draft saved','success'); await loadContractsPage(); }
  catch(error){ toast(error.message || 'Draft could not be saved','error'); }
}

async function duplicateContract(contractId) {
  const contract=_contractsData.find(item=>item.id===contractId); if(!contract) return;
  await openContractForm(contract.contractType);
  document.getElementById('contract-duplicate-source').value=contractId;
  document.getElementById('contract-name').value=`Copy of ${contract.name}`;
  document.getElementById('contract-funding-account').value=contract.fundingAccountId||''; document.getElementById('contract-start-date').value=contract.startDate||''; document.getElementById('contract-tenure').value=contract.tenureMonths||''; document.getElementById('contract-monthly-installment').value=contract.monthlyInstallment||''; document.getElementById('contract-principal').value=contract.principal||''; document.getElementById('contract-current-carrying').value=contract.principal||''; document.getElementById('contract-expected-profit').value=contract.expectedProfitAmount||0; document.getElementById('contract-profit-rate').value=contract.expectedProfitRate||0; document.getElementById('contract-expected-maturity').value=contract.expectedMaturityAmount||''; updateContractMaturityPreview();
}

async function resumeContractDraft(contractId) { try { const detail=await window.wealthContracts.getPremiumDetail(contractId); const p=detail.draft_payload||{}; await openContractForm(p.contractType||'dps'); const ids={name:'contract-name',institutionName:'contract-institution',branchName:'contract-branch',accountNumber:'contract-account-number',fundingAccountId:'contract-funding-account',startDate:'contract-start-date',tenureMonths:'contract-tenure',monthlyInstallment:'contract-monthly-installment',currentDepositedAmount:'contract-current-deposited',principal:'contract-principal',currentCarryingValue:'contract-current-carrying',expectedProfitAmount:'contract-expected-profit',expectedProfitRate:'contract-profit-rate',expectedMaturityAmount:'contract-expected-maturity',notes:'contract-notes',depositDay:'contract-deposit-day',taxRate:'contract-tax-rate',exciseDuty:'contract-excise-duty',processingFee:'contract-processing-fee',depositMode:'contract-deposit-mode',gracePeriodDays:'contract-grace-days',interestType:'contract-interest-type',compoundingFrequency:'contract-compounding'}; Object.keys(ids).forEach(key=>{if(p[key]!=null)document.getElementById(ids[key]).value=p[key];}); document.getElementById('contract-draft-id').value=contractId; _contractWizardStep=Number(detail.wizard_step||1); updateContractMaturityPreview(); showContractWizardStep(); } catch(error){toast(error.message||'Draft could not be opened','error');} }

async function archiveContract(contractId) { if(!confirm('Archive this product? Historical accounting will be preserved.')) return; try { await window.wealthContracts.archiveProduct(contractId,'Archived by user'); toast('Product archived','success'); await loadContractsPage(); } catch(error){toast(error.message||'Archive failed','error');} }

async function openProductHistory(contractId) { try { _productHistoryId=contractId; const detail=await window.wealthContracts.getPremiumDetail(contractId); const contract=_contractsData.find(x=>x.id===contractId); document.getElementById('product-history-title').textContent=`${contract?contract.name:'Product'} activity`; document.getElementById('product-timeline').innerHTML=(detail.timeline||[]).map(x=>`<div class="product-history-item"><strong>${escapeHTML(x.title)}</strong><small>${escapeHTML(new Date(x.effective_at).toLocaleString())}</small></div>`).join('')||'No activity yet.'; document.getElementById('product-attachments').innerHTML=(detail.attachments||[]).map(x=>`<div class="product-history-item"><strong>${escapeHTML(x.title||x.fileName||'Document')}</strong><small>${escapeHTML(x.documentType)}</small></div>`).join('')||'No attachments.'; document.getElementById('product-audit-log').innerHTML=(detail.audit_log||[]).map(x=>`<div class="product-history-item"><strong>${escapeHTML(contractStatusLabel(x.action))}</strong><small>${escapeHTML(new Date(x.occurred_at).toLocaleString())} · ${escapeHTML((x.changed_fields||[]).join(', ')||'record')}</small></div>`).join('')||'No audit entries.'; openModal('modal-product-history'); } catch(error){toast(error.message||'Activity could not be loaded','error');} }

async function uploadProductAttachment() { const file=document.getElementById('product-document-file').files[0]; if(!file)return toast('Choose a PDF or image','error'); const type=document.getElementById('product-document-type').value; try { const uploaded=await window.wealthData.uploadDocument(file,{title:file.name,category:type,linkedEntityType:'general'}); await window.wealthContracts.attachProductDocument(_productHistoryId,uploaded.id,type); toast('Attachment added','success'); await openProductHistory(_productHistoryId); } catch(error){toast(error.message||'Upload failed','error');} }

async function saveContract() {
  const payload = contractFormPayload();
  const isEdit = !!payload.id;
  const validation = window.wealthContracts.validateContractPayload(payload, { isEdit });
  if (!validation.valid) return toast(validation.errors[0], 'error');
  const button = document.getElementById('save-contract-btn');
  button.disabled = true;
  try {
    const result = isEdit
      ? await window.wealthContracts.updateContract(validation.value)
      : await window.wealthContracts.createContract(validation.value, { existing: document.getElementById('contract-existing').checked });
    if (!result.success) return toast(result.message || 'Contract could not be saved', 'error');
    closeModal('modal-contract');
    toast(isEdit ? 'Contract updated' : 'Contract created', 'success');
    _dashData = null;
    await loadContractsPage();
  } catch (error) {
    toast(error && error.message ? error.message : 'Contract could not be saved', 'error');
  } finally {
    button.disabled = false;
  }
}

function openContractClosure(contractId) {
  const contract = _contractsData.find(item => item.id === contractId);
  if (!contract || contract.status !== 'active') return toast('Only active contracts can be closed', 'error');
  document.getElementById('close-contract-id').value = contract.id;
  document.getElementById('close-contract-name').textContent = `${contract.name} · Maturity ${contract.maturityDate || 'unavailable'}`;
  document.getElementById('close-contract-date').value = new Date().toISOString().slice(0, 10);
  document.getElementById('close-contract-value').value = contract.currentCarryingValue == null ? 0 : contract.currentCarryingValue;
  document.getElementById('close-contract-reason').value = '';
  openModal('modal-close-contract');
}

async function submitContractClosure() {
  const contractId = document.getElementById('close-contract-id').value;
  const contract = _contractsData.find(item => item.id === contractId);
  const payload = {
    contractId,
    closureDate: document.getElementById('close-contract-date').value,
    closureValue: document.getElementById('close-contract-value').value,
    reason: document.getElementById('close-contract-reason').value
  };
  const validation = window.wealthContracts.validateClosurePayload(payload, contract);
  if (!validation.valid) return toast(validation.errors[0], 'error');
  const button = document.getElementById('close-contract-btn');
  button.disabled = true;
  try {
    const result = await window.wealthContracts.closeContract(validation.value, contract);
    if (!result.success) return toast(result.message || 'Contract could not be closed', 'error');
    closeModal('modal-close-contract');
    toast('Contract closed. Cash settlement remains pending.', 'success');
    _dashData = null;
    await loadContractsPage();
  } catch (error) {
    toast(error && error.message ? error.message : 'Contract could not be closed', 'error');
  } finally {
    button.disabled = false;
  }
}

document.getElementById('contract-start-date') && document.getElementById('contract-start-date').addEventListener('change', updateContractMaturityPreview);
document.getElementById('contract-tenure') && document.getElementById('contract-tenure').addEventListener('input', updateContractMaturityPreview);
document.getElementById('contract-principal') && document.getElementById('contract-principal').addEventListener('input', updateFdrMaturityAmount);
document.getElementById('contract-form-live') && document.getElementById('contract-form-live').addEventListener('input', event => { if(event.target.matches('input,select,textarea')) updateContractProjection(); });
document.getElementById('contract-form-live') && document.getElementById('contract-form-live').addEventListener('change', event => { if(event.target.matches('input,select,textarea')) updateContractProjection(); });

/* INVESTMENT ENGINE */
let _positionsData = [];
let _investmentAccounts = [];
let _investmentPortfolioSummary = {};
let _investmentPreviewTimer = null;
let _positionPricePreviewTimer = null;
let _positionHistoryId = '';
let _positionHistoryPage = 0;
let _positionHistoryView = 'timeline';
let _positionHistoryModel = { rows: [], total: 0, limit: 10, offset: 0 };

function investmentAccountOptions(rows) {
  return rows.map(account => `<option value="${account.id}">${escapeHTML(account.name)} (${escapeHTML(account.account_type_name || account.account_type || 'Account')})</option>`).join('');
}

function renderPositionCard(position) {
  const canTrade = position.status === 'open' && position.dataQualityStatus === 'complete';
  const roi = position.currentROI == null ? 'Unavailable' : formatROI(position.currentROI);
  return `<article class="position-card">
    <div class="contract-card-top">
      <div><div class="contract-card-type">${escapeHTML(position.instrumentType.replaceAll('_',' '))} &middot; ${escapeHTML(position.symbol)}</div><div class="contract-card-title">${escapeHTML(position.name)}</div></div>
      <span class="contract-status ${escapeHTML(position.status)}">${escapeHTML(contractStatusLabel(position.status))}</span>
    </div>
    ${position.dataQualityStatus !== 'complete' ? '<div class="contract-form-note">Imported position without lot history. Review is required before trading.</div>' : ''}
    <div class="contract-metrics">
      <div class="contract-metric"><div class="contract-metric-label">Quantity</div><div class="contract-metric-value">${position.quantity}</div></div>
      <div class="contract-metric"><div class="contract-metric-label">Average Cost</div><div class="contract-metric-value">${fmtCurrency(position.averageCost)}</div></div>
      <div class="contract-metric"><div class="contract-metric-label">Market Value</div><div class="contract-metric-value">${fmtCurrency(position.marketValue)}</div></div>
      <div class="contract-metric"><div class="contract-metric-label">Current Profit</div><div class="contract-metric-value ${position.currentProfit >= 0 ? 'text-success' : 'text-danger'}">${fmtCurrency(position.currentProfit)}</div></div>
      <div class="contract-metric"><div class="contract-metric-label">Current ROI</div><div class="contract-metric-value">${roi}</div></div>
      <div class="contract-metric"><div class="contract-metric-label">Allocation</div><div class="contract-metric-value">${position.allocationPercent == null ? 'Unavailable' : position.allocationPercent.toFixed(2) + '%'}</div></div>
    </div>
    <div class="contract-card-type">${position.costBasisMethod === 'fifo' ? 'FIFO' : 'Average Cost'} &middot; Realized gain ${fmtCurrency(position.realizedGain)}</div>
    <div class="contract-actions">
      <button class="btn-secondary btn-sm" onclick="openPositionDetail('${position.id}')">Lots</button>
      <button class="btn-secondary btn-sm" onclick="openPositionValuationHistory('${position.id}')">Price History</button>
      ${canTrade ? `<button class="btn-secondary btn-sm" onclick="openInvestmentBuy('${position.id}')">Buy More</button><button class="btn-secondary btn-sm" onclick="openPositionPriceUpdate('${position.id}')">Update Price</button><button class="btn-primary btn-sm" onclick="openInvestmentSell('${position.id}')">Sell</button>` : ''}
    </div>
  </article>`;
}

function renderPositions() {
  const grid = document.getElementById('positions-grid');
  const open = _positionsData.filter(position => position.status === 'open');
  document.getElementById('positions-summary').innerHTML = `<div><span>Open Positions</span><strong>${Number(_investmentPortfolioSummary.positionCount || open.length)}</strong></div><div><span>Current Value</span><strong>${fmtCurrency(_investmentPortfolioSummary.currentValue || 0)}</strong></div><div><span>Total Return</span><strong>${fmtCurrency(_investmentPortfolioSummary.totalReturn || 0)}</strong></div><div><span>Portfolio ROI</span><strong>${_investmentPortfolioSummary.roi == null ? 'Unavailable' : formatROI(Number(_investmentPortfolioSummary.roi))}</strong></div>`;
  grid.innerHTML = _positionsData.length
    ? _positionsData.map(renderPositionCard).join('')
    : emptyStateHTML('fa-chart-simple', 'No positions yet', 'Record the first Stock, Mutual Fund, ETF, or Gold purchase.', '<button class="btn-primary btn-sm" onclick="openInvestmentBuy()">Buy Investment</button>', 'grid-column:1/-1;');
}

/* ════ SHARE ANALYSIS + SIP + CENTRAL SERVER PRICES ════
   Same visual system as the rest of the investments page (card-panel,
   investment-summary, existing buttons/modals). Feature on/off lives in
   Settings > Feature Management ('shareAnalysis' / 'sip'); off hides the
   panel only, data is kept. */
let _analysisProfileKey = 'balanced';
let _analysisTargetEquity = null;
let _sipPlans = [];

async function renderShareAnalysisPanel() {
  const panel = document.getElementById('share-analysis-panel');
  const sipPanel = document.getElementById('sip-panel');
  if (!panel || !window.wealthShareAnalysis) return;
  panel.style.display = isFeatureEnabled('shareAnalysis') ? '' : 'none';
  if (sipPanel) sipPanel.style.display = isFeatureEnabled('sip') ? '' : 'none';
  const select = document.getElementById('analysis-profile-select');
  if (select && !select.options.length) {
    select.innerHTML = Object.keys(window.wealthShareAnalysis.PROFILES).map(key => {
      const p = window.wealthShareAnalysis.PROFILES[key];
      return `<option value="${key}">${escapeHTML(p.label)} / ${escapeHTML(p.labelBn)}</option>`;
    }).join('');
  }
  try {
    const settings = await window.wealthShareAnalysis.getSettings();
    _analysisProfileKey = settings.profileKey;
    _analysisTargetEquity = settings.targetEquityPercent;
  } catch (error) { /* migration not applied yet: balanced default stays */ }
  if (select) select.value = _analysisProfileKey;
  renderShareAnalysisBody();
  renderSipBody();
}

function renderShareAnalysisBody() {
  const target = document.getElementById('share-analysis-body');
  if (!target || !window.wealthShareAnalysis) return;
  const a = window.wealthShareAnalysis.analyze(
    _positionsData, _analysisProfileKey, _analysisTargetEquity);
  const rows = a.holdings.map(h => `<div><span>${escapeHTML(h.symbol)} · ${h.allocation.toFixed(1)}%</span><strong style="color:${(h.profit||0)>=0?'#22c55e':'#ef4444'}">${fmtCurrency(h.value)} (${h.roi == null ? 'N/A' : formatROI(h.roi)})</strong></div>`).join('');
  const totalValue=a.holdings.reduce((x,h)=>x+(h.value||0),0);
  const best=[...a.holdings].sort((x,y)=>(y.roi||-999)-(x.roi||-999))[0];
  const worst=[...a.holdings].sort((x,y)=>(x.roi||999)-(y.roi||999))[0];
  const aiLine=a.holdings.length?`AI: ${a.unrealizedProfit>=0?'Portfolio লাভে আছে':'Portfolio ক্ষতিতে আছে'}, সেরা ${best.symbol}, দুর্বল ${worst.symbol}. Equity ${a.equityPercent.toFixed(1)}%, target ${a.targetEquityPercent}%.`:'AI: এখনো কোনো share নেই।';
  target.innerHTML = `
    <div class="investment-summary" style="background:linear-gradient(135deg,rgba(15,42,92,.85),rgba(124,58,237,.85));backdrop-filter:blur(18px);border:1px solid rgba(255,255,255,.35);box-shadow:0 8px 32px rgba(0,0,0,.25);color:#fff;border-radius:24px;padding:16px">
      <div><span>Profile</span><strong>${escapeHTML(a.profile.label)}</strong></div>
      <div><span>Equity Share / Target</span><strong>${a.equityPercent.toFixed(1)}% / ${a.targetEquityPercent}%</strong></div>
      <div><span>Unrealized Profit</span><strong>${fmtCurrency(a.unrealizedProfit)}</strong></div>
      <div><span>Total Value</span><strong>${fmtCurrency(totalValue)}</strong></div>
      <div><span>Winners / Losers</span><strong>${a.winners} / ${a.losers}</strong></div>
    </div>
    ${rows ? `<div class="investment-summary" style="margin-top:12px;background:linear-gradient(135deg,rgba(6,78,59,.85),rgba(14,165,233,.85));backdrop-filter:blur(18px);border:1px solid rgba(255,255,255,.35);box-shadow:0 8px 32px rgba(0,0,0,.25);color:#fff;border-radius:24px;padding:16px">${rows}</div>` : ''}
    <div style="margin-top:12px;background:linear-gradient(135deg,rgba(245,158,11,.9),rgba(239,68,68,.9));backdrop-filter:blur(18px);border:1px solid rgba(255,255,255,.4);box-shadow:0 8px 32px rgba(0,0,0,.25);color:#fff;border-radius:24px;padding:16px;font-weight:700">${escapeHTML(aiLine)}</div>
    ${a.notes.map(note => `<div class="contract-foundation-note" style="margin-top:12px">${escapeHTML(note)}</div>`).join('')}
    <div class="contract-foundation-note" style="margin-top:12px" id="central-price-status">Central server prices: checking…</div>`;
  window.wealthShareAnalysis.centralStatus().then(status => {
    const el = document.getElementById('central-price-status');
    if (el) el.innerHTML = status.total
      ? `Central server prices: ${status.total} symbols, latest ${status.latestAsOf || 'n/a'}. Use Central Server Update to copy them into your positions.` +
        (status.list||[]).map(x=>`<div style="display:flex;justify-content:space-between;margin-top:6px"><span>${escapeHTML(x.symbol)}</span><strong>${fmtCurrency(x.price)} · ${escapeHTML(x.as_of||'')}</strong></div>`).join('')
      : 'Central server prices: none published yet.';
  }).catch(() => {
    const el = document.getElementById('central-price-status');
    if (el) el.textContent = 'Central server prices: unavailable (migration not applied yet).';
  });
}

async function changeAnalysisProfile(key) {
  _analysisProfileKey = key;
  renderShareAnalysisBody();
  try {
    await window.wealthShareAnalysis.saveProfile(key);
    toast('Analysis profile saved', 'success');
  } catch (error) {
    toast(error && error.message ? error.message : 'Profile save failed', 'error');
  }
}

async function applyCentralPrices() {
  const btn = document.getElementById('central-price-btn');
  if (btn) btn.disabled = true;
  try {
    const result = await window.wealthShareAnalysis.applyCentralPrices();
    toast(`Central server update: ${result.updated || 0} positions updated` +
      (result.skipped ? `, ${result.skipped} skipped` : ''), 'success');
    await loadInvestmentsPage();
  } catch (error) {
    toast(error && error.message ? error.message : 'Central update failed', 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function renderSipBody() {
  const target = document.getElementById('sip-body');
  if (!target || !window.wealthShareAnalysis) return;
  try {
    _sipPlans = await window.wealthShareAnalysis.listSipPlans();
  } catch (error) {
    target.innerHTML = emptyStateHTML('fa-circle-exclamation', 'SIP unavailable',
      escapeHTML(error && error.message ? error.message : 'Migration not applied yet'), '');
    return;
  }
  if (!_sipPlans.length) {
    target.innerHTML = emptyStateHTML('fa-calendar-check', 'No SIP plans yet',
      'Add a weekly, monthly or quarterly SIP for a share or fund.',
      '<button class="btn-primary btn-sm" onclick="openSipPlan()">Add SIP</button>', '');
    return;
  }
  const today = new Date().toISOString().slice(0, 10);
  target.innerHTML = _sipPlans.map(plan => {
    const due = plan.status === 'active' && plan.next_due_date <= today;
    const actions = plan.status === 'active'
      ? `<button class="btn-primary btn-sm" onclick="recordSip('${plan.id}')">Record</button>
         <button class="btn-secondary btn-sm" onclick="recordSip('${plan.id}', true)">Skip</button>
         <button class="btn-secondary btn-sm" onclick="setSipStatus('${plan.id}','paused')">Pause</button>`
      : plan.status === 'paused'
        ? `<button class="btn-secondary btn-sm" onclick="setSipStatus('${plan.id}','active')">Resume</button>`
        : '';
    return `<div class="investment-summary" style="margin-bottom:12px">
      <div><span>${escapeHTML(plan.symbol)}${plan.name ? ' · ' + escapeHTML(plan.name) : ''}</span><strong>${fmtCurrency(plan.amount)} / ${escapeHTML(plan.frequency)}</strong></div>
      <div><span>Status</span><strong>${escapeHTML(plan.status)}${due ? ' · due' : ''}</strong></div>
      <div><span>Next Due</span><strong>${escapeHTML(plan.next_due_date || '')}</strong></div>
      <div><span>Actions</span><strong>${actions}</strong></div>
    </div>`;
  }).join('');
}

function openSipPlan() {
  ['sip-symbol', 'sip-name', 'sip-amount', 'sip-note'].forEach(id => document.getElementById(id).value = '');
  document.getElementById('sip-frequency').value = 'monthly';
  document.getElementById('sip-start-date').value = new Date().toISOString().slice(0, 10);
  document.getElementById('sip-end-date').value = '';
  openModal('modal-sip-plan');
}

async function submitSipPlan() {
  const btn = document.getElementById('sip-save-btn');
  btn.disabled = true;
  try {
    await window.wealthShareAnalysis.addSipPlan({
      symbol: document.getElementById('sip-symbol').value,
      name: document.getElementById('sip-name').value,
      amount: document.getElementById('sip-amount').value,
      frequency: document.getElementById('sip-frequency').value,
      startDate: document.getElementById('sip-start-date').value,
      endDate: document.getElementById('sip-end-date').value || null,
      note: document.getElementById('sip-note').value
    });
    closeModal('modal-sip-plan');
    toast('SIP plan saved', 'success');
    renderSipBody();
  } catch (error) {
    toast(error && error.message ? error.message : 'SIP save failed', 'error');
  } finally {
    btn.disabled = false;
  }
}

async function recordSip(planId, skip) {
  let price = null;
  if (!skip) {
    const entered = window.prompt('Price per share/unit for this SIP installment (BDT). Leave empty to record amount only.');
    if (entered === null) return;
    price = entered.trim() === '' ? null : Number(entered);
    if (price !== null && !(price > 0)) return toast('Enter a valid price', 'error');
  }
  try {
    const result = await window.wealthShareAnalysis.recordSipInstallment(planId, price, !!skip);
    toast(skip ? 'SIP installment skipped' : 'SIP installment recorded', 'success');
    if (result && result.status === 'completed') toast('SIP plan completed', 'success');
    renderSipBody();
  } catch (error) {
    toast(error && error.message ? error.message : 'SIP record failed', 'error');
  }
}

async function setSipStatus(planId, status) {
  try {
    await window.wealthShareAnalysis.setSipStatus(planId, status);
    renderSipBody();
  } catch (error) {
    toast(error && error.message ? error.message : 'SIP update failed', 'error');
  }
}

async function loadInvestmentAccounts() {
  if (!window.wealthFinancialAccounts) throw new Error('Financial Account service is unavailable');
  const rows = await window.wealthFinancialAccounts.getFinancialAccountRows();
  _investmentAccounts = rows.filter(row => row.status === 'active' && row.legacy_wallet_id && row.account_type !== 'credit_card');
  return _investmentAccounts;
}

async function loadInvestmentsPage() {
  document.getElementById('positions-grid').innerHTML = '<div class="empty-state" style="grid-column:1/-1;"><i class="fa-solid fa-spinner fa-spin"></i>Loading positions...</div>';
  try {
    if (!window.wealthInvestments) throw new Error('Investment service is unavailable');
    const portfolio = await window.wealthInvestments.getPortfolio();
    _positionsData = portfolio.positions;
    _investmentPortfolioSummary = portfolio.summary;
    renderPositions();
    renderShareAnalysisPanel();
  } catch (error) {
    document.getElementById('positions-grid').innerHTML = emptyStateHTML('fa-circle-exclamation', 'Positions unavailable', escapeHTML(error && error.message ? error.message : 'Unable to load positions'), '', 'grid-column:1/-1;');
  }
}

function updateInvestmentCustodyOptions() {
  const type = document.getElementById('investment-type').value;
  const product = window.wealthInvestments && window.wealthInvestments.PRODUCT_TYPES[type];
  const eligible = product && product.brokerCustody
    ? _investmentAccounts.filter(account => account.account_type === 'broker_account')
    : _investmentAccounts;
  document.getElementById('investment-custody-account').innerHTML = eligible.length ? investmentAccountOptions(eligible) : '<option value="">Create an eligible account first</option>';
  const mutualFund = type === 'mutual_fund';
  document.getElementById('investment-symbol-label').textContent = mutualFund ? 'Fund Code (optional)' : 'Symbol';
  document.getElementById('investment-symbol').placeholder = mutualFund ? 'Optional; generated when unavailable' : 'e.g., ABC';
}

function updateInvestmentBuyMode() {
  const position = _positionsData.find(item => item.id === document.getElementById('investment-buy-position').value);
  document.getElementById('investment-new-position-fields').style.display = position ? 'none' : '';
  if (position) document.getElementById('investment-funding-account').value = position.financialAccountId;
  updateInvestmentBuyPreview();
}

async function openInvestmentBuy(positionId) {
  try { await loadInvestmentAccounts(); } catch (error) { return toast(error.message || 'Unable to load accounts', 'error'); }
  const openPositions = _positionsData.filter(position => position.status === 'open' && position.dataQualityStatus === 'complete');
  document.getElementById('investment-buy-position').innerHTML = '<option value="">New Asset</option>' + openPositions.map(position => `<option value="${position.id}">${escapeHTML(position.symbol)} - ${escapeHTML(position.name)}</option>`).join('');
  document.getElementById('investment-buy-position').value = positionId || '';
  document.getElementById('investment-funding-account').innerHTML = _investmentAccounts.length ? investmentAccountOptions(_investmentAccounts) : '<option value="">Create a funded account first</option>';
  document.getElementById('investment-buy-date').value = new Date().toISOString().slice(0,10);
  ['investment-name','investment-symbol','investment-exchange','investment-buy-quantity','investment-buy-price','investment-buy-notes'].forEach(id => document.getElementById(id).value = '');
  document.getElementById('investment-buy-fees').value = 0;
  document.getElementById('investment-buy-taxes').value = 0;
  updateInvestmentCustodyOptions();
  updateInvestmentBuyMode();
  openModal('modal-investment-buy');
}

function investmentBuyPayload() {
  return {
    positionId: document.getElementById('investment-buy-position').value,
    instrumentType: document.getElementById('investment-type').value,
    name: document.getElementById('investment-name').value,
    symbol: document.getElementById('investment-symbol').value,
    exchangeCode: document.getElementById('investment-exchange').value,
    custodyAccountId: document.getElementById('investment-custody-account').value,
    fundingAccountId: document.getElementById('investment-funding-account').value,
    costBasisMethod: 'average_cost',
    tradeDate: document.getElementById('investment-buy-date').value,
    quantity: document.getElementById('investment-buy-quantity').value,
    unitPrice: document.getElementById('investment-buy-price').value,
    fees: document.getElementById('investment-buy-fees').value,
    taxes: document.getElementById('investment-buy-taxes').value,
    marketPrice: document.getElementById('investment-buy-price').value,
    notes: document.getElementById('investment-buy-notes').value
  };
}

function renderInvestmentPreview(targetId, values) {
  const target = document.getElementById(targetId);
  if (!target) return;
  const labels = { tradeValue:'Trade Value', totalCost:'Total Cost', runningQuantity:'Running Quantity', runningCostBasis:'Running Cost Basis', weightedAverageCost:'Weighted Average Cost', positionValue:'Position Value', saleValue:'Sale Value', netProceeds:'Net Proceeds', realizedProfit:'Realized Profit / Loss', remainingQuantity:'Remaining Quantity', remainingCostBasis:'Remaining Cost Basis', updatedWeightedAverage:'Updated Weighted Average', remainingPosition:'Remaining Position' };
  target.innerHTML = Object.entries(values || {}).map(([key,value]) => `<div><span>${escapeHTML(labels[key] || key)}</span><strong>${key.toLowerCase().includes('quantity') ? Number(value) : fmtCurrency(Number(value || 0))}</strong></div>`).join('');
}

function queueInvestmentPreview(kind, payload, targetId) {
  clearTimeout(_investmentPreviewTimer);
  _investmentPreviewTimer = setTimeout(async () => {
    if (!(Number(payload.quantity) > 0) || !(Number(payload.unitPrice) > 0)) return renderInvestmentPreview(targetId, {});
    try { renderInvestmentPreview(targetId, await window.wealthInvestments.previewTrade({ ...payload, tradeType: kind })); }
    catch (error) { renderInvestmentPreview(targetId, {}); }
  }, 180);
}

function updateInvestmentBuyPreview() {
  queueInvestmentPreview('buy', investmentBuyPayload(), 'investment-buy-preview');
}

async function submitInvestmentBuy() {
  const validation = window.wealthInvestments.validateBuyPayload(investmentBuyPayload());
  if (!validation.valid) return toast(validation.errors[0], 'error');
  const button = document.getElementById('investment-buy-btn');
  button.disabled = true;
  try {
    const result = await window.wealthInvestments.buyInvestment(validation.value);
    if (!result.success) return toast(result.message || 'Buy could not be recorded', 'error');
    closeModal('modal-investment-buy'); toast('Investment buy recorded', 'success'); _dashData = null; await loadInvestmentsPage();
  } catch (error) { toast(error.message || 'Buy could not be recorded', 'error'); }
  finally { button.disabled = false; }
}

async function openInvestmentSell(positionId) {
  const position = _positionsData.find(item => item.id === positionId);
  if (!position || position.status !== 'open') return toast('Open position not found', 'error');
  try { await loadInvestmentAccounts(); } catch (error) { return toast(error.message || 'Unable to load accounts', 'error'); }
  document.getElementById('investment-sell-position').value = position.id;
  document.getElementById('investment-sell-name').textContent = `${position.symbol} - ${position.quantity} units available`;
  document.getElementById('investment-sell-account').value = position.financialAccountId;
  document.getElementById('investment-sell-date').value = new Date().toISOString().slice(0,10);
  document.getElementById('investment-sell-quantity').value = '';
  document.getElementById('investment-sell-quantity').max = position.quantity;
  document.getElementById('investment-sell-price').value = position.marketPrice;
  document.getElementById('investment-sell-fees').value = 0;
  document.getElementById('investment-sell-taxes').value = 0;
  renderInvestmentPreview('investment-sell-preview', {});
  openModal('modal-investment-sell');
}

function updateInvestmentSellPreview() {
  queueInvestmentPreview('sell', { positionId: document.getElementById('investment-sell-position').value, quantity: document.getElementById('investment-sell-quantity').value, unitPrice: document.getElementById('investment-sell-price').value, fees: document.getElementById('investment-sell-fees').value, taxes: 0 }, 'investment-sell-preview');
}

async function submitInvestmentSell() {
  const position = _positionsData.find(item => item.id === document.getElementById('investment-sell-position').value);
  const payload = { positionId: position && position.id, destinationAccountId: document.getElementById('investment-sell-account').value, tradeDate: document.getElementById('investment-sell-date').value, quantity: document.getElementById('investment-sell-quantity').value, unitPrice: document.getElementById('investment-sell-price').value, fees: document.getElementById('investment-sell-fees').value, taxes: document.getElementById('investment-sell-taxes').value };
  const validation = window.wealthInvestments.validateSellPayload(payload, position);
  if (!validation.valid) return toast(validation.errors[0], 'error');
  const button = document.getElementById('investment-sell-btn'); button.disabled = true;
  try {
    const result = await window.wealthInvestments.sellInvestment(validation.value, position);
    if (!result.success) return toast(result.message || 'Sell could not be recorded', 'error');
    closeModal('modal-investment-sell'); toast('Investment sell recorded', 'success'); _dashData = null; await loadInvestmentsPage();
  } catch (error) { toast(error.message || 'Sell could not be recorded', 'error'); }
  finally { button.disabled = false; }
}

function openPositionPriceUpdate(positionId) {
  const position = _positionsData.find(item => item.id === positionId);
  if (!position) return;
  document.getElementById('position-price-id').value = position.id;
  document.getElementById('position-price-title').textContent = `Update ${position.symbol || position.name} Price`;
  document.getElementById('position-price-label').textContent = window.wealthInvestments.priceLabel(position.instrumentType);
  document.getElementById('position-price-context').textContent = `${position.name} · ${position.quantity} units · Average cost ${fmtCurrency(position.averageCost)}`;
  document.getElementById('position-price-value').value = position.marketPrice || '';
  document.getElementById('position-price-date').value = new Date().toISOString().slice(0,10);
  document.getElementById('position-price-source').value = 'Manual';
  document.getElementById('position-price-notes').value = '';
  document.getElementById('position-price-preview').innerHTML = '<div class="muted">Loading canonical preview...</div>';
  openModal('modal-position-price');
  updatePositionPricePreview();
}

function updatePositionPricePreview() {
  clearTimeout(_positionPricePreviewTimer);
  const positionId = document.getElementById('position-price-id').value;
  const price = document.getElementById('position-price-value').value;
  const target = document.getElementById('position-price-preview');
  if (!(Number(price) >= 0)) { target.innerHTML = '<div class="muted">Enter a valid price.</div>'; return; }
  _positionPricePreviewTimer = setTimeout(async () => {
    try {
      const preview = await window.wealthInvestments.previewMarketPrice(positionId, price);
      target.innerHTML = `<div><span>Current Quantity</span><strong>${preview.quantity}</strong></div><div><span>Average Cost</span><strong>${fmtCurrency(preview.averageCost)}</strong></div><div><span>New Market Value</span><strong>${fmtCurrency(preview.marketValue)}</strong></div><div><span>Estimated Profit / Loss</span><strong class="${preview.unrealizedProfit >= 0 ? 'text-success' : 'text-danger'}">${fmtCurrency(preview.unrealizedProfit)}</strong></div><div><span>Estimated ROI</span><strong>${preview.roi == null ? 'Unavailable' : formatROI(preview.roi)}</strong></div><div><span>Estimated Gain %</span><strong>${preview.gainPercent == null ? 'Unavailable' : formatROI(preview.gainPercent)}</strong></div>`;
    } catch (error) { target.innerHTML = `<div class="text-danger">${escapeHTML(error.message || 'Preview unavailable')}</div>`; }
  }, 180);
}

async function submitPositionPriceUpdate() {
  const button = document.getElementById('position-price-submit');
  button.disabled = true;
  try {
    const result = await window.wealthInvestments.recordMarketPrice({
      positionId: document.getElementById('position-price-id').value,
      marketPrice: document.getElementById('position-price-value').value,
      valuationDate: document.getElementById('position-price-date').value,
      source: document.getElementById('position-price-source').value,
      notes: document.getElementById('position-price-notes').value
    });
    if (!result.success) return toast(result.message, 'error');
    closeModal('modal-position-price'); toast('Market price updated', 'success'); _dashData = null;
    await loadInvestmentsPage();
  } catch (error) { toast(error.message || 'Market price could not be updated', 'error'); }
  finally { button.disabled = false; }
}

function valuationDirection(row) {
  return row.changeAmount == null || row.changeAmount === 0 ? 'unchanged' : row.changeAmount > 0 ? 'increase' : 'decrease';
}
function formatElapsed(seconds) {
  if (seconds == null) return 'First observation';
  const days = Math.floor(Number(seconds) / 86400);
  if (days) return `${days} day${days === 1 ? '' : 's'}`;
  const hours = Math.floor(Number(seconds) / 3600);
  if (hours) return `${hours} hour${hours === 1 ? '' : 's'}`;
  return `${Math.max(0, Math.floor(Number(seconds) / 60))} min`;
}
function setPositionHistoryView(view) {
  _positionHistoryView = view === 'table' ? 'table' : 'timeline';
  document.getElementById('position-history-timeline-btn').classList.toggle('active', _positionHistoryView === 'timeline');
  document.getElementById('position-history-table-btn').classList.toggle('active', _positionHistoryView === 'table');
  renderPositionValuationHistory();
}
function renderPositionValuationHistory() {
  const rows = _positionHistoryModel.rows || [];
  const body = document.getElementById('position-valuations-body');
  const pagination = document.getElementById('position-valuations-pagination');
  if (!rows.length) body.innerHTML = emptyStateHTML('fa-clock-rotate-left', 'No price history', 'Record a current price to begin the valuation timeline.');
  else if (_positionHistoryView === 'timeline') body.innerHTML = `<div class="valuation-timeline">${rows.map(row => { const direction=valuationDirection(row); return `<article class="valuation-timeline-item ${direction}"><div class="valuation-timeline-dot"></div><div class="valuation-timeline-card"><div class="valuation-history-head"><div><strong>${escapeHTML(row.date || '')}</strong><span>${escapeHTML(row.updatedAt ? new Date(row.updatedAt).toLocaleString() : '')}</span></div><span class="valuation-change-badge ${direction}">${direction === 'increase' ? 'Value Increased' : direction === 'decrease' ? 'Value Decreased' : 'No Change'}</span></div><div class="valuation-history-metrics"><span>Previous Price<strong>${row.previousPrice == null ? '—' : fmtCurrency(row.previousPrice)}</strong></span><span>Current Price<strong>${fmtCurrency(row.currentPrice)}</strong></span><span>Change<strong>${row.changeAmount == null ? '—' : fmtCurrency(row.changeAmount)}${row.changePercent == null ? '' : ` (${row.changePercent.toFixed(2)}%)`}</strong></span><span>Market Value<strong>${fmtCurrency(row.marketValue)}</strong></span><span>Unrealized P/L<strong>${row.unrealizedProfit == null ? '—' : fmtCurrency(row.unrealizedProfit)}</strong></span><span>ROI<strong>${row.roi == null ? '—' : formatROI(row.roi)}</strong></span></div><div class="valuation-history-meta"><span>${escapeHTML(row.source)}</span><span>${escapeHTML(row.updatedBy)}</span><span>${formatElapsed(row.timeSincePreviousSeconds)} since prior update</span>${row.notes ? `<span>${escapeHTML(row.notes)}</span>` : ''}</div></div></article>`; }).join('')}</div>`;
  else body.innerHTML = `<div class="table-wrap"><table class="data-table valuation-history-table"><thead><tr><th>Date</th><th>Previous Price</th><th>Current Price</th><th>Change</th><th>Market Value</th><th>Unrealized P/L</th><th>ROI</th><th>Source</th><th>Notes</th><th>Updated By</th><th>Update Time</th></tr></thead><tbody>${rows.map(row => { const direction=valuationDirection(row); return `<tr><td>${escapeHTML(row.date || '')}</td><td>${row.previousPrice == null ? '—' : fmtCurrency(row.previousPrice)}</td><td>${fmtCurrency(row.currentPrice)}</td><td><span class="valuation-change-badge ${direction}">${row.changeAmount == null ? '—' : fmtCurrency(row.changeAmount)}${row.changePercent == null ? '' : ` · ${row.changePercent.toFixed(2)}%`}</span></td><td>${fmtCurrency(row.marketValue)}</td><td>${row.unrealizedProfit == null ? '—' : fmtCurrency(row.unrealizedProfit)}</td><td>${row.roi == null ? '—' : formatROI(row.roi)}</td><td>${escapeHTML(row.source)}</td><td>${escapeHTML(row.notes || '—')}</td><td>${escapeHTML(row.updatedBy)}</td><td>${escapeHTML(row.updatedAt ? new Date(row.updatedAt).toLocaleString() : '')}</td></tr>`; }).join('')}</tbody></table></div>`;
  const pageCount = Math.max(1, Math.ceil(_positionHistoryModel.total / _positionHistoryModel.limit));
  pagination.innerHTML = `<button class="btn-secondary btn-sm" ${_positionHistoryPage === 0 ? 'disabled' : ''} onclick="loadPositionValuationHistoryPage(${_positionHistoryPage - 1})">Previous</button><span>Page ${_positionHistoryPage + 1} of ${pageCount} · ${_positionHistoryModel.total} updates</span><button class="btn-secondary btn-sm" ${_positionHistoryPage + 1 >= pageCount ? 'disabled' : ''} onclick="loadPositionValuationHistoryPage(${_positionHistoryPage + 1})">Next</button>`;
}
async function loadPositionValuationHistoryPage(page) {
  _positionHistoryPage = Math.max(0, Number(page || 0));
  document.getElementById('position-valuations-body').innerHTML = '<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Loading price history...</div>';
  try { _positionHistoryModel = await window.wealthInvestments.getValuationHistory(_positionHistoryId, 10, _positionHistoryPage * 10); renderPositionValuationHistory(); }
  catch (error) { document.getElementById('position-valuations-body').innerHTML = emptyStateHTML('fa-circle-exclamation', 'Price history unavailable', escapeHTML(error.message || 'Unable to load history')); }
}
async function openPositionValuationHistory(positionId) {
  const position = _positionsData.find(item => item.id === positionId);
  _positionHistoryId = positionId; _positionHistoryPage = 0; _positionHistoryView = 'timeline'; _positionHistoryModel = { rows: [], total: 0, limit: 10, offset: 0 };
  document.getElementById('position-valuations-title').textContent = `${position ? position.symbol || position.name : 'Investment'} Price History`;
  openModal('modal-position-valuations');
  setPositionHistoryView('timeline');
  await loadPositionValuationHistoryPage(0);
}

async function openPositionDetail(positionId) {
  document.getElementById('position-detail-body').innerHTML = '<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Loading lots...</div>';
  openModal('modal-position-detail');
  try {
    const detail = await window.wealthInvestments.getPositionDetail(positionId);
    if (detail.error) throw new Error(detail.error);
    document.getElementById('position-detail-title').textContent = `${detail.position.symbol} Position History`;
    const historyRows = (detail.history || []).map(event => `<tr><td>${escapeHTML(event.date || '')}</td><td>${escapeHTML(String(event.type || '').replaceAll('_',' '))}</td><td>${event.quantity == null ? '-' : Number(event.quantity)}</td><td>${event.pricePerShare == null ? '-' : fmtCurrency(event.pricePerShare)}</td><td>${event.amount == null ? '-' : fmtCurrency(event.amount)}</td><td>${event.realizedProfit == null ? '-' : fmtCurrency(event.realizedProfit)}</td></tr>`).join('');
    const invested = Number(detail.position.totalInvestedCost);
    const growth = Number(detail.position.realizedGain) + Number(detail.position.currentProfit);
    const dividends = (detail.history || []).filter(e => /dividend/i.test(e.type || '')).reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const pct = value => invested > 0 ? (value / invested * 100).toFixed(2) + '%' : '-';
    document.getElementById('position-detail-body').innerHTML = `<div class="investment-summary"><div><span>Quantity</span><strong>${detail.position.quantity}</strong></div><div><span>Average Cost</span><strong>${fmtCurrency(detail.position.averageCost)}</strong></div><div><span>Current Price</span><strong>${fmtCurrency(detail.position.marketPrice)}</strong></div><div><span>Current Value</span><strong>${fmtCurrency(detail.position.marketValue)}</strong></div><div><span>Total Invested</span><strong>${fmtCurrency(detail.position.totalInvestedCost)}</strong></div><div><span>Realized Profit</span><strong>${fmtCurrency(detail.position.realizedGain)}</strong></div><div><span>Unrealized Profit</span><strong>${fmtCurrency(detail.position.currentProfit)}</strong></div><div><span>Price Growth</span><strong>${fmtCurrency(growth)} (${pct(growth)})</strong></div><div><span>Dividend Income (Yield)</span><strong>${fmtCurrency(dividends)} (${pct(dividends)})</strong></div><div><span>Total Return</span><strong>${fmtCurrency(growth + dividends)} (${pct(growth + dividends)})</strong></div><div><span>ROI</span><strong>${detail.position.currentROI == null ? 'Unavailable' : formatROI(detail.position.currentROI)}</strong></div></div><div class="panel-header"><h4>Transaction History</h4><button class="btn-secondary btn-sm" onclick="openPositionValuationHistory('${positionId}')">Open Price History</button></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>Type</th><th>Quantity</th><th>Price</th><th>Value</th><th>Realized P/L</th></tr></thead><tbody>${historyRows || '<tr><td colspan="6">No history yet.</td></tr>'}</tbody></table></div>`;
  } catch (error) { document.getElementById('position-detail-body').innerHTML = emptyStateHTML('fa-circle-exclamation', 'Lots unavailable', escapeHTML(error.message || 'Unable to load lots')); }
}

let _valuationsData = [];
let _valuationPortfolio = null;

function renderValuationRows() {
  const content = document.getElementById('valuation-content');
  const included = _valuationsData.filter(row => row.subjectType === 'financial_account' ? row.status !== 'archived' : !['archived','sold','closed'].includes(row.status));
  const portfolio = _valuationPortfolio ? _valuationPortfolio.summary.portfolioValue : 0;
  const netWorth = _valuationPortfolio ? _valuationPortfolio.summary.netWorth : 0;
  const missing = _valuationsData.filter(row => row.missingData).length;
  document.getElementById('valuation-summary').innerHTML = `<div><span>Active Subjects</span><strong>${included.length}</strong></div><div><span>Total Value (incl. cash)</span><strong>${fmtCurrency(portfolio)}</strong></div><div><span>Canonical Net Worth</span><strong>${fmtCurrency(netWorth)}</strong></div><div><span>Missing Data</span><strong>${missing}</strong></div>`;
  content.innerHTML = _valuationsData.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Subject</th><th>Family</th><th>Method</th><th>Current Value</th><th>Source</th><th>Quality</th><th>Effective</th><th>Actions</th></tr></thead><tbody>${_valuationsData.map(row => `<tr><td><strong>${escapeHTML(row.name)}</strong><br><span class="muted">${row.subjectType === 'asset' ? 'Asset' : 'Financial Account'}</span></td><td>${escapeHTML(window.wealthValuations.label(row.family))}</td><td>${escapeHTML(window.wealthValuations.label(row.method))}</td><td>${fmtCurrency(row.currentValue)}</td><td>${escapeHTML(window.wealthValuations.label(row.source))}<br><span class="muted">${row.automated ? 'Automated' : 'Manual'}</span></td><td>${row.missingData ? '<span class="text-danger">Missing</span>' : escapeHTML(window.wealthValuations.label(row.verificationStatus))}<br><span class="muted">${row.confidence == null ? 'Confidence unavailable' : row.confidence + '% confidence'}</span></td><td>${escapeHTML(row.effectiveDate || 'Unavailable')}<br><span class="muted">${escapeHTML(window.wealthValuations.label(row.freshness))}</span></td><td><button class="btn-secondary btn-sm" onclick="openValuationHistory('${row.subjectType}','${row.subjectId}')">History</button>${row.subjectType === 'asset' ? ` <button class="btn-primary btn-sm" onclick="openAssetValuation('${row.subjectId}')">Update</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : emptyStateHTML('fa-scale-balanced', 'No valuations yet', 'Create an asset or financial account first.');
}

async function loadValuationsPage() {
  document.getElementById('valuation-content').innerHTML = '<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Loading canonical valuations...</div>';
  try {
    if (!window.wealthValuations) throw new Error('Valuation service is unavailable');
    const results = await Promise.all([window.wealthValuations.getWealthValuations(), window.wealthPortfolio.getPortfolio()]);
    _valuationsData = results[0];
    _valuationPortfolio = results[1];
    renderValuationRows();
  } catch (error) {
    document.getElementById('valuation-content').innerHTML = emptyStateHTML('fa-circle-exclamation', 'Valuations unavailable', escapeHTML(error.message || 'Unable to load valuations'));
  }
}

let _assetValuationPreviewTimer = null;
function updateAssetValuationPreview() {
  const mode = document.getElementById('valuation-input-mode').value;
  const quantity = Number(document.getElementById('valuation-quantity').value || 0);
  const input = Number(document.getElementById('valuation-input').value || 0);
  const target = document.getElementById('valuation-derived-total');
  const preview = document.getElementById('valuation-live-preview');
  clearTimeout(_assetValuationPreviewTimer);
  if (!(input >= 0)) { target.textContent = ''; preview.hidden = true; preview.innerHTML = ''; return; }
  target.textContent = mode === 'unit_price' ? `Canonical quantity: ${quantity}. Calculating total…` : 'This asset has no measurable quantity. Validating estimate…';
  _assetValuationPreviewTimer = setTimeout(async () => {
    try {
      const result = await window.wealthValuations.calculateAssetValuation(document.getElementById('valuation-asset-id').value, mode === 'unit_price' ? input : null, mode === 'direct_value' ? input : null);
      target.textContent = result.inputMode === 'unit_price'
        ? `Canonical quantity: ${result.quantity}. Total valuation: ${fmtCurrency(result.totalValue)} (calculated by the backend).`
        : `Total valuation: ${fmtCurrency(result.totalValue)} (validated by the backend).`;
      if (result.inputMode === 'unit_price') {
        const percent = value => value == null ? 'Unavailable' : `${Number(value).toFixed(4)}%`;
        preview.innerHTML = `<div><span>Quantity</span><strong>${Number(result.quantity)}</strong></div><div><span>Current Value</span><strong>${fmtCurrency(result.totalValue)}</strong></div><div><span>Average Cost</span><strong>${result.averageCost == null ? 'Unavailable' : fmtCurrency(result.averageCost)}</strong></div><div><span>Invested</span><strong>${result.investedAmount == null ? 'Unavailable' : fmtCurrency(result.investedAmount)}</strong></div><div><span>Unrealized Profit / Loss</span><strong>${result.unrealizedProfit == null ? 'Unavailable' : fmtCurrency(result.unrealizedProfit)}</strong></div><div><span>ROI / Gain</span><strong>${percent(result.roi)}</strong></div><div><span>Portfolio Contribution</span><strong>${percent(result.portfolioContribution)}</strong></div>`;
        preview.hidden = false;
      } else { preview.hidden = true; preview.innerHTML = ''; }
    } catch (error) { target.textContent = error.message || 'Unable to calculate valuation.'; preview.hidden = true; preview.innerHTML = ''; }
  }, 180);
}

async function openAssetValuation(assetId) {
  const row = _valuationsData.find(item => item.subjectType === 'asset' && item.subjectId === assetId);
  if (!row) return toast('Asset valuation not found', 'error');
  try {
    const context = await window.wealthValuations.getAssetValuationContext(assetId);
    document.getElementById('valuation-asset-id').value = row.subjectId;
    document.getElementById('valuation-asset-name').value = row.name;
    document.getElementById('valuation-input-mode').value = context.inputMode;
    document.getElementById('valuation-quantity').value = context.quantity == null ? '' : context.quantity;
    document.getElementById('valuation-input-label').textContent = context.inputLabel;
    document.getElementById('valuation-method').innerHTML = `<option value="${escapeHTML(context.valuationMethod)}">${escapeHTML(window.wealthValuations.label(context.valuationMethod))}</option>`;
    document.getElementById('valuation-input').value = context.inputMode === 'unit_price' ? (context.currentUnitPrice == null ? '' : context.currentUnitPrice) : context.currentTotalValue;
    document.getElementById('valuation-effective-date').value = new Date().toISOString().slice(0,10);
    document.getElementById('valuation-confidence').value = row.confidence == null ? '' : row.confidence;
    document.getElementById('valuation-verification').value = 'unverified';
    document.getElementById('valuation-reason').value = '';
    updateAssetValuationPreview();
    openModal('modal-valuation');
  } catch (error) { toast(error.message || 'Valuation context could not be loaded', 'error'); }
}

async function submitAssetValuation() {
  const inputMode = document.getElementById('valuation-input-mode').value;
  const input = document.getElementById('valuation-input').value;
  const payload = { assetId: document.getElementById('valuation-asset-id').value, inputMode, unitPrice: inputMode === 'unit_price' ? input : null, directValue: inputMode === 'direct_value' ? input : null, valuationMethod: document.getElementById('valuation-method').value, valuationSource: 'manual', effectiveDate: document.getElementById('valuation-effective-date').value, confidence: document.getElementById('valuation-confidence').value, verificationStatus: document.getElementById('valuation-verification').value, reason: document.getElementById('valuation-reason').value };
  const validation = window.wealthValuations.validatePayload(payload);
  if (!validation.valid) return toast(validation.errors[0], 'error');
  const button = document.getElementById('valuation-save-btn'); button.disabled = true;
  try {
    const result = await window.wealthValuations.recordAssetValuation(validation.value);
    if (!result.success) return toast(result.message || 'Valuation could not be recorded', 'error');
    closeModal('modal-valuation'); toast('Valuation recorded', 'success'); _dashData = null; await loadValuationsPage();
  } catch (error) { toast(error.message || 'Valuation could not be recorded', 'error'); }
  finally { button.disabled = false; }
}

async function openValuationHistory(subjectType, subjectId) {
  const row = _valuationsData.find(item => item.subjectType === subjectType && item.subjectId === subjectId);
  document.getElementById('valuation-history-title').textContent = `${row ? row.name : 'Subject'} Valuation History`;
  document.getElementById('valuation-history-body').innerHTML = '<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Loading history...</div>';
  openModal('modal-valuation-history');
  try {
    const history = window.wealthValuations.addHistoryAnalytics(await window.wealthValuations.getValuationHistory(subjectType, subjectId));
    const timeline = history.map(item => { const direction=item.direction === 'appreciation' ? 'increase' : item.direction === 'depreciation' ? 'decrease' : 'unchanged'; return `<article class="valuation-timeline-item ${direction}"><div class="valuation-timeline-dot"></div><div class="valuation-timeline-card"><div class="valuation-history-head"><div><strong>${escapeHTML(item.effectiveDate)}</strong><span>${escapeHTML(item.recordedAt ? new Date(item.recordedAt).toLocaleString() : '')}</span></div><span class="valuation-change-badge ${direction}">${direction === 'increase' ? 'Appreciation' : direction === 'decrease' ? 'Depreciation' : 'No Change'}</span></div><div class="valuation-history-metrics"><span>Previous Valuation<strong>${item.previousValue == null ? '—' : fmtCurrency(item.previousValue)}</strong></span><span>Current Valuation<strong>${fmtCurrency(item.value)}</strong></span><span>${direction === 'decrease' ? 'Decrease' : 'Increase'}<strong>${item.changeAmount == null ? '—' : fmtCurrency(Math.abs(item.changeAmount))}</strong></span><span>Change %<strong>${item.changePercent == null ? '—' : `${item.changePercent.toFixed(2)}%`}</strong></span><span>Time Between Updates<strong>${formatElapsed(item.timeSincePreviousSeconds)}</strong></span></div><div class="valuation-history-meta"><span>${escapeHTML(window.wealthValuations.label(item.method))}</span><span>${escapeHTML(window.wealthValuations.label(item.source))}</span><span>${escapeHTML(item.reason)}</span></div></div></article>`; }).join('');
    const table = history.map(item => { const direction=item.direction === 'appreciation' ? 'increase' : item.direction === 'depreciation' ? 'decrease' : 'unchanged'; return `<tr><td>${escapeHTML(item.effectiveDate)}</td><td>${item.previousValue == null ? '—' : fmtCurrency(item.previousValue)}</td><td>${fmtCurrency(item.value)}</td><td>${item.changeAmount == null ? '—' : fmtCurrency(item.changeAmount)}</td><td>${item.changePercent == null ? '—' : `${item.changePercent.toFixed(2)}%`}</td><td><span class="valuation-change-badge ${direction}">${direction === 'increase' ? 'Appreciation' : direction === 'decrease' ? 'Depreciation' : 'No Change'}</span></td><td>${formatElapsed(item.timeSincePreviousSeconds)}</td><td>${escapeHTML(window.wealthValuations.label(item.source))}</td><td>${escapeHTML(item.reason)}</td></tr>`; }).join('');
    document.getElementById('valuation-history-body').innerHTML = history.length ? `<div class="valuation-timeline asset-valuation-timeline">${timeline}</div><h4>Valuation Table</h4><div class="table-wrap"><table class="data-table valuation-history-table"><thead><tr><th>Effective</th><th>Previous</th><th>Current</th><th>Change</th><th>Change %</th><th>Movement</th><th>Elapsed</th><th>Source</th><th>Reason</th></tr></thead><tbody>${table}</tbody></table></div>` : emptyStateHTML('fa-clock-rotate-left', 'No history', 'No valuation entries were found.');
  } catch (error) { document.getElementById('valuation-history-body').innerHTML = emptyStateHTML('fa-circle-exclamation', 'History unavailable', escapeHTML(error.message || 'Unable to load history')); }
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
  if (!amt || isNaN(amt) || Number(amt)<=0) return;
  const cash = _dashData && _dashData.kpi ? Number(_dashData.kpi.totalCash) : null;
  const saved = _goalsData.reduce((sum, g) => sum + Number(g.current || 0), 0);
  if (cash != null && saved + Number(amt) > cash && !confirm('Goal savings will exceed your available cash. Continue?')) return;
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
    ? _wallets.map(w => `<option value="${w.id}">${escapeHTML(w.name)}</option>`).join('')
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
  if(!isFeatureEnabled('recurring')) return toast('Recurring Rules are turned off in Settings', 'info');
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


async function loadMonthlyReport() {
  const month = document.getElementById('report-month').value;
  const year = document.getElementById('report-year').value;
  const target = document.getElementById('report-content');
  if (new Date(Number(year), Number(month || 1) - 1, 1) > new Date()) {
    target.innerHTML = emptyStateHTML('fa-calendar', 'No data yet', 'This period has not started.');
    const products = document.getElementById('financial-products-report-content');
    if (products) products.innerHTML = '';
    return;
  }
  target.innerHTML = `<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Generating...</div>`;
  try {
    const r = await window.wealthData.generateMonthlyReport(year, month);
    if (r.error) throw new Error(r.error);
    renderReport(r);
    await loadFinancialProductReports(year, month);
  } catch (error) {
    target.innerHTML = emptyStateHTML('fa-triangle-exclamation', 'Report generation failed', 'Try again in a moment. If the problem continues, check your report data sources.');
    toast(error && error.message ? error.message : 'Report generation failed', 'error');
  }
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
    file.type = type;
    triggerDownload(file.filename, file.content, file.mimeType);
    recordBackupHistory(file, 'Completed');
    renderSettingsBackupHistory();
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
  await loadFinancialProductsInsights('analytics');
}

window.addEventListener('load', async () => {
  updateTopbarDate();
  checkMobile();
  const auth = document.getElementById('auth-wrapper');
  auth.style.visibility = 'hidden';
  try {
    window.wealthSupabase.onAuthStateChange(event => {
      if (event !== 'SIGNED_OUT') return;
      sessionStorage.clear();
      _dashData = null;
      showLoggedOutState();
    });
    const session = await window.wealthSupabase.getSession();
    if (!session) return showLoggedOutState();
    let profile = null;
    try { profile = await window.wealthSupabase.getCurrentProfile(true); }
    catch (error) { console.warn('profile load failed', error); }
    // A valid session stays signed in even when the profile request fails.
    bootApp(profile);
    if (!profile) toast('Profile could not load. Check your connection.', 'error');
  } catch (error) {
    showLoggedOutState();
    showErr('err-auth', error && error.message ? error.message : 'Could not restore your session');
  } finally {
    auth.style.visibility = '';
  }
});


async function verifyResetOtp(){const email=document.getElementById('reset-email').value.trim();const token=document.getElementById('reset-otp').value.trim();const pass=document.getElementById('reset-new-pass').value;await window.wealthSupabase.verifyOtp(email,token,'recovery');await window.wealthSupabase.updatePassword(pass);showSuccess('reset-success','Password changed.');}

/* ════ PACE, QUICK VIEW, APP MENU ════ */
let _pace = null;

async function fillCashWallet(id, preferred) {
  const el = document.getElementById(id);
  try {
    const wallets = await window.wealthData.getWallets();
    el.innerHTML = '<option value="">No account (ledger only)</option>' +
      wallets.map(w => `<option value="${escapeHTML(w.id)}">${escapeHTML(w.name)}</option>`).join('');
    const match = preferred && wallets.find(w => String(w.name).toLowerCase().includes(preferred));
    if (match) el.value = match.id;
  } catch (error) {
    toast('Accounts could not load', 'error');
  }
}

async function loadApiKeys() {
  if (!window.wealthDaanLoanService) return;
  try { renderApiKeys(await window.wealthDaanLoanService.listApiKeys()); }
  catch (error) { console.warn('api keys', error); }
}

async function loadPaceCard() {
  const text = document.getElementById('pace-text');
  const bar = document.getElementById('pace-fill');
  if (!text || !bar) return;
  try {
    const db = window.wealthSupabase.client;
    const today = localDateString(new Date());
    const [budget, spend] = await Promise.all([
      db.rpc('current_budget_tracking_summary', { p_period_type: 'monthly', p_as_of: today }),
      db.from('transactions').select('amount,fee,tax,description,transaction_type,contract_id,cash_link')
        .eq('transaction_date', today).in('transaction_type', ['expense', 'maintenance_fee', 'withdrawal'])
    ]);
    if (budget.error) throw budget.error;
    if (spend.error) throw spend.error;
    const row = (budget.data || [])[0] || {};
    const total = Number(row.total_budget_amount || 0);
    const used = Number(row.total_actual_amount || 0);
    const items = (spend.data || []).filter(t => !t.contract_id && !t.cash_link);
    _pace = { total, used, items };
    const now = new Date();
    const due = now.getDate() / new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const pct = total > 0 ? used / total : 0;
    text.textContent = total <= 0 ? 'No monthly budget set yet.'
      : `${Math.round(pct * 100)}% used, ${Math.round(due * 100)}% of the month gone. ${pct > due ? 'Spending is ahead of pace.' : 'You are on pace.'}`;
    bar.style.width = Math.min(100, pct * 100) + '%';
  } catch (error) {
    console.warn('pace', error);
    text.textContent = 'Budget pace could not load.';
  }
}

function openQuickView(kind) {
  if (!_pace) return toast('Still loading. Try again.', 'info');
  const rows = kind === 'budget'
    ? [['Budget', _pace.total], ['Spent', _pace.used], ['Remaining', _pace.total - _pace.used]]
    : _pace.items.map(t => [t.description || t.transaction_type, Number(t.amount) + Number(t.fee || 0) + Number(t.tax || 0)]);
  if (kind !== 'budget' && rows.length) rows.push(['Total', rows.reduce((sum, r) => sum + r[1], 0)]);
  document.getElementById('quick-title').textContent = kind === 'budget' ? 'This month’s budget' : 'Today’s expense';
  document.getElementById('quick-body').innerHTML = rows.length
    ? rows.map(r => `<div class="quick-row"><span>${escapeHTML(r[0])}</span><strong>${fmtCurrency(r[1])}</strong></div>`).join('')
    : '<p>No expense recorded today.</p>';
  openModal('modal-quick');
}

function syncAppMenu(page) {
  const group = { dashboard: 'overview', investments: 'invest', loans: 'invest', contracts: 'invest', analytics: 'market' }[page];
  document.querySelectorAll('#app-menu button').forEach(b => b.classList.toggle('active', b.dataset.group === group));
}
