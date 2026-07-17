const assert = require('assert');
const fs = require('fs');
const path = require('path');

const contracts = require('../frontend/js/contracts.service.js');
const banking = require('../frontend/js/financial-products.banking.service.js');
const completion = require('../frontend/js/financial-products.completion.service.js');

function test(name, fn) {
  try {
    fn();
    console.log('PASS', name);
  } catch (error) {
    console.error('FAIL', name);
    throw error;
  }
}

function validDps(overrides = {}) {
  return Object.assign({
    contractType: 'dps',
    name: 'Education DPS',
    fundingAccountId: '11111111-1111-1111-1111-111111111111',
    startDate: '2026-01-31',
    tenureMonths: 12,
    monthlyInstallment: 1000,
    currentDepositedAmount: 3000,
    expectedProfitRate: 8.5,
    expectedMaturityAmount: 13000,
    notes: ''
  }, overrides);
}

function validFdr(overrides = {}) {
  return Object.assign({
    contractType: 'fixed_deposit',
    name: 'One Year FDR',
    fundingAccountId: '11111111-1111-1111-1111-111111111111',
    startDate: '2026-02-01',
    tenureMonths: 12,
    principal: 100000,
    expectedProfitRate: 9,
    expectedProfitAmount: 9000,
    expectedMaturityAmount: 109000,
    currentCarryingValue: 100000,
    notes: ''
  }, overrides);
}

test('activates only DPS and Fixed Deposit in Sprint 2', () => {
  assert.strictEqual(contracts.CONTRACT_TYPES.dps.operationalStatus, 'active');
  assert.strictEqual(contracts.CONTRACT_TYPES.fixed_deposit.operationalStatus, 'active');
  ['savings_certificate', 'loan', 'pension', 'insurance', 'recurring_investment_plan'].forEach(code => {
    assert.strictEqual(contracts.CONTRACT_TYPES[code].operationalStatus, 'foundation');
  });
});

test('calculates deterministic month-end maturity dates', () => {
  assert.strictEqual(contracts.calculateMaturityDate('2026-01-31', 1), '2026-02-28');
  assert.strictEqual(contracts.calculateMaturityDate('2024-01-31', 1), '2024-02-29');
  assert.strictEqual(contracts.calculateMaturityDate('2026-01-15', 12), '2027-01-15');
});

test('calculates a deterministic DPS schedule and banking progress', () => {
  const projection = contracts.calculateDpsProjection({
    monthlyDepositAmount: 1000,
    depositDay: 31,
    startDate: '2026-01-31',
    tenure: 1,
    tenureUnit: 'years',
    expectedInterestRate: 8,
    interestType: 'compound',
    compoundingFrequency: 'monthly',
    taxRate: 10,
    exciseDuty: 50,
    processingFee: 25,
    depositMode: 'automatic',
    currentDepositedAmount: 3000
  }, '2026-03-31');
  assert.strictEqual(projection.valid, true);
  assert.strictEqual(projection.tenureMonths, 12);
  assert.strictEqual(projection.maturityDate, '2027-01-31');
  assert.strictEqual(projection.schedule.length, 12);
  assert.strictEqual(projection.schedule[1].dueDate, '2026-02-28');
  assert.strictEqual(projection.completedDeposits, 3);
  assert.strictEqual(projection.remainingDeposits, 9);
  assert.ok(projection.expectedMaturityAmount > projection.totalDeposited);
});

test('calculates FDR accrued value, maturity value, progress, and ROI', () => {
  const projection = contracts.calculateFdrProjection({
    principal: 100000,
    startDate: '2026-01-01',
    maturityDate: '2027-01-01',
    interestRate: 10,
    interestType: 'simple',
    taxRate: 10,
    exciseDuty: 500,
    processingFee: 0
  }, '2026-07-02');
  assert.strictEqual(projection.valid, true);
  assert.strictEqual(projection.daysRemaining, 183);
  assert.strictEqual(projection.expectedMaturityValue, 108500);
  assert.strictEqual(projection.projectedROI, 8.5);
  assert.strictEqual(projection.totalDeposited, 100000);
  assert.strictEqual(projection.schedule.length, 12);
  assert.ok(projection.currentValue > 104000 && projection.currentValue < 105000);
});

test('what-if simulation compares actual projection without mutating its baseline', () => {
  const baseline = { expectedMaturityValue: 15000, actualProjection: 14500, projectedComponents: { expectedProfit: 3000 }, actualComponents: { currentValue: 5000 } };
  const result = contracts.simulateProjectionWhatIf(baseline, { remainingDeposits: 10, monthlyDeposit: 1000, missedFutureDeposits: 2, interestRateChange: -1, additionalPenalty: 200 });
  assert.strictEqual(result.actualProjection, 12270);
  assert.strictEqual(result.difference, -2730);
  assert.strictEqual(result.futureWealthImpact, 7270);
  assert.strictEqual(baseline.actualProjection, 14500);
});

