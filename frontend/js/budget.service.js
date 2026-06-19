(function () {
  var ctx = window.wealthServiceContext || {};
  var ensureClient = ctx.ensureClient;
  var toIsoDate = ctx.toIsoDate;
  var formatDisplayDate = ctx.formatDisplayDate;
  var getCurrentProfile = ctx.getCurrentProfile;
  function normalizeBudgetPeriodType(value) {
    value = String(value || "monthly").toLowerCase();
    return value === "yearly" ? "yearly" : "monthly";
  }

  function normalizeBudgetScope(value) {
    value = String(value || "overall").toLowerCase();
    return ["overall", "category", "asset_type", "wallet"].indexOf(value) >= 0 ? value : "overall";
  }

  function normalizeBudgetPayload(payload) {
    payload = payload || {};
    var scopeType = normalizeBudgetScope(payload.scopeType || payload.scope_type);
    return {
      budget_period_id: payload.budgetPeriodId || payload.budget_period_id || null,
      scope_type: scopeType,
      scope_key: scopeType === "category" ? (payload.scopeKey || payload.scope_key || null) : null,
      asset_type_id: scopeType === "asset_type" ? (payload.assetTypeId || payload.asset_type_id || null) : null,
      wallet_id: scopeType === "wallet" ? (payload.walletId || payload.wallet_id || null) : null,
      direction: payload.direction || "expense",
      budget_amount: Number(payload.budgetAmount || payload.budget_amount || 0),
      alert_threshold_pct: Number(payload.alertThresholdPct || payload.alert_threshold_pct || 80),
      notes: payload.notes || ""
    };
  }

  function mapBudgetTrackingRow(row) {
    row = row || {};
    return {
      budgetLineId: row.budget_line_id || "",
      budgetPeriodId: row.budget_period_id || "",
      periodType: row.period_type || "",
      periodStart: row.period_start || "",
      periodEnd: row.period_end || "",
      scopeType: row.scope_type || "",
      scopeLabel: row.scope_label || "",
      direction: row.direction || "",
      budgetAmount: Number(row.budget_amount || 0),
      actualAmount: Number(row.actual_amount || 0),
      remainingAmount: Number(row.remaining_amount || 0),
      utilizationPercent: Number(row.utilization_percent || 0),
      budgetStatus: row.budget_status || "healthy"
    };
  }

  async function getBudgetTracking(periodType) {
    var sb = ensureClient();
    var response = await sb.rpc("current_budget_tracking", {
      p_period_type: normalizeBudgetPeriodType(periodType),
      p_as_of: toIsoDate(new Date())
    });
    if (response.error) throw response.error;
    return (response.data || []).map(mapBudgetTrackingRow);
  }

  async function getBudgetTrackingSummary(periodType) {
    var sb = ensureClient();
    var response = await sb.rpc("current_budget_tracking_summary", {
      p_period_type: normalizeBudgetPeriodType(periodType),
      p_as_of: toIsoDate(new Date())
    });
    if (response.error) throw response.error;
    var row = Array.isArray(response.data) ? response.data[0] : response.data;
    if (!row) return null;
    return {
      budgetPeriodId: row.budget_period_id || "",
      periodType: row.period_type || normalizeBudgetPeriodType(periodType),
      periodStart: row.period_start || "",
      periodEnd: row.period_end || "",
      totalBudgetAmount: Number(row.total_budget_amount || 0),
      totalActualAmount: Number(row.total_actual_amount || 0),
      totalRemainingAmount: Number(row.total_remaining_amount || 0),
      averageUtilizationPercent: Number(row.average_utilization_percent || 0),
      budgetStatus: row.budget_status || "healthy",
      exceededCount: Number(row.exceeded_count || 0),
      warningCount: Number(row.warning_count || 0),
      healthyCount: Number(row.healthy_count || 0)
    };
  }

  async function getBudgetMetadata(periodType) {
    var sb = ensureClient();
    var profile = await getCurrentProfile();
    if (!profile) return { periods: [], lines: [] };
    var normalizedType = normalizeBudgetPeriodType(periodType);
    var periodsResponse = await sb
      .from("budget_periods")
      .select("id, period_type, period_start, period_end, name, status, created_at")
      .eq("user_id", profile.id)
      .eq("period_type", normalizedType)
      .neq("status", "archived")
      .order("period_start", { ascending: false });
    if (periodsResponse.error) throw periodsResponse.error;
    var periods = periodsResponse.data || [];
    var periodIds = periods.map(function (period) { return period.id; });
    if (!periodIds.length) return { periods: periods, lines: [] };
    var linesResponse = await sb
      .from("budget_lines")
      .select("id, budget_period_id, scope_type, scope_key, asset_type_id, wallet_id, direction, budget_amount, alert_threshold_pct, status, notes, created_at")
      .eq("user_id", profile.id)
      .in("budget_period_id", periodIds)
      .neq("status", "archived")
      .order("created_at", { ascending: true });
    if (linesResponse.error) throw linesResponse.error;
    return { periods: periods, lines: linesResponse.data || [] };
  }

  async function getBudgetActivityRows() {
    var sb = ensureClient();
    var profile = await getCurrentProfile();
    if (!profile) return { periods: [], lines: [] };
    var periodsResponse = await sb
      .from("budget_periods")
      .select("id, period_type, period_start, period_end, name, status, created_at, updated_at")
      .eq("user_id", profile.id)
      .order("created_at", { ascending: false });
    if (periodsResponse.error) return { periods: [], lines: [] };
    var periods = periodsResponse.data || [];
    var periodIds = periods.map(function (period) { return period.id; });
    if (!periodIds.length) return { periods: periods, lines: [] };
    var linesResponse = await sb
      .from("budget_lines")
      .select("id, budget_period_id, scope_type, scope_key, asset_type_id, wallet_id, direction, budget_amount, alert_threshold_pct, status, notes, created_at, updated_at")
      .eq("user_id", profile.id)
      .in("budget_period_id", periodIds)
      .order("created_at", { ascending: false });
    if (linesResponse.error) return { periods: periods, lines: [] };
    return { periods: periods, lines: linesResponse.data || [] };
  }

  function budgetScopeLabel(scopeType, scopeLabel) {
    if (scopeLabel) return scopeLabel;
    var labels = {
      overall: "Overall Budget",
      category: "Category Budget",
      asset_type: "Asset Type Budget",
      wallet: "Wallet Budget"
    };
    return labels[scopeType] || "Budget";
  }

  function budgetPeriodLabel(row) {
    if (!row) return "Budget";
    return (row.period_type === "yearly" ? "Yearly" : "Monthly") + " budget"
      + (row.period_start ? " from " + formatDisplayDate(row.period_start, false) : "");
  }

  async function saveBudgetLine(payload) {
    var sb = ensureClient();
    payload = payload || {};
    var periodType = normalizeBudgetPeriodType(payload.periodType || payload.period_type);
    var periodResponse = await sb.rpc("create_budget_period", {
      payload: {
        period_type: periodType,
        period_start: payload.periodStart || payload.period_start || toIsoDate(new Date()),
        name: payload.name || "",
        status: "active"
      }
    });
    if (periodResponse.error) throw periodResponse.error;
    var periodRow = Array.isArray(periodResponse.data) ? periodResponse.data[0] : periodResponse.data;
    var periodId = periodRow ? periodRow.budget_period_id : null;
    if (!periodId) throw new Error("Budget period could not be created.");

    if (payload.replaceBudgetLineId) {
      var archiveResponse = await sb.rpc("archive_budget_line", { p_budget_line_id: payload.replaceBudgetLineId });
      if (archiveResponse.error) throw archiveResponse.error;
    }

    var linePayload = normalizeBudgetPayload(Object.assign({}, payload, { budgetPeriodId: periodId }));
    var lineResponse = await sb.rpc("upsert_budget_line", { payload: linePayload });
    if (lineResponse.error) throw lineResponse.error;
    var lineRow = Array.isArray(lineResponse.data) ? lineResponse.data[0] : lineResponse.data;
    return {
      success: true,
      budgetPeriodId: periodId,
      budgetLineId: lineRow ? lineRow.budget_line_id : "",
      periodStart: periodRow ? periodRow.period_start : "",
      periodEnd: periodRow ? periodRow.period_end : ""
    };
  }

  async function archiveBudgetLine(id) {
    var sb = ensureClient();
    var response = await sb.rpc("archive_budget_line", { p_budget_line_id: id });
    if (response.error) throw response.error;
    return { success: true, id: id, status: "archived" };
  }


  ctx.getBudgetActivityRows = getBudgetActivityRows;

  Object.assign(window.wealthData, {
    getBudgetTracking: getBudgetTracking,
    getBudgetTrackingSummary: getBudgetTrackingSummary,
    getBudgetMetadata: getBudgetMetadata,
    saveBudgetLine: saveBudgetLine,
    archiveBudgetLine: archiveBudgetLine
  });
})();
