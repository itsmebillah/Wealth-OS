begin;

-- Sprint 4: canonical, append-only valuation history with one deterministic
-- current selection per subject. Existing value columns remain compatibility
-- projections so every pre-Sprint-4 consumer keeps working.

do $$
begin
  if to_regclass('public.assets') is null
     or to_regclass('public.financial_accounts') is null
     or to_regclass('public.wallet_balances') is null
     or to_regclass('public.contracts') is null
     or to_regclass('public.positions') is null then
    raise exception 'Sprint 4 requires the Asset, Financial Account, Contract, Investment, and wallet balance foundations';
  end if;
  if to_regprocedure('public.asset_profitability_snapshot()') is null then
    raise exception 'Sprint 4 requires the approved profitability pipeline';
  end if;
end;
$$;

create temporary table sprint_4_financial_baseline on commit drop as
select
  (select count(*) from public.assets) as asset_count,
  (select coalesce(sum(purchase_value), 0) from public.assets) as asset_purchase_value,
  (select coalesce(sum(current_value), 0) from public.assets) as asset_current_value,
  (select count(*) from public.wallets) as wallet_count,
  (select coalesce(sum(current_balance), 0) from public.wallet_balances) as wallet_current_balance,
  (select count(*) from public.transactions) as transaction_count;

create temporary table sprint_4_wallet_baseline on commit drop as
select wallet_id, current_balance from public.wallet_balances;

create temporary table sprint_4_net_worth_baseline on commit drop as
select u.id as user_id,
  (coalesce((select sum(wb.current_balance) from public.wallet_balances wb
    join public.wallets w on w.id = wb.wallet_id where wb.user_id = u.id and w.status::text <> 'archived'), 0)
   + coalesce((select sum(a.current_value) from public.assets a where a.user_id = u.id
    and a.status::text not in ('archived','sold','closed')), 0))::numeric(20,2) as net_worth
from public.users u;

create table if not exists public.valuation_methods (
  code text primary key,
  name text not null unique,
  sort_order integer not null,
  created_at timestamptz not null default timezone('utc', now()),
  constraint valuation_methods_code_format check (code ~ '^[a-z][a-z0-9_]*$')
);

insert into public.valuation_methods (code, name, sort_order) values
  ('book_value', 'Book Value', 10),
  ('purchase_value', 'Purchase Value', 20),
  ('current_market_value', 'Current Market Value', 30),
  ('carrying_value', 'Carrying Value', 40),
  ('expected_maturity_value', 'Expected Maturity Value', 50),
  ('liquidation_value', 'Liquidation Value', 60),
  ('estimated_value', 'Estimated Value', 70)
on conflict (code) do update set name = excluded.name, sort_order = excluded.sort_order;

create table if not exists public.valuation_sources (
  code text primary key,
  name text not null unique,
  is_automated boolean not null,
  sort_order integer not null,
  created_at timestamptz not null default timezone('utc', now()),
  constraint valuation_sources_code_format check (code ~ '^[a-z][a-z0-9_]*$')
);

insert into public.valuation_sources (code, name, is_automated, sort_order) values
  ('manual', 'Manual', false, 10),
  ('market_feed', 'Market Feed', true, 20),
  ('nav', 'NAV', true, 30),
  ('broker_import', 'Broker Import', true, 40),
  ('bank_statement', 'Bank Statement', true, 50),
  ('contract_formula', 'Contract Formula', true, 60),
  ('system_generated', 'System Generated', true, 70)
on conflict (code) do update set name = excluded.name, is_automated = excluded.is_automated, sort_order = excluded.sort_order;

create table if not exists public.valuations (
  id uuid primary key default gen_random_uuid(),
  -- The production asset table contains historical owner IDs whose user rows
  -- no longer exist. The owner FK is added NOT VALID after the value-neutral
  -- backfill so those records are preserved while all future writes are checked.
  user_id uuid not null,
  asset_id uuid references public.assets(id) on delete cascade,
  financial_account_id uuid references public.financial_accounts(id) on delete cascade,
  valuation_method text not null references public.valuation_methods(code) on delete restrict,
  valuation_source text not null references public.valuation_sources(code) on delete restrict,
  value numeric(20,2) not null,
  currency_code text not null default 'BDT',
  effective_date date not null,
  recorded_at timestamptz not null default timezone('utc', now()),
  confidence numeric(5,2),
  verification_status text not null default 'unverified',
  is_current_candidate boolean not null default true,
  reason text not null,
  metadata jsonb not null default '{}'::jsonb,
  constraint valuations_exactly_one_subject check (num_nonnulls(asset_id, financial_account_id) = 1),
  constraint valuations_currency_format check (currency_code ~ '^[A-Z]{3}$'),
  constraint valuations_confidence_range check (confidence is null or confidence between 0 and 100),
  constraint valuations_verification_status check (verification_status in ('unverified','pending','verified','rejected')),
  constraint valuations_reason_not_blank check (length(trim(reason)) between 1 and 500)
);