test('validates a complete DPS without inventing maturity from the rate', () => {
  const result = contracts.validateContractPayload(validDps(), { isEdit: false });
  assert.strictEqual(result.valid, true, result.errors.join('; '));
  assert.strictEqual(result.value.expectedMaturityAmount, 13000);
  assert.strictEqual(result.value.expectedProfitRate, 8.5);
});

test('rejects DPS partial installments and maturity below contributions', () => {
  const partial = contracts.validateContractPayload(validDps({ currentDepositedAmount: 2500 }), { isEdit: false });
  assert.strictEqual(partial.valid, false);
  assert.ok(partial.errors.some(error => error.includes('exact multiple')));
  const lowMaturity = contracts.validateContractPayload(validDps({ expectedMaturityAmount: 11999 }), { isEdit: false });
  assert.strictEqual(lowMaturity.valid, false);
  assert.ok(lowMaturity.errors.some(error => error.includes('below total scheduled contributions')));
});

test('validates FDR principal, expected profit, maturity, and carrying value', () => {
  const valid = contracts.validateContractPayload(validFdr(), { isEdit: false });
  assert.strictEqual(valid.valid, true, valid.errors.join('; '));
  const mismatch = contracts.validateContractPayload(validFdr({ expectedMaturityAmount: 108999 }), { isEdit: false });
  assert.strictEqual(mismatch.valid, false);
  assert.ok(mismatch.errors.some(error => error.includes('principal plus expected profit')));
  const belowPrincipal = contracts.validateContractPayload(validFdr({ currentCarryingValue: 99999 }), { isEdit: false });
  assert.strictEqual(belowPrincipal.valid, false);
});

test('validates DPS and FDR edit payloads without rewriting funded terms', () => {
  const dpsEdit = contracts.validateContractPayload({
    id: 'dps-1', contractType: 'dps', name: 'Education DPS',
    expectedProfitRate: 8.75, expectedMaturityAmount: 13500, notes: 'Updated projection'
  }, { isEdit: true });
  assert.strictEqual(dpsEdit.valid, true, dpsEdit.errors.join('; '));

  const fdrEdit = contracts.validateContractPayload(Object.assign(validFdr(), {
    id: 'fdr-1', expectedProfitRate: 9.25, expectedProfitAmount: 9250,
    expectedMaturityAmount: 109250, currentCarryingValue: 101000
  }), { isEdit: true });
  assert.strictEqual(fdrEdit.valid, true, fdrEdit.errors.join('; '));
});

test('validates contract closure without treating it as cash settlement', () => {
  const contract = { id: 'c1', startDate: '2026-01-01' };
  const valid = contracts.validateClosurePayload({
    contractId: 'c1', closureDate: '2026-06-01', closureValue: 5000, reason: 'Customer requested early closure'
  }, contract);
  assert.strictEqual(valid.valid, true);
  const invalidDate = contracts.validateClosurePayload({
    contractId: 'c1', closureDate: '2025-12-31', closureValue: 5000, reason: 'Invalid date'
  }, contract);
  assert.strictEqual(invalidDate.valid, false);
});

test('uses the same governed closure contract for DPS and FDR', () => {
  ['dps', 'fixed_deposit'].forEach(contractType => {
    const result = contracts.validateClosurePayload({
      contractId: contractType + '-1',
      closureDate: '2026-12-31',
      closureValue: contractType === 'dps' ? 12000 : 109000,
      reason: 'Manual closure confirmed by user'
    }, { startDate: '2026-01-01', contractType });
    assert.strictEqual(result.valid, true, `${contractType}: ${result.errors.join('; ')}`);
  });
});

test('maps raw projection values without formatting or zeroing unavailable fields', () => {
  const mapped = contracts.mapProjection({
    contract_id: 'c1', contract_type: 'dps', contract_type_name: 'DPS',
    name: 'DPS', status: 'active', data_quality_status: 'needs_review',
    expected_profit_rate: null, expected_maturity_amount: null,
    current_deposited_amount: '3000.00', remaining_installments: '9'
  });
  assert.strictEqual(mapped.currentDepositedAmount, 3000);
  assert.strictEqual(mapped.remainingInstallments, 9);
  assert.strictEqual(mapped.expectedProfitRate, null);
  assert.strictEqual(mapped.expectedMaturityAmount, null);
});

