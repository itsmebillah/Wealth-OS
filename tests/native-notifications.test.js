const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const native = require('../frontend/js/native-notifications.js');

test('maps the canonical notification payload without changing its action', () => {
  const message = native.payload({
    id: 'product-deposit-due-1',
    title: 'DPS deposit due today',
    message: 'Deposit BDT 5,000 today.',
    actionType: 'page',
    targetId: 'contracts',
    fallbackPage: 'contracts',
    createdAtRaw: '2026-07-19T00:00:00Z'
  });
  assert.equal(message.type, 'WEALTH_OS_SHOW_NOTIFICATION');
  assert.equal(message.notification.options.tag, 'wealth-os-product-deposit-due-1');
  assert.equal(message.notification.options.data.targetId, 'contracts');
  assert.equal(message.notification.options.renotify, false);
  assert.equal(message.notification.options.silent, false);
  assert.deepEqual(message.notification.options.vibrate, [200, 100, 200]);
});

test('service worker owns native display, dedup tag, and click navigation', () => {
  const sw = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'sw.js'), 'utf8');
  assert.match(sw, /WEALTH_OS_SHOW_NOTIFICATION/);
  assert.match(sw, /showNotification/);
  assert.match(sw, /notificationclick/);
  assert.match(sw, /clients\.openWindow/);
  assert.match(sw, /WEALTH_OS_NOTIFICATION_CLICK/);
});

test('canonical notification generation invokes one optional delivery channel', () => {
  const data = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'js', 'supabase.js'), 'utf8');
  assert.match(data, /wealthNativeNotifications\.deliver\(result, profile && profile\.id\)/);
  assert.equal((data.match(/wealthNativeNotifications\.deliver/g) || []).length, 1);
});
