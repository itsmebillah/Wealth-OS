(function(root,factory){
  var api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.wealthProductAnalytics=api;
})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';
  function number(value){var n=Number(value);return Number.isFinite(n)?n:0;}
  function rows(value){return Array.isArray(value)?value:[];}
  function mapPoint(row){row=row||{};return {label:row.label||row.month||'',month:row.month||'',value:number(row.value),count:Number(row.product_count||row.products||row.deposits||0)};}
  function mapPayload(payload){
    payload=payload||{};var summary=payload.summary||{};
    return {
      asOfDate:payload.asOfDate||'',summary:{totalDps:Number(summary.totalDps||0),totalFdr:Number(summary.totalFdr||0),
        projectedValue:number(summary.projectedValue),currentValue:number(summary.currentValue),expectedProfit:number(summary.expectedProfit),
        upcomingDeposits:Number(summary.upcomingDeposits||0),upcomingMaturity:summary.upcomingMaturity||'',
        monthlyCommitment:number(summary.monthlyCommitment),depositProgress:number(summary.depositProgress)},
      expectedVsActual:rows(payload.expectedVsActual).map(function(row){return {contractId:row.contractId,name:row.name||'',productType:row.productType||'',expected:number(row.expected),actual:number(row.actual),difference:number(row.difference),accuracy:number(row.accuracy)};}),
      institutionDistribution:rows(payload.institutionDistribution).map(mapPoint),monthlyDepositTrend:rows(payload.monthlyDepositTrend).map(mapPoint),
      maturityTimeline:rows(payload.maturityTimeline).map(mapPoint),cashCommitment:rows(payload.cashCommitment).map(mapPoint),
      productAllocation:rows(payload.productAllocation).map(mapPoint),interestEarned:number(payload.interestEarned),
      roiSummary:{expectedProfit:number((payload.roiSummary||{}).expectedProfit),investedValue:number((payload.roiSummary||{}).investedValue),expectedRoi:(payload.roiSummary||{}).expectedRoi==null?null:number(payload.roiSummary.expectedRoi),averageAccuracy:number((payload.roiSummary||{}).averageAccuracy)},
      timeline:rows(payload.timeline).map(function(row){return {contractId:row.contract_id||row.contractId,name:row.name||'',eventType:row.event_type||row.eventType,eventDate:row.event_date||row.eventDate,amount:number(row.amount)};})
    };
  }
  function mapDashboardMetrics(payload){
    payload=payload||{};
    function event(value,dateKey){if(!value||typeof value!=='object')return null;return {contractId:value.contract_id||'',name:value.name||'',productType:value.product_type||value.productType||'',date:value[dateKey]||'',amount:number(value.amount||value.planned_amount)};}
    return {asOfDate:payload.asOfDate||'',totalDpsValue:number(payload.totalDpsValue),totalFdrValue:number(payload.totalFdrValue),
      totalMonthlyCommitment:number(payload.totalMonthlyCommitment),currentProjectedValue:number(payload.currentProjectedValue),
      currentActualValue:number(payload.currentActualValue),totalExpectedProfit:number(payload.totalExpectedProfit),
      upcomingDeposit:event(payload.upcomingDeposit,'due_date'),upcomingMaturity:event(payload.upcomingMaturity,'maturity_date'),
      depositProgress:number(payload.depositProgress),maturityProgress:number(payload.maturityProgress),
      remainingDepositCount:Number(payload.remainingDepositCount||0),remainingDays:Number(payload.remainingDays||0),
      todaysDueDeposits:{count:Number((payload.todaysDueDeposits||{}).count||0),amount:number((payload.todaysDueDeposits||{}).amount)},
      missedDeposits:Number(payload.missedDeposits||0),depositHealthScore:number(payload.depositHealthScore)};
  }
  function mapPhase2B(payload){
    var model=mapPayload(payload);
    model.products=rows(payload&&payload.products).map(function(row){return {contractId:row.contractId||'',name:row.name||'',productType:row.productType||'',institution:row.institution||'',
      expectedValue:number(row.expectedValue),actualValue:number(row.actualValue),difference:number(row.difference),projectionAccuracy:number(row.projectionAccuracy),
      depositHealth:number(row.depositHealth),expectedProfit:number(row.expectedProfit),actualProfit:number(row.actualProfit),
      missedDepositImpact:number(row.missedDepositImpact),partialDepositImpact:number(row.partialDepositImpact),earlyClosureImpact:number(row.earlyClosureImpact),wealthContribution:number(row.wealthContribution)};});
    model.roiTrend=rows(payload&&payload.roiTrend).map(function(row){return {date:row.snapshot_date||'',actualProfit:number(row.actual_profit),investedValue:number(row.invested_value),roi:row.roi==null?null:number(row.roi)};});
    model.wealthContribution=rows(payload&&payload.wealthContribution).map(function(row){return {contractId:row.contractId||'',name:row.name||'',productType:row.productType||'',currentValue:number(row.currentValue),futureWealthContribution:number(row.futureWealthContribution)};});
    return model;
  }
  function authenticatedRuntime(){
    if(typeof window==='undefined'||!window.wealthServiceContext)throw new Error('Financial Products analytics requires the authenticated runtime.');
    return window.wealthServiceContext.ensureClient();
  }
  async function getDashboardMetrics(asOfDate){
    var response=await authenticatedRuntime().rpc('financial_products_dashboard_metrics',{p_as_of_date:asOfDate||new Date().toISOString().slice(0,10)});
    if(response.error)throw response.error;
    return mapDashboardMetrics(response.data);
  }
  async function getDashboardAnalytics(asOfDate){
    var response=await authenticatedRuntime().rpc('financial_products_analytics_phase_2b',{p_as_of_date:asOfDate||new Date().toISOString().slice(0,10)});
    if(response.error)throw response.error;
    return mapPhase2B(response.data);
  }
  return Object.freeze({mapPayload:mapPayload,mapDashboardMetrics:mapDashboardMetrics,mapPhase2B:mapPhase2B,getDashboardMetrics:getDashboardMetrics,getDashboardAnalytics:getDashboardAnalytics});
});