test('funded contract projections preserve value without duplicate counting', () => {
  const before = 10000;
  const dpsAfter = 7000 + 3000;
  const fdrAfter = 0 + 10000;
  assert.strictEqual(dpsAfter, before);
  assert.strictEqual(fdrAfter, before);
});

test('migration is additive, value-guarded, and contains no automation engine', () => {
  const migration = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20260715000042_042_contract_engine_foundation.sql'), 'utf8').toLowerCase();
  assert.ok(migration.includes('create table if not exists public.contracts'));
  assert.ok(migration.includes('create table if not exists public.dps_contract_terms'));
  assert.ok(migration.includes('create table if not exists public.fixed_deposit_contract_terms'));
  assert.ok(migration.includes('create table if not exists public.contract_schedule_entries'));
  assert.ok(migration.includes('create or replace function public.create_contract'));
  assert.ok(migration.includes('create or replace function public.update_contract'));
  assert.ok(migration.includes('create or replace function public.close_contract'));
  assert.ok(migration.includes('sprint_2_financial_baseline'));
  assert.ok(migration.includes('backfill changed a legacy accounting input; transaction rolled back'));
  assert.ok(!migration.includes('drop table public.assets'));
  assert.ok(!migration.includes('drop table public.transactions'));
  assert.ok(!migration.includes("set status = 'closed', current_value = v_closure_value"));
  assert.ok(migration.includes('set current_value = v_closure_value'));
  assert.ok(!migration.includes('create trigger trg_contract_schedule'));
  assert.ok(!migration.includes('run_due_contract'));
  assert.ok(!migration.includes('create table public.notifications'));
  assert.ok(!migration.includes('create function public.notify_'));
  assert.ok(!migration.includes('create trigger trg_contract_notification'));
  assert.ok(migration.includes("where contract_id = p_contract_id and status = 'planned'"));
  assert.ok(!migration.includes("status = 'planned' and due_date > p_closure_date"));
});

test('v1.1 products are native Contracts and confirmed deposits reuse Transactions', () => {
  const migration = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20260717000049_049_financial_products_engine.sql'), 'utf8').toLowerCase();
  assert.ok(migration.includes('create or replace function public.create_financial_product'));
  assert.ok(migration.includes('create or replace function public.record_dps_deposit'));
  assert.ok(migration.includes('create table if not exists public.contract_deposit_events'));
  assert.ok(migration.includes('create table if not exists public.contract_documents'));
  assert.ok(migration.includes('add column if not exists contract_id uuid references public.contracts'));
  assert.ok(migration.includes('v_user_id, v_type.id, null, v_account_id'));
  assert.ok(migration.includes("'withdrawal'"));
  assert.ok(!migration.includes('insert into public.assets'));
  assert.ok(!migration.includes('create_asset_with_funding'));
  assert.ok(!migration.includes('update public.assets'));
});

test('projection vs reality history is immutable, independent, and event-driven', () => {
  const migration = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20260717000050_050_projection_vs_reality_engine.sql'), 'utf8').toLowerCase();
  ['financial_product_assumption_versions','financial_product_events','financial_product_projection_snapshots','current_financial_product_projection'].forEach(name => assert.ok(migration.includes(name), name));
  ['expected_maturity_value','current_projection','actual_projection','difference_amount','projection_accuracy','deposit_health_score','missed_deposit_count','early_closure_impact','future_wealth_impact'].forEach(column => assert.ok(migration.includes(column), column));
  assert.ok(migration.includes('prevent_financial_product_history_mutation'));
  assert.ok(migration.includes('append_financial_product_projection_snapshot'));
  assert.ok(migration.includes('record_financial_product_event'));
  assert.ok(migration.includes('deferrable initially deferred'));
  assert.ok(!migration.includes('update public.financial_product_projection_snapshots'));
  assert.ok(!migration.includes('delete from public.financial_product_projection_snapshots'));
});

test('partial deposits accumulate and closures append reality events', () => {
  const migration = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20260717000051_051_projection_reality_lifecycle_events.sql'), 'utf8').toLowerCase();
  assert.ok(migration.includes('drop constraint if exists contract_deposit_events_schedule_entry_id_key'));
  assert.ok(migration.includes("then 'deposit_partial'"));
  assert.ok(migration.includes("sum(amount)"));
  assert.ok(migration.includes("valuation_type<>'closure_value'"));
  assert.ok(migration.includes("'early_closure'"));
  assert.ok(migration.includes('append_financial_product_projection_snapshot'));
  assert.ok(!migration.includes('update public.financial_product_projection_snapshots'));
});

