begin;

-- ============================================================================
-- Sprint 2: Contract Engine Foundation
--
-- Canonical contract lifecycle + subtype terms + planned cash-flow schedules.
-- Existing assets remain the only portfolio/net-worth value projection.
-- No reminders, notifications, automation, forecasting, or settlement posting.
-- ============================================================================

do $$
begin
  if to_regclass('public.financial_accounts') is null then
    raise exception 'Sprint 2 requires migration 041 financial_accounts';
  end if;
  if to_regclass('public.assets') is null or to_regclass('public.asset_types') is null then
    raise exception 'Sprint 2 requires assets and asset_types';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'asset_types' and column_name = 'requires_custody_wallet'
  ) then
    raise exception 'Sprint 2 requires the custody foundation on asset_types';
  end if;
  if to_regprocedure('public.create_asset_with_funding(uuid,text,date,numeric,numeric,numeric,numeric,numeric,numeric,text,text,text,text[],uuid,uuid)') is null then
    raise exception 'Sprint 2 requires the canonical create_asset_with_funding RPC';
  end if;
end;
$$;

-- Production assets has no updated_at column, but an invalid legacy trigger
-- still attempts to assign it. Contract lifecycle RPCs project carrying values
-- into assets, so remove that trigger only on the verified legacy schema shape.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'assets'
      and column_name = 'updated_at'
  ) then
    drop trigger if exists trg_assets_updated_at on public.assets;
  end if;
end;
$$;

create temporary table sprint_2_financial_baseline on commit drop as
select
  (select count(*) from public.wallets) as wallet_count,
  (select coalesce(sum(opening_balance), 0) from public.wallets) as wallet_opening_balance,
  (select count(*) from public.assets) as asset_count,
  (select coalesce(sum(purchase_value), 0) from public.assets) as asset_purchase_value,
  (select coalesce(sum(current_value), 0) from public.assets) as asset_current_value,
  (select count(*) from public.transactions) as transaction_count,
  (select coalesce(sum(amount), 0) from public.transactions) as transaction_amount;

create table if not exists public.contract_types (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  operational_status text not null default 'foundation',
  supports_recurring_schedule boolean not null default false,
  supports_maturity boolean not null default true,
  supports_early_closure boolean not null default false,
  asset_type_code text,
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint contract_types_code_format check (code ~ '^[a-z][a-z0-9_]*$'),
  constraint contract_types_name_not_blank check (length(trim(name)) > 0),
  constraint contract_types_operational_status_valid
    check (operational_status in ('active', 'foundation', 'retired'))
);

insert into public.contract_types (
  code, name, operational_status, supports_recurring_schedule,
  supports_maturity, supports_early_closure, asset_type_code, sort_order
)
values
  ('dps', 'DPS', 'active', true, true, true, 'dps', 10),
  ('fixed_deposit', 'Fixed Deposit', 'active', false, true, true, 'fixed_deposit', 20),
  ('savings_certificate', 'Savings Certificate', 'foundation', false, true, true, null, 30),
  ('loan', 'Loan', 'foundation', true, true, true, null, 40),
  ('pension', 'Pension', 'foundation', true, true, true, null, 50),
  ('insurance', 'Insurance', 'foundation', true, true, true, null, 60),
  ('recurring_investment_plan', 'Recurring Investment Plan', 'foundation', true, true, true, null, 70)
on conflict (code) do update
set
  name = excluded.name,
  operational_status = excluded.operational_status,
  supports_recurring_schedule = excluded.supports_recurring_schedule,
  supports_maturity = excluded.supports_maturity,
  supports_early_closure = excluded.supports_early_closure,
  asset_type_code = excluded.asset_type_code,
  sort_order = excluded.sort_order,
  updated_at = timezone('utc', now());

drop trigger if exists trg_contract_types_updated_at on public.contract_types;
create trigger trg_contract_types_updated_at
before update on public.contract_types
for each row execute function public.set_updated_at();

-- DPS becomes a first-class asset projection type. Fixed Deposit already exists.
insert into public.asset_types (
  code, name, classification_category, income_profile,
  default_income_frequency, description, sort_order, status
)
values (
  'dps',
  'DPS',
  'fixed_income',
  'hybrid',
  'monthly',
  'Deposit pension scheme represented by the Contract Engine and projected through an asset.',
  115,
  'active'
)
on conflict (code) do update
set
  name = excluded.name,
  classification_category = excluded.classification_category,
  income_profile = excluded.income_profile,
  default_income_frequency = excluded.default_income_frequency,
  description = excluded.description,
  sort_order = excluded.sort_order,
  status = excluded.status,
  updated_at = timezone('utc', now());

update public.asset_types
set requires_custody_wallet = true
where code in ('dps', 'fixed_deposit');

