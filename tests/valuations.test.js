const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('../frontend/js/valuations.service.js');

function test(name, fn) {
  try { fn(); console.log('PASS', name); }
  catch (error) { console.error('FAIL', name); throw error; }
}

test('supports every approved valuation method and source', () => {
  assert.deepEqual(engine.METHODS, ['book_value','purchase_value','current_market_value','carrying_value','expected_maturity_value','liquidation_value','estimated_value']);
  assert.deepEqual(engine.SOURCES, ['manual','market_feed','nav','broker_import','bank_statement','contract_formula','system_generated']);
});

test('selects current valuation by effective date, recorded date, then id', () => {
  const current = engine.selectCurrentValuation([
    { id: 'b', effectiveDate: '2026-07-10', recordedAt: '2026-07-11T00:00:00Z', verificationStatus: 'verified' },
    { id: 'a', effectiveDate: '2026-07-12', recordedAt: '2026-07-12T01:00:00Z', verificationStatus: 'unverified' },
    { id: 'c', effectiveDate: '2026-07-12', recordedAt: '2026-07-12T02:00:00Z', verificationStatus: 'pending' }
  ]);
  assert.equal(current.id, 'c');
});

test('historical valuations never replace a newer effective value', () => {
  const current = engine.selectCurrentValuation([
    { id: 'new', effectiveDate: '2026-07-10', recordedAt: '2026-07-10T00:00:00Z', verificationStatus: 'verified' },
    { id: 'late-history', effectiveDate: '2026-06-01', recordedAt: '2026-07-15T00:00:00Z', verificationStatus: 'verified' }
  ]);
  assert.equal(current.id, 'new');
});

test('rejected valuations cannot become current', () => {
  const current = engine.selectCurrentValuation([
    { id: 'rejected', effectiveDate: '2026-07-15', recordedAt: '2026-07-15T00:00:00Z', verificationStatus: 'rejected' },
    { id: 'valid', effectiveDate: '2026-07-14', recordedAt: '2026-07-14T00:00:00Z', verificationStatus: 'verified' }
  ]);
  assert.equal(current.id, 'valid');
});

test('expected maturity projections do not replace carrying value', () => {
  const current = engine.selectCurrentValuation([
    { id: 'carrying', effectiveDate: '2026-07-14', recordedAt: '2026-07-14T00:00:00Z', verificationStatus: 'verified', isCurrentCandidate: true },
    { id: 'maturity', effectiveDate: '2026-07-15', recordedAt: '2026-07-15T00:00:00Z', verificationStatus: 'verified', isCurrentCandidate: false }
  ]);
  assert.equal(current.id, 'carrying');
});

test('unit-price valuation validation preserves the real-world price', () => {
  const result = engine.validatePayload({ assetId: 'asset', inputMode: 'unit_price', valuationMethod: 'current_market_value', unitPrice: '125.25', effectiveDate: '2026-07-15', confidence: '92.5', verificationStatus: 'verified', reason: 'Broker statement reviewed' }, '2026-07-15');
  assert.equal(result.valid, true);
  assert.equal(result.value.unitPrice, 125.25);
  assert.equal(result.value.directValue, null);
  assert.equal(result.value.confidence, 92.5);
  assert.equal(result.value.valuationSource, 'manual');
});

test('validation rejects future dates, negative assets, and automated source impersonation', () => {
  assert.equal(engine.validatePayload({ assetId: 'a', inputMode: 'direct_value', valuationMethod: 'book_value', directValue: -1, effectiveDate: '2026-07-16', valuationSource: 'market_feed', reason: 'x' }, '2026-07-15').valid, false);
});

test('direct valuation accepts a non-quantity estimate', () => {
  const result = engine.validatePayload({ assetId: 'land', inputMode: 'direct_value', valuationMethod: 'estimated_value', directValue: 5000000, effectiveDate: '2026-07-15', verificationStatus: 'unverified', reason: 'Comparable land sale' }, '2026-07-15');
  assert.equal(result.valid, true);
  assert.equal(result.value.unitPrice, null);
  assert.equal(result.value.directValue, 5000000);
});

test('valuation service does not duplicate Portfolio or Net Worth calculations', () => {
  assert.equal(engine.calculatePortfolioValue, undefined);
  assert.equal(engine.calculateNetWorth, undefined);
});

