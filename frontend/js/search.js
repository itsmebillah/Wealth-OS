/* ════ SEARCH ════ */
let _globalSearchTimer = null;
let _globalSearchResults = [];
let _globalSearchToken = 0;

const GLOBAL_SEARCH_GROUPS = [
  ['asset', 'Assets'],
  ['wallet', 'Financial Accounts'],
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
const GLOBAL_SEARCH_FEATURE_MAP = {
  goal: 'goals',
  recurring_rule: 'recurring',
  budget: 'budgets',
  notification: 'notifications',
  activity: 'notifications'
};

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

function escapeRegExp(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function highlightSearchMatch(value, query) {
  const text = String(value == null ? '' : value);
  const normalized = String(query || '').trim();
  if (!normalized) return escapeHTML(text);
  const pattern = new RegExp(escapeRegExp(normalized), 'ig');
  let output = '';
  let cursor = 0;
  text.replace(pattern, (match, offset) => {
    output += escapeHTML(text.slice(cursor, offset));
    output += `<mark>${escapeHTML(match)}</mark>`;
    cursor = offset + match.length;
    return match;
  });
  output += escapeHTML(text.slice(cursor));
  return output;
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

function isSearchResultVisible(item) {
  if (typeof isFeatureEnabled !== 'function') return true;
  const feature = GLOBAL_SEARCH_FEATURE_MAP[item.resultType || ''];
  if (feature && !isFeatureEnabled(feature)) return false;
  const text = `${item.title || ''} ${item.subtitle || ''} ${item.description || ''} ${item.actionType || ''}`.toLowerCase();
  if (text.includes('forecast') && !isFeatureEnabled('forecasts')) return false;
  if (text.includes('document') && !isFeatureEnabled('documents')) return false;
  return true;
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
    const feature = GLOBAL_SEARCH_FEATURE_MAP[type];
    if (feature && typeof isFeatureEnabled === 'function' && !isFeatureEnabled(feature)) return '';
    const rows = results.filter(item => item.resultType === type);
    if (!rows.length) return '';
    return `
      <div class="global-search-group">
        <div class="global-search-group-title">${label}</div>
        ${rows.map(item => `
          <button type="button" class="global-search-result" data-search-id="${escapeHTML(item.id)}" onclick="handleGlobalSearchSelect(this.dataset.searchId)">
            <span class="global-search-icon"><i class="fa-solid ${GLOBAL_SEARCH_ICONS[item.resultType] || 'fa-magnifying-glass'}"></i></span>
            <span class="global-search-main">
              <span class="global-search-title">${highlightSearchMatch(item.title, query)}</span>
              ${item.subtitle ? `<span class="global-search-subtitle">${highlightSearchMatch(item.subtitle, query)}</span>` : ''}
              ${item.description ? `<span class="global-search-description">${highlightSearchMatch(item.description, query)}</span>` : ''}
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
    const normalized = (rpcResults || [])
      .map(normalizeGlobalSearchResult)
      .concat(generatedResults)
      .filter(isSearchResultVisible);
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
  if (e.key === 'Escape') {
    closeGlobalSearch();
    const input = document.getElementById('global-search');
    if (input) input.blur();
  }
});