create table if not exists public.contracts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  contract_type_id uuid not null references public.contract_types(id) on delete restrict,
  legacy_asset_id uuid unique references public.assets(id) on delete restrict,
  servicing_financial_account_id uuid references public.financial_accounts(id) on delete restrict,
  name text not null,
  external_reference text,
  currency_code text not null default 'BDT',
  start_date date,
  maturity_date date,
  status text not null default 'draft',
  data_quality_status text not null default 'complete',
  early_closure_allowed boolean not null default false,
  closed_on date,
  closure_reason text,
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  archived_at timestamptz,
  constraint contracts_name_not_blank check (length(trim(name)) > 0),
  constraint contracts_currency_code_format check (currency_code ~ '^[A-Z]{3}$'),
  constraint contracts_status_valid check (
    status in ('draft', 'active', 'matured', 'closed', 'closed_early', 'cancelled', 'archived')
  ),
  constraint contracts_data_quality_valid check (
    data_quality_status in ('complete', 'needs_review', 'invalid')
  ),
  constraint contracts_dates_valid check (
    maturity_date is null or start_date is null or maturity_date >= start_date
  ),
  constraint contracts_closure_fields_valid check (
    (status in ('closed', 'closed_early') and closed_on is not null)
    or (status not in ('closed', 'closed_early'))
  )
);

create index if not exists idx_contracts_user_status on public.contracts(user_id, status);
create index if not exists idx_contracts_type on public.contracts(contract_type_id);
create index if not exists idx_contracts_maturity on public.contracts(user_id, maturity_date)
  where status = 'active';
create index if not exists idx_contracts_servicing_account on public.contracts(servicing_financial_account_id);
create unique index if not exists uq_contracts_active_name
  on public.contracts(user_id, lower(name))
  where status in ('draft', 'active', 'matured');

drop trigger if exists trg_contracts_updated_at on public.contracts;
create trigger trg_contracts_updated_at
before update on public.contracts
for each row execute function public.set_updated_at();

create table if not exists public.dps_contract_terms (
  contract_id uuid primary key references public.contracts(id) on delete cascade,
  monthly_installment numeric(18,2),
  tenure_months integer,
  expected_profit_rate numeric(9,4),
  expected_maturity_amount numeric(18,2),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint dps_monthly_installment_positive check (monthly_installment is null or monthly_installment > 0),
  constraint dps_tenure_positive check (tenure_months is null or tenure_months between 1 and 1200),
  constraint dps_expected_rate_non_negative check (expected_profit_rate is null or expected_profit_rate >= 0),
  constraint dps_expected_maturity_non_negative check (expected_maturity_amount is null or expected_maturity_amount >= 0)
);

drop trigger if exists trg_dps_contract_terms_updated_at on public.dps_contract_terms;
create trigger trg_dps_contract_terms_updated_at
before update on public.dps_contract_terms
for each row execute function public.set_updated_at();

create table if not exists public.fixed_deposit_contract_terms (
  contract_id uuid primary key references public.contracts(id) on delete cascade,
  principal numeric(18,2),
  tenure_months integer,
  expected_profit_rate numeric(9,4),
  expected_profit_amount numeric(18,2),
  expected_maturity_amount numeric(18,2),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint fdr_principal_positive check (principal is null or principal > 0),
  constraint fdr_tenure_positive check (tenure_months is null or tenure_months between 1 and 1200),
  constraint fdr_expected_rate_non_negative check (expected_profit_rate is null or expected_profit_rate >= 0),
  constraint fdr_expected_profit_non_negative check (expected_profit_amount is null or expected_profit_amount >= 0),
  constraint fdr_expected_maturity_non_negative check (expected_maturity_amount is null or expected_maturity_amount >= 0)
);

drop trigger if exists trg_fixed_deposit_terms_updated_at on public.fixed_deposit_contract_terms;
create trigger trg_fixed_deposit_terms_updated_at
before update on public.fixed_deposit_contract_terms
for each row execute function public.set_updated_at();

create table if not exists public.contract_schedule_entries (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.contracts(id) on delete cascade,
  sequence_number integer not null,
  due_date date not null,
  cash_flow_type text not null,
  direction text not null,
  planned_amount numeric(18,2) not null,
  status text not null default 'planned',
  settlement_transaction_id uuid references public.transactions(id) on delete restrict,
  settled_amount numeric(18,2),
  settled_on date,
  created_at timestamptz not null default timezone('utc', now()),
  constraint contract_schedule_sequence_positive check (sequence_number > 0),
  constraint contract_schedule_type_valid check (
    cash_flow_type in ('installment', 'principal', 'profit', 'maturity', 'closure')
  ),
  constraint contract_schedule_direction_valid check (direction in ('outflow', 'inflow')),
  constraint contract_schedule_amount_non_negative check (planned_amount >= 0),
  constraint contract_schedule_status_valid check (
    status in ('planned', 'fulfilled_before_tracking', 'settled', 'waived', 'cancelled')
  ),
  constraint contract_schedule_settlement_valid check (
    (status = 'settled' and settlement_transaction_id is not null and settled_amount is not null and settled_on is not null)
    or status <> 'settled'
  ),
  unique(contract_id, sequence_number)
);

create index if not exists idx_contract_schedule_due
  on public.contract_schedule_entries(contract_id, due_date);
create index if not exists idx_contract_schedule_planned_due
  on public.contract_schedule_entries(due_date)
  where status = 'planned';

create table if not exists public.contract_state_history (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.contracts(id) on delete restrict,
  user_id uuid not null references public.users(id) on delete restrict,
  from_status text,
  to_status text not null,
  effective_date date not null,
  reason text,
  created_at timestamptz not null default timezone('utc', now()),
  constraint contract_state_history_to_status_valid check (
    to_status in ('draft', 'active', 'matured', 'closed', 'closed_early', 'cancelled', 'archived')
  )
);

