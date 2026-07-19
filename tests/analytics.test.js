const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
globalThis.wealthPortfolio = require('../frontend/js/portfolio.service.js');
globalThis.wealthPerformance = require('../frontend/js/performance.service.js');
const analytics = require('../frontend/js/analytics.service.js');
const productAnalytics = require('../frontend/js/financial-products.analytics.service.js');

function test(name,fn){try{fn();console.log('PASS',name);}catch(error){console.error('FAIL',name);throw error;}}

const rankRow = (id,roi,profit,rank) => ({ subject_type:'asset',subject_id:id,asset_id:id,subject_name:id.toUpperCase(),
  product_type:'stock',subject_status:'active',ranking_eligible:true,purchase_value:'1000',current_value:String(1000+profit),
  raw_profit:String(profit),raw_roi:roi==null?null:String(roi),performance_rank:rank,ranking_reason:roi==null?'Profit fallback':'ROI',calculation_version:'performance-v1' });
const portfolio = {
  summary:{asOfDate:'2026-07-15',portfolioValue:'17000',totalAssets:'17000',totalLiabilities:'3000',netWorth:'14000',
    liquidAssets:'9000',illiquidAssets:'8000',projectedNetWorth:'17500',liquidityPercent:'52.9412',diversificationScore:'77.1626',
    largestHolding:{subject_type:'asset',subject_id:'a',asset_id:'a',subject_name:'A',allocation_value:'7000'}},
  holdings:[],allocations:{assetClass:[{bucket:'Equity',value:'9000',percentage:'52.9412',holdingCount:2},{bucket:'Fixed Income',value:'8000',percentage:'47.0588',holdingCount:2}],institution:[],currency:[],risk:[],liquidity:[],investmentType:[],sector:[]},
  accountExposures:[{financial_account_id:'cash',legacy_wallet_id:'wallet',subject_name:'Cash',account_value:'5000',held_asset_value:'4000',total_exposure:'9000',held_asset_count:1}]
};
const payload = {
  period:{fromDate:'2026-01-01',toDate:'2026-07-15',grain:'monthly',calculationVersion:'analytics-v1'},
  kpis:{currentNetWorth:'14000',monthlyGrowth:'4.25',ytdReturn:null,bestPerformer:rankRow('a',12,120,1),lowestReturn:rankRow('c',null,500,3),largestHolding:portfolio.summary.largestHolding,incomeGenerated:'500',expenseRatio:'20',liquidityRatio:'52.9412',allocationPercent:'100',totalWithdrawn:'300',eligibleAssetCount:3,calculationVersion:'analytics-v1'},
  portfolio,performance:{total_purchase_value:'10000',total_current_value:'12000',raw_profit:'2000',raw_roi:'20',passive_income:'500',total_expense:'100'},
  analytics:{income:{ranking:[{subject_id:'a',asset_id:'a',subject_name:'A',passive_income:'500',total_expense:'100',net_income:'400',portfolio_passive_income:'500',income_rank:1}]}},
  rankings:{ranked:[rankRow('a',12,120,1),rankRow('b',2,20,2),rankRow('c',null,500,3)],top:[rankRow('a',12,120,1),rankRow('b',2,20,2),rankRow('c',null,500,3)],bottom:[]},
  timeSeries:{cashFlow:[{periodStart:'2026-07-01',periodEnd:'2026-07-15',label:'Jul 2026',income:'500',expense:'100',inflow:'700',outflow:'250',netCashFlow:'450',transactionCount:4}],netWorth:[{periodStart:'2026-07-01',snapshotDate:'2026-07-15',netWorth:'14000',totalAssets:'17000',totalLiabilities:'3000',portfolioValue:'17000'}]},
  breakdowns:{income:[{bucket:'dividend',value:'500',transactionCount:1}],expense:[{bucket:'expense',value:'100',transactionCount:1}]},
  comparisons:{previousMonthNetWorth:13000,monthlyGrowth:4.25,historyAvailable:true},
  visualizations:{pie:{},line:{},bar:{},area:{},treemap:{}},reports:{incomeStatement:{income:500,expense:100,netIncome:400},cashFlowReport:{inflow:700,outflow:250,netCashFlow:450}}
};

test('maps canonical KPIs without replacing unavailable YTD Return with zero',()=>{
  const model=analytics.mapPayload(payload);
  assert.equal(model.kpis.currentNetWorth,14000);
  assert.equal(model.kpis.monthlyGrowth,4.25);
  assert.equal(model.kpis.ytdReturn,null);
  assert.equal(model.kpis.bestPerformer.id,'a');
  assert.equal(model.kpis.lowestReturn.id,'c');
  assert.equal(model.kpis.expenseRatio,20);
});