create index if not exists idx_valuations_asset_current
  on public.valuations(asset_id, effective_date desc, recorded_at desc, id desc)
  where asset_id is not null and verification_status <> 'rejected';
create index if not exists idx_valuations_account_current
  on public.valuations(financial_account_id, effective_date desc, recorded_at desc, id desc)
  where financial_account_id is not null and verification_status <> 'rejected';
create index if not exists idx_valuations_user_recorded
  on public.valuations(user_id, recorded_at desc);

create table if not exists public.current_valuation_selections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  asset_id uuid references public.assets(id) on delete cascade,
  financial_account_id uuid references public.financial_accounts(id) on delete cascade,
  valuation_id uuid not null unique references public.valuations(id) on delete cascade,
  selected_at timestamptz not null default timezone('utc', now()),
  constraint current_valuations_exactly_one_subject check (num_nonnulls(asset_id, financial_account_id) = 1)
);

create unique index if not exists uq_current_valuation_asset
  on public.current_valuation_selections(asset_id) where asset_id is not null;
create unique index if not exists uq_current_valuation_account
  on public.current_valuation_selections(financial_account_id) where financial_account_id is not null;

create or replace function public.validate_valuation_ownership()
returns trigger language plpgsql set search_path = public as $$
declare v_owner uuid;
begin
  if new.asset_id is not null then select user_id into v_owner from public.assets where id = new.asset_id;
  else select user_id into v_owner from public.financial_accounts where id = new.financial_account_id; end if;
  if v_owner is null or v_owner <> new.user_id then raise exception 'Valuation subject does not belong to the specified user'; end if;
  return new;
end;
$$;

drop trigger if exists trg_valuations_validate_ownership on public.valuations;
create trigger trg_valuations_validate_ownership before insert on public.valuations
for each row execute function public.validate_valuation_ownership();

create or replace function public.refresh_current_valuation_selection(
  p_asset_id uuid default null,
  p_financial_account_id uuid default null
)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_selected_valuation public.valuations%rowtype;
begin
  if num_nonnulls(p_asset_id, p_financial_account_id) <> 1 then
    raise exception 'Exactly one valuation subject is required';
  end if;
  select * into v_selected_valuation from public.valuations
  where ((p_asset_id is not null and asset_id = p_asset_id)
     or (p_financial_account_id is not null and financial_account_id = p_financial_account_id))
    and verification_status <> 'rejected'
    and is_current_candidate
  order by effective_date desc, recorded_at desc, id desc limit 1;
  if not found then return null; end if;
  if v_selected_valuation.asset_id is not null then
    insert into public.current_valuation_selections(user_id, asset_id, valuation_id)
    values (v_selected_valuation.user_id, v_selected_valuation.asset_id, v_selected_valuation.id)
    on conflict (asset_id) where asset_id is not null do update
      set valuation_id = excluded.valuation_id, selected_at = timezone('utc', now());
  else
    insert into public.current_valuation_selections(user_id, financial_account_id, valuation_id)
    values (v_selected_valuation.user_id, v_selected_valuation.financial_account_id, v_selected_valuation.id)
    on conflict (financial_account_id) where financial_account_id is not null do update
      set valuation_id = excluded.valuation_id, selected_at = timezone('utc', now());
  end if;
  return v_selected_valuation.id;
end;
$$;

create or replace function public.default_asset_valuation_method(p_asset_type_id uuid)
returns text language sql stable set search_path = public as $$
  select case
    when at.code in ('stock','dividend_stock','mutual_fund','etf','gold','crypto') then 'current_market_value'
    when at.code in ('dps','recurring_deposit','fixed_deposit','fdr','savings_certificate','bond','loan_given','loan_taken') then 'carrying_value'
    when at.code in ('business_investment','land','rental_property','real_estate') then 'estimated_value'
    else 'book_value'
  end
  from (select 1) seed left join public.asset_types at on at.id = p_asset_type_id;
