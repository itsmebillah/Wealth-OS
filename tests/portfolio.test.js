const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const portfolio = require('../frontend/js/portfolio.service.js');
const ranking = require('../frontend/js/asset-ranking.js');

function test(name, fn) { try { fn(); console.log('PASS', name); } catch (error) { console.error('FAIL', name); throw error; } }

const payload = {
  summary: {
    asOfDate: '2026-07-15', portfolioValue: '17000', assetRecordValue: '12000', financialAccountValue: '5000',
    totalAssets: '17000', totalLiabilities: '3000', netWorth: '14000', liquidAssets: '9000', illiquidAssets: '8000',
    projectedNetWorth: '17500', liquidityPercent: '52.9412', concentrationIndex: '22.8374', diversificationScore: '77.1626',
    holdingCount: 5, assetCount: 4, liabilityCount: 1, assetClassCount: 3, missingValuationCount: 0,
    largestHolding: { subject_type: 'financial_account', subject_id: 'cash', financial_account_id: 'cash', subject_name: 'Cash', product_type: 'cash', asset_class: 'Cash and Equivalents', balance_nature: 'asset', current_value: '5000', net_worth_value: '5000', allocation_value: '5000', allocation_percent: '29.4118' },
    smallestHolding: { subject_type: 'asset', subject_id: 'dps', asset_id: 'dps', subject_name: 'DPS', product_type: 'dps', asset_class: 'Fixed Income', balance_nature: 'asset', current_value: '3000', net_worth_value: '3000', allocation_value: '3000', allocation_percent: '17.6471' },
    calculationVersion: 'portfolio-v1', calculatedAt: '2026-07-15T00:00:00Z'
  },
  holdings: [
    { subject_type: 'financial_account', subject_id: 'cash', financial_account_id: 'cash', subject_name: 'Cash', product_type: 'cash', asset_class: 'Cash and Equivalents', liquidity_class: 'liquid', balance_nature: 'asset', current_value: '5000', net_worth_value: '5000', allocation_value: '5000', allocation_percent: '29.4118' },
    { subject_type: 'asset', subject_id: 'stock', asset_id: 'stock', subject_name: 'Stock', product_type: 'stock', asset_class: 'Equity', liquidity_class: 'liquid', balance_nature: 'asset', current_value: '4000', net_worth_value: '4000', allocation_value: '4000', allocation_percent: '23.5294', raw_profit: '600', raw_roi: '17' },
    { subject_type: 'asset', subject_id: 'dps', asset_id: 'dps', contract_id: 'contract-dps', subject_name: 'DPS', product_type: 'dps', asset_class: 'Fixed Income', liquidity_class: 'illiquid', balance_nature: 'asset', current_value: '3000', net_worth_value: '3000', allocation_value: '3000', allocation_percent: '17.6471', projected_value: '6000', projected_net_worth_value: '6000', raw_profit: '200', raw_roi: '7' },
    { subject_type: 'asset', subject_id: 'fdr', asset_id: 'fdr', contract_id: 'contract-fdr', subject_name: 'FDR', product_type: 'fixed_deposit', asset_class: 'Fixed Income', liquidity_class: 'illiquid', balance_nature: 'asset', current_value: '5000', net_worth_value: '5000', allocation_value: '5000', allocation_percent: '29.4117', projected_value: '5500', projected_net_worth_value: '5500', raw_profit: '300', raw_roi: '6' },
    { subject_type: 'financial_account', subject_id: 'credit', financial_account_id: 'credit', subject_name: 'Credit Card', product_type: 'credit_card', asset_class: 'Liabilities', liquidity_class: 'liquid', balance_nature: 'liability', current_value: '3000', net_worth_value: '-3000', allocation_value: '0', allocation_percent: '0' }
  ],
  allocations: {
    assetClass: [{ bucket: 'Fixed Income', value: '8000', percentage: '47.0588', holdingCount: 2 }, { bucket: 'Cash and Equivalents', value: '5000', percentage: '29.4118', holdingCount: 1 }, { bucket: 'Equity', value: '4000', percentage: '23.5294', holdingCount: 1 }],
    institution: [{ bucket: 'Unspecified', value: '17000', percentage: '100', holdingCount: 4 }], currency: [{ bucket: 'BDT', value: '17000', percentage: '100', holdingCount: 4 }],
    risk: [], liquidity: [{ bucket: 'liquid', value: '9000', percentage: '52.9412', holdingCount: 2 }, { bucket: 'illiquid', value: '8000', percentage: '47.0588', holdingCount: 2 }], investmentType: [], sector: []
  },
  accountExposures: [{ financial_account_id: 'cash', legacy_wallet_id: 'wallet-cash', subject_name: 'Cash', account_value: '5000', held_asset_value: '4000', total_exposure: '9000', held_asset_count: 1 }]
};