test('maps normalized time series, allocation, exposure, and report data',()=>{
  const model=analytics.mapPayload(payload);
  assert.deepEqual(model.allocation,{Equity:9000,'Fixed Income':8000});
  assert.equal(model.timeSeries.cashFlow[0].netCashFlow,450);
  assert.equal(model.timeSeries.netWorth[0].netWorth,14000);
  assert.equal(model.portfolio.accountExposures[0].totalExposure,9000);
  assert.equal(model.reports.incomeStatement.netIncome,400);
  assert.equal(model.comparisons.previousMonthNetWorth,13000);
});

test('keeps one deterministic ranked list and distinct best and lowest',()=>{
  const model=analytics.mapPayload(payload);
  assert.deepEqual(model.rankings.ranked.map(row=>row.id),['a','b','c']);
  assert.notEqual(model.kpis.bestPerformer.id,model.kpis.lowestReturn.id);
  assert.equal(model.rankings.ranked[2].rankingReason,'Profit fallback');
});

test('builds the existing Analytics UI contract only from canonical output',()=>{
  const view=analytics.analyticsView(analytics.mapPayload(payload));
  assert.deepEqual(view.allocation,{Equity:9000,'Fixed Income':8000});
  assert.deepEqual(view.incomeBreak,{Dividend:500});
  assert.equal(view.cashFlow[0].inflow,700);
  assert.equal(view.ranking[0].name,'A');
  assert.equal(view.walletRank[0].balance,9000);
});

test('accepts exactly the five approved time grains',()=>{
  ['daily','weekly','monthly','quarterly','yearly'].forEach(grain=>assert.equal(analytics.validateGrain(grain),grain));
  assert.throws(()=>analytics.validateGrain('hourly'),/Unsupported analytics grain/);
});

test('migration defines every module, KPI, report, time grain, and visualization',()=>{
  const sql=fs.readFileSync(path.join(__dirname,'..','supabase','migrations','20260715000047_047_analytics_reporting_engine.sql'),'utf8').toLowerCase();
  ['canonical_transaction_analytics','canonical_analytics_engine','portfolio','performance','income','expense','cashflow','allocation','diversification','liquidity','institution','risk'].forEach(value=>assert.ok(sql.includes(value),value));
  ['currentnetworth','monthlygrowth','ytdreturn','bestperformer','lowestreturn','largestholding','incomegenerated','expenseratio','liquidityratio','allocationpercent'].forEach(value=>assert.ok(sql.includes(value),value));
  ['portfoliosummary','performancesummary','assetsummary','incomestatement','cashflowreport','networthtimeline'].forEach(value=>assert.ok(sql.includes(value),value));
  ['daily','weekly','monthly','quarterly','yearly','pie','line','bar','area','treemap'].forEach(value=>assert.ok(sql.includes("'"+value+"'"),value));
  assert.ok(sql.includes("'analytics-v1'"));
  assert.ok(!sql.includes('drop table public.assets'));
});

test('dashboard, reports, Analytics, and profitability export consume the shared service',()=>{
  const data=fs.readFileSync(path.join(__dirname,'..','frontend','js','supabase.js'),'utf8');
  assert.ok(data.includes('window.wealthAnalytics.getDashboard()'));
  assert.ok(data.includes('window.wealthAnalytics.getReport(reportYear,reportMonth)'));
  assert.ok(data.includes('window.wealthAnalytics.getWindow(days || 180,"monthly")'));
  assert.ok(data.includes('window.wealthAnalytics.getWindow(3650,"yearly")'));
  assert.ok(!data.includes('var inflowByMonth = {}'));
  assert.ok(!data.includes('var periodIncome = filteredTxnRows.reduce'));
});

test('frontend loads Analytics after its dependencies and before consumers',()=>{
  const html=fs.readFileSync(path.join(__dirname,'..','frontend','index.html'),'utf8');
  assert.ok(html.indexOf('js/performance.service.js')<html.indexOf('js/analytics.service.js'));
  assert.ok(html.indexOf('js/portfolio.service.js')<html.indexOf('js/analytics.service.js'));
  assert.ok(html.indexOf('js/analytics.service.js')<html.indexOf('js/assets.service.js'));
  assert.ok(html.indexOf('js/analytics.service.js')<html.indexOf('js/app.js'));
});

