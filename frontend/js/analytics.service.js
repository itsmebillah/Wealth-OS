(function (root, factory) {
  var api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) {
    root.wealthAnalytics = api;
    if (root.wealthData) {
      root.wealthData.getCanonicalAnalytics = api.getAnalytics;
      root.wealthData.getCanonicalReport = api.getReport;
    }
  }
})(typeof window !== "undefined" ? window : globalThis, function (root) {
  "use strict";

  var CALCULATION_VERSION = "analytics-v1";
  var GRAINS = Object.freeze(["daily","weekly","monthly","quarterly","yearly"]);
  function numberOrNull(value) {
    if (value === null || value === undefined || value === "") return null;
    var number = Number(value);
    return Number.isFinite(number) ? number : null;
  }
  function numberOrZero(value) { var number = numberOrNull(value); return number === null ? 0 : number; }
  function title(value) { return String(value || "").split("_").map(function (part) { return part ? part.charAt(0).toUpperCase()+part.slice(1) : ""; }).join(" "); }
  function mapRanked(row) {
    if (!row) return null;
    return {
      id: row.asset_id || row.subject_id || "", subjectId: row.subject_id || "", assetId: row.asset_id || "",
      name: row.subject_name || "", categoryName: title(row.product_type || "future_product"),
      productType: row.product_type || "future_product", status: row.subject_status || "",
      rankingEligible: !!row.ranking_eligible, purchaseValue: numberOrNull(row.purchase_value),
      currentValue: numberOrNull(row.current_value), profit: numberOrNull(row.raw_profit), rawProfit: numberOrNull(row.raw_profit),
      rawROI: numberOrNull(row.raw_roi), roi: numberOrNull(row.raw_roi), realizedGain: numberOrNull(row.realized_gain),
      unrealizedGain: numberOrNull(row.unrealized_gain), passiveIncome: numberOrNull(row.passive_income),
      totalExpense: numberOrNull(row.total_expense), rank: Number(row.performance_rank || 0),
      rankingReason: row.ranking_reason || "", calculationVersion: row.calculation_version || "performance-v1"
    };
  }
  function mapAllocation(row) {
    row = row || {};
    return { bucket: row.bucket || row.label || "Unspecified", value: numberOrZero(row.value), percentage: numberOrNull(row.percentage), holdingCount: Number(row.holdingCount || row.holding_count || 0) };
  }
  function mapCashFlow(row) {
    row = row || {};
    return { periodStart: row.periodStart || row.period_start || null, periodEnd: row.periodEnd || row.period_end || null,
      label: row.label || row.period_label || "", income: numberOrZero(row.income), expense: numberOrZero(row.expense),
      inflow: numberOrZero(row.inflow || row.cash_inflow), outflow: numberOrZero(row.outflow || row.cash_outflow),
      netCashFlow: numberOrZero(row.netCashFlow || row.net_cash_flow), transactionCount: Number(row.transactionCount || row.transaction_count || 0) };
  }
  function mapNetWorth(row) {
    row = row || {};
    return { periodStart: row.periodStart || row.period_start || null, snapshotDate: row.snapshotDate || row.snapshot_date || null,
      netWorth: numberOrZero(row.netWorth || row.net_worth), totalAssets: numberOrZero(row.totalAssets || row.total_assets),
      totalLiabilities: numberOrZero(row.totalLiabilities || row.total_liabilities), portfolioValue: numberOrZero(row.portfolioValue || row.portfolio_value),
      recordedAt: row.recordedAt || row.recorded_at || null };
  }
  function mapIncomeRank(row) {
    row = row || {};
    return { subjectType: row.subject_type || "", subjectId: row.subject_id || "", assetId: row.asset_id || "",
      financialAccountId: row.financial_account_id || "", name: row.subject_name || "", productType: row.product_type || "",
      passiveIncome: numberOrZero(row.passive_income), directExpense: numberOrZero(row.direct_expense),
      allocatedExpense: numberOrZero(row.allocated_expense), totalExpense: numberOrZero(row.total_expense),
      netIncome: numberOrZero(row.net_income), portfolioPassiveIncome: numberOrZero(row.portfolio_passive_income), rank: Number(row.income_rank || 0) };
  }
  function allocationObject(rows) { return (rows || []).reduce(function (result,row) { result[row.bucket] = row.value; return result; },{}); }
  function mapPayload(payload) {
    payload = payload || {};
    var rawKpis = payload.kpis || {};
    var portfolio = root && root.wealthPortfolio ? root.wealthPortfolio.mapPortfolio(payload.portfolio || {}) : (payload.portfolio || {});
    var performance = root && root.wealthPerformance ? root.wealthPerformance.mapPortfolio(payload.performance || {}) : (payload.performance || {});
    var ranked = ((payload.rankings || {}).ranked || []).map(mapRanked);
    var top = ((payload.rankings || {}).top || []).map(mapRanked);
    var bottom = ((payload.rankings || {}).bottom || []).map(mapRanked);
    var cashFlow = ((payload.timeSeries || {}).cashFlow || []).map(mapCashFlow);
    var netWorth = ((payload.timeSeries || {}).netWorth || []).map(mapNetWorth);
    var incomeRanking = ((((payload.analytics || {}).income || {}).ranking) || []).map(mapIncomeRank);
    var allocations = portfolio.allocations || {};
    return {
      period: payload.period || { calculationVersion: CALCULATION_VERSION },
      kpis: {
        currentNetWorth: numberOrZero(rawKpis.currentNetWorth), monthlyGrowth: numberOrNull(rawKpis.monthlyGrowth),
        ytdReturn: numberOrNull(rawKpis.ytdReturn), bestPerformer: mapRanked(rawKpis.bestPerformer),
        lowestReturn: mapRanked(rawKpis.lowestReturn), largestHolding: rawKpis.largestHolding && root && root.wealthPortfolio
          ? root.wealthPortfolio.mapHolding(rawKpis.largestHolding) : (rawKpis.largestHolding || null),
        incomeGenerated: numberOrZero(rawKpis.incomeGenerated), expenseRatio: numberOrNull(rawKpis.expenseRatio),
        liquidityRatio: numberOrNull(rawKpis.liquidityRatio), allocationPercent: numberOrNull(rawKpis.allocationPercent),
        totalWithdrawn: numberOrZero(rawKpis.totalWithdrawn), eligibleAssetCount: Number(rawKpis.eligibleAssetCount || 0),
        calculationVersion: rawKpis.calculationVersion || CALCULATION_VERSION, calculatedAt: rawKpis.calculatedAt || null
      },
      portfolio: portfolio, performance: performance, analytics: payload.analytics || {},
      rankings: { ranked: ranked, top: top, bottom: bottom },
      timeSeries: { cashFlow: cashFlow, netWorth: netWorth },
      breakdowns: {
        income: ((payload.breakdowns || {}).income || []).map(mapAllocation),
        expense: ((payload.breakdowns || {}).expense || []).map(mapAllocation)
      },
      visualizations: payload.visualizations || {}, reports: payload.reports || {}, incomeRanking: incomeRanking,
      comparisons: payload.comparisons || {},
      allocation: allocationObject(allocations.assetClass || []), allocations: allocations
    };
  }
  function runtime() {
    if (typeof window === "undefined" || !window.wealthServiceContext) throw new Error("Analytics service requires the authenticated application runtime.");
    return window.wealthServiceContext.ensureClient();
  }
  function iso(date) { return date.toISOString().slice(0,10); }
  function validateGrain(grain) {
    grain = String(grain || "monthly").toLowerCase();
    if (GRAINS.indexOf(grain) < 0) throw new Error("Unsupported analytics grain: "+grain);
    return grain;
  }
  async function getAnalytics(options) {
    options = options || {};
    var toDate = options.toDate || iso(new Date());
    var from = new Date(toDate+"T00:00:00Z");
    if (!options.fromDate) from.setUTCMonth(from.getUTCMonth()-5);
    var response = await runtime().rpc("canonical_analytics_engine", {
      p_from_date: options.fromDate || iso(from), p_to_date: toDate, p_grain: validateGrain(options.grain)
    });
    if (response.error) throw response.error;
    return mapPayload(response.data);
  }
  async function getDashboard() { return getAnalytics({ grain:"monthly" }); }
  async function getWindow(days,grain) {
    var count = Math.max(1,Math.min(3650,Number(days || 180)));
    var to = new Date(),from = new Date(to.getTime()-(count-1)*86400000);
    return getAnalytics({ fromDate:iso(from),toDate:iso(to),grain:grain || "monthly" });
  }
  async function getReport(year,month) {
    year=Number(year);month=month==null?null:Number(month);
    var from,to,grain;
    if (year && month) { from=new Date(Date.UTC(year,month-1,1));to=new Date(Date.UTC(year,month,0));grain="daily"; }
    else if (year) { from=new Date(Date.UTC(year,0,1));to=new Date(Date.UTC(year,11,31));grain="monthly"; }
    else { to=new Date();from=new Date(Date.UTC(to.getUTCFullYear(),0,1));grain="monthly"; }
    if (to>new Date() && from<=new Date()) to=new Date();
    return getAnalytics({ fromDate:iso(from),toDate:iso(to),grain:grain });
  }
  function analyticsView(model) {
    var portfolioSummary = (model.portfolio || {}).summary || {};
    var roi = numberOrNull((model.performance || {}).rawROI);
    var diversification = numberOrZero(portfolioSummary.diversificationScore);
    var liquidity = numberOrZero(model.kpis.liquidityRatio);
    var profitability = Math.max(0,Math.min(100,Math.round((roi == null ? 0 : roi)+50)));
    var flow = model.timeSeries.cashFlow;
    var growthTrend = flow.length>1 ? (flow[flow.length-1].netCashFlow>=flow[0].netCashFlow ? 60 : 40) : 50;
    var score = Math.round((diversification+liquidity+liquidity+profitability+growthTrend)/5);
    var recommendations=[];
    if(liquidity<20) recommendations.push("Increase available cash reserves to improve liquidity.");
    if(profitability<50) recommendations.push("Review low-performing assets and expense-heavy positions.");
    if(diversification<40) recommendations.push("Consider diversifying across more asset categories.");
    if(!recommendations.length) recommendations.push("Portfolio health looks stable based on current profitability and liquidity.");
    function breakdownObject(rows) { return (rows || []).reduce(function(result,row){result[title(row.bucket)]=row.value;return result;},{}); }
    return {
      health:{score:score,diversification:diversification,liquidity:liquidity,cashReserve:liquidity,
        profitability:profitability,growthTrend:growthTrend,recommendations:recommendations},
      allocation:model.allocation,portfolio:model.portfolio,incomeRanking:model.incomeRanking.slice(0,10),
      cashFlow:flow.map(function(row){return {label:row.label,inflow:row.inflow,outflow:row.outflow};}),
      incomeBreak:breakdownObject(model.breakdowns.income),expenseBreak:breakdownObject(model.breakdowns.expense),
      ranking:model.rankings.ranked.slice(0,10).map(function(asset){return {name:asset.name,category:asset.categoryName,
        value:numberOrZero(asset.rawProfit),rawROI:asset.rawROI,roi:asset.rawROI};}),
      walletRank:((model.portfolio || {}).accountExposures || []).slice().sort(function(a,b){return b.totalExposure-a.totalExposure;})
        .slice(0,10).map(function(account){return {name:account.name,type:"Financial Account",balance:account.totalExposure};}),
      canonical:model
    };
  }
  return Object.freeze({ CALCULATION_VERSION:CALCULATION_VERSION,GRAINS:GRAINS,numberOrNull:numberOrNull,
    mapRanked:mapRanked,mapAllocation:mapAllocation,mapCashFlow:mapCashFlow,mapNetWorth:mapNetWorth,
    mapIncomeRank:mapIncomeRank,mapPayload:mapPayload,allocationObject:allocationObject,validateGrain:validateGrain,
    analyticsView:analyticsView,getAnalytics:getAnalytics,getDashboard:getDashboard,getWindow:getWindow,getReport:getReport });
});
