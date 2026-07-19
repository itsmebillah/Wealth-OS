(function (root, factory) {
  var api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.wealthNativeNotifications = api;
})(typeof window !== "undefined" ? window : globalThis, function (root) {
  "use strict";

  var STORAGE_KEY = "wealthos_native_notification_delivery_v1";
  var MESSAGE_TYPE = "WEALTH_OS_SHOW_NOTIFICATION";
  var ROUTE_TYPE = "WEALTH_OS_NOTIFICATION_CLICK";

  function supported() {
    return Boolean(root && root.Notification && root.navigator && root.navigator.serviceWorker);
  }

  function permission() {
    return supported() ? root.Notification.permission : "unsupported";
  }

  function readDelivered() {
    if (!root || !root.localStorage) return {};
    try { return JSON.parse(root.localStorage.getItem(STORAGE_KEY) || "{}"); }
    catch (error) { return {}; }
  }

  function writeDelivered(value) {
    if (!root || !root.localStorage) return;
    try { root.localStorage.setItem(STORAGE_KEY, JSON.stringify(value)); }
    catch (error) { /* Notification delivery must never interrupt the application. */ }
  }

  function notificationKey(item) {
    return String(item && item.id || "");
  }

  function route(item) {
    return {
      id: notificationKey(item),
      actionType: item.actionType || "page",
      targetId: item.targetId || item.fallbackPage || "notifications",
      fallbackPage: item.fallbackPage || "notifications",
      periodType: item.periodType || ""
    };
  }

  function payload(item) {
    return {
      type: MESSAGE_TYPE,
      notification: {
        id: notificationKey(item),
        title: item.title || "Wealth OS",
        options: {
          body: item.message || "",
          icon: "/icons/icon-192.png",
          badge: "/icons/favicon-32.png",
          tag: "wealth-os-" + notificationKey(item),
          renotify: false,
          silent: false,
          vibrate: [200, 100, 200],
          timestamp: Date.parse(item.createdAtRaw || "") || Date.now(),
          data: route(item)
        }
      }
    };
  }

  async function registration() {
    if (!supported()) return null;
    return root.navigator.serviceWorker.ready;
  }

  async function requestPermission() {
    if (!supported()) return "unsupported";
    if (root.Notification.permission !== "default") return root.Notification.permission;
    return root.Notification.requestPermission();
  }

  async function deliver(items, ownerId) {
    if (!supported() || permission() !== "granted") return { delivered: 0, permission: permission() };
    var worker = await registration();
    if (!worker) return { delivered: 0, permission: permission() };
    var delivered = readDelivered();
    var count = 0;
    var ownerPrefix = String(ownerId || "device") + ":";
    var visible = (items || []).filter(function (item) {
      return item && item.readStatus === "Unread" && notificationKey(item) && !delivered[ownerPrefix + notificationKey(item)];
    });
    for (var i = 0; i < visible.length; i += 1) {
      var item = visible[i];
      var message = payload(item);
      if (worker.active) worker.active.postMessage(message);
      else await worker.showNotification(message.notification.title, message.notification.options);
      delivered[ownerPrefix + notificationKey(item)] = item.createdAtRaw || new Date().toISOString();
      count += 1;
    }
    writeDelivered(delivered);
    return { delivered: count, permission: permission() };
  }

  function listenForClicks(handler) {
    if (!supported() || typeof handler !== "function") return;
    root.navigator.serviceWorker.addEventListener("message", function (event) {
      if (event.data && event.data.type === ROUTE_TYPE) handler(event.data.notification || {});
    });
  }

  return Object.freeze({
    MESSAGE_TYPE: MESSAGE_TYPE,
    ROUTE_TYPE: ROUTE_TYPE,
    supported: supported,
    permission: permission,
    requestPermission: requestPermission,
    deliver: deliver,
    payload: payload,
    listenForClicks: listenForClicks
  });
});