test('maps Financial Products dashboard, analytics, and lifecycle timeline without recalculation',()=>{
  const model=productAnalytics.mapPayload({summary:{totalDps:2,totalFdr:1,projectedValue:'330000',currentValue:'280000',expectedProfit:'50000',upcomingDeposits:2,upcomingMaturity:'2027-01-01',monthlyCommitment:'10000',depositProgress:'92.5'},expectedVsActual:[{contractId:'c1',name:'DPS',productType:'dps',expected:'120000',actual:'117000',difference:'-3000',accuracy:'97.5'}],institutionDistribution:[{label:'Bank A',value:'280000',product_count:3}],monthlyDepositTrend:[{month:'2026-07-01',value:'10000',deposits:2}],maturityTimeline:[],cashCommitment:[],productAllocation:[{label:'dps',value:'180000',product_count:2}],interestEarned:'4500',roiSummary:{expectedProfit:'50000',investedValue:'280000',expectedRoi:'17.86',averageAccuracy:'97.5'},timeline:[{contract_id:'c1',name:'DPS',event_type:'upcoming_deposit',event_date:'2026-08-01',amount:'5000'}]});
  assert.equal(model.summary.totalDps,2);assert.equal(model.summary.depositProgress,92.5);assert.equal(model.expectedVsActual[0].actual,117000);
  assert.equal(model.institutionDistribution[0].count,3);assert.equal(model.interestEarned,4500);assert.equal(model.timeline[0].eventType,'upcoming_deposit');
});

test('Financial Products insights are read-only, canonical, and cover every requested module',()=>{
  const sql=fs.readFileSync(path.join(__dirname,'..','supabase','migrations','20260717000054_054_financial_products_dashboard_analytics.sql'),'utf8').toLowerCase();
  ['totaldps','totalfdr','projectedvalue','currentvalue','expectedprofit','upcomingdeposits','upcomingmaturity','monthlycommitment','depositprogress','expectedvsactual','institutiondistribution','monthlydeposittrend','maturitytimeline','cashcommitment','productallocation','interestearned','roisummary','upcoming_deposit','missed_deposit','maturity','renewal'].forEach(value=>assert.ok(sql.includes(value),value));
  ['insert into','update public.','delete from','financial_product_drafts','financial_product_audit_log'].forEach(value=>assert.ok(!sql.includes(value),value));
  const html=fs.readFileSync(path.join(__dirname,'..','frontend','index.html'),'utf8');
  assert.ok(html.includes('upcoming-product-events-card'));assert.ok(!html.includes('financial-products-summary-card'));assert.ok(html.includes('financial-products.analytics.service.js'));
  assert.ok(html.indexOf('financial-products.analytics.service.js')<html.indexOf('js/app.js'));
});

test('Phase 2A maps every canonical Financial Products Dashboard metric',()=>{
  const model=productAnalytics.mapDashboardMetrics({asOfDate:'2026-07-17',totalDpsValue:'120000',totalFdrValue:'250000',totalMonthlyCommitment:'10000',currentProjectedValue:'400000',currentActualValue:'385000',totalExpectedProfit:'30000',upcomingDeposit:{contract_id:'d1',name:'DPS',due_date:'2026-08-01',planned_amount:'5000'},upcomingMaturity:{contract_id:'f1',name:'FDR',maturity_date:'2027-01-01',amount:'275000'},depositProgress:'92.5',maturityProgress:'48.25',remainingDepositCount:9,remainingDays:168,todaysDueDeposits:{count:2,amount:'10000'},missedDeposits:1,depositHealthScore:'95'});
  assert.equal(model.totalDpsValue,120000);assert.equal(model.currentActualValue,385000);assert.equal(model.upcomingDeposit.amount,5000);
  assert.equal(model.maturityProgress,48.25);assert.equal(model.todaysDueDeposits.count,2);assert.equal(model.depositHealthScore,95);
});

