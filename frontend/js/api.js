(function () {
  var DEFAULT_API_BASE = "";
  var runtimeConfig = window.WEALTH_OS_CONFIG || {};
  var configuredApiBase = typeof runtimeConfig.apiBase === "string" && runtimeConfig.apiBase
    ? runtimeConfig.apiBase
    : (typeof window.WEALTH_OS_API_BASE === "string" ? window.WEALTH_OS_API_BASE : DEFAULT_API_BASE);
  var API_BASE = configuredApiBase.replace(/\/+$/, "");

  var endpointMap = {
    verifyPassword: { method: "POST", path: "/auth/login", body: ["password"] },
    verifyPin: { method: "POST", path: "/auth/verify-pin", body: ["userId", "pin"] },
    saveTheme: { method: "PATCH", path: "/users/theme", body: ["userId", "theme"] },
    getDashboardData: { method: "GET", path: "/dashboard" },
    getCategories: { method: "GET", path: "/categories" },
    getWallets: { method: "GET", path: "/wallets/basic" },
    getAssets: { method: "GET", path: "/assets" },
    toggleFavorite: { method: "POST", path: "/assets/{0}/favorite", pathArgs: [0] },
    addAsset: { method: "POST", path: "/assets", bodyArg: 0 },
    updateAsset: { method: "PATCH", path: "/assets/{id}", bodyArg: 0, idFrom: "id" },
    getAssetDetail: { method: "GET", path: "/assets/{0}", pathArgs: [0] },
    addAssetNote: { method: "POST", path: "/assets/{0}/notes", pathArgs: [0], body: ["assetId", "text"] },
    getTransactionTypes: { method: "GET", path: "/transaction-types" },
    getTransactions: { method: "GET", path: "/transactions", queryArg: 0 },
    addTransaction: { method: "POST", path: "/transactions", bodyArg: 0 },
    deleteTransaction: { method: "DELETE", path: "/transactions/{0}", pathArgs: [0] },
    getWalletsDetailed: { method: "GET", path: "/wallets" },
    addWallet: { method: "POST", path: "/wallets", bodyArg: 0 },
    updateWallet: { method: "PATCH", path: "/wallets/{id}", bodyArg: 0, idFrom: "id" },
    deleteWallet: { method: "DELETE", path: "/wallets/{0}", pathArgs: [0] },
    getGoals: { method: "GET", path: "/goals" },
    addGoal: { method: "POST", path: "/goals", bodyArg: 0 },
    updateGoal: { method: "PATCH", path: "/goals/{id}", bodyArg: 0, idFrom: "id" },
    addToGoal: { method: "POST", path: "/goals/{0}/add", pathArgs: [0], body: ["goalId", "amount"] },
    getRecurringRules: { method: "GET", path: "/recurring-rules" },
    addRecurringRule: { method: "POST", path: "/recurring-rules", bodyArg: 0 },
    toggleRuleStatus: { method: "POST", path: "/recurring-rules/{0}/toggle", pathArgs: [0] },
    deleteRecurringRule: { method: "DELETE", path: "/recurring-rules/{0}", pathArgs: [0] },
    runRecurringAutomation: { method: "POST", path: "/jobs/run-recurring" },
    getNotifications: { method: "GET", path: "/notifications" },
    markNotificationRead: { method: "POST", path: "/notifications/{0}/read", pathArgs: [0] },
    markAllRead: { method: "POST", path: "/notifications/read-all" },
    deleteNotification: { method: "DELETE", path: "/notifications/{0}", pathArgs: [0] },
    generateSmartNotifications: { method: "POST", path: "/jobs/generate-notifications" },
    getDocuments: { method: "GET", path: "/documents" },
    uploadDocument: { method: "POST", path: "/documents/upload", body: ["fileData", "fileName", "mimeType", "docType", "assetId", "notes"] },
    deleteDocument: { method: "DELETE", path: "/documents/{0}", pathArgs: [0] },
    generateMonthlyReport: { method: "GET", path: "/reports/monthly", query: ["year", "month"] },
    exportFullBackupJSON: { method: "GET", path: "/exports/backup" },
    exportTransactionsCSV: { method: "GET", path: "/exports/transactions" },
    getAnalyticsData: { method: "GET", path: "/analytics", query: ["days"] }
  };

  function createRunner(successHandler, failureHandler) {
    successHandler = successHandler || null;
    failureHandler = failureHandler || null;

    return new Proxy({}, {
      get: function (_, prop) {
        if (prop === "withSuccessHandler") {
          return function (handler) {
            return createRunner(handler, failureHandler);
          };
        }

        if (prop === "withFailureHandler") {
          return function (handler) {
            return createRunner(successHandler, handler);
          };
        }

        return function () {
          var args = Array.prototype.slice.call(arguments);
          callApi_(String(prop), args)
            .then(function (result) {
              if (typeof successHandler === "function") {
                successHandler(result);
              }
            })
            .catch(function (error) {
              if (typeof failureHandler === "function") {
                failureHandler(error);
                return;
              }
              console.error("API call failed:", prop, error);
            });
        };
      }
    });
  }

  function callApi_(fnName, args) {
    var config = endpointMap[fnName];
    if (!config) {
      return Promise.reject(new Error("No API mapping found for " + fnName));
    }

    var path = buildPath_(config, args);
    var url = API_BASE + path + buildQueryString_(config, args);
    var options = {
      method: config.method,
      headers: {}
    };

    if (config.method === "POST") {
      // Apps Script web apps are more reliable with simple cross-origin POSTs.
      options.headers["Content-Type"] = "text/plain;charset=UTF-8";
      options.body = JSON.stringify(buildBody_(config, args));
    } else if (config.method !== "GET" && config.method !== "DELETE") {
      options.headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(buildBody_(config, args));
    }

    return fetch(url, options)
      .then(function (response) {
        if (!response.ok) {
          throw new Error("HTTP " + response.status);
        }
        return response.json();
      })
      .then(function (payload) {
        if (payload && payload.success === false) {
          return payload;
        }
        return payload && Object.prototype.hasOwnProperty.call(payload, "data") ? payload.data : payload;
      });
  }

  function buildPath_(config, args) {
    var path = config.path;
    var bodyArg = config.bodyArg != null ? args[config.bodyArg] : null;

    if (config.pathArgs) {
      config.pathArgs.forEach(function (argIndex, i) {
        path = path.replace("{" + i + "}", encodeURIComponent(args[argIndex]));
      });
    }

    if (config.idFrom && bodyArg && bodyArg[config.idFrom] != null) {
      path = path.replace("{id}", encodeURIComponent(bodyArg[config.idFrom]));
    }

    return path;
  }

  function buildQueryString_(config, args) {
    var params = new URLSearchParams();

    if (config.queryArg != null && args[config.queryArg]) {
      Object.keys(args[config.queryArg]).forEach(function (key) {
        var value = args[config.queryArg][key];
        if (value !== "" && value != null) {
          params.append(key, value);
        }
      });
    }

    if (config.query) {
      config.query.forEach(function (key, i) {
        var value = args[i];
        if (value !== "" && value != null) {
          params.append(key, value);
        }
      });
    }

    var queryString = params.toString();
    return queryString ? "?" + queryString : "";
  }

  function buildBody_(config, args) {
    if (config.bodyArg != null) {
      return args[config.bodyArg];
    }

    if (config.body) {
      var payload = {};
      config.body.forEach(function (key, i) {
        payload[key] = args[i];
      });
      return payload;
    }

    return {};
  }

  window.google = window.google || {};
  window.google.script = window.google.script || {};
  window.google.script.run = createRunner();
})();