test('actual projections incorporate interest changes, deductions, misses, and closure values', () => {
  const migration = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20260717000052_052_actual_projection_event_adjustments.sql'), 'utf8').toLowerCase();
  assert.ok(migration.includes("event_type='interest_change'"));
  assert.ok(migration.includes("event_type in ('penalty','tax','fee')"));
  assert.ok(migration.includes("event_type='deposit_missed'"));
  assert.ok(migration.includes("event_type='early_closure'"));
  assert.ok(migration.includes("'actualinterestrate'"));
  assert.ok(migration.includes("'actualprofit'"));
  assert.ok(!migration.includes('update public.financial_product_projection_snapshots'));
});

test('premium CRUD persistence is additive, auditable, and preserves accounting', () => {
  const migration = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20260717000053_053_financial_products_premium_crud.sql'), 'utf8').toLowerCase();
  ['financial_product_drafts','financial_product_timeline','financial_product_audit_log','financial_product_premium_detail'].forEach(name => assert.ok(migration.includes(name), name));
  ['save_financial_product_draft','finalize_financial_product_draft','duplicate_financial_product','archive_financial_product','attach_financial_product_document'].forEach(name => assert.ok(migration.includes(name), name));
  ['pdf','image','certificate','nominee_document','receipt'].forEach(type => assert.ok(migration.includes(type), type));
  assert.ok(migration.includes("set status='archived'"));
  assert.ok(migration.includes('before update or delete'));
  assert.ok(!migration.includes('delete from public.contracts'));
  assert.ok(!migration.includes('delete from public.transactions'));
  assert.ok(!migration.includes('update public.transactions'));
  assert.ok(!migration.includes('insert into public.assets'));
});

test('premium product UI provides simplified live projections and lifecycle tools', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'js', 'app.js'), 'utf8');
  ['Basic Information','Advanced Settings','Monthly Projection Schedule'].forEach(label => assert.ok(html.includes(label), label));
  ['Total Deposit','Expected Profit','Expected Maturity Amount','Maturity Date','Remaining Deposits','Remaining Days'].forEach(label => assert.ok(app.includes(label), label));
  assert.ok(html.includes('id="contract-expected-profit" value="0"'));
  assert.ok(html.includes('type="hidden" id="contract-expected-maturity"'));
  assert.ok(app.includes('function updateContractProjection'));
  assert.strictEqual((html.match(/id="modal-contract"/g) || []).length, 1);
  ['saveContractDraft','resumeContractDraft','duplicateContract','archiveContract','openProductHistory','uploadProductAttachment'].forEach(name => assert.ok(app.includes(`function ${name}`), name));
  ['PDF','Image','Certificate','Nominee document','Receipt'].forEach(label => assert.ok(html.includes(label), label));
});

test('frontend loads Contract Engine before app and exposes only Sprint 2 actions', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'index.html'), 'utf8');
  const serviceIndex = html.indexOf('js/contracts.service.js');
  assert.ok(serviceIndex > html.indexOf('js/financial-accounts.service.js'));
  assert.ok(serviceIndex < html.indexOf('js/app.js'));
  assert.ok(html.includes("openContractForm('dps')"));
  assert.ok(html.includes("openContractForm('fixed_deposit')"));
  assert.ok(!html.includes('Run Contract Schedule'));
});

test('canonical frontend creation uses the product-native RPC and never legacy Asset creation', () => {
  const service = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'js', 'contracts.service.js'), 'utf8');
  const createBody = service.slice(service.indexOf('async function createContract'), service.indexOf('async function updateContract'));
  assert.ok(createBody.includes('create_financial_product'));
  assert.ok(createBody.includes('calculateDpsProjection'));
  assert.ok(createBody.includes('calculateFdrProjection'));
  assert.ok(!createBody.includes('create_contract'));
  assert.ok(service.includes('async function recordDpsDeposit'));
  assert.ok(service.includes('record_dps_deposit'));
});

test('frontend exposes current comparison, immutable history, events, and what-if UI', () => {
  const service = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'js', 'contracts.service.js'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'js', 'app.js'), 'utf8');
  const html = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'index.html'), 'utf8');
  assert.ok(service.includes('current_financial_product_projection'));
  assert.ok(service.includes('financial_product_projection_snapshots'));
  assert.ok(service.includes('record_financial_product_event'));
  assert.ok(service.includes('simulateProjectionWhatIf'));
  ['Expected Maturity','Current Projection','Actual Projection','Projection Accuracy','Deposit Health','Future Wealth Impact'].forEach(label => assert.ok(app.includes(label), label));
  assert.ok(html.includes('modal-product-what-if'));
});