create index if not exists idx_contract_state_history_contract
  on public.contract_state_history(contract_id, effective_date desc, created_at desc);

create table if not exists public.contract_valuations (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.contracts(id) on delete restrict,
  user_id uuid not null references public.users(id) on delete restrict,
  valuation_date date not null,
  carrying_value numeric(18,2) not null,
  valuation_type text not null default 'carrying_value',
  source text not null default 'manual',
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  constraint contract_valuation_non_negative check (carrying_value >= 0),
  constraint contract_valuation_type_valid check (valuation_type in ('carrying_value', 'closure_value')),
  constraint contract_valuation_source_valid check (source in ('manual', 'migration', 'contract_creation', 'early_closure')),
  constraint contract_valuation_notes_length check (notes is null or length(notes) <= 2000)
);

create index if not exists idx_contract_valuations_contract_date
  on public.contract_valuations(contract_id, valuation_date desc, created_at desc);

create or replace function public.validate_contract_ownership()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_asset_owner uuid;
  v_account_owner uuid;
begin
  if new.legacy_asset_id is not null then
    select a.user_id into v_asset_owner from public.assets a where a.id = new.legacy_asset_id;
    if not found or v_asset_owner <> new.user_id then
      raise exception 'legacy_asset_id does not belong to the contract owner';
    end if;
  end if;
  if new.servicing_financial_account_id is not null then
    select fa.user_id into v_account_owner from public.financial_accounts fa where fa.id = new.servicing_financial_account_id;
    if not found or v_account_owner <> new.user_id then
      raise exception 'servicing_financial_account_id does not belong to the contract owner';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_contracts_validate_ownership on public.contracts;
create trigger trg_contracts_validate_ownership
before insert or update of user_id, legacy_asset_id, servicing_financial_account_id
on public.contracts
for each row execute function public.validate_contract_ownership();

create or replace function public.validate_contract_subtype()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_actual_type text;
  v_expected_type text;
begin
  v_expected_type := case TG_TABLE_NAME
    when 'dps_contract_terms' then 'dps'
    when 'fixed_deposit_contract_terms' then 'fixed_deposit'
    else null
  end;
  select ct.code into v_actual_type
  from public.contracts c
  join public.contract_types ct on ct.id = c.contract_type_id
  where c.id = new.contract_id;
  if not found or v_expected_type is null or v_actual_type <> v_expected_type then
    raise exception 'Contract subtype does not match contract type';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_dps_terms_validate_subtype on public.dps_contract_terms;
create trigger trg_dps_terms_validate_subtype
before insert or update of contract_id on public.dps_contract_terms
for each row execute function public.validate_contract_subtype();

drop trigger if exists trg_fdr_terms_validate_subtype on public.fixed_deposit_contract_terms;
create trigger trg_fdr_terms_validate_subtype
before insert or update of contract_id on public.fixed_deposit_contract_terms
for each row execute function public.validate_contract_subtype();

create or replace function public.validate_contract_child_owner()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_contract_owner uuid;
begin
  select c.user_id into v_contract_owner from public.contracts c where c.id = new.contract_id;
  if not found or v_contract_owner <> new.user_id then
    raise exception 'Contract child record owner does not match contract owner';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_contract_state_history_validate_owner on public.contract_state_history;
create trigger trg_contract_state_history_validate_owner
before insert or update of contract_id, user_id on public.contract_state_history
for each row execute function public.validate_contract_child_owner();

drop trigger if exists trg_contract_valuations_validate_owner on public.contract_valuations;
create trigger trg_contract_valuations_validate_owner
before insert or update of contract_id, user_id on public.contract_valuations
for each row execute function public.validate_contract_child_owner();

revoke all on function public.validate_contract_ownership() from public;
revoke all on function public.validate_contract_subtype() from public;
revoke all on function public.validate_contract_child_owner() from public;

-- Existing DPS/FDR assets receive identity only. Missing contractual terms are
-- deliberately left null and flagged needs_review.
with candidates as (
  select
    a.id as asset_id,
    a.user_id,
    a.name,
    a.purchase_date,
    a.status::text as asset_status,
    a.notes,
    coalesce(at.code,
      case
        when lower(coalesce(ac.name, '')) = 'dps' then 'dps'
        when lower(coalesce(ac.name, '')) in ('fdr', 'fixed deposit', 'fixed deposit receipt') then 'fixed_deposit'
        else null
      end
    ) as contract_type_code
  from public.assets a
  join public.users u on u.id = a.user_id
  left join public.asset_types at on at.id = a.asset_type_id
  left join public.asset_categories ac on ac.id = a.category_id
), inserted as (
  insert into public.contracts (
    user_id, contract_type_id, legacy_asset_id, name, currency_code,
    start_date, maturity_date, status, data_quality_status,
    early_closure_allowed, notes, created_at, updated_at
  )
  select
    c.user_id,
    ct.id,
    c.asset_id,
    c.name,
    'BDT',
    c.purchase_date,
    null,
    case c.asset_status
      when 'active' then 'active'
      when 'matured' then 'matured'
      when 'closed' then 'archived'
      when 'archived' then 'archived'
      else 'archived'
    end,
    'needs_review',
    true,
    c.notes,
    timezone('utc', now()),
    timezone('utc', now())
  from candidates c
  join public.contract_types ct on ct.code = c.contract_type_code
  where c.contract_type_code in ('dps', 'fixed_deposit')
  on conflict (legacy_asset_id) do nothing
  returning id, legacy_asset_id, contract_type_id
)
select count(*) from inserted;