$$;

-- Backfill is value-neutral: every existing current value becomes the first
-- canonical history entry, without touching its legacy projection.
insert into public.valuations (
  user_id, asset_id, valuation_method, valuation_source, value, currency_code,
  effective_date, confidence, verification_status, reason
)
select a.user_id, a.id, public.default_asset_valuation_method(a.asset_type_id), 'system_generated',
  a.current_value, 'BDT', least(coalesce(a.purchase_date, a.created_at::date, current_date), current_date),
  null, 'unverified', 'Sprint 4 legacy asset value backfill'
from public.assets a
where not exists (select 1 from public.valuations v where v.asset_id = a.id);

insert into public.valuations (
  user_id, financial_account_id, valuation_method, valuation_source, value, currency_code,
  effective_date, confidence, verification_status, reason
)
select fa.user_id, fa.id, 'book_value', 'system_generated', coalesce(wb.current_balance, 0), fa.currency_code,
  current_date, case when fa.legacy_wallet_id is null then null else 100 end,
  case when fa.legacy_wallet_id is null then 'unverified' else 'verified' end,
  'Sprint 4 financial account balance backfill'
from public.financial_accounts fa
left join public.wallet_balances wb on wb.wallet_id = fa.legacy_wallet_id
where not exists (select 1 from public.valuations v where v.financial_account_id = fa.id);

do $$ declare v_subject record; begin
  for v_subject in select a.id from public.assets a loop
    perform public.refresh_current_valuation_selection(v_subject.id, null);
  end loop;
  for v_subject in select id from public.financial_accounts loop
    perform public.refresh_current_valuation_selection(null, v_subject.id);
  end loop;
end $$;

-- PostgreSQL NOT VALID foreign keys accept the verified historical exceptions
-- above but enforce ownership integrity for every new row from this point on.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.valuations'::regclass
      and conname = 'valuations_user_id_fkey'
  ) then
    alter table public.valuations
      add constraint valuations_user_id_fkey
      foreign key (user_id) references public.users(id) on delete cascade not valid;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.current_valuation_selections'::regclass
      and conname = 'current_valuation_selections_user_id_fkey'
  ) then
    alter table public.current_valuation_selections
      add constraint current_valuation_selections_user_id_fkey
      foreign key (user_id) references public.users(id) on delete cascade not valid;
  end if;
end;
$$;

create or replace view public.canonical_asset_valuations
with (security_invoker = true) as
select a.id as asset_id, a.user_id, a.name as asset_name, a.asset_type_id, at.code as asset_type_code,
  coalesce(v.valuation_method, public.default_asset_valuation_method(a.asset_type_id)) as valuation_method,
  coalesce(v.valuation_source, 'system_generated') as valuation_source,
  coalesce(v.value, a.current_value)::numeric(20,2) as current_value,
  coalesce(a.total_cost_basis, a.purchase_value, 0)::numeric(20,2) as purchase_value,
  coalesce(a.total_cost_basis, a.purchase_value, 0)::numeric(20,2) as book_value,
  v.effective_date, v.recorded_at, v.confidence, coalesce(v.verification_status, 'unverified') as verification_status,
  coalesce(vs.is_automated, true) as is_automated,
  case when v.id is null then null else current_date - v.effective_date end as freshness_days,
  case when v.id is null then 'missing' when v.effective_date > current_date then 'future'
       when v.effective_date = current_date then 'current' else 'historical' end as freshness,
  (v.id is null) as missing_data,
  coalesce(p.realized_gain, 0)::numeric(20,2) as realized_gain,
  case when p.id is not null then (coalesce(v.value, a.current_value) - p.cost_basis)
       else (coalesce(v.value, a.current_value) - coalesce(a.total_cost_basis, a.purchase_value, 0)) end::numeric(20,2) as unrealized_gain,
  case when at.code = 'loan_taken' then 'liability' else 'asset' end as balance_nature,
  a.status
from public.assets a
left join public.asset_types at on at.id = a.asset_type_id
left join public.current_valuation_selections s on s.asset_id = a.id
left join public.valuations v on v.id = s.valuation_id
left join public.valuation_sources vs on vs.code = v.valuation_source
left join public.positions p on p.legacy_asset_id = a.id and p.data_quality_status = 'complete';