test('maps a mixed Cash, Stock, DPS, FDR, and liability portfolio', () => {
  const result = portfolio.mapPortfolio(payload);
  assert.equal(result.summary.totalAssets, 17000);
  assert.equal(result.summary.totalLiabilities, 3000);
  assert.equal(result.summary.netWorth, 14000);
  assert.equal(result.summary.projectedNetWorth, 17500);
  assert.equal(result.holdings.length, 5);
  assert.equal(result.holdings.find(row => row.subjectId === 'credit').netWorthValue, -3000);
  assert.equal(result.holdings.find(row => row.subjectId === 'credit').allocationValue, 0);
});

test('preserves canonical allocation, liquidity, diversification, and exposure values', () => {
  const result = portfolio.mapPortfolio(payload);
  assert.equal(result.allocations.assetClass.reduce((sum,row) => sum + row.value, 0), 17000);
  assert.ok(Math.abs(result.allocations.assetClass.reduce((sum,row) => sum + row.percentage, 0) - 100) < 0.001);
  assert.equal(result.summary.liquidAssets + result.summary.illiquidAssets, result.summary.portfolioValue);
  assert.equal(result.summary.diversificationScore, 77.1626);
  assert.equal(result.accountExposures[0].totalExposure, 9000);
  assert.equal(result.accountExposures[0].legacyWalletId, 'wallet-cash');
  assert.deepEqual(portfolio.allocationObject(result.allocations.assetClass), { 'Fixed Income': 8000, 'Cash and Equivalents': 5000, Equity: 4000 });
});

test('uses the shared canonical ranking engine for Portfolio performers', () => {
  const assets = portfolio.mapPortfolio(payload).holdings.filter(row => row.subjectType === 'asset').map(row => ({ id: row.assetId, status: row.status || 'active', rawROI: row.rawROI, profit: row.rawProfit }));
  const result = ranking.rankAssets(assets);
  assert.equal(result.best.id, 'stock');
  assert.equal(result.worst.id, 'fdr');
});

test('maps immutable historical Net Worth snapshots without recalculation', () => {
  const row = portfolio.mapHistory({ snapshot_date: '2026-07-15', portfolio_value: '17000', total_assets: '17000', total_liabilities: '3000', net_worth: '14000', liquid_assets: '9000', illiquid_assets: '8000', projected_net_worth: '17500', diversification_score: '77.1626', allocations: {}, asset_mix: [], calculation_version: 'portfolio-v1' });
  assert.equal(row.netWorth, 14000);
  assert.equal(row.totalAssets - row.totalLiabilities, row.netWorth);
  assert.equal(row.liquidAssets + row.illiquidAssets, row.portfolioValue);
});

test('migration defines canonical dimensions, snapshots, compatibility, and value guards', () => {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20260715000046_046_portfolio_net_worth_engine.sql'), 'utf8').toLowerCase();
  ['canonical_portfolio_holdings','canonical_portfolio_engine','portfolio_daily_snapshots','capture_daily_portfolio_snapshot','canonical_net_worth_history','current_net_worth','asset_class','institution','currency','risk','liquidity','investment_type','sector'].forEach(name => assert.ok(sql.includes(name), name));
  ['cash','stock','dps','fixed_deposit','loan_given','loan_taken','credit_card'].forEach(product => assert.ok(sql.includes(product), product));
  assert.ok(sql.includes('portfolio daily snapshots are immutable'));
  assert.ok(sql.includes('changed an existing portfolio or net worth value; transaction rolled back'));
  assert.ok(!sql.includes('drop table public.assets'));
});

test('frontend loads Portfolio service and contains no browser Net Worth reducer', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'index.html'), 'utf8');
  const valuationService = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'js', 'valuations.service.js'), 'utf8');
  const dataService = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'js', 'supabase.js'), 'utf8');
  assert.ok(html.indexOf('js/portfolio.service.js') < html.indexOf('js/assets.service.js'));
  assert.ok(html.indexOf('js/portfolio.service.js') < html.indexOf('js/app.js'));
  assert.ok(!valuationService.includes('calculateNetWorth'));
  assert.ok(!valuationService.includes('calculatePortfolioValue'));
  assert.ok(!dataService.includes('currentNetWorth = totalCash + totalPortfolio'));
  assert.ok(!dataService.includes('var allocation = assets.reduce'));
});