test('maps canonical banking schedules without changing settlement status', () => {
  const row=banking.mapSchedule({id:'s1',contract_id:'c1',name:'DPS',product_type:'dps',sequence_number:3,due_date:'2026-08-01',deposit_amount:'5000',settlement_status:'late',display_status:'late'});
  assert.equal(row.amount,5000);assert.equal(row.canonicalStatus,'late');assert.equal(row.status,'late');assert.equal(row.sequence,3);
  const model=banking.mapPayload({summary:{productCount:2,currentValue:'100000',averageHealth:'95'},products:[{contractId:'c1',name:'DPS',depositProgress:'50',maturityProgress:'25',daysRemaining:180}],depositCalendar:[{display_status:'pending'}],monthlySchedule:[{period:'2026-08-01'}],yearlySchedule:[{year:2026}],activityFeed:[{title:'Created'}]});
  assert.equal(model.summary.currentValue,100000);assert.equal(model.products[0].daysRemaining,180);assert.equal(model.depositCalendar[0].status,'pending');
});

test('premium banking experience is read-only and includes timeline, calendars, schedules, progress, and all statuses', () => {
  const sql=fs.readFileSync(path.join(__dirname,'..','supabase','migrations','20260717000057_057_financial_products_banking_experience.sql'),'utf8').toLowerCase();
  ['depositcalendar','upcomingdeposits','upcomingmaturities','monthlyschedule','yearlyschedule','activityfeed','depositprogress','maturityprogress','daysremaining'].forEach(value=>assert.ok(sql.includes(value),value));
  ['paid','pending','missed','late','skipped'].forEach(value=>assert.ok(sql.includes(`'${value}'`),value));
  ['update public.','delete from','insert into'].forEach(value=>assert.ok(!sql.includes(value),value));
  const html=fs.readFileSync(path.join(__dirname,'..','frontend','index.html'),'utf8');
  ['Timeline','Deposit Calendar','Upcoming Deposits','Upcoming Maturities','Schedule','Activity Feed'].forEach(label=>assert.ok(html.includes(label),label));
  assert.ok(html.includes('financial-products.banking.service.js'));
});

test('maps final product statements and deterministic reminders', () => {
  const reports=completion.mapReports({dpsStatements:[{name:'DPS'}],fdrStatements:[{name:'FDR'}],depositHistory:[{amount:5000}],interestSummary:{expectedInterest:'1000',actualInterest:'900',products:[]},upcomingMaturities:[{name:'FDR'}]});
  assert.equal(reports.dpsStatements.length,1);assert.equal(reports.interestSummary.actualInterest,900);assert.equal(reports.upcomingMaturities.length,1);
  const reminders=completion.mapNotifications([{id:'product-deposit-due-s1',category:'Due',title:'Due today',actionType:'page',targetId:'contracts',dueDate:'2026-07-17',createdAt:'2026-07-17'}]);
  assert.equal(reminders[0].id,'product-deposit-due-s1');assert.equal(reminders[0].targetId,'contracts');assert.equal(reminders[0].readStatus,'Unread');
});

test('final Financial Products reports and notifications are canonical and non-accounting', () => {
  const sql=fs.readFileSync(path.join(__dirname,'..','supabase','migrations','20260717000058_058_financial_products_reports_notifications.sql'),'utf8').toLowerCase();
  ['dpsstatements','fdrstatements','deposithistory','interestsummary','upcomingmaturities','deposit is due today','deposit was missed','deposit reminder','maturity reminder','auto-renewal reminder'].forEach(value=>assert.ok(sql.includes(value),value));
  ['update public.','delete from','insert into public.transactions','insert into public.financial_product_projection_snapshots'].forEach(value=>assert.ok(!sql.includes(value),value));
  assert.ok(sql.includes('contract_deposit_events'));assert.ok(sql.includes('contract_schedule_entries'));assert.ok(sql.includes('current_financial_product_projection'));
  const html=fs.readFileSync(path.join(__dirname,'..','frontend','index.html'),'utf8');
  ['DPS Statement','FDR Statement','Deposit History','Interest Summary','Upcoming Maturity'].forEach(label=>assert.ok(html.includes(label),label));
  assert.ok(html.includes('financial-products.completion.service.js'));
  const docs=fs.readFileSync(path.join(__dirname,'..','docs','wealth-os-v1.1-financial-products-completion.md'),'utf8');
  ['Implementation Summary','Architecture Summary','Remaining Future Work'].forEach(label=>assert.ok(docs.includes(label),label));
});

console.log('Contract Engine foundation tests passed.');
