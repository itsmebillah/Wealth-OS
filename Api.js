function doGet(e) {
  return handleApiRequest_("GET", e);
}

function doPost(e) {
  return handleApiRequest_("POST", e);
}

function handleApiRequest_(method, e) {
  try {
    var route = getRoute_(e);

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

function getCorsHeaders_() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  };
}
