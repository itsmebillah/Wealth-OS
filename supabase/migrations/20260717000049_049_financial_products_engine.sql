begin;

-- Wealth OS v1.1: product-native DPS and Fixed Deposit records.
-- Historical Sprint 2 contracts may retain legacy_asset_id. New products do not
-- create or reference an Asset; confirmed cash movements use Transactions.

alter table public.contracts
  add column if not exists institution_name text,
  add column if not exists account_number text,
  add column if not exists branch_name text,
  add column if not exists auto_renewal boolean not null default false,
  add column if not exists native_current_value numeric(18,2) not null default 0,
  add column if not exists expected_profit_amount numeric(18,2) not null default 0,
  add column if not exists expected_maturity_amount numeric(18,2) not null default 0;

alter table public.dps_contract_terms
  add column if not exists deposit_day integer,
  add column if not exists tenure_unit text not null default 'months',
  add column if not exists interest_type text not null default 'compound',
  add column if not exists compounding_frequency text not null default 'monthly',
  add column if not exists tax_rate numeric(9,4) not null default 0,
  add column if not exists excise_duty numeric(18,2) not null default 0,
  add column if not exists processing_fee numeric(18,2) not null default 0,
  add column if not exists deposit_mode text not null default 'manual',
  add column if not exists grace_period_days integer not null default 0,
  add column if not exists penalty_rules text;

alter table public.fixed_deposit_contract_terms
  add column if not exists interest_type text not null default 'compound',
  add column if not exists compounding_frequency text not null default 'monthly',
  add column if not exists interest_frequency text not null default 'at_maturity',
  add column if not exists tax_rate numeric(9,4) not null default 0,
  add column if not exists excise_duty numeric(18,2) not null default 0,
  add column if not exists processing_fee numeric(18,2) not null default 0,
  add column if not exists certificate_number text;

alter table public.transactions
  add column if not exists contract_id uuid references public.contracts(id) on delete restrict;

create index if not exists idx_transactions_contract
  on public.transactions(contract_id, transaction_date desc)
  where contract_id is not null;

alter table public.contract_schedule_entries
  add column if not exists deposit_amount numeric(18,2) not null default 0,
  add column if not exists interest_amount numeric(18,2) not null default 0,
  add column if not exists running_balance numeric(18,2) not null default 0,
  add column if not exists grace_due_date date,
  add column if not exists settlement_status text not null default 'pending';

alter table public.contract_schedule_entries
  drop constraint if exists contract_schedule_settlement_status_valid;
alter table public.contract_schedule_entries
  add constraint contract_schedule_settlement_status_valid
  check (settlement_status in ('paid', 'pending', 'missed', 'late', 'assumed_paid', 'waived', 'cancelled'));

