/* ════ NOTIFICATIONS PAGE ════ */
let _notifData = [];
let _activityLogData = [];
let _notifTab = 'alerts';
let _activityFocusId = '';
let _transactionFocusId = '';
let _activityFilterType = 'all';
let _activitySearchTerm = '';
const NOTIF_ICONS = { Critical:'fa-triangle-exclamation', Due:'fa-calendar-day', Insight:'fa-lightbulb', Milestone:'fa-trophy', Recurring:'fa-arrows-rotate', Goal:'fa-bullseye', Financial:'fa-coins', Asset:'fa-chart-line', Budget:'fa-scale-balanced', System:'fa-gear' };
const NOTIF_CATEGORY_CLASSES = ['Critical','Due','Insight','Milestone','Recurring','Goal','Financial','Asset','Budget','System','Activity','High','Medium','Low'];
function notificationCategory(item) {
  const raw = String((item && (item.category || item.type)) || '');
  return NOTIF_CATEGORY_CLASSES.includes(raw) ? raw : 'System';
}
function notificationDueLabel(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return ' · Due: ' + date.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});
}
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
async function enableNativeNotifications() {
  if (!window.wealthNativeNotifications || !window.wealthNativeNotifications.supported()) {
    toast('Native notifications are not supported by this browser', 'info');
    return;
  }
  const permission = await window.wealthNativeNotifications.requestPermission();
  if (permission === 'granted') {
    toast('Browser notifications enabled', 'success');
    await loadNotificationsPage();
  } else if (permission === 'denied') {
    toast('Notifications are blocked. Enable them in your browser site settings.', 'info');
  }
  if (typeof renderSettingsNotifications === 'function' && typeof _settingsSection !== 'undefined' && _settingsSection === 'notifications') {
    renderSettingsNotifications(document.getElementById('settings-content'));
  }
}
function maybeShowNotificationOnboarding(){
  const native=window.wealthNativeNotifications;
  if(!native||!native.supported()||native.permission()!=='default'||native.onboardingStatus(_userId)!=='new')return;
  if(typeof isFeatureEnabled==='function'&&!isFeatureEnabled('notifications'))return;
  openModal('modal-notification-permission');
}
function dismissNotificationOnboarding(status){
  if(window.wealthNativeNotifications)window.wealthNativeNotifications.setOnboardingStatus(status||'later',_userId);
  closeModal('modal-notification-permission');
}
async function acceptNotificationOnboarding(){
  dismissNotificationOnboarding('accepted');
  await enableNativeNotifications();
}
function setNativeNotificationEnabled(enabled){
  if(!window.wealthNativeNotifications)return;
  window.wealthNativeNotifications.setPreferences({enabled:!!enabled});
  toast(enabled?'Native notification delivery enabled':'Native notification delivery disabled','success');
  renderSettingsNotifications(document.getElementById('settings-content'));
}
function toggleNativeNotificationPreference(key,value){
  if(!window.wealthNativeNotifications||!['sound','vibration'].includes(key))return;
  window.wealthNativeNotifications.setPreferences({[key]:!!value});
  renderSettingsNotifications(document.getElementById('settings-content'));
}
async function sendNativeTestNotification(){
  if(!window.wealthNativeNotifications)return;
  const result=await window.wealthNativeNotifications.sendTest(_userId);
  if(result.delivered)toast('Test notification sent','success');
  else toast(result.permission==='denied'?'Notifications are blocked by your browser':'Test notification could not be delivered','error');
  renderSettingsNotifications(document.getElementById('settings-content'));
}
function openBrowserNotificationSettings(){
  const origin=window.location.origin;
  navigator.clipboard&&navigator.clipboard.writeText(origin).catch(()=>null);
  alert(`Browser security prevents websites from opening permission settings directly. Open the site controls beside the address bar, select Notifications, and choose Allow.\n\nSite: ${origin}`);
}
function showNotificationHelp(){
  alert('Allow notifications in your browser site settings, keep operating-system notifications enabled for the browser or installed PWA, then return here and send a test notification. Sound and vibration follow OS and device support.');
}
function openNotificationsCenter(tab) {
  if (typeof isFeatureEnabled === 'function' && !isFeatureEnabled('notifications')) {
    toast('Notifications are turned off in Settings', 'info');
    showPage('settings');
    return;
  }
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
    const el = Array.from(document.querySelectorAll('[data-activity-id]')).find(node => node.dataset.activityId === _activityFocusId);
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
function notificationFeatureKey(item) {
  const text = `${item && item.title || ''} ${item && item.category || ''} ${item && item.type || ''} ${item && item.actionType || ''}`.toLowerCase();
  if ((item && item.type === 'goal') || text.includes('goal')) return 'goals';
  if ((item && item.type === 'budget') || text.includes('budget')) return 'budgets';
  if ((item && item.type === 'recurring') || text.includes('recurring')) return 'recurring';
  if ((item && item.type === 'document') || text.includes('document')) return 'documents';
  if (text.includes('forecast')) return 'forecasts';
  return '';
}
function filterItemsByFeature(items) {
  if (typeof isFeatureEnabled !== 'function') return items || [];
  return (items || []).filter(item => {
    const feature = notificationFeatureKey(item);
    return !feature || isFeatureEnabled(feature);
  });
}
function filteredActivityLog() {
  const term = (_activitySearchTerm || '').trim().toLowerCase();
  return filterItemsByFeature(_activityLogData).filter(item => {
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
  if (typeof isFeatureEnabled === 'function' && !isFeatureEnabled('notifications')) {
    const badge = document.getElementById('notif-count');
    const dot = document.getElementById('notif-dot');
    if (badge) badge.textContent = '0';
    if (dot) dot.style.display = 'none';
    return;
  }
  const unread = filterItemsByFeature(_notifData).filter(n => n.readStatus === 'Unread').length;
  const badge = document.getElementById('notif-count');
  const dot = document.getElementById('notif-dot');
  if (badge) badge.textContent = unread;
  if (dot) dot.style.display = unread > 0 ? 'block' : 'none';
}
function renderNotifications() {
  updateNotificationBadge();
  const listEl = document.getElementById('notif-list');
  if (typeof isFeatureEnabled === 'function' && !isFeatureEnabled('notifications')) {
    if (listEl) listEl.innerHTML = emptyStateHTML('fa-bell-slash', 'Notifications are turned off', 'Enable Notifications in Settings to view alerts and activity.');
    return;
  }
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
      <button type="button" class="notif-item activity-item activity-timeline-item" data-activity-id="${escapeHTML(a.id)}" onclick="handleActivityAction(this.dataset.activityId)">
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
  const visibleNotifications = filterItemsByFeature(_notifData);
  if (!visibleNotifications.length) {
    listEl.innerHTML = emptyStateHTML('fa-bell', 'No alerts right now', 'Run a portfolio scan to refresh financial health alerts.', '<button class="btn-secondary btn-sm" onclick="genSmartNotifs()"><i class="fa-solid fa-magnifying-glass-chart"></i> Scan Portfolio</button>');
    return;
  }
  listEl.innerHTML = visibleNotifications.map(n => {
    const category = notificationCategory(n);
    const icon = NOTIF_ICONS[n.category] || NOTIF_ICONS[n.type] || 'fa-bell';
    return `
    <div class="notif-item ${n.readStatus==='Unread'?'unread':''}">
      <div class="notif-icon ${category}"><i class="fa-solid ${icon}"></i></div>
      <div class="notif-body">
        <div class="notif-title">${escapeHTML(n.title || '')}</div>
        <div class="notif-msg">${escapeHTML(n.message || '')}</div>
        <div class="notif-meta">${escapeHTML(n.createdAt || '')}${escapeHTML(notificationDueLabel(n.dueDate))}</div>
        <div class="notif-card-foot">
          <span class="notif-category ${category}">${escapeHTML(n.category || n.type || category)}</span>
          <button type="button" class="notif-action-btn" data-notification-id="${escapeHTML(n.id)}" onclick="handleNotificationAction(this.dataset.notificationId)">${escapeHTML(n.actionLabel || 'Review')}</button>
        </div>
      </div>
      <div class="notif-actions">
        ${n.readStatus==='Unread'?`<button type="button" class="row-action-btn" data-notification-id="${escapeHTML(n.id)}" onclick="markRead(this.dataset.notificationId)"><i class="fa-solid fa-check"></i></button>`:''}
        <button type="button" class="row-action-btn" data-notification-id="${escapeHTML(n.id)}" onclick="removeNotif(this.dataset.notificationId)"><i class="fa-solid fa-trash"></i></button>
      </div>
    </div>`;
  }).join('');
}
async function loadNotificationsPage() {
  if (typeof isFeatureEnabled === 'function' && !isFeatureEnabled('notifications')) {
    _notifData = [];
    _activityLogData = [];
    renderNotifications();
    return;
  }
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
  if(r.success) { if(window.wealthNativeNotifications)window.wealthNativeNotifications.markRead(id);await loadNotificationsPage(); _dashData=null; } else if(r.message) toast(r.message,'error');
}
async function markAllNotifRead() {
  const r = await window.wealthData.markAllRead();
  if(r.success){if(window.wealthNativeNotifications)(_notifData||[]).forEach(item=>window.wealthNativeNotifications.markRead(item.id));toast('All marked read','success'); loadNotificationsPage(); _dashData=null;} else if(r.message) toast(r.message,'error');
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

if (window.wealthNativeNotifications) {
  window.wealthNativeNotifications.listenForClicks(item => handleRoutedAction(item));
  const query = new URLSearchParams(window.location.search);
  if (query.has('notification')) {
    const pending = {
      id: query.get('notification'),
      actionType: query.get('actionType') || 'page',
      targetId: query.get('targetId') || 'notifications',
      fallbackPage: query.get('fallbackPage') || 'notifications',
      periodType: query.get('periodType') || ''
    };
    window.wealthNativeNotifications.markClicked(pending.id);
    window.addEventListener('load', () => setTimeout(() => handleRoutedAction(pending), 500));
    history.replaceState({}, document.title, window.location.pathname);
  }
}
