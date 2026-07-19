const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('../frontend/js/investments.service.js');

function test(name, fn) {
  try { fn(); console.log('PASS', name); }
  catch (error) { console.error('FAIL', name); throw error; }
}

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

test('sell validation prevents overselling and negative net proceeds', () => {
  const position = { quantity: 10, openedOn: '2026-01-01' };
  assert.equal(engine.validateSellPayload({ positionId: 'p', destinationAccountId: 'a', tradeDate: '2026-02-01', quantity: 11, unitPrice: 10, fees: 0, taxes: 0 }, position).valid, false);
  assert.equal(engine.validateSellPayload({ positionId: 'p', destinationAccountId: 'a', tradeDate: '2026-02-01', quantity: 1, unitPrice: 10, fees: 8, taxes: 3 }, position).valid, false);
});

test('does not expose duplicate position performance calculators', () => {
  assert.equal(engine.calculatePositionMetrics, undefined);
  assert.equal(engine.calculateRealizedGain, undefined);
  assert.equal(engine.calculateAllocations, undefined);
  assert.equal(engine.planLotDisposal, undefined);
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

test('frontend exposes only real-world trade inputs and uses the canonical service', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'index.html'), 'utf8');
  assert.ok(html.includes('id="page-investments"'));
  assert.ok(html.indexOf('js/investments.service.js') < html.indexOf('js/app.js'));
  assert.ok(html.includes('Price Per Share'));
  assert.ok(html.includes('Broker Fee'));
  assert.ok(!html.includes('Cost Basis Method'));
  assert.ok(!html.includes('Current Market Price (BDT)'));
});

test('allows a tickerless Mutual Fund and preserves an optional fund code', () => {
  const base = { instrumentType:'mutual_fund',name:'Shanta Amanah Sharia Fund',exchangeCode:'',fundingAccountId:'fund',custodyAccountId:'broker',tradeDate:'2026-07-19',quantity:35,unitPrice:99.53,fees:0,taxes:0,marketPrice:99.53,costBasisMethod:'average_cost' };
  const tickerless = engine.validateBuyPayload(Object.assign({},base,{symbol:''}));
  const coded = engine.validateBuyPayload(Object.assign({},base,{symbol:'SASF'}));
  assert.equal(tickerless.valid,true);
  assert.equal(tickerless.value.symbol,'');
  assert.equal(coded.valid,true);
  assert.equal(coded.value.symbol,'SASF');
});

test('position upgrade delegates calculations to backend RPCs', () => {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20260717000060_060_investment_position_engine_upgrade.sql'), 'utf8').toLowerCase();
  assert.ok(sql.includes('record_investment_buy'));
  assert.ok(sql.includes('investment_position_engine'));
  assert.ok(sql.includes('preview_investment_trade'));
  assert.ok(sql.includes("actiontype', a.action_type"));
  assert.ok(sql.includes('sell quantity exceeds the open position'));
});

test('generated Asset cost basis is never written by canonical investment posting', () => {
  const foundation=fs.readFileSync(path.join(__dirname,'..','supabase','migrations','20260715000007_007_asset_cost_basis_foundation.sql'),'utf8').toLowerCase();
  const repair=fs.readFileSync(path.join(__dirname,'..','supabase','migrations','20260719153941_fix_investment_generated_cost_basis_writes.sql'),'utf8').toLowerCase();
  const verification=fs.readFileSync(path.join(__dirname,'..','supabase','066_investment_generated_cost_basis_fix_verification.sql'),'utf8').toLowerCase();
  assert.ok(foundation.includes('generated always as ((purchase_price + acquisition_costs)) stored'));
  assert.ok(repair.includes("pg_get_functiondef('public.execute_investment_buy(jsonb)'::regprocedure)"));
  assert.ok(repair.includes("pg_get_functiondef('public.sync_position_asset_projection(uuid)'::regprocedure)"));
  assert.ok(repair.includes('purchase_price, acquisition_costs, purchase_value, current_value,'));
  assert.ok(verification.includes("attribute.attgenerated = 's'"));
  assert.ok(verification.includes('execute_investment_buy still inserts assets.total_cost_basis'));
  assert.ok(verification.includes('sync_position_asset_projection still updates assets.total_cost_basis'));
});