test('maps canonical Dashboard KPI drill-down payload without recalculation', () => {
  const result = portfolio.mapDrilldown({ calculationVersion:'dashboard-drilldown-v1', portfolio:{ total:'22000',groups:[{category:'Stocks',value:4000,percentage:18.1818},{category:'Financial Products (DPS/FDR)',value:5000,percentage:22.7273}],rows:[{subjectType:'asset',subjectId:'stock',assetId:'stock',name:'GP',category:'Stocks',currentValue:'3605',portfolioPercent:'16.3864',profitLoss:'155',roi:'4.4928',currentPrice:'103',averageCost:'98.571428',quantity:'35'}],summary:{} },netWorth:{total:'19000',totalAssets:'22000',totalLiabilities:'3000',groups:[{category:'Financial Products',currentValue:5000,contribution:5000}],reconciliation:{}},cash:{total:'5000',groups:[],accounts:[{id:'cash',balance:'5000'}],summary:{}},financialProducts:{total:'5000',dpsTotal:'5000',fdrTotal:'0',productCount:1,rows:[{contractId:'dps',productType:'dps',name:'DPS',institution:'Bank',currentValue:'5000',expectedMaturity:'56000',actualValue:'55000',health:'100',remainingTenureDays:300,nextDeposit:'2026-08-01',roi:'8.5',status:'active'}] } });
  assert.equal(result.portfolio.total,22000);
  assert.equal(result.portfolio.rows[0].quantity,35);
  assert.equal(result.portfolio.rows[0].currentPrice,103);
  assert.equal(result.netWorth.totalAssets-result.netWorth.totalLiabilities,result.netWorth.total);
  assert.equal(result.cash.accounts[0].balance,5000);
  assert.equal(result.financialProducts.total,5000);
  assert.equal(result.financialProducts.rows[0].expectedMaturity,56000);
  assert.equal(result.financialProducts.rows[0].roi,8.5);
});

test('product-native DPS and FDR enter canonical wealth exactly once',()=>{
  const sql=fs.readFileSync(path.join(__dirname,'..','supabase','migrations','20260719143546_dashboard_financial_products_canonical_integration.sql'),'utf8').toLowerCase();
  for(const value of ['financial_product_snapshot','current_financial_product_projection',"subject_type<>'financial_account'",'dashboard_financial_products_drilldown','expectedmaturity','remainingtenuredays','nextdeposit','deposit_health_score'])assert.ok(sql.includes(value),value);
  assert.ok(sql.includes('legacy_asset_id is not null'));
  assert.ok(sql.includes("'financial_product'::text subject_type"));
  assert.ok(!sql.includes('insert into public.assets'));
  const app=fs.readFileSync(path.join(__dirname,'..','frontend','js','app.js'),'utf8');
  for(const value of ["breakdown: 'financialProducts'",'renderFinancialProductsDrilldown','Current','Expected maturity','Actual projection','Next deposit'])assert.ok(app.includes(value),value);
});

test('Dashboard drill-down reuses canonical engines and professional labels', () => {
  const sql=fs.readFileSync(path.join(__dirname,'..','supabase','migrations','20260719133955_dashboard_kpi_drilldowns.sql'),'utf8').toLowerCase();
  const app=fs.readFileSync(path.join(__dirname,'..','frontend','js','app.js'),'utf8');
  const html=fs.readFileSync(path.join(__dirname,'..','frontend','index.html'),'utf8');
  assert.ok(sql.includes('canonical_portfolio_holdings_for_user'));
  assert.ok(sql.includes('public.positions'));
  assert.ok(sql.includes('public.financial_accounts'));
  const cashFix=fs.readFileSync(path.join(__dirname,'..','supabase','migrations','20260719134905_dashboard_petty_cash_classification.sql'),'utf8').toLowerCase();
  assert.ok(cashFix.lastIndexOf("when lower(h.subject_name) like '%petty%' then 'petty cash'") < cashFix.lastIndexOf("when h.product_type='cash' then 'cash'"));
  for(const group of ['stocks','mutual funds','etfs','gold','land','rental property','business','dairy farm','fish farm','financial products (dps/fdr)','others']) assert.ok(sql.includes(group),group);
  for(const type of ["breakdown: 'networth'","breakdown: 'portfolio'","breakdown: 'cash'"]) assert.ok(app.toLowerCase().includes(type),type);
  assert.ok(html.includes('Lowest Performer'));
  assert.ok(html.includes('Lowest Performers'));
  assert.ok(!html.includes('Worst Asset'));
  assert.ok(!html.includes('Worst Performers'));
  assert.ok(app.includes('renderKpiDrilldownChart'));
  assert.ok(app.includes('No portfolio holdings yet'));
});

console.log('Portfolio and Net Worth Engine tests passed.');
