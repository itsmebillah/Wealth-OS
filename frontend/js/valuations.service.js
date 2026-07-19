(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) {
    root.wealthValuations = api;
    if (root.wealthData) {
      root.wealthData.getWealthValuations = api.getWealthValuations;
      root.wealthData.getValuationHistory = api.getValuationHistory;
      root.wealthData.recordAssetValuation = api.recordAssetValuation;
    }
  }
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";
  var METHODS = Object.freeze(["book_value", "purchase_value", "current_market_value", "carrying_value", "expected_maturity_value", "liquidation_value", "estimated_value"]);
  var SOURCES = Object.freeze(["manual", "market_feed", "nav", "broker_import", "bank_statement", "contract_formula", "system_generated"]);
  var VERIFICATION_STATUSES = Object.freeze(["unverified", "pending", "verified", "rejected"]);
  function text(value) { return String(value == null ? "" : value).trim(); }
  function numberOrNull(value) { if (value === "" || value == null) return null; var n = Number(value); return Number.isFinite(n) ? n : null; }
  function label(value) { return text(value).split("_").map(function (p) { return p ? p.charAt(0).toUpperCase() + p.slice(1) : ""; }).join(" "); }
  function compareCurrent(a, b) {
    return text(b.effectiveDate).localeCompare(text(a.effectiveDate)) || text(b.recordedAt).localeCompare(text(a.recordedAt)) || text(b.id).localeCompare(text(a.id));
  }
  function selectCurrentValuation(history) {
    var rows = (history || []).filter(function (x) { return x && x.verificationStatus !== "rejected" && x.isCurrentCandidate !== false; }).slice().sort(compareCurrent);
    return rows.length ? rows[0] : null;
  }
  function normalizePayload(payload) {
    var p = payload || {};
    var mode = text(p.inputMode).toLowerCase();
    return { assetId: text(p.assetId), inputMode: mode, valuationMethod: text(p.valuationMethod).toLowerCase(), valuationSource: text(p.valuationSource || "manual").toLowerCase(), unitPrice: numberOrNull(p.unitPrice), directValue: numberOrNull(p.directValue), effectiveDate: text(p.effectiveDate), confidence: numberOrNull(p.confidence), verificationStatus: text(p.verificationStatus || "unverified").toLowerCase(), reason: text(p.reason) };
  }
  function validatePayload(payload, today) {
    var v = normalizePayload(payload), errors = [], currentDate = today || new Date().toISOString().slice(0, 10);
    if (!v.assetId) errors.push("Asset is required.");
    if (METHODS.indexOf(v.valuationMethod) < 0) errors.push("Select a supported valuation method.");
    if (v.valuationSource !== "manual") errors.push("Interactive updates must use the Manual source.");
    if (v.inputMode !== "unit_price" && v.inputMode !== "direct_value") errors.push("Asset valuation input mode is required.");
    if (v.inputMode === "unit_price" && (v.unitPrice == null || v.unitPrice < 0)) errors.push("Current unit price must be zero or greater.");
    if (v.inputMode === "direct_value" && (v.directValue == null || v.directValue < 0)) errors.push("Estimated value must be zero or greater.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.effectiveDate)) errors.push("Effective date is required."); else if (v.effectiveDate > currentDate) errors.push("Effective date cannot be in the future.");
    if (v.confidence != null && (v.confidence < 0 || v.confidence > 100)) errors.push("Confidence must be between 0 and 100.");
    if (VERIFICATION_STATUSES.indexOf(v.verificationStatus) < 0) errors.push("Select a valid verification status.");
    if (!v.reason || v.reason.length > 500) errors.push("Reason must contain between 1 and 500 characters.");
    return { valid: !errors.length, errors: errors, value: v };
  }
  function mapWealthValuation(r) {
    return { subjectType: r.subject_type, subjectId: r.subject_id, name: r.subject_name, family: r.subject_family || "future_product", method: r.valuation_method, source: r.valuation_source, currentValue: Number(r.current_value || 0), netWorthValue: Number(r.net_worth_value || 0), currencyCode: r.currency_code || "BDT", effectiveDate: r.effective_date, recordedAt: r.recorded_at, confidence: numberOrNull(r.confidence), verificationStatus: r.verification_status, automated: !!r.is_automated, freshnessDays: numberOrNull(r.freshness_days), freshness: r.freshness, missingData: !!r.missing_data, balanceNature: r.balance_nature, status: r.status };
  }
  function mapHistory(r) { return { id: r.id, assetId: r.asset_id, financialAccountId: r.financial_account_id, method: r.valuation_method, source: r.valuation_source, value: Number(r.value), inputMode: r.input_mode || null, unitPrice: numberOrNull(r.input_unit_price), quantity: numberOrNull(r.input_quantity), currencyCode: r.currency_code, effectiveDate: r.effective_date, recordedAt: r.recorded_at, confidence: numberOrNull(r.confidence), verificationStatus: r.verification_status, isCurrentCandidate: r.is_current_candidate !== false, reason: r.reason }; }
  function addHistoryAnalytics(history) {
    var chronological = (history || []).slice().sort(function (a, b) { return compareCurrent(b, a); });
    return chronological.map(function (item, index) {
      var previous = index ? chronological[index - 1] : null;
      var change = previous ? item.value - previous.value : null;
      var changePercent = previous && previous.value !== 0 ? change / Math.abs(previous.value) * 100 : null;
      var elapsed = previous && previous.recordedAt && item.recordedAt ? Math.max(0, (new Date(item.recordedAt) - new Date(previous.recordedAt)) / 1000) : null;
      return Object.assign({}, item, { previousValue: previous ? previous.value : null, changeAmount: change, changePercent: changePercent, direction: change == null || change === 0 ? "unchanged" : change > 0 ? "appreciation" : "depreciation", timeSincePreviousSeconds: elapsed });
    }).sort(compareCurrent);
  }
  function client() { if (typeof window === "undefined" || !window.wealthServiceContext) throw new Error("Valuation data client is unavailable."); return window.wealthServiceContext.ensureClient(); }
  async function getWealthValuations() { var r = await client().from("canonical_wealth_valuations").select("*").order("subject_type").order("subject_name"); if (r.error) throw r.error; return (r.data || []).map(mapWealthValuation); }
  async function getValuationHistory(subjectType, subjectId) { var q = client().from("valuations").select("*").order("effective_date", { ascending: false }).order("recorded_at", { ascending: false }); q = subjectType === "financial_account" ? q.eq("financial_account_id", subjectId) : q.eq("asset_id", subjectId); var r = await q; if (r.error) throw r.error; return (r.data || []).map(mapHistory); }
  async function getAssetValuationContext(assetId) { var r = await client().rpc("asset_valuation_input_context", { p_asset_id: assetId }); if (r.error) throw r.error; if (!r.data) throw new Error("Asset valuation context is unavailable."); return { assetId: r.data.assetId, assetType: r.data.assetType, assetName: r.data.assetName, inputMode: r.data.inputMode, inputLabel: r.data.inputLabel, quantity: numberOrNull(r.data.quantity), averageCost: numberOrNull(r.data.averageCost), investedAmount: numberOrNull(r.data.investedAmount), currentUnitPrice: numberOrNull(r.data.currentUnitPrice), currentTotalValue: Number(r.data.currentTotalValue || 0), valuationMethod: r.data.valuationMethod }; }
  async function calculateAssetValuation(assetId, unitPrice, directValue) { var r = await client().rpc("calculate_asset_type_aware_valuation", { p_asset_id: assetId, p_unit_price: numberOrNull(unitPrice), p_direct_value: numberOrNull(directValue) }); if (r.error) throw r.error; return { inputMode: r.data.inputMode, quantity: numberOrNull(r.data.quantity), averageCost: numberOrNull(r.data.averageCost), investedAmount: numberOrNull(r.data.investedAmount), totalValue: Number(r.data.totalValue || 0), currentPositionValue: Number(r.data.currentPositionValue || 0), unrealizedProfit: numberOrNull(r.data.unrealizedProfit), roi: numberOrNull(r.data.roi), gainPercent: numberOrNull(r.data.gainPercent), portfolioContribution: numberOrNull(r.data.portfolioContribution) }; }
  async function recordAssetValuation(payload) { var v = validatePayload(payload); if (!v.valid) return { success: false, message: v.errors[0], errors: v.errors }; var r = await client().rpc("record_asset_type_aware_valuation", { p_payload: v.value }); if (r.error) throw r.error; return { success: true, id: r.data }; }
  return { METHODS: METHODS, SOURCES: SOURCES, VERIFICATION_STATUSES: VERIFICATION_STATUSES, label: label, normalizePayload: normalizePayload, validatePayload: validatePayload, selectCurrentValuation: selectCurrentValuation, mapWealthValuation: mapWealthValuation, addHistoryAnalytics: addHistoryAnalytics, getWealthValuations: getWealthValuations, getValuationHistory: getValuationHistory, getAssetValuationContext: getAssetValuationContext, calculateAssetValuation: calculateAssetValuation, recordAssetValuation: recordAssetValuation };
});
