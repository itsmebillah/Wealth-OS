function doGet(e) {
  return handleApiRequest_("GET", e);
}

function doPost(e) {
  return handleApiRequest_("POST", e);
}

function doOptions(e) {
  return optionsResponse_();
}

function handleApiRequest_(method, e) {
  try {
    var route = getRoute_(e);
    var body = method === "POST" ? getRequestBody_(e) : null;

    if (method === "GET") {
      if (route === "/health") {
        return jsonResponse_({
          success: true,
          data: {
            status: "ok",
            timestamp: new Date().toISOString(),
            app: "Wealth OS API"
          }
        });
      }

      if (route === "/dashboard") {
        return jsonResponse_({
          success: true,
          data: getDashboardData()
        });
      }

      if (route === "/categories") {
        return jsonResponse_({
          success: true,
          data: getCategories()
        });
      }

      if (route === "/wallets/basic") {
        return jsonResponse_({
          success: true,
          data: getWallets()
        });
      }

      if (route === "/assets") {
        return jsonResponse_({
          success: true,
          data: getAssets()
        });
      }

      if (route === "/transactions") {
        return jsonResponse_({
          success: true,
          data: getTransactions(getQueryParams_(e))
        });
      }

      if (route === "/wallets") {
        return jsonResponse_({
          success: true,
          data: getWalletsDetailed()
        });
      }

      if (route === "/goals") {
        return jsonResponse_({
          success: true,
          data: getGoals()
        });
      }
    }

    if (method === "POST" && route === "/health") {
      return jsonResponse_({
        success: true,
        data: {
          status: "ok",
          timestamp: new Date().toISOString(),
          app: "Wealth OS API",
          method: "POST"
        }
      });
    }

    if (method === "POST" && route === "/auth/login") {
      return jsonResponse_({
        success: true,
        data: verifyPassword(body && body.password)
      });
    }

    if (method === "POST" && route === "/auth/verify-pin") {
      return jsonResponse_({
        success: true,
        data: verifyPin(body && body.userId, body && body.pin)
      });
    }

    return jsonResponse_(
      {
        success: false,
        error: "Not found",
        route: route,
        method: method
      },
      404
    );
  } catch (error) {
    return jsonResponse_(
      {
        success: false,
        error: error && error.message ? error.message : String(error)
      },
      500
    );
  }
}

function getRoute_(e) {
  var path = e && e.pathInfo ? String(e.pathInfo) : "";
  path = path.replace(/^\/+|\/+$/g, "");
  return path ? "/" + path : "/health";
}

function getQueryParams_(e) {
  var params = e && e.parameter ? e.parameter : {};
  var filters = {};

  ["type", "assetId", "walletId", "search"].forEach(function(key) {
    if (params[key] != null && params[key] !== "") {
      filters[key] = String(params[key]);
    }
  });

  return filters;
}

function getRequestBody_(e) {
  var raw = e && e.postData && e.postData.contents ? e.postData.contents : "";
  if (!raw) {
    return {};
  }

  try {
    return JSON.parse(raw);
  } catch (error) {
    return {};
  }
}

function jsonResponse_(payload, statusCode) {
  return ContentService
    .createTextOutput(JSON.stringify({
      success: payload.success,
      data: payload.data || null,
      error: payload.error || null,
      meta: {
        status: statusCode || 200,
        cors: getCorsHeaders_()
      }
    }))
    .setMimeType(ContentService.MimeType.JSON);
}

function optionsResponse_() {
  return ContentService
    .createTextOutput(JSON.stringify({
      success: true,
      data: null,
      error: null,
      meta: {
        status: 204,
        cors: getCorsHeaders_()
      }
    }))
    .setMimeType(ContentService.MimeType.JSON);
}

function getCorsHeaders_() {
  return {
    "Access-Control-Allow-Origin": "https://wealth-os-sooty-six.vercel.app",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  };
}
