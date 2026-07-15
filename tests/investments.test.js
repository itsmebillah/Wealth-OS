const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('../frontend/js/investments.service.js');

function test(name, fn) {
  try { fn(); console.log('PASS', name); }
  catch (error) { console.error('FAIL', name); throw error; }
}

const lots = [
  { id: 'lot-a', purchaseDate: '2026-01-01', remainingQuantity: 10, remainingCostBasis: 1000 },
  { id: 'lot-b', purchaseDate: '2026-02-01', remainingQuantity: 10, remainingCostBasis: 2000 }
];

test('activates Stock, Mutual Fund, ETF, and Gold only', () => {
  const active = Object.values(engine.PRODUCT_TYPES).filter(x => x.operationalStatus === 'active').map(x => x.code);
  const foundation = Object.values(engine.PRODUCT_TYPES).filter(x => x.operationalStatus === 'foundation').map(x => x.code);
  assert.deepEqual(active, ['stock', 'mutual_fund', 'etf', 'gold']);
  assert.deepEqual(foundation, ['crypto', 'business_investment']);
});

test('validates a production buy and preserves raw values', () => {
  const result = engine.validateBuyPayload({
    instrumentType: 'stock', name: 'ABC Limited', symbol: 'abc', exchangeCode: 'dse',
    fundingAccountId: 'fund', custodyAccountId: 'broker', tradeDate: '2026-07-01',
    quantity: 10.5, unitPrice: 120, fees: 5, taxes: 2, marketPrice: 125, costBasisMethod: 'fifo'
  });
  assert.equal(result.valid, true);
  assert.equal(result.value.symbol, 'ABC');
  assert.equal(result.value.quantity, 10.5);
  assert.equal(result.value.unitPrice, 120);
});

test('rejects foundation products and incomplete buys', () => {
  const result = engine.validateBuyPayload({ instrumentType: 'crypto', tradeDate: '2026-07-01', quantity: 1, unitPrice: 1 });
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.includes('operational')));
});

test('supports buying another lot into an existing position', () => {
  const result = engine.validateBuyPayload({
    positionId: 'position-1', fundingAccountId: 'fund', tradeDate: '2026-07-01',
    quantity: 2, unitPrice: 150, fees: 1, taxes: 0, marketPrice: 155
  });
  assert.equal(result.valid, true);
});

test('FIFO partial sell consumes oldest lots first', () => {
  const result = engine.planLotDisposal(lots, 15, 'fifo');
  assert.deepEqual(result.allocations, [
    { lotId: 'lot-a', quantity: 10, costBasis: 1000 },
    { lotId: 'lot-b', quantity: 5, costBasis: 1000 }
  ]);
  assert.equal(result.disposedCostBasis, 2000);
  assert.equal(result.remainingQuantity, 5);
  assert.equal(result.remainingCostBasis, 1000);
});

test('FIFO full sell closes every lot', () => {
  const result = engine.planLotDisposal(lots, 20, 'fifo');
  assert.equal(result.remainingQuantity, 0);
  assert.equal(result.remainingCostBasis, 0);
  assert.equal(result.disposedCostBasis, 3000);
});

test('Average Cost partial sell allocates pooled basis proportionally', () => {
  const result = engine.planLotDisposal(lots, 10, 'average_cost');
  assert.deepEqual(result.allocations, [
    { lotId: 'lot-a', quantity: 5, costBasis: 500 },
    { lotId: 'lot-b', quantity: 5, costBasis: 1000 }
  ]);
  assert.equal(result.disposedCostBasis, 1500);
  assert.equal(result.remainingCostBasis, 1500);
});

test('sell validation prevents overselling and negative net proceeds', () => {
  const position = { quantity: 10, openedOn: '2026-01-01' };
  assert.equal(engine.validateSellPayload({ positionId: 'p', destinationAccountId: 'a', tradeDate: '2026-02-01', quantity: 11, unitPrice: 10, fees: 0, taxes: 0 }, position).valid, false);
  assert.equal(engine.validateSellPayload({ positionId: 'p', destinationAccountId: 'a', tradeDate: '2026-02-01', quantity: 1, unitPrice: 10, fees: 8, taxes: 3 }, position).valid, false);
});

test('does not expose duplicate position performance calculators', () => {
  assert.equal(engine.calculatePositionMetrics, undefined);
  assert.equal(engine.calculateRealizedGain, undefined);
  assert.equal(engine.calculateAllocations, undefined);
});

test('preserves unavailable ROI and allocation as null', () => {
  const row = engine.mapPosition({ position_id: 'p', instrument_id: 'i', instrument_type_code: 'stock', instrument_name: 'No Basis', symbol: 'NB', quantity: 1, cost_basis: 0, market_value: 0, current_roi: null, allocation_percent: null, calculation_version: 'performance-v1' });
  assert.equal(row.currentROI, null);
  assert.equal(row.allocationPercent, null);
  assert.equal(row.calculationVersion, 'performance-v1');
});

test('migration is additive, guarded, and transaction-led', () => {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20260715000043_043_investment_engine.sql'), 'utf8').toLowerCase();
  ['public.instruments', 'public.positions', 'public.position_lots', 'public.investment_trades', 'public.lot_disposals', 'public.corporate_actions'].forEach(name => assert.ok(sql.includes(name)));
  assert.ok(sql.includes('execute_investment_buy'));
  assert.ok(sql.includes('execute_investment_sell'));
  assert.ok(sql.includes('sprint_3_financial_baseline'));
  assert.ok(sql.includes('sprint_3_wallet_balance_baseline'));
  assert.ok(sql.includes('backfill changed a legacy accounting input; transaction rolled back'));
  assert.ok(sql.includes('changed a pre-existing wallet balance; transaction rolled back'));
  assert.ok(sql.includes('investment_trade_id'));
  assert.ok(sql.includes('position-linked investment trades must use the investment engine'));
  assert.ok(sql.includes('wealth_os.account_deletion'));
  assert.ok(sql.includes('create or replace function public.delete_current_user_account'));
  assert.ok(sql.includes("cost_basis_method in ('fifo', 'average_cost')"));
  assert.ok(sql.includes("action_type in ('bonus_shares', 'rights_issue', 'stock_split', 'reverse_split', 'cash_dividend', 'stock_dividend')"));
  assert.ok(!sql.includes('drop table public.assets'));
  assert.ok(!sql.includes('drop table public.transactions'));
  assert.ok(!sql.includes('pg_cron'));
});

test('frontend uses the canonical Investment service before app', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'index.html'), 'utf8');
  assert.ok(html.includes('id="page-investments"'));
  assert.ok(html.indexOf('js/investments.service.js') < html.indexOf('js/app.js'));
  assert.ok(html.includes('Crypto (foundation only)'));
  assert.ok(html.includes('Business Investment (foundation only)'));
});

console.log('Investment Engine tests passed.');