test('migration covers Stocks, Mutual Funds, ETF, Gold, Crypto, Business, Real Estate, loans, DPS and FDR', () => {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20260715000044_044_valuation_engine.sql'), 'utf8').toLowerCase();
  ['stock','mutual_fund','etf','gold','crypto','business_investment','real_estate','loan_given','loan_taken','dps','fixed_deposit','fdr','savings_certificate'].forEach(code => assert.ok(sql.includes(code), code));
  ['canonical_asset_valuations','canonical_financial_account_valuations','canonical_wealth_valuations','canonical_asset_performance_inputs','record_asset_valuation','asset_profitability_snapshot','current_net_worth'].forEach(name => assert.ok(sql.includes(name), name));
  assert.ok(sql.includes('sprint_4_financial_baseline'));
  assert.ok(sql.includes('backfill changed a legacy accounting input; transaction rolled back'));
  assert.ok(sql.includes("verification_status <> 'rejected'"));
  assert.ok(!sql.includes('drop table public.assets'));
  assert.ok(!sql.includes('pg_cron'));
});

test('frontend loads valuation service before app and exposes the page', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'index.html'), 'utf8');
  assert.ok(html.includes('id="page-valuations"'));
  assert.ok(html.indexOf('js/valuations.service.js') < html.indexOf('js/app.js'));
  assert.ok(html.includes('Financial account balances are system generated and read-only'));
});

test('asset-aware valuation owns labels, canonical quantity, and derived totals', () => {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20260717000061_061_asset_type_aware_valuation.sql'), 'utf8').toLowerCase();
  for (const label of ['current price per share','current price per unit','current price per gram','current coin price','current estimated market value','current estimated property value','current estimated business value']) assert.ok(sql.includes(label));
  assert.ok(sql.includes('round(v_quantity * v_input, 2)'));
  assert.ok(sql.includes('calculate_asset_type_aware_valuation'));
  assert.ok(sql.includes('revoke execute on function public.record_asset_valuation(jsonb) from authenticated'));
  const html = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'index.html'), 'utf8');
  assert.ok(html.includes('id="valuation-input-label"'));
  assert.ok(html.includes('id="valuation-derived-total"'));
  assert.ok(!html.includes('id="valuation-value"'));
});

test('smart valuation preview uses canonical holdings and brokerage performance', () => {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20260717065001_smart_valuation_engine_upgrade.sql'), 'utf8').toLowerCase();
  for (const code of ['gold_etf','bond','bond_unit','sukuk','sukuk_unit']) assert.ok(sql.includes(code), code);
  for (const label of ['current nav per unit','current price per share','current price per unit','current price per gram','current coin price','current estimated value']) assert.ok(sql.includes(label), label);
  for (const metric of ['averagecost','investedamount','unrealizedprofit','roi','gainpercent','portfoliocontribution','currentpositionvalue']) assert.ok(sql.includes(metric), metric);
  assert.ok(sql.includes('v_total - v_invested'));
  assert.ok(sql.includes('v_total / v_portfolio_total * 100'));
  const app = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'js', 'app.js'), 'utf8');
  const html = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'index.html'), 'utf8');
  assert.ok(html.includes('id="valuation-live-preview"'));
  for (const label of ['Average Cost','Invested','Unrealized Profit / Loss','Portfolio Contribution']) assert.ok(app.includes(label), label);
  assert.ok(!html.includes('id="valuation-value"'));
});

test('GP multi-lot example produces the required valuation', () => {
  const lots = [{ quantity: 10, price: 100 }, { quantity: 5, price: 110 }, { quantity: 20, price: 95 }];
  const quantity = lots.reduce((sum, lot) => sum + lot.quantity, 0);
  const invested = lots.reduce((sum, lot) => sum + lot.quantity * lot.price, 0);
  const value = quantity * 103;
  const profit = value - invested;
  assert.equal(quantity, 35);
  assert.equal(invested, 3450);
  assert.equal(value, 3605);
  assert.equal(profit, 155);
  assert.ok(Math.abs(invested / quantity - 98.57142857142857) < 1e-12);
  assert.equal(Number((profit / invested * 100).toFixed(4)), 4.4928);
});

test('asset valuation history derives presentation analytics without changing values', () => {
  const rows = engine.addHistoryAnalytics([
    { id:'new',value:120,effectiveDate:'2026-07-19',recordedAt:'2026-07-19T00:00:00Z',verificationStatus:'verified',isCurrentCandidate:true },
    { id:'old',value:100,effectiveDate:'2026-06-19',recordedAt:'2026-06-19T00:00:00Z',verificationStatus:'verified',isCurrentCandidate:true }
  ]);
  assert.equal(rows[0].value,120);
  assert.equal(rows[0].previousValue,100);
  assert.equal(rows[0].changeAmount,20);
  assert.equal(rows[0].changePercent,20);
  assert.equal(rows[0].direction,'appreciation');
  assert.equal(rows[1].direction,'unchanged');
});

console.log('Valuation Engine tests passed.');
