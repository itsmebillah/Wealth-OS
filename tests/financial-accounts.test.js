const assert = require('assert');
const fs = require('fs');
const path = require('path');

const accounts = require('../frontend/js/financial-accounts.service.js');

function test(name, fn) {
  try {
    fn();
    console.log('PASS', name);
  } catch (error) {
    console.error('FAIL', name);
    throw error;
  }
}

test('defines only the five Sprint 1 account types', () => {
  assert.deepStrictEqual(Object.keys(accounts.ACCOUNT_TYPES), [
    'cash',
    'savings_account',
    'broker_account',
    'mobile_financial_service',
    'credit_card'
  ]);
  assert.strictEqual(accounts.ACCOUNT_TYPES.credit_card.operationalStatus, 'foundation');
});

test('maps every supported legacy wallet type deterministically', () => {
  assert.strictEqual(accounts.accountTypeForLegacyWallet('cash'), 'cash');
  assert.strictEqual(accounts.accountTypeForLegacyWallet('bank'), 'savings_account');
  assert.strictEqual(accounts.accountTypeForLegacyWallet('broker'), 'broker_account');
  assert.strictEqual(accounts.accountTypeForLegacyWallet('mfs'), 'mobile_financial_service');
  assert.strictEqual(accounts.accountTypeForLegacyWallet('unknown'), null);
});

test('normalizes valid account input without formatting financial values', () => {
  const validation = accounts.validateAccountPayload({
    name: '  Emergency Fund  ',
    accountType: 'SAVINGS_ACCOUNT',
    openingBalance: '1250.75',
    currencyCode: 'bdt',
    notes: '  Reserve  '
  });
  assert.strictEqual(validation.valid, true);
  assert.deepStrictEqual(validation.value, {
    name: 'Emergency Fund',
    accountType: 'savings_account',
    openingBalance: 1250.75,
    currencyCode: 'BDT',
    notes: 'Reserve'
  });
});

test('rejects invalid balances, unsupported currencies, and foundation-only credit cards', () => {
  assert.strictEqual(accounts.validateAccountPayload({ name: 'Cash', accountType: 'cash', openingBalance: -1 }).valid, false);
  assert.strictEqual(accounts.validateAccountPayload({ name: 'USD', accountType: 'cash', currencyCode: 'USD' }).valid, false);
  const creditCard = accounts.validateAccountPayload({ name: 'Card', accountType: 'credit_card' });
  assert.strictEqual(creditCard.valid, false);
  assert.ok(creditCard.errors.some((error) => error.includes('foundation-only')));
});

test('preserves legacy wallet identity and balances in compatibility projections', () => {
  const legacy = {
    id: 'wallet-1',
    name: 'Bank',
    type: 'Bank',
    typeKey: 'bank',
    balance: 5000,
    cashBalance: 5000,
    totalEconomicValue: 7000,
    custodyCurrentValue: 2000,
    currency: 'BDT'
  };
  const canonical = {
    id: 'account-1',
    legacy_wallet_id: 'wallet-1',
    name: 'Bank',
    account_type: 'savings_account',
    currency_code: 'BDT',
    status: 'active',
    migration_state: 'wallet_backfill'
  };
  const projection = accounts.canonicalAccountToLegacyProjection(canonical, legacy);
  assert.strictEqual(projection.id, legacy.id);
  assert.strictEqual(projection.financialAccountId, canonical.id);
  assert.strictEqual(projection.balance, legacy.balance);
  assert.strictEqual(projection.cashBalance, legacy.cashBalance);
  assert.strictEqual(projection.totalEconomicValue, legacy.totalEconomicValue);
  assert.strictEqual(projection.type, 'Savings Account');
});

test('keeps net worth, portfolio, and accounting inputs value-neutral', () => {
  const wallets = [
    { id: 'w1', balance: 1000 },
    { id: 'w2', balance: 2500 }
  ];
  const assets = [
    { id: 'a1', currentValue: 5000 },
    { id: 'a2', currentValue: 7500 }
  ];
  const legacyNetWorth = wallets.reduce((sum, wallet) => sum + wallet.balance, 0)
    + assets.reduce((sum, asset) => sum + asset.currentValue, 0);
  const canonicalAccounts = wallets.map((wallet, index) => accounts.canonicalAccountToLegacyProjection({
    id: `fa${index + 1}`,
    legacy_wallet_id: wallet.id,
    account_type: index ? 'broker_account' : 'cash'
  }, wallet));
  const sprint1NetWorth = canonicalAccounts.reduce((sum, account) => sum + account.balance, 0)
    + assets.reduce((sum, asset) => sum + asset.currentValue, 0);
  assert.strictEqual(sprint1NetWorth, legacyNetWorth);
  assert.deepStrictEqual(assets, [
    { id: 'a1', currentValue: 5000 },
    { id: 'a2', currentValue: 7500 }
  ]);
});

test('migration is additive and keeps Cash Savings assets untouched', () => {
  const migration = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20260715000041_041_financial_accounts_foundation.sql'), 'utf8').toLowerCase();
  assert.ok(migration.includes('create table if not exists public.financial_accounts'));
  assert.ok(migration.includes('create or replace function public.create_financial_account'));
  assert.ok(migration.includes('create or replace function public.sync_financial_account_from_wallet'));
  assert.ok(migration.includes('after insert or update of user_id, name, wallet_type, currency_code, notes, status'));
  assert.ok(migration.includes('sprint_1_financial_baseline'));
  assert.ok(migration.includes('transaction rolled back'));
  assert.ok(!migration.includes('drop table public.wallets'));
  assert.ok(!migration.includes('drop table public.assets'));
  assert.ok(!migration.includes('delete from public.wallets'));
  assert.ok(!migration.includes('delete from public.assets'));
  assert.ok(!migration.includes('update public.wallets'));
  assert.ok(!migration.includes('update public.assets'));
  assert.ok(!migration.includes("where code = 'cash_savings'"));
});

test('frontend loads the canonical service and removes non-Asset creation types from Add Asset', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'js', 'app.js'), 'utf8');
  assert.ok(html.indexOf('js/financial-accounts.service.js') > html.indexOf('js/supabase.js'));
  assert.ok(html.indexOf('js/financial-accounts.service.js') < html.indexOf('js/app.js'));
  assert.ok(html.includes('Credit Card (foundation only)'));
  assert.ok(app.includes('NON_ASSET_CREATION_TYPE_CODES'));
  assert.ok(app.includes("'cash_savings', 'cash', 'savings_account'"));
  assert.ok(app.includes("'stock', 'dividend_stock', 'mutual_fund', 'etf', 'gold', 'crypto'"));
  assert.ok(app.includes("'dps', 'recurring_deposit', 'fixed_deposit', 'fdr', 'savings_certificate'"));
  assert.ok(app.includes('.filter(isAssetModuleCreationType)'));
  assert.ok(!app.includes("disabled ? ' disabled'"));
  assert.ok(!app.includes("Add Asset</button><button class=\"btn-secondary btn-sm\" onclick=\"openModal(\\'modal-add-wallet\\')"));
  assert.ok(!app.includes("Add Transaction</button><button class=\"btn-secondary btn-sm\" onclick=\"openModal(\\'modal-add-wallet\\')"));
  assert.match(
    app,
    /toast\('Create a financial account before adding account-funded assets','info'\);\s+showPage\('wallets'\);/
  );
  assert.match(
    app,
    /toast\('Create a financial account before recording transactions','info'\);\s+showPage\('wallets'\);/
  );
});

console.log('Financial Account foundation tests passed.');
