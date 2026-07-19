const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const native = require('../frontend/js/native-notifications.js');

function runtime(showNotification) {
  const values = new Map();
  const listeners = {};
  const window = {
    Notification: { permission: 'granted', requestPermission: async () => 'granted' },
    localStorage: { getItem: key => values.has(key) ? values.get(key) : null, setItem: (key,value) => values.set(key,value) },
    navigator: { serviceWorker: { ready: Promise.resolve({ active: {}, showNotification }), addEventListener: (type,handler) => { listeners[type]=handler; } } }
  };
  const context = { window, globalThis: window, module: undefined, Object, Boolean, String, JSON, Date, Promise, Array, Number, Error, setTimeout };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','frontend','js','native-notifications.js'),'utf8'), context);
  return { api: window.wealthNativeNotifications, values, listeners };
}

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
  assert.match(sw, /includeUncontrolled: true/);
  assert.match(sw, /existing\.focus\(\)/);
});

test('canonical notification generation invokes one optional delivery channel', () => {
  const data = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'js', 'supabase.js'), 'utf8');
  assert.match(data, /wealthNativeNotifications\.deliver\(result, profile && profile\.id\)/);
  assert.equal((data.match(/wealthNativeNotifications\.deliver/g) || []).length, 1);
});

test('delivers once, preserves preferences, and records native history', async () => {
  const shown=[];
  const env=runtime(async (title,options)=>shown.push({title,options}));
  const item={id:'budget-1',title:'Budget alert',message:'Review spending',readStatus:'Unread',createdAtRaw:'2026-07-19T00:00:00Z'};
  assert.equal((await env.api.deliver([item],'user-1')).delivered,1);
  assert.equal((await env.api.deliver([item],'user-1')).delivered,0);
  assert.equal(shown.length,1);
  assert.equal(env.api.history()[0].delivered,true);
  env.api.setPreferences({sound:false,vibration:false});
  const next=env.api.payload(Object.assign({},item,{id:'budget-2'}));
  assert.equal(next.notification.options.silent,true);
  assert.deepEqual(Array.from(next.notification.options.vibrate),[]);
});

test('stores failed delivery and retries it on the next session', async () => {
  let attempts=0;
  const env=runtime(async ()=>{attempts+=1;if(attempts===1)throw new Error('offline');});
  const item={id:'goal-1',title:'Goal reminder',message:'Review goal',readStatus:'Unread',createdAtRaw:'2026-07-19T00:00:00Z'};
  const failed=await env.api.deliver([item],'user-1');
  assert.equal(failed.failed,1);
  assert.equal(env.api.history()[0].status,'failed');
  assert.equal((await env.api.deliver([],'user-2')).delivered,0);
  const retried=await env.api.deliver([],'user-1');
  assert.equal(retried.delivered,1);
  assert.equal(env.api.history()[0].status,'delivered');
});

test('first-run and settings UI cover permission states, test delivery, and history', () => {
  const app=fs.readFileSync(path.join(__dirname,'..','frontend','js','app.js'),'utf8');
  const notifications=fs.readFileSync(path.join(__dirname,'..','frontend','js','notifications.js'),'utf8');
  const html=fs.readFileSync(path.join(__dirname,'..','frontend','index.html'),'utf8');
  for(const text of ['Stay Updated','Enable Notifications','Maybe Later','DPS deposits','FDR maturity'])assert.ok(html.includes(text),text);
  for(const text of ['Permission Status','Browser Support','Service Worker Status','Last Notification','Delivery History','Send Test Notification','Sound','Vibration'])assert.ok(app.includes(text),text);
  for(const fn of ['maybeShowNotificationOnboarding','sendNativeTestNotification','openBrowserNotificationSettings','setNativeNotificationEnabled'])assert.ok(notifications.includes(fn),fn);
});
