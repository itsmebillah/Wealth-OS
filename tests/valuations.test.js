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

test('manual valuation validation preserves raw numbers', () => {
  const result = engine.validatePayload({ assetId: 'asset', valuationMethod: 'current_market_value', value: '125000.25', effectiveDate: '2026-07-15', confidence: '92.5', verificationStatus: 'verified', reason: 'Broker statement reviewed' }, '2026-07-15');
  assert.equal(result.valid, true);
  assert.equal(result.value.value, 125000.25);
  assert.equal(result.value.confidence, 92.5);
  assert.equal(result.value.valuationSource, 'manual');
});

test('validation rejects future dates, negative assets, and automated source impersonation', () => {
  assert.equal(engine.validatePayload({ assetId: 'a', valuationMethod: 'book_value', value: -1, effectiveDate: '2026-07-16', valuationSource: 'market_feed', reason: 'x' }, '2026-07-15').valid, false);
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

console.log('Valuation Engine tests passed.');
