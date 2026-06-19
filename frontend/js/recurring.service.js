(function () {
  var ctx = window.wealthServiceContext || {};
  var ensureClient = ctx.ensureClient;
  var pendingResult = ctx.pendingResult;
  var toIsoDate = ctx.toIsoDate;
  var formatDisplayDate = ctx.formatDisplayDate;
  var titleCase = ctx.titleCase;
  var displayTransactionType = ctx.displayTransactionType;
  var getCurrentProfile = ctx.getCurrentProfile;
  var TRANSACTION_TYPE_LOOKUP = ctx.TRANSACTION_TYPE_LOOKUP;
  async function getRecurringRules() {
    var sb = ensureClient();
    var profile = await getCurrentProfile();
    if (!profile) return [];
    var response = await sb
      .from("recurring_rules")
      .select("id, name, rule_type, transaction_type, amount, fee, tax, wallet_id, to_wallet_id, asset_id, frequency, interval_count, start_date, end_date, next_run_date, last_run_date, status, description_template, allocation_enabled, allocation_method, allocation_target_scope, allocation_target_asset_type_id, created_at")
      .eq("user_id", profile.id)
      .order("next_run_date", { ascending: true })
      .order("created_at", { ascending: false });
    if (response.error) throw response.error;
    return (response.data || []).map(function (row) {
      return {
        id: row.id,
        name: row.name || "",
        ruleType: row.rule_type || "",
        ruleTypeLabel: titleCase(String(row.rule_type || "").replace(/_/g, " ")),
        transactionType: displayTransactionType(row.transaction_type),
        transactionTypeValue: row.transaction_type || "",
        amount: Number(row.amount || 0),
        fee: Number(row.fee || 0),
        tax: Number(row.tax || 0),
        walletId: row.wallet_id || "",
        toWalletId: row.to_wallet_id || "",
        assetId: row.asset_id || "",
        frequency: row.frequency || "",
        frequencyLabel: titleCase(row.frequency || ""),
        intervalCount: Number(row.interval_count || 1),
        startDate: row.start_date || "",
        endDate: row.end_date || "",
        nextRunDate: row.next_run_date || "",
        nextRunDisplay: row.next_run_date ? formatDisplayDate(row.next_run_date, false) : "—",
        lastRunDate: row.last_run_date || "",
        status: row.status || "active",
        descriptionTemplate: row.description_template || "",
        allocationEnabled: !!row.allocation_enabled,
        allocationMethod: row.allocation_method || "",
        allocationTargetScope: row.allocation_target_scope || "",
        allocationTargetAssetTypeId: row.allocation_target_asset_type_id || "",
        createdAt: row.created_at || ""
      };
    });
  }

  async function previewRecurringRule(payload) {
    var sb = ensureClient();
    var response = await sb.rpc("preview_recurring_rule", { payload: normalizeRecurringRulePayload(payload) });
    if (response.error) throw response.error;
    return response.data || {};
  }

  function normalizeRecurringRulePayload(payload) {
    payload = payload || {};
    return {
      name: payload.name || "",
      rule_type: payload.ruleType || payload.rule_type || "generic_expense",
      transaction_type: TRANSACTION_TYPE_LOOKUP[payload.transactionType] || payload.transactionType || payload.transaction_type || "expense",
      wallet_id: payload.walletId || payload.wallet_id || null,
      to_wallet_id: payload.toWalletId || payload.to_wallet_id || null,
      asset_id: payload.assetId || payload.asset_id || null,
      amount: Number(payload.amount || 0),
      fee: Number(payload.fee || 0),
      tax: Number(payload.tax || 0),
      frequency: String(payload.frequency || "monthly").toLowerCase(),
      interval_count: Number(payload.intervalCount || payload.interval_count || 1),
      start_date: payload.startDate || payload.start_date || null,
      end_date: payload.endDate || payload.end_date || null,
      status: payload.status || "active",
      description_template: payload.descriptionTemplate || payload.description_template || "",
      allocation_enabled: !!(payload.allocationEnabled || payload.allocation_enabled),
      allocation_method: payload.allocationMethod || payload.allocation_method || null,
      allocation_target_scope: payload.allocationTargetScope || payload.allocation_target_scope || null,
      allocation_target_asset_type_id: payload.allocationTargetAssetTypeId || payload.allocation_target_asset_type_id || null
    };
  }

  async function addRecurringRule(payload) {
    var sb = ensureClient();
    var response = await sb.rpc("create_recurring_rule", { payload: normalizeRecurringRulePayload(payload) });
    if (response.error) throw response.error;
    var row = Array.isArray(response.data) ? response.data[0] : response.data;
    return { success: true, id: row ? row.rule_id : null, nextRunDate: row ? row.next_run_date : null, status: row ? row.status : "active" };
  }

  async function updateRecurringRule(id, payload) {
    var sb = ensureClient();
    var response = await sb.rpc("update_recurring_rule", { rule_id: id, payload: normalizeRecurringRulePayload(payload) });
    if (response.error) throw response.error;
    var row = Array.isArray(response.data) ? response.data[0] : response.data;
    return { success: true, id: row ? row.updated_rule_id : id, nextRunDate: row ? row.next_run_date : null, status: row ? row.status : "" };
  }

  async function toggleRuleStatus(id, status) {
    var sb = ensureClient();
    var response = await sb.rpc("toggle_recurring_rule", { rule_id: id, status: status });
    if (response.error) throw response.error;
    var row = Array.isArray(response.data) ? response.data[0] : response.data;
    return { success: true, id: row ? row.updated_rule_id : id, status: row ? row.updated_status : status };
  }

  async function deleteRecurringRule(id) {
    var sb = ensureClient();
    var response = await sb.rpc("archive_recurring_rule", { rule_id: id });
    if (response.error) throw response.error;
    return { success: true, id: id, status: "archived" };
  }

  async function runRecurringRuleOnce(id, scheduledFor) {
    var sb = ensureClient();
    var response = await sb.rpc("run_recurring_rule_once", { p_rule_id: id, p_scheduled_for: scheduledFor || toIsoDate(new Date()) });
    if (response.error) throw response.error;
    var row = Array.isArray(response.data) ? response.data[0] : response.data;
    return {
      success: true,
      transactionId: row ? row.transaction_id : null,
      allocationId: row ? row.allocation_id : null,
      nextRunDate: row ? row.next_run_date : null,
      runStatus: row ? row.run_status : ""
    };
  }

  async function runRecurringAutomation() {
    return pendingResult("Recurring scheduler is not implemented yet. Use Run Once on an individual rule.");
  }


  Object.assign(window.wealthData, {
    getRecurringRules: getRecurringRules,
    previewRecurringRule: previewRecurringRule,
    addRecurringRule: addRecurringRule,
    updateRecurringRule: updateRecurringRule,
    toggleRuleStatus: toggleRuleStatus,
    deleteRecurringRule: deleteRecurringRule,
    runRecurringRuleOnce: runRecurringRuleOnce,
    runRecurringAutomation: runRecurringAutomation
  });
})();