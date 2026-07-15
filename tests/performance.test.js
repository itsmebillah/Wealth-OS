const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('../frontend/js/performance.service.js');
const ranking = require('../frontend/js/asset-ranking.js');

function test(name, fn) { try { fn(); console.log('PASS', name); } catch (error) { console.error('FAIL', name); throw error; } }

const positive = {
  subject_type: 'asset', subject_id: 'stock-1', asset_id: 'stock-1', subject_name: 'Stock', product_type: 'stock', subject_status: 'active', ranking_eligible: true,
  purchase_value: '1000', current_value: '1200', returned_capital: '0', passive_income: '50', dividend_income: '50', direct_expense: '10', allocated_expense: '5', total_expense: '15',
  raw_profit: '235', raw_loss: '0', raw_roi: '23.5', annualized_return: '25.1', income_yield: '5', realized_gain: '0', unrealized_gain: '200', total_return: '250', dividend_return: '5', capital_gain: '200', net_return: '235',
  profit_contribution_percent: '70', performance_status: 'positive', calculation_version: 'performance-v1', calculated_at: '2026-07-15T00:00:00Z', advanced_metrics_status: 'not_yet_available'
};

test('maps every canonical raw and formatted output without recalculation', () => {
  const row = engine.mapPerformance(positive);
  assert.equal(row.rawProfit, 235);
  assert.equal(row.rawROI, 23.5);
  assert.equal(row.formattedROI, '23.50%');
  assert.equal(row.incomeYield, 5);
  assert.equal(row.annualizedReturn, 25.1);
  assert.equal(row.realizedGain, 0);
  assert.equal(row.unrealizedGain, 200);
  assert.equal(row.totalReturn, 250);
  assert.equal(row.capitalGain, 200);
  assert.equal(row.netReturn, 235);
  assert.equal(row.calculationVersion, 'performance-v1');
});

test('preserves unavailable ROI and advanced metrics as null', () => {
  const row = engine.mapPerformance(Object.assign({}, positive, { raw_roi: null, annualized_return: null, xirr: null, performance_status: 'flat' }));
  assert.equal(row.rawROI, null);
  assert.equal(row.formattedROI, 'Not Yet Available');
  assert.equal(row.annualizedReturn, null);
  assert.equal(row.xirr, null);
});

test('applies canonical outputs to legacy asset API shape', () => {
  const row = engine.mapPerformance(positive);
  const asset = engine.applyPerformanceToAsset({ id: 'stock-1' }, row);
  assert.equal(asset.profit, 235);
  assert.equal(asset.rawProfit, 235);
  assert.equal(asset.rawROI, 23.5);
  assert.equal(asset.performance, row);
  assert.equal(asset.rankingEligible, true);
});

test('keeps missing canonical performance out of ranking', () => {
  const asset = engine.applyPerformanceToAsset({ id: 'missing-1', rawROI: 99, profit: 999 }, null);
  assert.equal(asset.rankingEligible, false);
  assert.equal(asset.rawROI, null);
  assert.equal(asset.profit, null);
});

test('maps negative and zero return portfolios deterministically', () => {
  const negative = engine.mapPortfolio({ total_purchase_value: 1000, total_current_value: 800, raw_profit: -200, raw_loss: 200, raw_roi: -20, positive_profit: 0, negative_profit: -200, performance_status: 'negative' });
  const zero = engine.mapPortfolio({ total_purchase_value: 1000, total_current_value: 1000, raw_profit: 0, raw_loss: 0, raw_roi: 0, performance_status: 'flat' });
  assert.equal(negative.rawROI, -20);
  assert.equal(negative.rawLoss, 200);
  assert.equal(zero.rawROI, 0);
  assert.equal(zero.performanceStatus, 'flat');
  const unavailable = engine.mapPortfolio({ raw_profit: 0, realized_gain: null, unrealized_gain: null });
  assert.equal(unavailable.realizedGain, null);
  assert.equal(unavailable.unrealizedGain, null);
});

test('drives mixed-product ranking only from canonical raw outputs', () => {
  const rows = [
    Object.assign({}, positive, { subject_id: 'stock', asset_id: 'stock', subject_name: 'Stock', product_type: 'stock', raw_roi: '12', raw_profit: '120' }),
    Object.assign({}, positive, { subject_id: 'dps', asset_id: 'dps', subject_name: 'DPS', product_type: 'dps', raw_roi: '4', raw_profit: '4000' }),
    Object.assign({}, positive, { subject_id: 'gold', asset_id: 'gold', subject_name: 'Gold', product_type: 'gold', raw_roi: '-2', raw_profit: '-20' }),
    Object.assign({}, positive, { subject_id: 'fdr', asset_id: 'fdr', subject_name: 'FDR', product_type: 'fdr', raw_roi: null, raw_profit: '500' })
  ].map(engine.mapPerformance).map(row => engine.applyPerformanceToAsset({ id: row.assetId, status: 'active' }, row));
  const result = ranking.rankAssets(rows, { topLimit: 2, bottomLimit: 2 });
  assert.deepEqual(result.ranked.map(row => row.id), ['stock', 'dps', 'gold', 'fdr']);
  assert.equal(result.best.id, 'stock');
  assert.equal(result.worst.id, 'fdr');
  assert.deepEqual(result.top.map(row => row.id), ['stock', 'dps']);
  assert.deepEqual(result.bottom.map(row => row.id), ['fdr', 'gold']);
});

test('migration defines all metrics, supported products, historical calculation, and advanced framework', () => {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20260715000045_045_canonical_performance_engine.sql'), 'utf8').toLowerCase();
  ['profit','loss','simple_roi','annualized_roi','income_yield','realized_gain','unrealized_gain','total_return','dividend_return','capital_gain','net_return','xirr','twr','risk_adjusted_return','benchmark_comparison','volatility','sharpe_ratio'].forEach(metric => assert.ok(sql.includes("('" + metric + "'"), metric));
  ['stock','mutual_fund','etf','gold','crypto','business','real estate','loan','dps','fdr','savings certificate','future'].forEach(product => assert.ok(sql.includes(product), product));
  assert.ok(sql.includes('p_as_of_date'));
  assert.ok(sql.includes('v.effective_date <= x.as_of_date'));
  assert.ok(sql.includes('canonical_income_ranking'));
  assert.ok(sql.includes('position read model delegates profit, roi, and gains'));
  assert.ok(sql.includes('sprint 5 changed an accounting or valuation input; transaction rolled back'));
  assert.ok(!sql.includes('drop table public.assets'));
});

test('frontend loads Performance service before Assets and App', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'index.html'), 'utf8');
  assert.ok(html.indexOf('js/performance.service.js') < html.indexOf('js/assets.service.js'));
  assert.ok(html.indexOf('js/performance.service.js') < html.indexOf('js/app.js'));
});

console.log('Canonical Performance Engine tests passed.');
