(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) {
    root.wealthPerformance = api;
    if (root.wealthData) {
      root.wealthData.getPerformance = api.getPerformance;
      root.wealthData.getPortfolioPerformance = api.getPortfolioPerformance;
      root.wealthData.getIncomeRanking = api.getIncomeRanking;
    }
  }
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  var CALCULATION_VERSION = "performance-v1";
  function numberOrNull(value) {
    if (value === null || value === undefined || value === "") return null;
    var number = Number(value);
    return Number.isFinite(number) ? number : null;
  }
  function formatMoney(value, currencyCode) {
    var number = numberOrNull(value);
    if (number === null) return "Not Yet Available";
    try { return new Intl.NumberFormat("en-BD", { style: "currency", currency: currencyCode || "BDT", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(number); }
    catch (error) { return (currencyCode || "BDT") + " " + number.toFixed(2); }
  }
  function formatPercent(value) {
    var number = numberOrNull(value);
    return number === null ? "Not Yet Available" : number.toFixed(2) + "%";
  }
  function mapPerformance(row) {
    var rawProfit = numberOrNull(row.raw_profit);
    var rawROI = numberOrNull(row.raw_roi);
    return {
      subjectType: row.subject_type, subjectId: row.subject_id, assetId: row.asset_id,
      financialAccountId: row.financial_account_id, name: row.subject_name || "",
      productType: row.product_type || "future_product", status: row.subject_status || "",
      rankingEligible: !!row.ranking_eligible, purchaseValue: numberOrNull(row.purchase_value),
      currentValue: numberOrNull(row.current_value), returnedCapital: numberOrNull(row.returned_capital),
      passiveIncome: numberOrNull(row.passive_income), dividendIncome: numberOrNull(row.dividend_income),
      directExpense: numberOrNull(row.direct_expense), allocatedExpense: numberOrNull(row.allocated_expense),
      totalExpense: numberOrNull(row.total_expense), rawProfit: rawProfit, formattedProfit: formatMoney(rawProfit, "BDT"),
      rawLoss: numberOrNull(row.raw_loss), rawROI: rawROI, formattedROI: formatPercent(rawROI),
      annualizedReturn: numberOrNull(row.annualized_return), incomeYield: numberOrNull(row.income_yield),
      realizedGain: numberOrNull(row.realized_gain), unrealizedGain: numberOrNull(row.unrealized_gain),
      totalReturn: numberOrNull(row.total_return), dividendReturn: numberOrNull(row.dividend_return),
      capitalGain: numberOrNull(row.capital_gain), netReturn: numberOrNull(row.net_return),
      profitContributionPercent: numberOrNull(row.profit_contribution_percent),
      performanceStatus: row.performance_status || "unavailable",
      calculationVersion: row.calculation_version || CALCULATION_VERSION,
      calculatedAt: row.calculated_at || null, valuationEffectiveDate: row.valuation_effective_date || null,
      dataQualityStatus: row.data_quality_status || "unavailable",
      xirr: numberOrNull(row.xirr), twr: numberOrNull(row.twr),
      riskAdjustedReturn: numberOrNull(row.risk_adjusted_return),
      benchmarkComparison: numberOrNull(row.benchmark_comparison), volatility: numberOrNull(row.volatility),
      sharpeRatio: numberOrNull(row.sharpe_ratio), advancedMetricsStatus: row.advanced_metrics_status || "not_yet_available"
    };
  }
  function applyPerformanceToAsset(asset, performance) {
    var target = asset;
    if (!performance) {
      target.rankingEligible = false;
      target.performanceStatus = "unavailable";
      target.performance = null;
      target.profit = null;
      target.rawProfit = null;
      target.rawROI = null;
      target.roi = null;
      return target;
    }
    target.performance = performance;
    target.rankingEligible = performance.rankingEligible;
    target.purchaseValue = performance.purchaseValue;
    target.currentValue = performance.currentValue;
    target.totalCostBasis = performance.purchaseValue;
    target.returnedCapital = performance.returnedCapital;
    target.passiveIncome = performance.passiveIncome;
    target.dividendIncome = performance.dividendIncome;
    target.directExpense = performance.directExpense;
    target.allocatedExpense = performance.allocatedExpense;
    target.totalExpense = performance.totalExpense;
    target.rawProfit = performance.rawProfit;
    target.profit = performance.rawProfit;
    target.rawROI = performance.rawROI;
    target.roi = performance.rawROI;
    target.formattedProfit = performance.formattedProfit;
    target.formattedROI = performance.formattedROI;
    target.incomeYield = performance.incomeYield;
    target.annualizedReturn = performance.annualizedReturn;
    target.realizedGain = performance.realizedGain;
    target.unrealizedGain = performance.unrealizedGain;
    target.totalReturn = performance.totalReturn;
    target.dividendReturn = performance.dividendReturn;
    target.capitalGain = performance.capitalGain;
    target.netReturn = performance.netReturn;
    target.profitContributionPercent = performance.profitContributionPercent;
    target.performanceStatus = performance.performanceStatus;
    target.calculationVersion = performance.calculationVersion;
    target.calculatedAt = performance.calculatedAt;
    return target;
  }
  function mapPortfolio(row) {
    row = row || {};
    var rawProfit = numberOrNull(row.raw_profit) || 0;
    var rawROI = numberOrNull(row.raw_roi);
    return {
      totalPurchaseValue: numberOrNull(row.total_purchase_value) || 0,
      totalCurrentValue: numberOrNull(row.total_current_value) || 0,
      rawProfit: rawProfit, formattedProfit: formatMoney(rawProfit, "BDT"), rawLoss: numberOrNull(row.raw_loss) || 0,
      rawROI: rawROI, formattedROI: formatPercent(rawROI), passiveIncome: numberOrNull(row.passive_income) || 0,
      dividendIncome: numberOrNull(row.dividend_income) || 0, realizedGain: numberOrNull(row.realized_gain),
      unrealizedGain: numberOrNull(row.unrealized_gain), totalReturn: numberOrNull(row.total_return) || 0,
      capitalGain: numberOrNull(row.capital_gain) || 0, netReturn: numberOrNull(row.net_return) || 0,
      directExpense: numberOrNull(row.direct_expense) || 0, allocatedExpense: numberOrNull(row.allocated_expense) || 0,
      totalExpense: numberOrNull(row.total_expense) || 0, positiveProfit: numberOrNull(row.positive_profit) || 0,
      negativeProfit: numberOrNull(row.negative_profit) || 0, performanceStatus: row.performance_status || "flat",
      calculationVersion: row.calculation_version || CALCULATION_VERSION, calculatedAt: row.calculated_at || null
    };
  }
  function ensureRuntime() {
    if (typeof window === "undefined" || !window.wealthServiceContext) throw new Error("Performance service requires the authenticated application runtime.");
    return window.wealthServiceContext.ensureClient();
  }
  async function getPerformance(asOfDate) {
    var response = await ensureRuntime().rpc("canonical_performance_snapshot", { p_as_of_date: asOfDate || new Date().toISOString().slice(0,10) });
    if (response.error) throw response.error;
    return (response.data || []).map(mapPerformance);
  }
  async function getAssetPerformance(asOfDate) { return (await getPerformance(asOfDate)).filter(function (row) { return row.subjectType === "asset"; }); }
  async function getPortfolioPerformance(asOfDate) {
    var response = await ensureRuntime().rpc("canonical_portfolio_performance", { p_as_of_date: asOfDate || new Date().toISOString().slice(0,10) });
    if (response.error) throw response.error;
    return mapPortfolio(response.data && response.data[0]);
  }
  async function getIncomeRanking(fromDate, toDate) {
    var response = await ensureRuntime().rpc("canonical_income_ranking", { p_from_date: fromDate, p_to_date: toDate });
    if (response.error) throw response.error;
    return (response.data || []).map(function (row) { return { subjectType: row.subject_type, subjectId: row.subject_id, assetId: row.asset_id, financialAccountId: row.financial_account_id, name: row.subject_name, productType: row.product_type, passiveIncome: Number(row.passive_income || 0), directExpense: Number(row.direct_expense || 0), allocatedExpense: Number(row.allocated_expense || 0), totalExpense: Number(row.total_expense || 0), netIncome: Number(row.net_income || 0), portfolioPassiveIncome: Number(row.portfolio_passive_income || 0), rank: Number(row.income_rank) }; });
  }
  return Object.freeze({ CALCULATION_VERSION: CALCULATION_VERSION, numberOrNull: numberOrNull, formatMoney: formatMoney, formatPercent: formatPercent, mapPerformance: mapPerformance, applyPerformanceToAsset: applyPerformanceToAsset, mapPortfolio: mapPortfolio, getPerformance: getPerformance, getAssetPerformance: getAssetPerformance, getPortfolioPerformance: getPortfolioPerformance, getIncomeRanking: getIncomeRanking });
});
