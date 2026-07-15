const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ranking = require('../frontend/js/asset-ranking.js');
const performance = require('../frontend/js/performance.service.js');

const performanceRow = performance.mapPerformance({ subject_type: 'asset', subject_id: 'asset-1', asset_id: 'asset-1', subject_name: 'Position Asset', product_type: 'stock', subject_status: 'active', ranking_eligible: true, purchase_value: '1000.00', current_value: '1300.00', returned_capital: '100.00', passive_income: '50.00', dividend_income: '50.00', direct_expense: '20.00', allocated_expense: '30.00', total_expense: '50.00', raw_profit: '400.00', raw_loss: '0', raw_roi: '40.00', performance_status: 'positive', calculation_version: 'performance-v1' });

const assetRow = {
  id: 'asset-1',
  asset_type_id: 'stock-type',
  name: 'Position Asset',
  purchase_date: '2026-01-01',
  purchase_price: 1000,
  total_cost_basis: 1000,
  purchase_value: 1000,
  current_value: 1000,
  quantity: 10,
  unit_cost: 100,
  market_price: 130,
  status: 'active',
  risk_level: 'medium',
  tags: []
};

const transactions = [
  { id: 'sale', asset_id: 'asset-1', transaction_type: 'asset_sale', amount: 110, fee: 10 },
  { id: 'income', asset_id: 'asset-1', transaction_type: 'dividend', amount: 50, fee: 0 },
  { id: 'expense', asset_id: 'asset-1', transaction_type: 'expense', amount: 20, fee: 0 }
];

const context = {
  console,
  wealthAssetRanking: ranking,
  wealthPerformance: Object.assign({}, performance, { getAssetPerformance: async () => [performanceRow] }),
  wealthData: {},
  wealthServiceContext: {
    ensureClient: () => ({}),
    toIsoDate: value => value,
    formatDisplayDate: value => value,
    parseTags: value => Array.isArray(value) ? value : [],
    deriveMarketAssetValues: (quantity, unitCost, marketPrice) => ({
      purchaseValue: Number(quantity) * Number(unitCost),
      currentValue: Number(quantity) * Number(marketPrice)
    }),
    displayStatus: value => value,
    displayRisk: value => value,
    displayTransactionType: value => value,
    isMarketAssetType: type => type.code === 'stock',
    normalizeAssetPayload: value => value,
    validateCustodyWalletSelection: async () => {},
    getCurrentProfile: async () => ({ id: 'user-1' }),
    getCategories: async () => [{ id: 'stock-type', code: 'stock', name: 'Stock', icon: 'Chart' }],
    getWalletRows: async () => [],
    getAssetRows: async () => [assetRow],
    getTransactionRows: async () => transactions,
    computeWalletStats: () => ({})
  }
};
context.window = context;

vm.runInNewContext(
  fs.readFileSync(require.resolve('../frontend/js/assets.service.js'), 'utf8'),
  context,
  { filename: 'assets.service.js' }
);

(async () => {
  const assets = await context.wealthData.getAssets();
  assert.equal(assets.length, 1);

  const asset = assets[0];
  assert.equal(asset.purchaseValue, 1000);
  assert.equal(asset.currentValue, 1300);
  assert.equal(asset.returnedCapital, 100);
  assert.equal(asset.passiveIncome, 50);
  assert.equal(asset.directExpense, 20);
  assert.equal(asset.allocatedExpense, 30);
  assert.equal(asset.totalExpense, 50);
  assert.equal(asset.profit, 400);
  assert.equal(asset.rawROI, 40);
  assert.equal(asset.roi, 40);
  assert.equal(asset.calculationVersion, 'performance-v1');

  const expectedProfit = asset.currentValue
    + asset.returnedCapital
    + asset.passiveIncome
    - asset.purchaseValue
    - asset.directExpense
    - asset.allocatedExpense;
  assert.equal(asset.profit, expectedProfit);
  assert.equal(asset.rawROI, expectedProfit / asset.purchaseValue * 100);

  console.log('asset-profitability tests passed');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