insert into public.dps_contract_terms (contract_id)
select c.id
from public.contracts c
join public.contract_types ct on ct.id = c.contract_type_id and ct.code = 'dps'
left join public.dps_contract_terms d on d.contract_id = c.id
where d.contract_id is null;

insert into public.fixed_deposit_contract_terms (contract_id, principal)
select c.id, a.purchase_value
from public.contracts c
join public.contract_types ct on ct.id = c.contract_type_id and ct.code = 'fixed_deposit'
join public.assets a on a.id = c.legacy_asset_id
left join public.fixed_deposit_contract_terms f on f.contract_id = c.id
where f.contract_id is null;

insert into public.contract_state_history (
  contract_id, user_id, from_status, to_status, effective_date, reason
)
select c.id, c.user_id, null, c.status, coalesce(c.start_date, current_date), 'Legacy asset linked during Sprint 2 migration'
from public.contracts c
where c.data_quality_status = 'needs_review'
  and not exists (
    select 1 from public.contract_state_history h where h.contract_id = c.id
  );

insert into public.contract_valuations (
  contract_id, user_id, valuation_date, carrying_value, valuation_type, source, notes
)
select c.id, c.user_id, coalesce(c.start_date, current_date), a.current_value, 'carrying_value', 'migration', 'Initial value linked from legacy asset'
from public.contracts c
join public.assets a on a.id = c.legacy_asset_id
where c.data_quality_status = 'needs_review'
  and not exists (
    select 1 from public.contract_valuations cv
    where cv.contract_id = c.id and cv.source = 'migration'
  );

create or replace function public.contract_amount(p_value text, p_field text, p_allow_zero boolean default false)
returns numeric
language plpgsql
immutable
set search_path = public
as $$
declare
  v_amount numeric(18,2);
begin
  if coalesce(p_value, '') !~ '^[0-9]+([.][0-9]{1,2})?$' then
    raise exception '% must be a non-negative amount with at most two decimal places', p_field;
  end if;
  begin
    v_amount := p_value::numeric(18,2);
  exception when numeric_value_out_of_range then
    raise exception '% is outside the supported amount range', p_field;
  end;
  if (not p_allow_zero and v_amount <= 0) or (p_allow_zero and v_amount < 0) then
    raise exception '% must be % zero', p_field, case when p_allow_zero then 'greater than or equal to' else 'greater than' end;
  end if;
  return v_amount;
end;
$$;

create or replace function public.contract_rate(p_value text, p_field text)
returns numeric
language plpgsql
immutable
set search_path = public
as $$
declare
  v_rate numeric(9,4);
begin
  if coalesce(p_value, '') !~ '^[0-9]+([.][0-9]{1,4})?$' then
    raise exception '% must be a non-negative percentage with at most four decimal places', p_field;
  end if;
  begin
    v_rate := p_value::numeric(9,4);
  exception when numeric_value_out_of_range then
    raise exception '% is outside the supported rate range', p_field;
  end;
  return v_rate;
end;
$$;

revoke all on function public.contract_amount(text, text, boolean) from public;
revoke all on function public.contract_rate(text, text) from public;