test('Phase 2A keeps all canonical product metrics while the executive Dashboard exposes only events',()=>{
  const sql=fs.readFileSync(path.join(__dirname,'..','supabase','migrations','20260717000055_055_financial_products_dashboard_phase_2a.sql'),'utf8').toLowerCase();
  ['totaldpsvalue','totalfdrvalue','totalmonthlycommitment','currentprojectedvalue','currentactualvalue','totalexpectedprofit','upcomingdeposit','upcomingmaturity','depositprogress','maturityprogress','remainingdepositcount','remainingdays','todaysduedeposits','misseddeposits','deposithealthscore'].forEach(value=>assert.ok(sql.includes(value),value));
  ['insert into','update public.','delete from'].forEach(value=>assert.ok(!sql.includes(value),value));
  assert.ok(sql.includes('current_financial_product_projection'));assert.ok(sql.includes('financial_product_snapshot'));assert.ok(sql.includes('contract_schedule_entries'));
  const app=fs.readFileSync(path.join(__dirname,'..','frontend','js','app.js'),'utf8');
  const html=fs.readFileSync(path.join(__dirname,'..','frontend','index.html'),'utf8');
  ['DPS Deposit','Deposit Due Today','Missed Deposit','Product Maturity'].forEach(label=>assert.ok(app.includes(label),label));
  ['Upcoming Product Events','Portfolio Allocation','Recent Activity','Goals Progress'].forEach(label=>assert.ok(html.includes(label),label));
  ['financial-products-dashboard-summary','financial-products-progress','financial-products-dashboard-timeline'].forEach(id=>assert.ok(!html.includes(id),id));
  assert.ok(app.includes('getDashboardMetrics()'));
});

test('Dashboard presents only the five executive KPIs and preserves product drill-down code',()=>{
  const app=fs.readFileSync(path.join(__dirname,'..','frontend','js','app.js'),'utf8');
  const dashboard=app.slice(app.indexOf('function renderDashboard(d)'),app.indexOf('function filterTrend'));
  ['Net Worth','Portfolio Value','Cash Available','Portfolio Performance','Passive Income'].forEach(label=>assert.ok(dashboard.includes(`label: '${label}'`),label));
  ['Financial Products','Total Invested','Total Profit','Withdrawn'].forEach(label=>assert.ok(!dashboard.includes(`label: '${label}'`),label));
  assert.ok(app.includes("type === 'financialProducts'"));
});

test('Phase 2B preserves projected and actual product analytics with immutable impacts',()=>{
  const model=productAnalytics.mapPhase2B({summary:{},products:[{contractId:'d1',name:'DPS',productType:'dps',expectedValue:'120000',actualValue:'115000',difference:'-5000',projectionAccuracy:'95.83',depositHealth:'90',expectedProfit:'12000',actualProfit:'10500',missedDepositImpact:'-5000',partialDepositImpact:'-2000',earlyClosureImpact:'0',wealthContribution:'85000'}],roiTrend:[{snapshot_date:'2026-07-01',actual_profit:'10500',invested_value:'100000',roi:'10.5'}],wealthContribution:[{contractId:'d1',name:'DPS',productType:'dps',currentValue:'30000',futureWealthContribution:'85000'}]});
  assert.equal(model.products[0].expectedValue,120000);assert.equal(model.products[0].actualValue,115000);
  assert.equal(model.products[0].partialDepositImpact,-2000);assert.equal(model.roiTrend[0].roi,10.5);assert.equal(model.wealthContribution[0].futureWealthContribution,85000);
});

test('Phase 2B analytics read immutable history and expose every requested comparison and chart',()=>{
  const sql=fs.readFileSync(path.join(__dirname,'..','supabase','migrations','20260717000056_056_financial_products_analytics_phase_2b.sql'),'utf8').toLowerCase();
  ['expectedvalue','actualvalue','difference','projectionaccuracy','deposithealth','expectedprofit','actualprofit','misseddepositimpact','partialdepositimpact','earlyclosureimpact','roitrend','wealthcontribution'].forEach(value=>assert.ok(sql.includes(value),value));
  assert.ok(sql.includes('financial_products_dashboard_analytics(p_as_of_date)'));
  assert.ok(sql.includes('financial_product_projection_snapshots'));assert.ok(sql.includes('financial_product_events'));
  ['update public.','delete from','insert into'].forEach(value=>assert.ok(!sql.includes(value),value));
  const app=fs.readFileSync(path.join(__dirname,'..','frontend','js','app.js'),'utf8');
  ['Expected Value','Actual Value','Difference','Deposit Health','Expected Profit','Actual Profit','Missed Deposit Impact','Partial Deposit Impact','Early Closure Impact'].forEach(label=>assert.ok(app.includes(label),label));
  const html=fs.readFileSync(path.join(__dirname,'..','frontend','index.html'),'utf8');
  ['Projection vs Reality','Monthly Deposit Trend','Institution Distribution','Cash Commitment','Product Allocation','Maturity Timeline','ROI Trend','Wealth Contribution'].forEach(label=>assert.ok(html.includes(label),label));
});

console.log('Analytics and Reporting Engine tests passed.');