create or replace view public.canonical_financial_account_valuations
with (security_invoker = true) as
select fa.id as financial_account_id, fa.user_id, fa.name as account_name, fat.code as account_type_code,
  'book_value'::text as valuation_method, coalesce(v.valuation_source, 'system_generated') as valuation_source,
  coalesce(v.value, wb.current_balance)::numeric(20,2) as current_value, fa.currency_code,
  v.effective_date, v.recorded_at, coalesce(v.confidence, 100) as confidence,
  coalesce(v.verification_status, 'verified') as verification_status, true as is_automated,
  case when v.id is null then null else current_date - v.effective_date end as freshness_days,
  case when v.id is null then 'missing' when v.effective_date > current_date then 'future'
       when v.effective_date = current_date then 'current' else 'historical' end as freshness,
  (v.id is null) as missing_data, fat.balance_nature, fa.status
from public.financial_accounts fa
join public.financial_account_types fat on fat.id = fa.account_type_id
left join public.wallet_balances wb on wb.wallet_id = fa.legacy_wallet_id
left join public.current_valuation_selections s on s.financial_account_id = fa.id
left join public.valuations v on v.id = s.valuation_id;

create or replace view public.canonical_wealth_valuations
with (security_invoker = true) as
select 'asset'::text as subject_type, asset_id as subject_id, user_id, asset_name as subject_name,
  asset_type_code as subject_family, valuation_method, valuation_source, current_value, 'BDT'::text as currency_code,
  effective_date, recorded_at, confidence, verification_status, is_automated, freshness_days, freshness,
  missing_data, balance_nature, status::text as status,
  case when balance_nature = 'liability' then -abs(current_value) else current_value end::numeric(20,2) as net_worth_value
from public.canonical_asset_valuations
union all
select 'financial_account', financial_account_id, user_id, account_name, account_type_code,
  valuation_method, valuation_source, current_value, currency_code, effective_date, recorded_at,
  confidence, verification_status, is_automated, freshness_days, freshness, missing_data,
  balance_nature, status,
  case when balance_nature = 'liability' then -abs(current_value) else current_value end::numeric(20,2)
from public.canonical_financial_account_valuations;

