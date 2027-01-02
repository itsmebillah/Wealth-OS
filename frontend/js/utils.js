function escapeHTML(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function openModal(id){
  document.getElementById(id).classList.add('open');
  if(typeof fabOpen !== 'undefined' && fabOpen) toggleFab();
}

function closeModal(id){
  document.getElementById(id).classList.remove('open');
  if (document.getElementById('page-dashboard')?.classList.contains('active') && typeof loadDashboard === 'function') {
    _dashData = null;
    loadDashboard();
  }
}

function toast(msg,type='info',dur=3000){
  const t=document.createElement('div');
  t.className='toast '+type;
  const raw=/violates|row-level security|PGRST|duplicate key|schema cache|relation "|column "|syntax error|JWT|does not belong|overflow|out of range|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}/i.test(String(msg));
  if(raw) console.warn(msg);
  t.textContent=raw?'Something went wrong. Please refresh and try again.':msg;
  document.getElementById('toast-container').appendChild(t);
  setTimeout(()=>t.remove(),dur);
}

function fmt(n) {
  return window.wealthNumberFormat.formatNumber(n);
}

function formatROI(value, options = {}) {
  if (value === null || value === undefined || value === '') return options.unavailable || 'N/A';
  const number = Number(value);
  if (!Number.isFinite(number)) return options.unavailable || 'N/A';
  const digits = Number.isInteger(options.digits) ? options.digits : 1;
  const sign = options.signed && number > 0 ? '+' : '';
  return `${sign}${number.toFixed(digits)}%`;
}

var CURRENCY_SYMBOL = String.fromCharCode(2547);
var W_ICONS = {
  Cash: String.fromCodePoint(0x1F4B5),
  Bank: String.fromCodePoint(0x1F3E6),
  Broker: String.fromCodePoint(0x1F4CA),
  MFS: String.fromCodePoint(0x1F4F1),
  "Savings Account": String.fromCodePoint(0x1F3E6),
  "Broker Account": String.fromCodePoint(0x1F4CA),
  "Mobile Financial Service": String.fromCodePoint(0x1F4F1),
  "Credit Card": String.fromCodePoint(0x1F4B3)
};

function fmtCurrency(n, options = {}) {
  return window.wealthNumberFormat.formatCurrency(n, options);
}

function fmtPerformanceMoney(n, options = {}) {
  return n == null || n === '' ? 'Not Yet Available' : fmtCurrency(n, options);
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