test('initial Investment satisfies the wallet-funded Asset purchase invariant once', () => {
  const migration=fs.readFileSync(path.join(__dirname,'..','supabase','migrations','20260719155907_fix_initial_investment_asset_purchase_classification.sql'),'utf8').toLowerCase();
  const verification=fs.readFileSync(path.join(__dirname,'..','supabase','067_wallet_funded_asset_purchase_verification.sql'),'utf8').toLowerCase();
  assert.ok(migration.includes("case when v_asset_id is not null then ''asset_purchase'' else ''buy'' end"));
  assert.ok(migration.includes('single linked ledger row'));
  assert.ok(!migration.includes('insert into public.transactions'));
  assert.ok(verification.includes("transaction_type = ''asset_purchase''"));
  assert.ok(verification.includes('t.wallet_id is not null'));
  assert.ok(verification.includes('investment_trade_id'));
  assert.ok(verification.includes('p_funding_wallet_id'));
});

test('Mutual Fund fallback derives identity before canonical accounting delegation', () => {
  const sql=fs.readFileSync(path.join(__dirname,'..','supabase','migrations','20260719142121_mutual_fund_identifier_fallback.sql'),'utf8').toLowerCase();
  const html=fs.readFileSync(path.join(__dirname,'..','frontend','index.html'),'utf8');
  const app=fs.readFileSync(path.join(__dirname,'..','frontend','js','app.js'),'utf8');
  assert.ok(sql.includes("v_instrument_type='mutual_fund'"));
  assert.ok(sql.includes("'mf-' || upper(substr(md5(lower(v_name)),1,16))"));
  assert.ok(sql.includes('public.execute_investment_buy(v_buy'));
  assert.ok(html.includes('id="investment-symbol-label"'));
  assert.ok(app.includes("'Fund Code (optional)'"));
});

test('valuation UX uses instrument-aware labels and canonical backend previews', () => {
  assert.equal(engine.priceLabel('stock'), 'Current Price Per Share (BDT)');
  assert.equal(engine.priceLabel('mutual_fund'), 'Current NAV Per Unit (BDT)');
  assert.equal(engine.priceLabel('etf'), 'Current Price Per Unit (BDT)');
  assert.equal(engine.priceLabel('crypto'), 'Current Coin Price');
  assert.equal(engine.priceLabel('gold_etf'), 'Current Unit Price');
  assert.equal(engine.priceLabel('bond'), 'Current Market Price');
  const model = engine.mapValuationHistory({ total: 1, limit: 10, offset: 0, rows: [{ id:'v',date:'2026-07-19',previousPrice:'100',currentPrice:'103',changeAmount:'3',changePercent:'3',marketValue:'3605',unrealizedProfit:'155',roi:'4.4928',source:'DSE',notes:'Market close',updatedBy:'Tester',updatedAt:'2026-07-19T12:00:00Z' }] });
  assert.equal(model.rows[0].currentPrice, 103);
  assert.equal(model.rows[0].source, 'DSE');
  assert.equal(model.rows[0].roi, 4.4928);
});

test('valuation UX migration is additive and preserves ownership and public signatures', () => {
  const sql=fs.readFileSync(path.join(__dirname,'..','supabase','migrations','20260719151742_investment_asset_valuation_ux.sql'),'utf8').toLowerCase();
  for(const name of ['preview_position_market_price','record_position_market_price','position_valuation_history','source_label','notes']) assert.ok(sql.includes(name),name);
  assert.ok(sql.includes('perform public.update_position_market_price'));
  assert.ok(sql.includes('lag(v.market_price)'));
  assert.ok(!sql.includes('create or replace function public.update_position_market_price'));
  assert.ok(!sql.includes('alter table public.positions'));
  assert.ok(!sql.includes('legacy_asset_id'));
  assert.ok(!sql.includes('canonical_portfolio_engine'));
  const repair=fs.readFileSync(path.join(__dirname,'..','supabase','migrations','20260719152612_investment_valuation_metadata_resolution_repair.sql'),'utf8').toLowerCase();
  assert.ok(repair.includes('v_existing_ids'));
  assert.ok(repair.includes('not (v.id = any(v_existing_ids))'));
  assert.ok(repair.includes('perform public.update_position_market_price'));
  const html=fs.readFileSync(path.join(__dirname,'..','frontend','index.html'),'utf8');
  const app=fs.readFileSync(path.join(__dirname,'..','frontend','js','app.js'),'utf8');
  for(const id of ['modal-position-price','position-price-preview','position-price-source','position-price-notes','modal-position-valuations']) assert.ok(html.includes(`id="${id}"`),id);
  for(const label of ['Current Quantity','New Market Value','Estimated Profit / Loss','Previous Price','Updated By']) assert.ok(app.includes(label),label);
  assert.ok(!app.includes('window.prompt(`Current market price'));
  assert.ok(app.includes('window.wealthInvestments.previewMarketPrice'));
});

console.log('Investment Engine tests passed.');