create or replace function public.record_asset_valuation(p_payload jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_user uuid := public.current_app_user_id(); v_asset public.assets%rowtype; v_id uuid;
  v_method text; v_source text; v_value numeric; v_effective date; v_confidence numeric; v_status text; v_reason text;
begin
  if v_user is null then raise exception 'Authenticated application user is required'; end if;
  select * into v_asset from public.assets where id = nullif(p_payload->>'assetId','')::uuid and user_id = v_user;
  if not found then raise exception 'Asset not found'; end if;
  v_method := coalesce(nullif(trim(p_payload->>'valuationMethod'),''), public.default_asset_valuation_method(v_asset.asset_type_id));
  v_source := coalesce(nullif(trim(p_payload->>'valuationSource'),''), 'manual');
  v_value := nullif(p_payload->>'value','')::numeric;
  v_effective := coalesce(nullif(p_payload->>'effectiveDate','')::date, current_date);
  v_confidence := nullif(p_payload->>'confidence','')::numeric;
  v_status := coalesce(nullif(trim(p_payload->>'verificationStatus'),''), 'unverified');
  v_reason := nullif(trim(p_payload->>'reason'),'');
  if v_value is null or v_value < 0 then raise exception 'Asset valuation value must be zero or greater'; end if;
  if v_effective > current_date then raise exception 'Valuation effective date cannot be in the future'; end if;
  if v_reason is null then raise exception 'Valuation reason is required'; end if;
  if v_source <> 'manual' then raise exception 'Interactive valuation updates must use the manual source'; end if;
  insert into public.valuations(user_id, asset_id, valuation_method, valuation_source, value, currency_code,
    effective_date, confidence, verification_status, is_current_candidate, reason)
  values(v_user, v_asset.id, v_method, v_source, round(v_value, 2), 'BDT', v_effective, v_confidence, v_status,
    v_method <> 'expected_maturity_value', v_reason)
  returning id into v_id;
  perform public.refresh_current_valuation_selection(v_asset.id, null);
  if (select valuation_id = v_id from public.current_valuation_selections where asset_id = v_asset.id) then
    perform set_config('wealth_os.valuation_projection', 'on', true);
    perform set_config('wealth_os.investment_engine_sync', 'on', true);
    update public.assets set current_value = round(v_value, 2),
      market_price = case when quantity is not null and quantity > 0 and v_method = 'current_market_value'
        then round(v_value / quantity, 8) else market_price end
    where id = v_asset.id;
    update public.positions set market_value = round(v_value, 2),
      market_price = case when quantity > 0 then round(v_value / quantity, 12) else market_price end
    where legacy_asset_id = v_asset.id and data_quality_status = 'complete';
    perform set_config('wealth_os.investment_engine_sync', 'off', true);
    perform set_config('wealth_os.valuation_projection', 'off', true);
  end if;
  return v_id;
end;
$$;

create or replace function public.capture_legacy_asset_valuation()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_method text; v_source text;
begin
  if current_setting('wealth_os.account_deletion', true) = 'on'
     or current_setting('wealth_os.valuation_projection', true) = 'on' then return new; end if;
  if tg_op = 'UPDATE' and new.current_value is not distinct from old.current_value then return new; end if;
  v_method := public.default_asset_valuation_method(new.asset_type_id);
  v_source := case
    when exists (select 1 from public.contracts c where c.legacy_asset_id = new.id) then 'contract_formula'
    when exists (select 1 from public.asset_types at where at.id = new.asset_type_id and at.code in ('dps','recurring_deposit','fixed_deposit','fdr')) then 'contract_formula'
    when current_setting('wealth_os.investment_engine_sync', true) = 'on' then 'system_generated'
    else 'manual' end;
  insert into public.valuations(user_id, asset_id, valuation_method, valuation_source, value, currency_code,
    effective_date, confidence, verification_status, is_current_candidate, reason)
  values(new.user_id, new.id, v_method, v_source, new.current_value, 'BDT', current_date, null, 'unverified', true,
    case when tg_op = 'INSERT' then 'Legacy asset creation projection' else 'Legacy current value compatibility update' end)
  returning id into v_id;
  perform public.refresh_current_valuation_selection(new.id, null);
  return new;
end;
$$;

drop trigger if exists trg_assets_capture_valuation on public.assets;
create trigger trg_assets_capture_valuation after insert or update of current_value on public.assets
for each row execute function public.capture_legacy_asset_valuation();

create or replace function public.refresh_financial_account_valuation(p_wallet_id uuid, p_effective_date date, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare v_account public.financial_accounts%rowtype; v_balance numeric; v_current numeric; v_id uuid;
begin
  if p_wallet_id is null then return; end if;
  select * into v_account from public.financial_accounts where legacy_wallet_id = p_wallet_id;
  if not found then return; end if;
  select current_balance into v_balance from public.wallet_balances where wallet_id = p_wallet_id;
  select v.value into v_current from public.current_valuation_selections s join public.valuations v on v.id = s.valuation_id
  where s.financial_account_id = v_account.id;
  if v_current is not distinct from v_balance then return; end if;
  insert into public.valuations(user_id, financial_account_id, valuation_method, valuation_source, value,
    currency_code, effective_date, confidence, verification_status, reason)
  values(v_account.user_id, v_account.id, 'book_value', 'system_generated', v_balance, v_account.currency_code,
    current_date, 100, 'verified', left(coalesce(nullif(trim(p_reason),''),'Account balance changed'),500))
  returning id into v_id;
  perform public.refresh_current_valuation_selection(null, v_account.id);
end;
$$;

create or replace function public.capture_account_balance_valuation()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if current_setting('wealth_os.account_deletion', true) = 'on' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    perform public.refresh_financial_account_valuation(new.wallet_id, new.transaction_date, 'Transaction posted');
    perform public.refresh_financial_account_valuation(new.to_wallet_id, new.transaction_date, 'Transfer received');
    return new;
  elsif tg_op = 'UPDATE' then
    perform public.refresh_financial_account_valuation(old.wallet_id, old.transaction_date, 'Transaction revised');
    perform public.refresh_financial_account_valuation(old.to_wallet_id, old.transaction_date, 'Transfer revised');
    perform public.refresh_financial_account_valuation(new.wallet_id, new.transaction_date, 'Transaction revised');
    perform public.refresh_financial_account_valuation(new.to_wallet_id, new.transaction_date, 'Transfer revised');
    return new;
  else
    perform public.refresh_financial_account_valuation(old.wallet_id, old.transaction_date, 'Transaction removed');
    perform public.refresh_financial_account_valuation(old.to_wallet_id, old.transaction_date, 'Transfer removed');
    return old;
  end if;
end;
$$;

drop trigger if exists trg_transactions_capture_account_valuation on public.transactions;
create trigger trg_transactions_capture_account_valuation after insert or update or delete on public.transactions
for each row execute function public.capture_account_balance_valuation();

create or replace function public.capture_wallet_opening_balance_valuation()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if current_setting('wealth_os.account_deletion', true) is distinct from 'on' then
    perform public.refresh_financial_account_valuation(new.id, current_date, 'Opening balance changed');
  end if;
  return new;
end;
$$;

drop trigger if exists trg_wallets_capture_account_valuation on public.wallets;
create trigger trg_wallets_capture_account_valuation after update of opening_balance on public.wallets
for each row when (new.opening_balance is distinct from old.opening_balance)
execute function public.capture_wallet_opening_balance_valuation();

create or replace function public.capture_new_financial_account_valuation()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.legacy_wallet_id is null then
    insert into public.valuations(user_id, financial_account_id, valuation_method, valuation_source, value,
      currency_code, effective_date, confidence, verification_status, reason)
    values(new.user_id, new.id, 'book_value', 'system_generated', 0, new.currency_code,
      current_date, null, 'unverified', 'Financial account foundation value initialized');
    perform public.refresh_current_valuation_selection(null, new.id);
  else
    perform public.refresh_financial_account_valuation(new.legacy_wallet_id, current_date, 'Financial account created');
  end if;
  return new;
end;
$$;

drop trigger if exists trg_financial_accounts_capture_valuation on public.financial_accounts;
create trigger trg_financial_accounts_capture_valuation after insert on public.financial_accounts
for each row execute function public.capture_new_financial_account_valuation();

-- Approved accounting formula preserved; canonical current value is the only
-- change to the established profitability pipeline.
create or replace function public.asset_profitability_snapshot()
returns table (
  asset_id uuid, asset_name text, asset_type_id uuid, purchase_value numeric(18,2), current_value numeric(18,2),
  returned_capital numeric(18,2), passive_income numeric(18,2), direct_expense numeric(18,2),
  allocated_expense numeric(18,2), total_expense numeric(18,2), profit numeric(18,2), roi numeric(18,2)
)
language sql stable security definer set search_path = public as $$
  with asset_values as (
    select a.id, a.user_id, a.name, a.asset_type_id, p.id as position_id,
      case when p.id is not null then p.total_invested_cost
        when at.code in ('stock','dividend_stock','mutual_fund','bond','crypto') then coalesce(round(a.quantity * a.unit_cost, 2), 0)
        else coalesce(a.total_cost_basis, a.purchase_value, 0) end::numeric(18,2) as purchase_value,
      cav.current_value::numeric(18,2) as current_value,
      coalesce(p.realized_gain, 0)::numeric(18,2) as realized_gain,
      coalesce(p.cost_basis, 0)::numeric(18,2) as remaining_cost_basis
    from public.assets a
    join public.canonical_asset_valuations cav on cav.asset_id = a.id
    left join public.asset_types at on at.id = a.asset_type_id
    left join public.positions p on p.legacy_asset_id = a.id and p.data_quality_status = 'complete'
    where a.user_id = public.current_app_user_id()
  ), txn_rollups as (
    select av.id as asset_id,
      coalesce(sum(case when t.transaction_type in ('sell','asset_sale') then t.amount - t.fee - case when t.investment_trade_id is not null then t.tax else 0 end else 0 end), 0)::numeric(18,2) as returned_capital,
      coalesce(sum(case when t.transaction_type in ('dividend','interest','profit') then t.amount else 0 end), 0)::numeric(18,2) as passive_income
    from asset_values av left join public.transactions t on t.asset_id = av.id and t.user_id = av.user_id group by av.id
  ), expense_rollups as (
    select l.asset_id,
      coalesce(sum(case when l.charge_type = 'direct' then l.amount else 0 end), 0)::numeric(18,2) as direct_expense,
      coalesce(sum(case when l.charge_type = 'allocated' then l.amount else 0 end), 0)::numeric(18,2) as allocated_expense
    from public.asset_expense_charge_lines() l group by l.asset_id
  ), calculated as (
    select av.*, coalesce(tx.returned_capital, 0)::numeric(18,2) as returned_capital,
      coalesce(tx.passive_income, 0)::numeric(18,2) as passive_income,
      coalesce(er.direct_expense, 0)::numeric(18,2) as direct_expense,
      coalesce(er.allocated_expense, 0)::numeric(18,2) as allocated_expense
    from asset_values av left join txn_rollups tx on tx.asset_id = av.id left join expense_rollups er on er.asset_id = av.id
  ), final as (
    select c.*, (c.direct_expense + c.allocated_expense)::numeric(18,2) as total_expense,
      case when c.position_id is not null then
        (c.realized_gain + c.current_value - c.remaining_cost_basis + c.passive_income - c.direct_expense - c.allocated_expense)::numeric(18,2)
      else (c.current_value + c.returned_capital + c.passive_income - c.purchase_value - c.direct_expense - c.allocated_expense)::numeric(18,2) end as profit
    from calculated c
  )
  select f.id, f.name, f.asset_type_id, f.purchase_value, f.current_value, f.returned_capital,
    f.passive_income, f.direct_expense, f.allocated_expense, f.total_expense, f.profit,
    case when f.purchase_value > 0 then (f.profit / f.purchase_value * 100)::numeric(18,2) else 0::numeric(18,2) end
  from final f;
$$;

create or replace view public.canonical_asset_performance_inputs
with (security_invoker = true) as
select p.asset_id, p.asset_name, p.asset_type_id,
  p.purchase_value, p.current_value, cav.book_value,
  p.profit, cav.unrealized_gain, cav.realized_gain,
  p.purchase_value as roi_input, p.roi,
  cav.valuation_method, cav.valuation_source, cav.effective_date,
  cav.confidence, cav.verification_status, cav.missing_data
from public.asset_profitability_snapshot() p
join public.canonical_asset_valuations cav on cav.asset_id = p.asset_id;

create or replace function public.current_net_worth()
returns table (current_cash numeric(18,2), current_asset_value numeric(18,2), current_net_worth numeric(18,2))
language plpgsql stable security definer set search_path = public as $$
declare v_user uuid := public.current_app_user_id(); v_cash numeric(18,2); v_assets numeric(18,2);
begin
  if v_user is null then raise exception 'Authenticated application user is required'; end if;
  select coalesce(sum(case when balance_nature='liability' then -abs(current_value) else current_value end),0)::numeric(18,2)
    into v_cash from public.canonical_financial_account_valuations where user_id=v_user and status <> 'archived';
  select coalesce(sum(case when balance_nature='liability' then -abs(current_value) else current_value end),0)::numeric(18,2)
    into v_assets from public.canonical_asset_valuations where user_id=v_user and status::text not in ('archived','sold','closed');
  current_cash := v_cash; current_asset_value := v_assets; current_net_worth := (v_cash + v_assets)::numeric(18,2);
  return next;
end;
$$;

alter table public.valuation_methods enable row level security;
alter table public.valuation_sources enable row level security;
alter table public.valuations enable row level security;
alter table public.current_valuation_selections enable row level security;

drop policy if exists valuation_methods_read on public.valuation_methods;
drop policy if exists valuation_sources_read on public.valuation_sources;
drop policy if exists valuations_read_own on public.valuations;
drop policy if exists current_valuations_read_own on public.current_valuation_selections;
create policy valuation_methods_read on public.valuation_methods for select to authenticated using (true);
create policy valuation_sources_read on public.valuation_sources for select to authenticated using (true);
create policy valuations_read_own on public.valuations for select to authenticated using (user_id = public.current_app_user_id());
create policy current_valuations_read_own on public.current_valuation_selections for select to authenticated using (user_id = public.current_app_user_id());

revoke all on function public.validate_valuation_ownership() from public;
revoke all on function public.refresh_current_valuation_selection(uuid, uuid) from public;
revoke all on function public.capture_legacy_asset_valuation() from public;
revoke all on function public.refresh_financial_account_valuation(uuid, date, text) from public;
revoke all on function public.capture_account_balance_valuation() from public;
revoke all on function public.capture_wallet_opening_balance_valuation() from public;
revoke all on function public.capture_new_financial_account_valuation() from public;
revoke all on function public.record_asset_valuation(jsonb) from public;
grant execute on function public.record_asset_valuation(jsonb) to authenticated;
grant execute on function public.asset_profitability_snapshot() to authenticated;
grant execute on function public.current_net_worth() to authenticated;
grant select on public.valuation_methods, public.valuation_sources, public.valuations,
  public.current_valuation_selections, public.canonical_asset_valuations,
  public.canonical_financial_account_valuations, public.canonical_wealth_valuations,
  public.canonical_asset_performance_inputs to authenticated;

-- Migration safety: the canonical backfill is not permitted to alter any
-- pre-existing accounting input or wallet balance.
create temporary table sprint_4_valuation_diagnostics on commit drop as
select
  asset.id as asset_id,
  asset.name as asset_name,
  coalesce(asset_type.code, asset.category, 'unknown') as asset_type,
  asset.status,
  asset.user_id,
  asset.purchase_value,
  asset.current_value,
  exists (select 1 from public.valuations valuation where valuation.asset_id = asset.id) as valuation_row_exists,
  count(selection.id)::integer as current_selection_count,
  case
    when not exists (select 1 from public.valuations valuation where valuation.asset_id = asset.id)
      then 'No valuation row was created'
    when not exists (
      select 1 from public.valuations valuation
      where valuation.asset_id = asset.id
        and valuation.verification_status <> 'rejected'
        and valuation.is_current_candidate
    ) then 'No eligible current-candidate valuation exists'
    when count(selection.id) = 0 then 'Eligible valuation exists but no current valuation was selected'
    when count(selection.id) > 1 then 'More than one current valuation was selected'
    else 'Exactly one current valuation selected'
  end as no_current_valuation_reason
from public.assets asset
left join public.asset_types asset_type on asset_type.id = asset.asset_type_id
left join public.current_valuation_selections selection on selection.asset_id = asset.id
group by asset.id, asset.name, asset_type.code, asset.category, asset.status,
  asset.user_id, asset.purchase_value, asset.current_value;

select
  asset_id,
  asset_name,
  asset_type,
  status,
  user_id,
  purchase_value,
  current_value,
  valuation_row_exists,
  no_current_valuation_reason
from sprint_4_valuation_diagnostics
where current_selection_count <> 1
order by asset_name, asset_id;

do $$
declare
  v_baseline sprint_4_financial_baseline%rowtype;
  v_after sprint_4_financial_baseline%rowtype;
begin
  select * into v_baseline from sprint_4_financial_baseline;
  select (select count(*) from public.assets), (select coalesce(sum(purchase_value),0) from public.assets),
    (select coalesce(sum(current_value),0) from public.assets), (select count(*) from public.wallets),
    (select coalesce(sum(current_balance),0) from public.wallet_balances), (select count(*) from public.transactions) into v_after;
  if v_baseline is distinct from v_after then raise exception 'Sprint 4 backfill changed a legacy accounting input; transaction rolled back'; end if;
  if exists (
    (select wallet_id, current_balance from sprint_4_wallet_baseline except select wallet_id, current_balance from public.wallet_balances)
    union all
    (select wallet_id, current_balance from public.wallet_balances except select wallet_id, current_balance from sprint_4_wallet_baseline)
  ) then raise exception 'Sprint 4 changed a pre-existing wallet balance; transaction rolled back'; end if;
  if exists (
    (select user_id, net_worth from sprint_4_net_worth_baseline
     except
     select u.id,
       (coalesce((select sum(case when c.balance_nature='liability' then -abs(c.current_value) else c.current_value end)
          from public.canonical_financial_account_valuations c where c.user_id=u.id and c.status <> 'archived'),0)
        + coalesce((select sum(case when c.balance_nature='liability' then -abs(c.current_value) else c.current_value end)
          from public.canonical_asset_valuations c where c.user_id=u.id and c.status::text not in ('archived','sold','closed')),0))::numeric(20,2)
     from public.users u)
    union all
    (select u.id,
       (coalesce((select sum(case when c.balance_nature='liability' then -abs(c.current_value) else c.current_value end)
          from public.canonical_financial_account_valuations c where c.user_id=u.id and c.status <> 'archived'),0)
        + coalesce((select sum(case when c.balance_nature='liability' then -abs(c.current_value) else c.current_value end)
          from public.canonical_asset_valuations c where c.user_id=u.id and c.status::text not in ('archived','sold','closed')),0))::numeric(20,2)
     from public.users u
     except select user_id, net_worth from sprint_4_net_worth_baseline)
  ) then raise exception 'Sprint 4 changed a pre-existing net worth; transaction rolled back'; end if;
  if exists (select 1 from sprint_4_valuation_diagnostics where current_selection_count <> 1) then
    raise exception 'Sprint 4 failed to select a current valuation for every asset';
  end if;
  if exists (select 1 from public.financial_accounts fa left join public.current_valuation_selections s on s.financial_account_id=fa.id where s.id is null) then
    raise exception 'Sprint 4 failed to select a current valuation for every financial account';
  end if;
end;
$$;

commit;