create or replace function public.create_contract(p_contract jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_type public.contract_types%rowtype;
  v_name text;
  v_start_date date;
  v_tenure integer;
  v_maturity_date date;
  v_rate numeric(9,4);
  v_expected_maturity numeric(18,2);
  v_funding_account_id uuid;
  v_wallet_id uuid;
  v_account_type text;
  v_asset_type_id uuid;
  v_asset_id uuid;
  v_contract_id uuid;
  v_notes text;
  v_monthly numeric(18,2);
  v_current_deposited numeric(18,2);
  v_completed_installments integer;
  v_principal numeric(18,2);
  v_expected_profit numeric(18,2);
  v_current_carrying numeric(18,2);
  v_installment_index integer;
begin
  v_user_id := public.current_app_user_id();
  if v_user_id is null then raise exception 'Authenticated application user is required'; end if;
  if p_contract is null or jsonb_typeof(p_contract) <> 'object' then raise exception 'Contract payload must be a JSON object'; end if;

  select * into v_type
  from public.contract_types
  where code = lower(trim(coalesce(p_contract ->> 'contractType', '')));
  if not found or v_type.operational_status <> 'active' then raise exception 'Unsupported contract type'; end if;

  v_name := trim(coalesce(p_contract ->> 'name', ''));
  if length(v_name) < 1 or length(v_name) > 120 then raise exception 'Contract name must contain between 1 and 120 characters'; end if;

  begin
    v_start_date := (p_contract ->> 'startDate')::date;
  exception when invalid_datetime_format or datetime_field_overflow then
    raise exception 'Start date is invalid';
  end;
  if v_start_date is null then raise exception 'Start date is required'; end if;

  begin
    v_tenure := (p_contract ->> 'tenureMonths')::integer;
  exception when invalid_text_representation or numeric_value_out_of_range then
    raise exception 'Tenure must be a whole number of months';
  end;
  if v_tenure is null or v_tenure < 1 or v_tenure > 1200 then raise exception 'Tenure must be between 1 and 1200 months'; end if;

  v_maturity_date := (v_start_date + make_interval(months => v_tenure))::date;
  v_rate := public.contract_rate(p_contract ->> 'expectedProfitRate', 'Expected profit rate');
  v_expected_maturity := public.contract_amount(p_contract ->> 'expectedMaturityAmount', 'Expected maturity amount', false);
  v_notes := nullif(trim(coalesce(p_contract ->> 'notes', '')), '');
  if v_notes is not null and length(v_notes) > 2000 then raise exception 'Notes cannot exceed 2000 characters'; end if;

  begin
    v_funding_account_id := (p_contract ->> 'fundingAccountId')::uuid;
  exception when invalid_text_representation then
    raise exception 'Funding account is invalid';
  end;
  if v_funding_account_id is null then raise exception 'Funding account is required'; end if;

  select fa.legacy_wallet_id, fat.code
    into v_wallet_id, v_account_type
  from public.financial_accounts fa
  join public.financial_account_types fat on fat.id = fa.account_type_id
  where fa.id = v_funding_account_id
    and fa.user_id = v_user_id
    and fa.status = 'active';
  if not found then raise exception 'Funding account does not belong to the current user or is inactive'; end if;
  if v_wallet_id is null then raise exception 'Funding account has no Sprint 2 accounting projection'; end if;
  if v_account_type <> 'savings_account' then raise exception 'DPS and Fixed Deposit require an active Savings Account'; end if;

  select id into v_asset_type_id from public.asset_types where code = v_type.asset_type_code and status::text = 'active';
  if not found then raise exception 'Required asset projection type is unavailable'; end if;

  if v_type.code = 'dps' then
    v_monthly := public.contract_amount(p_contract ->> 'monthlyInstallment', 'Monthly installment', false);
    v_current_deposited := public.contract_amount(coalesce(p_contract ->> 'currentDepositedAmount', '0'), 'Current deposited amount', true);
    if mod(v_current_deposited, v_monthly) <> 0 then raise exception 'Current deposited amount must be an exact multiple of monthly installment'; end if;
    v_completed_installments := (v_current_deposited / v_monthly)::integer;
    if v_completed_installments > v_tenure then raise exception 'Current deposited amount exceeds the contract tenure'; end if;
    if v_expected_maturity < (v_monthly * v_tenure) then raise exception 'Expected maturity amount cannot be below total scheduled contributions'; end if;

    if v_current_deposited > 0 then
      v_asset_id := public.create_asset_with_funding(
        v_asset_type_id, v_name, v_start_date, v_current_deposited, 0, v_current_deposited,
        null, null, null, 'active', 'low', coalesce(v_notes, ''), array['contract','dps'], v_wallet_id, v_wallet_id
      );
    else
      insert into public.assets (
        user_id, asset_type_id, acquisition_mode, custody_wallet_id, name,
        purchase_date, purchase_price, acquisition_costs, purchase_value,
        current_value, status, risk_level, notes, tags
      ) values (
        v_user_id, v_asset_type_id, 'imported', v_wallet_id, v_name,
        v_start_date, 0, 0, 0, 0, 'active', 'low', coalesce(v_notes, ''), 'contract,dps'
      ) returning id into v_asset_id;
    end if;
  else
    v_principal := public.contract_amount(p_contract ->> 'principal', 'Principal', false);
    v_expected_profit := public.contract_amount(coalesce(p_contract ->> 'expectedProfitAmount', '0'), 'Expected profit', true);
    if v_expected_maturity <> v_principal + v_expected_profit then raise exception 'Expected maturity amount must equal principal plus expected profit'; end if;
    v_current_carrying := public.contract_amount(coalesce(p_contract ->> 'currentCarryingValue', v_principal::text), 'Current carrying value', true);
    if v_current_carrying < v_principal then raise exception 'Current carrying value cannot be below principal during active Sprint 2 tracking'; end if;
    v_asset_id := public.create_asset_with_funding(
      v_asset_type_id, v_name, v_start_date, v_principal, 0, v_current_carrying,
      null, null, null, 'active', 'low', coalesce(v_notes, ''), array['contract','fixed_deposit'], v_wallet_id, v_wallet_id
    );
  end if;

  insert into public.contracts (
    user_id, contract_type_id, legacy_asset_id, servicing_financial_account_id,
    name, currency_code, start_date, maturity_date, status,
    data_quality_status, early_closure_allowed, notes
  ) values (
    v_user_id, v_type.id, v_asset_id, v_funding_account_id,
    v_name, 'BDT', v_start_date, v_maturity_date, 'active',
    'complete', v_type.supports_early_closure, v_notes
  ) returning id into v_contract_id;

  if v_type.code = 'dps' then
    insert into public.dps_contract_terms (
      contract_id, monthly_installment, tenure_months, expected_profit_rate, expected_maturity_amount
    ) values (v_contract_id, v_monthly, v_tenure, v_rate, v_expected_maturity);

    for v_installment_index in 1..v_tenure loop
      insert into public.contract_schedule_entries (
        contract_id, sequence_number, due_date, cash_flow_type, direction, planned_amount, status
      ) values (
        v_contract_id, v_installment_index,
        (v_start_date + make_interval(months => v_installment_index - 1))::date,
        'installment', 'outflow', v_monthly,
        case when v_installment_index <= v_completed_installments then 'fulfilled_before_tracking' else 'planned' end
      );
    end loop;
    insert into public.contract_schedule_entries (
      contract_id, sequence_number, due_date, cash_flow_type, direction, planned_amount, status
    ) values (v_contract_id, v_tenure + 1, v_maturity_date, 'maturity', 'inflow', v_expected_maturity, 'planned');
    v_current_carrying := v_current_deposited;
  else
    insert into public.fixed_deposit_contract_terms (
      contract_id, principal, tenure_months, expected_profit_rate, expected_profit_amount, expected_maturity_amount
    ) values (v_contract_id, v_principal, v_tenure, v_rate, v_expected_profit, v_expected_maturity);
    insert into public.contract_schedule_entries (
      contract_id, sequence_number, due_date, cash_flow_type, direction, planned_amount, status
    ) values
      (v_contract_id, 1, v_start_date, 'principal', 'outflow', v_principal, 'fulfilled_before_tracking'),
      (v_contract_id, 2, v_maturity_date, 'maturity', 'inflow', v_expected_maturity, 'planned');
  end if;

  insert into public.contract_state_history (
    contract_id, user_id, from_status, to_status, effective_date, reason
  ) values (v_contract_id, v_user_id, null, 'active', v_start_date, 'Contract created');

  insert into public.contract_valuations (
    contract_id, user_id, valuation_date, carrying_value, valuation_type, source, notes
  ) values (v_contract_id, v_user_id, v_start_date, v_current_carrying, 'carrying_value', 'contract_creation', 'Initial Contract Engine carrying value');

  return v_contract_id;
end;
$$;

create or replace function public.update_contract(p_contract_id uuid, p_patch jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_contract public.contracts%rowtype;
  v_type_code text;
  v_rate numeric(9,4);
  v_expected_maturity numeric(18,2);
  v_expected_profit numeric(18,2);
  v_current_carrying numeric(18,2);
  v_principal numeric(18,2);
  v_total_contributions numeric(18,2);
  v_notes text;
  v_asset_current numeric(18,2);
begin
  v_user_id := public.current_app_user_id();
  select c.* into v_contract
  from public.contracts c
  where c.id = p_contract_id and c.user_id = v_user_id;
  if not found then raise exception 'Contract not found'; end if;
  select ct.code into v_type_code from public.contract_types ct where ct.id = v_contract.contract_type_id;
  if v_contract.status not in ('draft', 'active') then raise exception 'Only draft or active contracts can be edited'; end if;
  if v_contract.data_quality_status <> 'complete' then raise exception 'Legacy contracts with incomplete terms require a dedicated remediation workflow'; end if;

  v_rate := public.contract_rate(p_patch ->> 'expectedProfitRate', 'Expected profit rate');
  v_expected_maturity := public.contract_amount(p_patch ->> 'expectedMaturityAmount', 'Expected maturity amount', false);
  v_notes := nullif(trim(coalesce(p_patch ->> 'notes', '')), '');
  if v_notes is not null and length(v_notes) > 2000 then raise exception 'Notes cannot exceed 2000 characters'; end if;

  if v_type_code = 'dps' then
    select monthly_installment * tenure_months into v_total_contributions
    from public.dps_contract_terms where contract_id = p_contract_id;
    if v_expected_maturity < v_total_contributions then raise exception 'Expected maturity amount cannot be below total scheduled contributions'; end if;
    update public.dps_contract_terms
    set expected_profit_rate = v_rate, expected_maturity_amount = v_expected_maturity
    where contract_id = p_contract_id;
    update public.contract_schedule_entries
    set planned_amount = v_expected_maturity
    where contract_id = p_contract_id and cash_flow_type = 'maturity' and status = 'planned';
  else
    select principal into v_principal from public.fixed_deposit_contract_terms where contract_id = p_contract_id;
    v_expected_profit := public.contract_amount(coalesce(p_patch ->> 'expectedProfitAmount', '0'), 'Expected profit', true);
    if v_expected_maturity <> v_principal + v_expected_profit then raise exception 'Expected maturity amount must equal principal plus expected profit'; end if;
    v_current_carrying := public.contract_amount(p_patch ->> 'currentCarryingValue', 'Current carrying value', true);
    if v_current_carrying < v_principal then raise exception 'Current carrying value cannot be below principal during active Sprint 2 tracking'; end if;
    update public.fixed_deposit_contract_terms
    set expected_profit_rate = v_rate, expected_profit_amount = v_expected_profit, expected_maturity_amount = v_expected_maturity
    where contract_id = p_contract_id;
    update public.contract_schedule_entries
    set planned_amount = v_expected_maturity
    where contract_id = p_contract_id and cash_flow_type = 'maturity' and status = 'planned';

    select current_value into v_asset_current from public.assets where id = v_contract.legacy_asset_id;
    if v_asset_current is distinct from v_current_carrying then
      update public.assets set current_value = v_current_carrying where id = v_contract.legacy_asset_id;
      insert into public.contract_valuations (
        contract_id, user_id, valuation_date, carrying_value, valuation_type, source, notes
      ) values (p_contract_id, v_user_id, current_date, v_current_carrying, 'carrying_value', 'manual', 'Manual FDR carrying-value update')
      ;
    end if;
  end if;

  update public.contracts set notes = v_notes where id = p_contract_id;
  return p_contract_id;
end;
$$;

create or replace function public.close_contract(
  p_contract_id uuid,
  p_closure_date date,
  p_closure_value numeric,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_contract public.contracts%rowtype;
  v_next_status text;
  v_closure_value numeric(18,2);
begin
  v_user_id := public.current_app_user_id();
  select * into v_contract from public.contracts
  where id = p_contract_id and user_id = v_user_id;
  if not found then raise exception 'Contract not found'; end if;
  if v_contract.status <> 'active' then raise exception 'Only active contracts can be closed'; end if;
  if v_contract.data_quality_status <> 'complete' then raise exception 'Legacy contracts with incomplete terms require a dedicated remediation workflow'; end if;
  if not v_contract.early_closure_allowed and p_closure_date < v_contract.maturity_date then raise exception 'Contract does not allow early closure'; end if;
  if p_closure_date is null or p_closure_date < v_contract.start_date then raise exception 'Closure date is invalid'; end if;
  v_closure_value := public.contract_amount(p_closure_value::text, 'Closure value', true);
  if length(trim(coalesce(p_reason, ''))) < 1 or length(trim(p_reason)) > 500 then raise exception 'Closure reason must contain between 1 and 500 characters'; end if;

  v_next_status := case when p_closure_date < v_contract.maturity_date then 'closed_early' else 'closed' end;
  update public.contracts
  set status = v_next_status, closed_on = p_closure_date, closure_reason = trim(p_reason)
  where id = p_contract_id;
  -- Sprint 2 does not post the closure proceeds to cash. Keep the linked asset
  -- active as the sole net-worth projection until a later settlement workflow
  -- atomically credits cash and retires the asset projection.
  update public.assets
  set current_value = v_closure_value
  where id = v_contract.legacy_asset_id;
  update public.contract_schedule_entries
  set status = 'cancelled'
  where contract_id = p_contract_id and status = 'planned';
  insert into public.contract_schedule_entries (
    contract_id, sequence_number, due_date, cash_flow_type, direction, planned_amount, status
  ) values (
    p_contract_id,
    (select coalesce(max(sequence_number), 0) + 1 from public.contract_schedule_entries where contract_id = p_contract_id),
    p_closure_date, 'closure', 'inflow', v_closure_value, 'planned'
  );
  insert into public.contract_state_history (
    contract_id, user_id, from_status, to_status, effective_date, reason
  ) values (p_contract_id, v_user_id, v_contract.status, v_next_status, p_closure_date, trim(p_reason));
  insert into public.contract_valuations (
    contract_id, user_id, valuation_date, carrying_value, valuation_type, source, notes
  ) values (p_contract_id, v_user_id, p_closure_date, v_closure_value, 'closure_value', 'early_closure', trim(p_reason));
  return p_contract_id;
end;
$$;

revoke all on function public.create_contract(jsonb) from public;
revoke all on function public.update_contract(uuid, jsonb) from public;
revoke all on function public.close_contract(uuid, date, numeric, text) from public;
grant execute on function public.create_contract(jsonb) to authenticated;
grant execute on function public.update_contract(uuid, jsonb) to authenticated;
grant execute on function public.close_contract(uuid, date, numeric, text) to authenticated;

alter table public.contract_types enable row level security;
alter table public.contracts enable row level security;
alter table public.dps_contract_terms enable row level security;
alter table public.fixed_deposit_contract_terms enable row level security;
alter table public.contract_schedule_entries enable row level security;
alter table public.contract_state_history enable row level security;
alter table public.contract_valuations enable row level security;

drop policy if exists contract_types_select_authenticated on public.contract_types;
drop policy if exists contracts_select_own on public.contracts;
drop policy if exists dps_terms_select_own on public.dps_contract_terms;
drop policy if exists fdr_terms_select_own on public.fixed_deposit_contract_terms;
drop policy if exists contract_schedule_select_own on public.contract_schedule_entries;
drop policy if exists contract_state_history_select_own on public.contract_state_history;
drop policy if exists contract_valuations_select_own on public.contract_valuations;

create policy contract_types_select_authenticated on public.contract_types for select to authenticated using (true);
create policy contracts_select_own on public.contracts for select to authenticated using (user_id = public.current_app_user_id());
create policy dps_terms_select_own on public.dps_contract_terms for select to authenticated using (
  exists (select 1 from public.contracts c where c.id = contract_id and c.user_id = public.current_app_user_id())
);
create policy fdr_terms_select_own on public.fixed_deposit_contract_terms for select to authenticated using (
  exists (select 1 from public.contracts c where c.id = contract_id and c.user_id = public.current_app_user_id())
);
create policy contract_schedule_select_own on public.contract_schedule_entries for select to authenticated using (
  exists (select 1 from public.contracts c where c.id = contract_id and c.user_id = public.current_app_user_id())
);
create policy contract_state_history_select_own on public.contract_state_history for select to authenticated using (
  user_id = public.current_app_user_id()
);
create policy contract_valuations_select_own on public.contract_valuations for select to authenticated using (
  user_id = public.current_app_user_id()
);

create or replace view public.contract_projection_snapshot
with (security_invoker = true)
as
select
  c.id as contract_id,
  c.user_id,
  ct.code as contract_type,
  ct.name as contract_type_name,
  c.legacy_asset_id,
  c.servicing_financial_account_id,
  c.name,
  c.currency_code,
  c.start_date,
  c.maturity_date,
  c.status,
  c.data_quality_status,
  c.early_closure_allowed,
  c.closed_on,
  c.closure_reason,
  c.notes,
  d.monthly_installment,
  coalesce(d.tenure_months, f.tenure_months) as tenure_months,
  coalesce(d.expected_profit_rate, f.expected_profit_rate) as expected_profit_rate,
  f.principal,
  case when ct.code = 'dps' and d.monthly_installment is not null then a.purchase_value else null end as current_deposited_amount,
  case when ct.code = 'dps' then (
    select count(*)::integer from public.contract_schedule_entries s
    where s.contract_id = c.id and s.cash_flow_type = 'installment' and s.status = 'planned'
  ) else null end as remaining_installments,
  case
    when ct.code = 'dps' and d.expected_maturity_amount is not null and d.monthly_installment is not null and d.tenure_months is not null
      then d.expected_maturity_amount - (d.monthly_installment * d.tenure_months)
    when ct.code = 'fixed_deposit' then f.expected_profit_amount
    else null
  end as expected_profit_amount,
  coalesce(d.expected_maturity_amount, f.expected_maturity_amount) as expected_maturity_amount,
  a.current_value as current_carrying_value,
  c.created_at,
  c.updated_at
from public.contracts c
join public.contract_types ct on ct.id = c.contract_type_id
left join public.dps_contract_terms d on d.contract_id = c.id
left join public.fixed_deposit_contract_terms f on f.contract_id = c.id
left join public.assets a on a.id = c.legacy_asset_id;

create or replace view public.contract_accounting_hooks
with (security_invoker = true)
as
select
  c.id as contract_id,
  c.user_id,
  c.legacy_asset_id,
  c.servicing_financial_account_id,
  t.id as funding_transaction_id,
  case when t.id is null and coalesce(a.purchase_value, 0) > 0 then 'unposted' else 'linked' end as posting_status,
  c.status in ('closed', 'closed_early') as closure_posting_required
from public.contracts c
left join public.assets a on a.id = c.legacy_asset_id
left join lateral (
  select tx.id
  from public.transactions tx
  where tx.asset_id = c.legacy_asset_id and tx.transaction_type = 'asset_purchase'
  order by tx.transaction_date, tx.created_at, tx.id
  limit 1
) t on true;

create or replace view public.contract_valuation_hooks
with (security_invoker = true)
as
select
  c.id as contract_id,
  c.user_id,
  c.legacy_asset_id,
  a.current_value as selected_carrying_value,
  v.valuation_date as latest_valuation_date,
  v.carrying_value as latest_recorded_value,
  v.source as latest_valuation_source
from public.contracts c
left join public.assets a on a.id = c.legacy_asset_id
left join lateral (
  select cv.valuation_date, cv.carrying_value, cv.source
  from public.contract_valuations cv
  where cv.contract_id = c.id
  order by cv.valuation_date desc, cv.created_at desc
  limit 1
) v on true;

create or replace view public.contract_performance_hooks
with (security_invoker = true)
as
select
  c.id as contract_id,
  c.user_id,
  c.legacy_asset_id,
  'asset_profitability_snapshot'::text as performance_source,
  (c.legacy_asset_id is not null) as performance_link_ready
from public.contracts c;

create or replace view public.contract_cash_flow_hooks
with (security_invoker = true)
as
select
  c.user_id,
  s.contract_id,
  s.id as schedule_entry_id,
  s.sequence_number,
  s.due_date,
  s.cash_flow_type,
  s.direction,
  s.planned_amount,
  s.status,
  s.settlement_transaction_id
from public.contract_schedule_entries s
join public.contracts c on c.id = s.contract_id;

grant select on public.contract_types to authenticated;
grant select on public.contracts to authenticated;
grant select on public.dps_contract_terms to authenticated;
grant select on public.fixed_deposit_contract_terms to authenticated;
grant select on public.contract_schedule_entries to authenticated;
grant select on public.contract_state_history to authenticated;
grant select on public.contract_valuations to authenticated;
grant select on public.contract_projection_snapshot to authenticated;
grant select on public.contract_accounting_hooks to authenticated;
grant select on public.contract_valuation_hooks to authenticated;
grant select on public.contract_performance_hooks to authenticated;
grant select on public.contract_cash_flow_hooks to authenticated;

-- Backfill must not change any pre-existing financial input.
do $$
declare
  v_before sprint_2_financial_baseline%rowtype;
  v_after sprint_2_financial_baseline%rowtype;
begin
  select * into v_before from sprint_2_financial_baseline;
  select
    (select count(*) from public.wallets),
    (select coalesce(sum(opening_balance), 0) from public.wallets),
    (select count(*) from public.assets),
    (select coalesce(sum(purchase_value), 0) from public.assets),
    (select coalesce(sum(current_value), 0) from public.assets),
    (select count(*) from public.transactions),
    (select coalesce(sum(amount), 0) from public.transactions)
  into v_after;
  if v_before is distinct from v_after then
    raise exception 'Sprint 2 backfill changed a legacy accounting input; transaction rolled back';
  end if;
end;
$$;

commit;