create table if not exists public.contract_documents (
  contract_id uuid not null references public.contracts(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (contract_id, document_id)
);

create table if not exists public.contract_deposit_events (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.contracts(id) on delete restrict,
  schedule_entry_id uuid not null references public.contract_schedule_entries(id) on delete restrict,
  user_id uuid not null references public.users(id) on delete restrict,
  transaction_id uuid references public.transactions(id) on delete restrict,
  deposited_on date not null,
  amount numeric(18,2) not null check (amount > 0),
  status text not null check (status in ('paid', 'late', 'assumed_paid')),
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  unique(schedule_entry_id)
);

create index if not exists idx_contract_deposit_events_contract
  on public.contract_deposit_events(contract_id, deposited_on desc);

alter table public.contract_documents enable row level security;
alter table public.contract_deposit_events enable row level security;

drop policy if exists contract_documents_own on public.contract_documents;
create policy contract_documents_own on public.contract_documents
for all to authenticated
using (user_id = public.current_app_user_id())
with check (user_id = public.current_app_user_id());

drop policy if exists contract_deposit_events_own on public.contract_deposit_events;
create policy contract_deposit_events_own on public.contract_deposit_events
for select to authenticated
using (user_id = public.current_app_user_id());

create or replace function public.create_financial_product(p_product jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := public.current_app_user_id();
  v_type public.contract_types%rowtype;
  v_account_id uuid;
  v_contract_id uuid;
  v_start date;
  v_maturity date;
  v_schedule jsonb;
  v_entry jsonb;
  v_principal numeric(18,2);
  v_wallet_id uuid;
begin
  if v_user_id is null then raise exception 'Authenticated application user is required'; end if;
  if p_product is null or jsonb_typeof(p_product) <> 'object' then raise exception 'Product payload must be an object'; end if;

  select * into v_type from public.contract_types
  where code = lower(trim(coalesce(p_product ->> 'contractType', '')))
    and operational_status = 'active';
  if not found or v_type.code not in ('dps', 'fixed_deposit') then raise exception 'Unsupported financial product'; end if;

  begin
    v_account_id := (p_product ->> 'fundingAccountId')::uuid;
    v_start := (p_product ->> 'startDate')::date;
    v_maturity := (p_product ->> 'maturityDate')::date;
  exception when others then raise exception 'Product account or dates are invalid'; end;
  if v_start is null or v_maturity is null or v_maturity < v_start then raise exception 'Product dates are invalid'; end if;

  select fa.legacy_wallet_id into v_wallet_id
  from public.financial_accounts fa
  join public.financial_account_types fat on fat.id = fa.account_type_id
  where fa.id = v_account_id and fa.user_id = v_user_id and fa.status = 'active'
    and fat.code = 'savings_account';
  if not found or v_wallet_id is null then raise exception 'An active Savings Account is required'; end if;

  insert into public.contracts (
    user_id, contract_type_id, legacy_asset_id, servicing_financial_account_id,
    name, external_reference, institution_name, account_number, branch_name,
    start_date, maturity_date, status, data_quality_status, early_closure_allowed,
    auto_renewal, native_current_value, expected_profit_amount,
    expected_maturity_amount, notes
  ) values (
    v_user_id, v_type.id, null, v_account_id,
    trim(p_product ->> 'name'), nullif(trim(p_product ->> 'externalReference'), ''),
    trim(p_product ->> 'institutionName'), nullif(trim(p_product ->> 'accountNumber'), ''),
    nullif(trim(p_product ->> 'branchName'), ''), v_start, v_maturity, 'active', 'complete',
    v_type.supports_early_closure, coalesce((p_product ->> 'autoRenewal')::boolean, false),
    coalesce((p_product ->> 'currentValue')::numeric, 0),
    coalesce((p_product ->> 'expectedProfitAmount')::numeric, 0),
    coalesce((p_product ->> 'expectedMaturityAmount')::numeric, 0),
    nullif(trim(p_product ->> 'notes'), '')
  ) returning id into v_contract_id;

  if v_type.code = 'dps' then
    insert into public.dps_contract_terms (
      contract_id, monthly_installment, tenure_months, expected_profit_rate,
      expected_maturity_amount, deposit_day, tenure_unit, interest_type,
      compounding_frequency, tax_rate, excise_duty, processing_fee,
      deposit_mode, grace_period_days, penalty_rules
    ) values (
      v_contract_id, (p_product ->> 'monthlyDepositAmount')::numeric,
      (p_product ->> 'tenureMonths')::integer, (p_product ->> 'expectedInterestRate')::numeric,
      (p_product ->> 'expectedMaturityAmount')::numeric, (p_product ->> 'depositDay')::integer,
      lower(p_product ->> 'tenureUnit'), lower(p_product ->> 'interestType'),
      lower(p_product ->> 'compoundingFrequency'), coalesce((p_product ->> 'taxRate')::numeric, 0),
      coalesce((p_product ->> 'exciseDuty')::numeric, 0), coalesce((p_product ->> 'processingFee')::numeric, 0),
      lower(p_product ->> 'depositMode'), coalesce((p_product ->> 'gracePeriodDays')::integer, 0),
      nullif(trim(p_product ->> 'penaltyRules'), '')
    );
  else
    v_principal := (p_product ->> 'principal')::numeric;
    insert into public.fixed_deposit_contract_terms (
      contract_id, principal, tenure_months, expected_profit_rate, expected_profit_amount,
      expected_maturity_amount, interest_type, compounding_frequency, interest_frequency,
      tax_rate, excise_duty, processing_fee, certificate_number
    ) values (
      v_contract_id, v_principal, (p_product ->> 'tenureMonths')::integer,
      (p_product ->> 'expectedInterestRate')::numeric, (p_product ->> 'expectedProfitAmount')::numeric,
      (p_product ->> 'expectedMaturityAmount')::numeric, lower(p_product ->> 'interestType'),
      lower(p_product ->> 'compoundingFrequency'), lower(p_product ->> 'interestFrequency'),
      coalesce((p_product ->> 'taxRate')::numeric, 0), coalesce((p_product ->> 'exciseDuty')::numeric, 0),
      coalesce((p_product ->> 'processingFee')::numeric, 0), nullif(trim(p_product ->> 'certificateNumber'), '')
    );
    insert into public.transactions (
      user_id, wallet_id, contract_id, transaction_date, transaction_type, amount, fee, tax, description
    ) values (
      v_user_id, v_wallet_id, v_contract_id, v_start, 'withdrawal', v_principal,
      coalesce((p_product ->> 'processingFee')::numeric, 0), 0, 'Fixed Deposit opening: ' || trim(p_product ->> 'name')
    );
  end if;

  v_schedule := coalesce(p_product -> 'schedule', '[]'::jsonb);
  if jsonb_typeof(v_schedule) <> 'array' then raise exception 'Product schedule must be an array'; end if;
  for v_entry in select value from jsonb_array_elements(v_schedule) loop
    insert into public.contract_schedule_entries (
      contract_id, sequence_number, due_date, cash_flow_type, direction, planned_amount,
      status, deposit_amount, interest_amount, running_balance, grace_due_date, settlement_status
    ) values (
      v_contract_id, (v_entry ->> 'sequence')::integer, (v_entry ->> 'dueDate')::date,
      case when v_type.code = 'dps' then 'installment' else 'maturity' end,
      case when v_type.code = 'dps' then 'outflow' else 'inflow' end,
      coalesce((v_entry ->> 'deposit')::numeric, (p_product ->> 'expectedMaturityAmount')::numeric),
      'planned', coalesce((v_entry ->> 'deposit')::numeric, 0),
      coalesce((v_entry ->> 'interest')::numeric, 0), coalesce((v_entry ->> 'runningBalance')::numeric, 0),
      ((v_entry ->> 'dueDate')::date + coalesce((p_product ->> 'gracePeriodDays')::integer, 0)),
      case when v_entry ->> 'status' = 'paid' then 'assumed_paid' else coalesce(v_entry ->> 'status', 'pending') end
    );
  end loop;

  insert into public.contract_state_history(contract_id, user_id, from_status, to_status, effective_date, reason)
  values (v_contract_id, v_user_id, null, 'active', v_start, 'Financial Product created');
  return v_contract_id;
end;
$$;

create or replace function public.record_dps_deposit(
  p_contract_id uuid, p_schedule_entry_id uuid, p_deposited_on date, p_amount numeric, p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := public.current_app_user_id();
  v_wallet_id uuid;
  v_due_date date;
  v_grace_date date;
  v_transaction_id uuid;
  v_status text;
begin
  select fa.legacy_wallet_id, s.due_date, s.grace_due_date
  into v_wallet_id, v_due_date, v_grace_date
  from public.contracts c
  join public.contract_types ct on ct.id = c.contract_type_id and ct.code = 'dps'
  join public.financial_accounts fa on fa.id = c.servicing_financial_account_id
  join public.contract_schedule_entries s on s.contract_id = c.id and s.id = p_schedule_entry_id
  where c.id = p_contract_id and c.user_id = v_user_id and c.status = 'active'
    and s.settlement_status in ('pending', 'missed');
  if not found then raise exception 'Pending DPS deposit was not found'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Deposit amount must be positive'; end if;
  v_status := case when p_deposited_on > coalesce(v_grace_date, v_due_date) then 'late' else 'paid' end;

  insert into public.transactions(user_id, wallet_id, contract_id, transaction_date, transaction_type, amount, fee, tax, description)
  values (v_user_id, v_wallet_id, p_contract_id, p_deposited_on, 'withdrawal', p_amount, 0, 0, 'DPS deposit')
  returning id into v_transaction_id;

  update public.contract_schedule_entries
  set settlement_status = v_status, status = 'settled', settlement_transaction_id = v_transaction_id,
      settled_amount = p_amount, settled_on = p_deposited_on
  where id = p_schedule_entry_id;
  insert into public.contract_deposit_events(
    contract_id, schedule_entry_id, user_id, transaction_id, deposited_on, amount, status, notes
  ) values (p_contract_id, p_schedule_entry_id, v_user_id, v_transaction_id, p_deposited_on, p_amount, v_status, nullif(trim(p_notes), ''));
  update public.contracts set native_current_value = native_current_value + p_amount where id = p_contract_id;
  return v_transaction_id;
end;
$$;

create or replace view public.financial_product_snapshot
with (security_invoker = true)
as
select
  c.id contract_id, c.user_id, ct.code product_type, ct.name product_type_name,
  c.name, c.institution_name, c.account_number, c.branch_name, c.start_date,
  c.maturity_date, c.status, c.servicing_financial_account_id, c.auto_renewal,
  c.native_current_value current_value, c.expected_profit_amount,
  c.expected_maturity_amount, c.notes, c.created_at, c.updated_at,
  d.monthly_installment, d.deposit_day, d.tenure_months dps_tenure_months,
  d.deposit_mode, d.grace_period_days, d.interest_type dps_interest_type,
  d.compounding_frequency dps_compounding_frequency, d.tax_rate dps_tax_rate,
  f.principal, f.tenure_months fdr_tenure_months, f.interest_type fdr_interest_type,
  f.compounding_frequency fdr_compounding_frequency, f.interest_frequency,
  f.certificate_number,
  (select count(*)::integer from public.contract_schedule_entries s where s.contract_id = c.id and s.settlement_status in ('paid','late','assumed_paid')) completed_deposits,
  (select min(s.due_date) from public.contract_schedule_entries s where s.contract_id = c.id and s.settlement_status = 'pending') next_deposit_date
from public.contracts c
join public.contract_types ct on ct.id = c.contract_type_id
left join public.dps_contract_terms d on d.contract_id = c.id
left join public.fixed_deposit_contract_terms f on f.contract_id = c.id
where ct.code in ('dps', 'fixed_deposit');

revoke all on function public.create_financial_product(jsonb) from public;
revoke all on function public.record_dps_deposit(uuid, uuid, date, numeric, text) from public;
grant execute on function public.create_financial_product(jsonb) to authenticated;
grant execute on function public.record_dps_deposit(uuid, uuid, date, numeric, text) to authenticated;
grant select on public.financial_product_snapshot, public.contract_documents, public.contract_deposit_events to authenticated;

commit;
