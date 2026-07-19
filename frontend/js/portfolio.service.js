(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) {
    root.wealthPortfolio = api;
    if (root.wealthData) {
      root.wealthData.getCanonicalPortfolio = api.getPortfolio;
      root.wealthData.getNetWorthHistory = api.getNetWorthHistory;
      root.wealthData.captureDailyPortfolioSnapshot = api.captureDailySnapshot;
    }
  }
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  var CALCULATION_VERSION = "portfolio-v1";
  function numberOrNull(value) {
    if (value === null || value === undefined || value === "") return null;
    var number = Number(value);
    return Number.isFinite(number) ? number : null;
  }
  function numberOrZero(value) { var number = numberOrNull(value); return number === null ? 0 : number; }
  function mapHolding(row) {
    row = row || {};
    return {
      subjectType: row.subject_type || "", subjectId: row.subject_id || "", assetId: row.asset_id || "",
      financialAccountId: row.financial_account_id || "", positionId: row.position_id || "",
      contractId: row.contract_id || "", custodyFinancialAccountId: row.custody_financial_account_id || "",
      name: row.subject_name || "", productType: row.product_type || "future_product",
      assetClass: row.asset_class || "Unclassified", institution: row.institution || "Unspecified",
      currencyCode: row.currency_code || "BDT", riskClass: row.risk_class || "medium",
      liquidityClass: row.liquidity_class || "illiquid", investmentType: row.investment_type || "Future Product",
      sector: row.sector || "Unspecified", balanceNature: row.balance_nature || "asset",
      currentValue: numberOrNull(row.current_value), netWorthValue: numberOrNull(row.net_worth_value),
      allocationValue: numberOrZero(row.allocation_value), allocationPercent: numberOrNull(row.allocation_percent),
      projectedValue: numberOrNull(row.projected_value), projectedNetWorthValue: numberOrNull(row.projected_net_worth_value),
      rawProfit: numberOrNull(row.raw_profit), rawROI: numberOrNull(row.raw_roi),
      performanceStatus: row.performance_status || "unavailable", valuationEffectiveDate: row.valuation_effective_date || null,
      dataQualityStatus: row.data_quality_status || "unavailable", status: row.subject_status || "",
      calculationVersion: row.calculation_version || CALCULATION_VERSION
    };
  }
  function mapAllocation(row) {
    row = row || {};
    return { bucket: row.bucket || "Unspecified", value: numberOrZero(row.value), percentage: numberOrNull(row.percentage), holdingCount: Number(row.holdingCount || row.holding_count || 0) };
  }
  function mapSummary(row) {
    row = row || {};
    return {
      asOfDate: row.asOfDate || null, portfolioValue: numberOrZero(row.portfolioValue),
      assetRecordValue: numberOrZero(row.assetRecordValue), financialAccountValue: numberOrZero(row.financialAccountValue),
      totalAssets: numberOrZero(row.totalAssets), totalLiabilities: numberOrZero(row.totalLiabilities),
      netWorth: numberOrZero(row.netWorth), liquidAssets: numberOrZero(row.liquidAssets),
      illiquidAssets: numberOrZero(row.illiquidAssets), projectedNetWorth: numberOrZero(row.projectedNetWorth),
      liquidityPercent: numberOrNull(row.liquidityPercent), concentrationIndex: numberOrNull(row.concentrationIndex),
      diversificationScore: numberOrNull(row.diversificationScore), holdingCount: Number(row.holdingCount || 0),
      assetCount: Number(row.assetCount || 0), liabilityCount: Number(row.liabilityCount || 0),
      assetClassCount: Number(row.assetClassCount || 0), missingValuationCount: Number(row.missingValuationCount || 0),
      largestHolding: row.largestHolding ? mapHolding(row.largestHolding) : null,
      smallestHolding: row.smallestHolding ? mapHolding(row.smallestHolding) : null,
      calculationVersion: row.calculationVersion || CALCULATION_VERSION, calculatedAt: row.calculatedAt || null
    };
  }
  function mapExposure(row) {
    row = row || {};
    return { financialAccountId: row.financial_account_id || "", legacyWalletId: row.legacy_wallet_id || "", name: row.subject_name || "",
      accountValue: numberOrZero(row.account_value), heldAssetValue: numberOrZero(row.held_asset_value),
      totalExposure: numberOrZero(row.total_exposure), heldAssetCount: Number(row.held_asset_count || 0) };
  }
  function mapPortfolio(payload) {
    payload = payload || {};
    var allocationPayload = payload.allocations || {};
    var allocations = {};
    ["assetClass","institution","currency","risk","liquidity","investmentType","sector"].forEach(function (key) {
      allocations[key] = (allocationPayload[key] || []).map(mapAllocation);
    });
    return { summary: mapSummary(payload.summary), holdings: (payload.holdings || []).map(mapHolding),
      allocations: allocations, accountExposures: (payload.accountExposures || []).map(mapExposure) };
  }
  function allocationObject(rows) {
    return (rows || []).reduce(function (result, row) { result[row.bucket] = row.value; return result; }, {});
  }
  function mapHistory(row) {
    row = row || {};
    return { snapshotDate: row.snapshot_date, portfolioValue: numberOrZero(row.portfolio_value),
      totalAssets: numberOrZero(row.total_assets), totalLiabilities: numberOrZero(row.total_liabilities),
      netWorth: numberOrZero(row.net_worth), liquidAssets: numberOrZero(row.liquid_assets),
      illiquidAssets: numberOrZero(row.illiquid_assets), projectedNetWorth: numberOrZero(row.projected_net_worth),
      diversificationScore: numberOrNull(row.diversification_score), allocations: row.allocations || {},
      assetMix: row.asset_mix || [], calculationVersion: row.calculation_version || CALCULATION_VERSION,
      recordedAt: row.recorded_at || null };
  }
  function mapDrilldown(payload) {
    payload = payload || {};
    var portfolio = payload.portfolio || {}, netWorth = payload.netWorth || {}, cash = payload.cash || {}, products = payload.financialProducts || {};
    return {
      asOfDate: payload.asOfDate || null, calculationVersion: payload.calculationVersion || "dashboard-drilldown-v1",
      portfolio: { total: numberOrZero(portfolio.total), groups: portfolio.groups || [], rows: (portfolio.rows || []).map(function (row) {
        return Object.assign({}, row, { currentValue:numberOrZero(row.currentValue),portfolioPercent:numberOrNull(row.portfolioPercent),profitLoss:numberOrNull(row.profitLoss),roi:numberOrNull(row.roi),currentPrice:numberOrNull(row.currentPrice),averageCost:numberOrNull(row.averageCost),quantity:numberOrNull(row.quantity) });
      }), summary: portfolio.summary || {} },
      netWorth: { total:numberOrZero(netWorth.total),totalAssets:numberOrZero(netWorth.totalAssets),totalLiabilities:numberOrZero(netWorth.totalLiabilities),groups:netWorth.groups || [],reconciliation:netWorth.reconciliation || {} },
      cash: { total:numberOrZero(cash.total),groups:cash.groups || [],accounts:(cash.accounts || []).map(function(row){ return Object.assign({},row,{balance:numberOrZero(row.balance)}); }),summary:cash.summary || {} },
      financialProducts: { total:numberOrZero(products.total),dpsTotal:numberOrZero(products.dpsTotal),fdrTotal:numberOrZero(products.fdrTotal),productCount:Number(products.productCount||0),rows:(products.rows||[]).map(function(row){return Object.assign({},row,{currentValue:numberOrZero(row.currentValue),expectedMaturity:numberOrZero(row.expectedMaturity),actualValue:numberOrZero(row.actualValue),health:numberOrZero(row.health),remainingTenureDays:Number(row.remainingTenureDays||0),roi:numberOrNull(row.roi)});}) }
    };
  }
  function client() {
    if (typeof window === "undefined" || !window.wealthServiceContext) throw new Error("Portfolio service requires the authenticated application runtime.");
    return window.wealthServiceContext.ensureClient();
  }
  async function getPortfolio(asOfDate) {
    var response = await client().rpc("canonical_portfolio_engine", { p_as_of_date: asOfDate || new Date().toISOString().slice(0,10) });
    if (response.error) throw response.error;
    return mapPortfolio(response.data);
  }
  async function captureDailySnapshot(snapshotDate) {
    var response = await client().rpc("capture_daily_portfolio_snapshot", { p_snapshot_date: snapshotDate || new Date().toISOString().slice(0,10) });
    if (response.error) throw response.error;
    return response.data;
  }
  async function getNetWorthHistory(fromDate, toDate) {
    var response = await client().rpc("canonical_net_worth_history", { p_from_date: fromDate, p_to_date: toDate });
    if (response.error) throw response.error;
    return (response.data || []).map(mapHistory);
  }
  async function getDashboardDrilldowns(asOfDate) {
    var date = asOfDate || new Date().toISOString().slice(0,10);
    var responses = await Promise.all([
      client().rpc("dashboard_kpi_drilldowns", { p_as_of_date: date }),
      client().rpc("dashboard_financial_products_drilldown", { p_as_of_date: date })
    ]);
    if (responses[0].error) throw responses[0].error;
    if (responses[1].error) throw responses[1].error;
    return mapDrilldown(Object.assign({},responses[0].data,{financialProducts:responses[1].data}));
  }
  return Object.freeze({ CALCULATION_VERSION: CALCULATION_VERSION,numberOrNull:numberOrNull,mapHolding:mapHolding,
    mapSummary:mapSummary,mapAllocation:mapAllocation,mapPortfolio:mapPortfolio,mapHistory:mapHistory,mapDrilldown:mapDrilldown,
    allocationObject:allocationObject,getPortfolio:getPortfolio,captureDailySnapshot:captureDailySnapshot,
    getNetWorthHistory:getNetWorthHistory,getDashboardDrilldowns:getDashboardDrilldowns });
});
