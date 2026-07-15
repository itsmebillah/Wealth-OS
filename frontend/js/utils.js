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

function closeModal(id){document.getElementById(id).classList.remove('open');}

function toast(msg,type='info',dur=3000){
  const t=document.createElement('div');
  t.className='toast '+type; t.textContent=msg;
  document.getElementById('toast-container').appendChild(t);
  setTimeout(()=>t.remove(),dur);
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
  const space = options.space === false ? '' : ' ';
  return `${CURRENCY_SYMBOL}${space}${fmt(n)}`;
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
