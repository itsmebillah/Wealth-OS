const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function runtime() {
  const elements = {
    'notif-list': { innerHTML: '' },
    'notif-count': { textContent: '' },
    'notif-dot': { style: {} }
  };
  const window = { location: { search: '', pathname: '/' }, addEventListener() {} };
  const context = {
    window,
    document: {
      getElementById: id => elements[id] || null,
      querySelectorAll: () => []
    },
    console, URLSearchParams, Date, Number, String, Array, Object, Promise, setTimeout
  };
  vm.createContext(context);
  for (const file of ['utils.js', 'notifications.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'frontend', 'js', file), 'utf8'), context);
  }
  return { context, elements };
}

test('alert rendering escapes stored notification fields and ids', () => {
  const { context, elements } = runtime();
  vm.runInContext(`_notifData = [{
    id: "x');alert(1);//",
    title: '<img src=x onerror=alert(1)>',
    message: '<script>alert(2)</script>',
    category: 'Critical" onclick="alert(3)',
    createdAt: '<b>today</b>',
    dueDate: 'not-a-date',
    actionLabel: '<i>Open</i>',
    readStatus: 'Unread'
  }]; _notifTab = 'alerts'; renderNotifications();`, context);
  const html = elements['notif-list'].innerHTML;
  assert.doesNotMatch(html, /<img|<script|<b>today|<i>Open/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(html, /notif-icon System/);
  assert.doesNotMatch(html, /onclick="[^"]*alert\(1\)/);
  assert.match(html, /onclick="handleNotificationAction\(this\.dataset\.notificationId\)"/);
  assert.match(html, /onclick="markRead\(this\.dataset\.notificationId\)"/);
  assert.match(html, /onclick="removeNotif\(this\.dataset\.notificationId\)"/);
  assert.doesNotMatch(html, /Invalid Date/);
});

test('known categories and valid due dates still render', () => {
  const { context, elements } = runtime();
  vm.runInContext(`_notifData = [{
    id: 'goal-1', title: 'Goal reached', message: 'Nice work',
    category: 'Milestone', createdAt: '20 Dec 2026',
    dueDate: '2026-12-25T00:00:00Z', actionLabel: 'Review', readStatus: 'Read'
  }]; _notifTab = 'alerts'; renderNotifications();`, context);
  const html = elements['notif-list'].innerHTML;
  assert.match(html, /notif-icon Milestone/);
  assert.match(html, /Goal reached/);
  assert.match(html, /Due: 25 Dec 2026/);
  assert.doesNotMatch(html, /markRead/);
});

test('activity rendering passes its id through dataset, not inline code', () => {
  const { context, elements } = runtime();
  vm.runInContext(`_activityLogData = [{
    id: "a');alert(1);//", type: 'asset',
    title: '<b>Asset</b>', message: 'Saved', createdAt: 'today'
  }]; _notifTab = 'activity'; renderNotifications();`, context);
  const html = elements['notif-list'].innerHTML;
  assert.match(html, /onclick="handleActivityAction\(this\.dataset\.activityId\)"/);
  assert.doesNotMatch(html, /<b>Asset/);
  assert.doesNotMatch(html, /onclick="[^"]*alert\(1\)/);
});
