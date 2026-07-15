begin;

-- Sprint 3: canonical Instrument / Position / Lot Investment Engine.
-- Existing assets remain the compatibility projection consumed by the current app.

do $$
begin
  if to_regclass('public.financial_accounts') is null then
    raise exception 'Sprint 3 requires migration 041 financial_accounts';
  end if;
  if to_regclass('public.contracts') is null then
    raise exception 'Sprint 3 requires migration 042 Contract Engine';
  end if;
  if to_regprocedure('public.asset_profitability_snapshot()') is null then
    raise exception 'Sprint 3 requires the canonical asset profitability RPC';
  end if;
end;
$$;

create temporary table sprint_3_financial_baseline on commit drop as
select
  (select count(*) from public.wallets) as wallet_count,
  (select coalesce(sum(opening_balance), 0) from public.wallets) as wallet_opening_balance,
  (select count(*) from public.assets) as asset_count,
  (select coalesce(sum(purchase_value), 0) from public.assets) as asset_purchase_value,
  (select coalesce(sum(current_value), 0) from public.assets) as asset_current_value,
  (select count(*) from public.transactions) as transaction_count,
  (select coalesce(sum(amount), 0) from public.transactions) as transaction_amount;

create temporary table sprint_3_wallet_balance_baseline on commit drop as
select wallet_id, current_balance from public.wallet_balances;

insert into public.asset_types (
  code, name, classification_category, income_profile,
  default_income_frequency, description, sort_order, status
)
values (
  'etf', 'ETF', 'investment', 'hybrid', 'quarterly',
  'Exchange-traded fund tracked by the canonical Investment Engine.', 35, 'active'
)
on conflict (code) do update
set name = excluded.name,
    classification_category = excluded.classification_category,
    income_profile = excluded.income_profile,
    default_income_frequency = excluded.default_income_frequency,
    description = excluded.description,
    sort_order = excluded.sort_order,
    status = excluded.status,
    updated_at = timezone('utc', now());

update public.asset_types
set requires_custody_wallet = true
where code = 'etf';

create or replace function public.required_custody_wallet_types_for_asset_type(p_asset_type_id uuid)
returns text[]
language sql stable set search_path = public
as $$
  select case at.code
    when 'stock' then array['broker']::text[]
    when 'dividend_stock' then array['broker']::text[]
    when 'mutual_fund' then array['broker']::text[]
    when 'etf' then array['broker']::text[]
    when 'bond' then array['broker', 'bank']::text[]
    when 'crypto' then array['broker']::text[]
    when 'fixed_deposit' then array['bank']::text[]
    else null::text[]
  end
  from public.asset_types at where at.id = p_asset_type_id limit 1;
$$;

create or replace function public.is_market_asset_type(p_asset_type_id uuid)
returns boolean
language sql stable set search_path = public
as $$
  select exists (
    select 1 from public.asset_types at
    where at.id = p_asset_type_id
      and at.code in ('stock', 'dividend_stock', 'mutual_fund', 'etf', 'bond', 'crypto')
  );
$$;

create table if not exists public.instrument_types (
  code text primary key,
  name text not null,
  operational_status text not null,
  asset_type_code text not null,
  quantity_scale integer not null default 8,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint instrument_types_code_format check (code ~ '^[a-z][a-z0-9_]*$'),
  constraint instrument_types_status_valid check (operational_status in ('active', 'foundation', 'retired')),
  constraint instrument_types_quantity_scale_valid check (quantity_scale between 0 and 12)
);

insert into public.instrument_types (code, name, operational_status, asset_type_code, quantity_scale)
values
  ('stock', 'Stock', 'active', 'stock', 8),
  ('mutual_fund', 'Mutual Fund', 'active', 'mutual_fund', 8),
  ('etf', 'ETF', 'active', 'etf', 8),
  ('gold', 'Gold', 'active', 'gold', 8),
  ('crypto', 'Crypto', 'foundation', 'crypto', 12),
  ('business_investment', 'Business Investment', 'foundation', 'business_investment', 8)
on conflict (code) do update
set name = excluded.name,
    operational_status = excluded.operational_status,
    asset_type_code = excluded.asset_type_code,
    quantity_scale = excluded.quantity_scale,
    updated_at = timezone('utc', now());

drop trigger if exists trg_instrument_types_updated_at on public.instrument_types;
create trigger trg_instrument_types_updated_at
before update on public.instrument_types
for each row execute function public.set_updated_at();

create table if not exists public.instruments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  instrument_type_code text not null references public.instrument_types(code) on delete restrict,
  asset_type_id uuid not null references public.asset_types(id) on delete restrict,
  name text not null,
  symbol text not null,
  exchange_code text,
  currency_code text not null default 'BDT',
  status text not null default 'active',
  data_quality_status text not null default 'complete',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  archived_at timestamptz,
  constraint instruments_name_not_blank check (length(trim(name)) between 1 and 160),
  constraint instruments_symbol_not_blank check (length(trim(symbol)) between 1 and 40),
  constraint instruments_currency_format check (currency_code ~ '^[A-Z]{3}$'),
  constraint instruments_status_valid check (status in ('active', 'inactive', 'archived')),
  constraint instruments_data_quality_valid check (data_quality_status in ('complete', 'needs_review', 'invalid')),
  constraint instruments_metadata_object check (jsonb_typeof(metadata) = 'object')
);

create unique index if not exists uq_instruments_user_identity
on public.instruments(user_id, instrument_type_code, upper(symbol), currency_code, coalesce(exchange_code, ''));
create index if not exists idx_instruments_user_status on public.instruments(user_id, status);

drop trigger if exists trg_instruments_updated_at on public.instruments;
create trigger trg_instruments_updated_at
before update on public.instruments
for each row execute function public.set_updated_at();

create table if not exists public.positions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  instrument_id uuid not null references public.instruments(id) on delete restrict,
  financial_account_id uuid not null references public.financial_accounts(id) on delete restrict,
  legacy_asset_id uuid not null unique references public.assets(id) on delete restrict,
  cost_basis_method text not null default 'fifo',
  quantity numeric(28,12) not null default 0,
  cost_basis numeric(20,2) not null default 0,
  total_invested_cost numeric(20,2) not null default 0,
  average_cost numeric(28,12) not null default 0,
  market_price numeric(28,12) not null default 0,
  market_value numeric(20,2) not null default 0,
  realized_gain numeric(20,2) not null default 0,
  status text not null default 'open',
  data_quality_status text not null default 'complete',
  opened_on date,
  closed_on date,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint positions_method_valid check (cost_basis_method in ('fifo', 'average_cost')),
  constraint positions_quantity_non_negative check (quantity >= 0),
  constraint positions_cost_basis_non_negative check (cost_basis >= 0),
  constraint positions_invested_non_negative check (total_invested_cost >= 0),
  constraint positions_average_cost_non_negative check (average_cost >= 0),
  constraint positions_market_price_non_negative check (market_price >= 0),
  constraint positions_market_value_non_negative check (market_value >= 0),
  constraint positions_status_valid check (status in ('open', 'closed', 'archived')),
  constraint positions_data_quality_valid check (data_quality_status in ('complete', 'needs_review', 'invalid')),
  constraint positions_state_valid check (
    (status = 'open' and quantity > 0 and closed_on is null)
    or (status in ('closed', 'archived') and quantity = 0)
  )
);

create unique index if not exists uq_positions_holding
on public.positions(user_id, instrument_id, financial_account_id)
where status = 'open';
create index if not exists idx_positions_user_status on public.positions(user_id, status);
create index if not exists idx_positions_instrument on public.positions(instrument_id);

drop trigger if exists trg_positions_updated_at on public.positions;
create trigger trg_positions_updated_at
before update on public.positions
for each row execute function public.set_updated_at();

create table if not exists public.position_lots (
  id uuid primary key default gen_random_uuid(),
  position_id uuid not null references public.positions(id) on delete restrict,
  user_id uuid not null references public.users(id) on delete restrict,
  purchase_date date not null,
  original_quantity numeric(28,12) not null,
  current_quantity numeric(28,12) not null,
  remaining_quantity numeric(28,12) not null,
  unit_cost numeric(28,12) not null,
  fees numeric(20,2) not null default 0,
  taxes numeric(20,2) not null default 0,
  original_cost_basis numeric(20,2) not null,
  remaining_cost_basis numeric(20,2) not null,
  status text not null default 'open',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint position_lots_original_quantity_positive check (original_quantity > 0),
  constraint position_lots_current_quantity_non_negative check (current_quantity >= 0),
  constraint position_lots_remaining_quantity_non_negative check (remaining_quantity >= 0),
  constraint position_lots_unit_cost_non_negative check (unit_cost >= 0),
  constraint position_lots_fees_non_negative check (fees >= 0),
  constraint position_lots_taxes_non_negative check (taxes >= 0),
  constraint position_lots_original_basis_non_negative check (original_cost_basis >= 0),
  constraint position_lots_remaining_basis_non_negative check (remaining_cost_basis >= 0),
  constraint position_lots_status_valid check (status in ('open', 'closed', 'adjusted')),
  constraint position_lots_state_valid check (
    (status in ('open', 'adjusted') and remaining_quantity > 0)
    or (status = 'closed' and remaining_quantity = 0 and remaining_cost_basis = 0)
  )
);

create index if not exists idx_position_lots_fifo
on public.position_lots(position_id, purchase_date, created_at, id)
where remaining_quantity > 0;

drop trigger if exists trg_position_lots_updated_at on public.position_lots;
create trigger trg_position_lots_updated_at
before update on public.position_lots
for each row execute function public.set_updated_at();

create table if not exists public.investment_trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete restrict,
  position_id uuid not null references public.positions(id) on delete restrict,
  trade_type text not null,
  trade_date date not null,
  quantity numeric(28,12) not null,
  unit_price numeric(28,12) not null,
  gross_amount numeric(20,2) not null,
  fees numeric(20,2) not null default 0,
  taxes numeric(20,2) not null default 0,
  net_cash_flow numeric(20,2) not null,
  disposed_cost_basis numeric(20,2),
  realized_gain numeric(20,2),
  cost_basis_method text not null,
  financial_account_id uuid not null references public.financial_accounts(id) on delete restrict,
  transaction_id uuid unique references public.transactions(id) on delete restrict,
  created_at timestamptz not null default timezone('utc', now()),
  constraint investment_trades_type_valid check (trade_type in ('buy', 'sell')),
  constraint investment_trades_quantity_positive check (quantity > 0),
  constraint investment_trades_unit_price_non_negative check (unit_price >= 0),
  constraint investment_trades_gross_non_negative check (gross_amount >= 0),
  constraint investment_trades_fees_non_negative check (fees >= 0),
  constraint investment_trades_taxes_non_negative check (taxes >= 0),
  constraint investment_trades_method_valid check (cost_basis_method in ('fifo', 'average_cost')),
  constraint investment_trades_sell_values check (
    trade_type = 'buy' or (disposed_cost_basis is not null and realized_gain is not null)
  )
);

create index if not exists idx_investment_trades_position_date
on public.investment_trades(position_id, trade_date desc, created_at desc);

alter table public.transactions
  add column if not exists quantity numeric(28,12),
  add column if not exists unit_price numeric(28,12),
  add column if not exists investment_trade_id uuid unique references public.investment_trades(id) on delete restrict;

create table if not exists public.lot_disposals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete restrict,
  trade_id uuid not null references public.investment_trades(id) on delete restrict,
  lot_id uuid not null references public.position_lots(id) on delete restrict,
  quantity numeric(28,12) not null,
  cost_basis numeric(20,2) not null,
  created_at timestamptz not null default timezone('utc', now()),
  constraint lot_disposals_quantity_positive check (quantity > 0),
  constraint lot_disposals_basis_non_negative check (cost_basis >= 0),
  unique(trade_id, lot_id)
);

create index if not exists idx_lot_disposals_lot on public.lot_disposals(lot_id);

create table if not exists public.position_valuations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete restrict,
  position_id uuid not null references public.positions(id) on delete restrict,
  valuation_date date not null,
  market_price numeric(28,12) not null,
  market_value numeric(20,2) not null,
  source text not null default 'manual',
  created_at timestamptz not null default timezone('utc', now()),
  constraint position_valuations_price_non_negative check (market_price >= 0),
  constraint position_valuations_value_non_negative check (market_value >= 0),
  constraint position_valuations_source_valid check (source in ('manual', 'trade', 'migration', 'corporate_action'))
);

create index if not exists idx_position_valuations_position_date
on public.position_valuations(position_id, valuation_date desc, created_at desc);

create table if not exists public.corporate_actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete restrict,
  instrument_id uuid not null references public.instruments(id) on delete restrict,
  position_id uuid references public.positions(id) on delete restrict,
  action_type text not null,
  effective_date date not null,
  status text not null default 'planned',
  ratio_numerator numeric(20,8),
  ratio_denominator numeric(20,8),
  cash_amount numeric(20,2),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  constraint corporate_actions_type_valid check (
    action_type in ('bonus_shares', 'rights_issue', 'stock_split', 'reverse_split', 'cash_dividend', 'stock_dividend')
  ),
  constraint corporate_actions_status_valid check (status in ('planned', 'applied', 'cancelled')),
  constraint corporate_actions_ratio_positive check (
    (ratio_numerator is null and ratio_denominator is null)
    or (ratio_numerator > 0 and ratio_denominator > 0)
  ),
  constraint corporate_actions_cash_non_negative check (cash_amount is null or cash_amount >= 0),
  constraint corporate_actions_metadata_object check (jsonb_typeof(metadata) = 'object')
);

create index if not exists idx_corporate_actions_instrument_date
on public.corporate_actions(instrument_id, effective_date desc);

-- Enforce cross-table ownership and subtype integrity even for privileged callers.
create or replace function public.validate_investment_child_ownership()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_owner uuid;
begin
  if TG_TABLE_NAME = 'positions' then
    select i.user_id into v_owner from public.instruments i where i.id = new.instrument_id;
    if not found or v_owner <> new.user_id then raise exception 'Instrument owner does not match position owner'; end if;
    select fa.user_id into v_owner from public.financial_accounts fa where fa.id = new.financial_account_id;
    if not found or v_owner <> new.user_id then raise exception 'Financial account owner does not match position owner'; end if;
    select a.user_id into v_owner from public.assets a where a.id = new.legacy_asset_id;
    if not found or v_owner <> new.user_id then raise exception 'Asset owner does not match position owner'; end if;
  elsif TG_TABLE_NAME = 'position_lots' then
    select p.user_id into v_owner from public.positions p where p.id = new.position_id;
    if not found or v_owner <> new.user_id then raise exception 'Lot owner does not match position owner'; end if;
  elsif TG_TABLE_NAME in ('investment_trades', 'position_valuations') then
    select p.user_id into v_owner from public.positions p where p.id = new.position_id;
    if not found or v_owner <> new.user_id then raise exception 'Position child owner does not match position owner'; end if;
  elsif TG_TABLE_NAME = 'lot_disposals' then
    select t.user_id into v_owner from public.investment_trades t where t.id = new.trade_id;
    if not found or v_owner <> new.user_id then raise exception 'Disposal owner does not match trade owner'; end if;
    select l.user_id into v_owner from public.position_lots l where l.id = new.lot_id;
    if not found or v_owner <> new.user_id then raise exception 'Disposal owner does not match lot owner'; end if;
  elsif TG_TABLE_NAME = 'corporate_actions' then
    select i.user_id into v_owner from public.instruments i where i.id = new.instrument_id;
    if not found or v_owner <> new.user_id then raise exception 'Corporate action owner does not match instrument owner'; end if;
    if new.position_id is not null and not exists (
      select 1 from public.positions p where p.id = new.position_id and p.user_id = new.user_id and p.instrument_id = new.instrument_id
    ) then raise exception 'Corporate action position does not match its instrument and owner'; end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_positions_validate_owner on public.positions;
create trigger trg_positions_validate_owner before insert or update of user_id, instrument_id, financial_account_id, legacy_asset_id
on public.positions for each row execute function public.validate_investment_child_ownership();
drop trigger if exists trg_position_lots_validate_owner on public.position_lots;
create trigger trg_position_lots_validate_owner before insert or update of user_id, position_id
on public.position_lots for each row execute function public.validate_investment_child_ownership();
drop trigger if exists trg_investment_trades_validate_owner on public.investment_trades;
create trigger trg_investment_trades_validate_owner before insert or update of user_id, position_id
on public.investment_trades for each row execute function public.validate_investment_child_ownership();
drop trigger if exists trg_lot_disposals_validate_owner on public.lot_disposals;
create trigger trg_lot_disposals_validate_owner before insert or update of user_id, trade_id, lot_id
on public.lot_disposals for each row execute function public.validate_investment_child_ownership();
drop trigger if exists trg_position_valuations_validate_owner on public.position_valuations;
create trigger trg_position_valuations_validate_owner before insert or update of user_id, position_id
on public.position_valuations for each row execute function public.validate_investment_child_ownership();
drop trigger if exists trg_corporate_actions_validate_owner on public.corporate_actions;
create trigger trg_corporate_actions_validate_owner before insert or update of user_id, instrument_id, position_id
on public.corporate_actions for each row execute function public.validate_investment_child_ownership();

revoke all on function public.validate_investment_child_ownership() from public;

-- Permit only the canonical engine to project Position values into legacy assets.
create or replace function public.sync_asset_cost_basis_legacy()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_is_market_asset boolean := false;
begin
  if current_setting('wealth_os.investment_engine_sync', true) = 'on' then return new; end if;
  if new.asset_type_id is not null then v_is_market_asset := public.is_market_asset_type(new.asset_type_id); end if;
  if v_is_market_asset then
    if new.quantity is null or new.quantity <= 0 then raise exception 'Market assets require quantity greater than zero'; end if;
    if new.unit_cost is null or new.unit_cost < 0 then raise exception 'Market assets require unit_cost greater than or equal to zero'; end if;
    if new.market_price is null or new.market_price < 0 then raise exception 'Market assets require market_price greater than or equal to zero'; end if;
    new.purchase_price = round((new.quantity * new.unit_cost)::numeric, 2);
    new.acquisition_costs = 0;
    new.purchase_value = new.purchase_price;
    new.current_value = round((new.quantity * new.market_price)::numeric, 2);
    return new;
  end if;
  if new.purchase_price is null then new.purchase_price = coalesce(new.purchase_value, 0); end if;
  if new.acquisition_costs is null then new.acquisition_costs = 0; end if;
  if coalesce(new.purchase_price, 0) = 0 and coalesce(new.purchase_value, 0) > 0 and coalesce(new.acquisition_costs, 0) = 0 then
    new.purchase_price = new.purchase_value;
  end if;
  new.purchase_value = coalesce(new.purchase_price, 0) + coalesce(new.acquisition_costs, 0);
  return new;
end;
$$;

create or replace function public.prevent_wallet_funded_asset_edit_drift()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_is_market_asset boolean := false;
begin
  if current_setting('wealth_os.investment_engine_sync', true) = 'on' then return new; end if;
  if exists (select 1 from public.positions p where p.legacy_asset_id = old.id and p.data_quality_status = 'complete') then
    if new.asset_type_id is distinct from old.asset_type_id
       or new.custody_wallet_id is distinct from old.custody_wallet_id
       or new.name is distinct from old.name
       or new.purchase_date is distinct from old.purchase_date
       or new.purchase_price is distinct from old.purchase_price
       or new.acquisition_costs is distinct from old.acquisition_costs
       or new.purchase_value is distinct from old.purchase_value
       or new.total_cost_basis is distinct from old.total_cost_basis
       or new.current_value is distinct from old.current_value
       or new.quantity is distinct from old.quantity
       or new.unit_cost is distinct from old.unit_cost
       or new.market_price is distinct from old.market_price
       or new.status is distinct from old.status
       or new.acquisition_mode is distinct from old.acquisition_mode then
      raise exception 'Position-linked asset accounting fields are managed by the Investment Engine';
    end if;
    return new;
  end if;
  if old.asset_type_id is not null then v_is_market_asset := public.is_market_asset_type(old.asset_type_id); end if;
  if old.acquisition_mode = 'wallet_funded' then
    if new.asset_type_id is distinct from old.asset_type_id
       or new.name is distinct from old.name
       or new.purchase_date is distinct from old.purchase_date
       or new.purchase_price is distinct from old.purchase_price
       or new.acquisition_costs is distinct from old.acquisition_costs
       or new.purchase_value is distinct from old.purchase_value
       or new.risk_level is distinct from old.risk_level
       or new.acquisition_mode is distinct from old.acquisition_mode
       or (v_is_market_asset and new.quantity is distinct from old.quantity)
       or (v_is_market_asset and new.unit_cost is distinct from old.unit_cost) then
      raise exception 'wallet_funded assets can only edit current value, market price, notes, tags, status, and custody wallet; quantity and cost basis stay tied to the purchase transaction';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.sync_position_asset_projection(p_position_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare v_position public.positions%rowtype;
begin
  select * into v_position from public.positions where id = p_position_id;
  if not found then raise exception 'Position not found'; end if;
  perform set_config('wealth_os.investment_engine_sync', 'on', true);
  update public.assets
  set quantity = v_position.quantity,
      unit_cost = v_position.average_cost,
      market_price = v_position.market_price,
      purchase_price = v_position.total_invested_cost,
      acquisition_costs = 0,
      purchase_value = v_position.total_invested_cost,
      total_cost_basis = v_position.total_invested_cost,
      current_value = v_position.market_value,
      status = case when v_position.status = 'closed' then 'sold'::public.asset_status else 'active'::public.asset_status end
  where id = v_position.legacy_asset_id;
  perform set_config('wealth_os.investment_engine_sync', 'off', true);
end;
$$;

revoke all on function public.sync_position_asset_projection(uuid) from public;

create or replace function public.protect_investment_transaction()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_setting('wealth_os.account_deletion', true) = 'on' then
    if TG_OP = 'DELETE' then return old; end if;
    return new;
  end if;
  if TG_OP in ('UPDATE', 'DELETE') and old.investment_trade_id is not null then
    raise exception 'Investment Engine transactions are immutable; reverse through a governed future workflow';
  end if;
  if TG_OP in ('INSERT', 'UPDATE')
     and new.transaction_type in ('buy', 'sell', 'asset_purchase', 'asset_sale')
     and new.investment_trade_id is null
     and exists (
       select 1 from public.positions p
       where p.legacy_asset_id = new.asset_id and p.data_quality_status = 'complete'
     ) then
    raise exception 'Position-linked investment trades must use the Investment Engine';
  end if;
  if TG_OP = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists trg_transactions_protect_investment_trade on public.transactions;
create trigger trg_transactions_protect_investment_trade
before insert or update or delete on public.transactions
for each row execute function public.protect_investment_transaction();

revoke all on function public.protect_investment_transaction() from public;

create or replace function public.investment_amount(p_value text, p_field text, p_allow_zero boolean default false)
returns numeric
language plpgsql immutable
set search_path = public
as $$
declare v_amount numeric(20,2);
begin
  if p_value is null or trim(p_value) = '' then raise exception '% is required', p_field; end if;
  begin v_amount := p_value::numeric(20,2); exception when invalid_text_representation or numeric_value_out_of_range then raise exception '% is invalid', p_field; end;
  if (p_allow_zero and v_amount < 0) or (not p_allow_zero and v_amount <= 0) then raise exception '% must be %', p_field, case when p_allow_zero then 'zero or greater' else 'greater than zero' end; end if;
  return v_amount;
end;
$$;

create or replace function public.investment_quantity(p_value text, p_field text)
returns numeric
language plpgsql immutable
set search_path = public
as $$
declare v_quantity numeric(28,12);
begin
  if p_value is null or trim(p_value) = '' then raise exception '% is required', p_field; end if;
  begin v_quantity := p_value::numeric(28,12); exception when invalid_text_representation or numeric_value_out_of_range then raise exception '% is invalid', p_field; end;
  if v_quantity <= 0 then raise exception '% must be greater than zero', p_field; end if;
  return v_quantity;
end;
$$;

revoke all on function public.investment_amount(text, text, boolean) from public;
revoke all on function public.investment_quantity(text, text) from public;

create or replace function public.execute_investment_buy(p_buy jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := public.current_app_user_id();
  v_position public.positions%rowtype;
  v_type public.instrument_types%rowtype;
  v_instrument_id uuid;
  v_asset_type_id uuid;
  v_asset_id uuid;
  v_position_id uuid;
  v_funding_account_id uuid;
  v_custody_account_id uuid;
  v_funding_wallet_id uuid;
  v_custody_wallet_id uuid;
  v_custody_wallet_type text;
  v_name text;
  v_symbol text;
  v_exchange text;
  v_trade_date date;
  v_quantity numeric(28,12);
  v_unit_price numeric(28,12);
  v_fees numeric(20,2);
  v_taxes numeric(20,2);
  v_market_price numeric(28,12);
  v_gross numeric(20,2);
  v_total_cost numeric(20,2);
  v_balance numeric(20,2);
  v_method text;
  v_trade_id uuid;
  v_transaction_id uuid;
begin
  if v_user_id is null then raise exception 'Authenticated application user is required'; end if;
  if p_buy is null or jsonb_typeof(p_buy) <> 'object' then raise exception 'Buy payload must be a JSON object'; end if;
  v_quantity := public.investment_quantity(p_buy ->> 'quantity', 'Quantity');
  v_unit_price := public.investment_quantity(p_buy ->> 'unitPrice', 'Unit price');
  v_fees := public.investment_amount(coalesce(p_buy ->> 'fees', '0'), 'Fees', true);
  v_taxes := public.investment_amount(coalesce(p_buy ->> 'taxes', '0'), 'Taxes', true);
  v_market_price := public.investment_quantity(coalesce(p_buy ->> 'marketPrice', p_buy ->> 'unitPrice'), 'Market price');
  v_gross := round(v_quantity * v_unit_price, 2);
  v_total_cost := v_gross + v_fees + v_taxes;
  begin v_trade_date := (p_buy ->> 'tradeDate')::date; exception when others then raise exception 'Trade date is invalid'; end;
  if v_trade_date is null then raise exception 'Trade date is required'; end if;
  begin v_funding_account_id := (p_buy ->> 'fundingAccountId')::uuid; exception when others then raise exception 'Funding account is invalid'; end;
  select fa.legacy_wallet_id into v_funding_wallet_id from public.financial_accounts fa
  where fa.id = v_funding_account_id and fa.user_id = v_user_id and fa.status = 'active';
  if not found or v_funding_wallet_id is null then raise exception 'Funding account is unavailable'; end if;
  perform 1 from public.wallets where id = v_funding_wallet_id for update;
  select current_balance into v_balance from public.wallet_balances where wallet_id = v_funding_wallet_id;
  if v_balance is null or v_balance < v_total_cost then raise exception 'Insufficient funds. Available: %, required: %', coalesce(v_balance, 0), v_total_cost; end if;

  if nullif(p_buy ->> 'positionId', '') is not null then
    begin v_position_id := (p_buy ->> 'positionId')::uuid; exception when others then raise exception 'Position is invalid'; end;
    select * into v_position from public.positions where id = v_position_id and user_id = v_user_id and status = 'open' for update;
    if not found then raise exception 'Open position not found'; end if;
    v_instrument_id := v_position.instrument_id;
    v_method := v_position.cost_basis_method;
    if v_position.data_quality_status <> 'complete' then raise exception 'Position requires remediation before trading'; end if;
    if v_trade_date < coalesce((select max(t.trade_date) from public.investment_trades t where t.position_id = v_position_id), v_position.opened_on) then
      raise exception 'Trade date cannot precede the latest governed position activity';
    end if;
  else
    select * into v_type from public.instrument_types where code = lower(trim(coalesce(p_buy ->> 'instrumentType', '')));
    if not found or v_type.operational_status <> 'active' then raise exception 'Unsupported operational instrument type'; end if;
    v_name := trim(coalesce(p_buy ->> 'name', ''));
    v_symbol := upper(trim(coalesce(p_buy ->> 'symbol', '')));
    v_exchange := nullif(upper(trim(coalesce(p_buy ->> 'exchangeCode', ''))), '');
    if length(v_name) not between 1 and 160 then raise exception 'Instrument name must contain between 1 and 160 characters'; end if;
    if length(v_symbol) not between 1 and 40 then raise exception 'Symbol must contain between 1 and 40 characters'; end if;
    v_method := lower(trim(coalesce(p_buy ->> 'costBasisMethod', 'fifo')));
    if v_method not in ('fifo', 'average_cost') then raise exception 'Cost basis method must be FIFO or Average Cost'; end if;
    begin v_custody_account_id := (p_buy ->> 'custodyAccountId')::uuid; exception when others then raise exception 'Custody account is invalid'; end;
    select fa.legacy_wallet_id, w.wallet_type::text
      into v_custody_wallet_id, v_custody_wallet_type
    from public.financial_accounts fa
    join public.wallets w on w.id = fa.legacy_wallet_id
    where fa.id = v_custody_account_id and fa.user_id = v_user_id and fa.status = 'active';
    if not found or v_custody_wallet_id is null then raise exception 'Custody account is unavailable'; end if;
    if v_type.code in ('stock', 'mutual_fund', 'etf') and v_custody_wallet_type <> 'broker' then
      raise exception 'This instrument requires a Broker Account for custody';
    end if;
    select id into v_asset_type_id from public.asset_types where code = v_type.asset_type_code and status::text = 'active';
    if not found then raise exception 'Asset projection type is unavailable'; end if;
    insert into public.instruments (user_id, instrument_type_code, asset_type_id, name, symbol, exchange_code, currency_code)
    values (v_user_id, v_type.code, v_asset_type_id, v_name, v_symbol, v_exchange, 'BDT')
    on conflict do nothing;
    select id into v_instrument_id from public.instruments
    where user_id = v_user_id and instrument_type_code = v_type.code
      and upper(symbol) = v_symbol and currency_code = 'BDT'
      and coalesce(exchange_code, '') = coalesce(v_exchange, '');
    if v_instrument_id is null then raise exception 'Unable to resolve instrument identity'; end if;
    if exists (select 1 from public.positions where user_id = v_user_id and instrument_id = v_instrument_id and financial_account_id = v_custody_account_id and status = 'open') then
      raise exception 'An open position already exists; add the lot to that position';
    end if;
    perform set_config('wealth_os.investment_engine_sync', 'on', true);
    insert into public.assets (
      user_id, asset_type_id, acquisition_mode, custody_wallet_id, name, purchase_date,
      purchase_price, acquisition_costs, purchase_value, total_cost_basis, current_value,
      quantity, unit_cost, market_price, status, risk_level, notes, tags
    ) values (
      v_user_id, v_asset_type_id, 'wallet_funded', v_custody_wallet_id, v_name, v_trade_date,
      v_total_cost, 0, v_total_cost, v_total_cost, round(v_quantity * v_market_price, 2),
      v_quantity, v_total_cost / v_quantity, v_market_price, 'active', 'medium', '', 'investment-engine'
    ) returning id into v_asset_id;
    perform set_config('wealth_os.investment_engine_sync', 'off', true);
    insert into public.positions (
      user_id, instrument_id, financial_account_id, legacy_asset_id, cost_basis_method,
      quantity, cost_basis, total_invested_cost, average_cost, market_price, market_value,
      realized_gain, status, opened_on
    ) values (
      v_user_id, v_instrument_id, v_custody_account_id, v_asset_id, v_method,
      v_quantity, v_total_cost, v_total_cost, v_total_cost / v_quantity, v_market_price,
      round(v_quantity * v_market_price, 2), 0, 'open', v_trade_date
    ) returning id into v_position_id;
    select * into v_position from public.positions where id = v_position_id;
  end if;

  insert into public.investment_trades (
    user_id, position_id, trade_type, trade_date, quantity, unit_price, gross_amount,
    fees, taxes, net_cash_flow, cost_basis_method, financial_account_id
  ) values (
    v_user_id, v_position_id, 'buy', v_trade_date, v_quantity, v_unit_price, v_gross,
    v_fees, v_taxes, -v_total_cost, v_method, v_funding_account_id
  ) returning id into v_trade_id;
  insert into public.transactions (
    user_id, wallet_id, asset_id, transaction_date, transaction_type, amount,
    quantity, unit_price, fee, tax, investment_trade_id, description
  ) values (
    v_user_id, v_funding_wallet_id, v_position.legacy_asset_id, v_trade_date, 'buy', v_gross,
    v_quantity, v_unit_price, v_fees, v_taxes, v_trade_id, 'Investment buy'
  ) returning id into v_transaction_id;
  update public.investment_trades set transaction_id = v_transaction_id where id = v_trade_id;
  insert into public.position_lots (
    position_id, user_id, purchase_date, original_quantity, current_quantity,
    remaining_quantity, unit_cost, fees, taxes, original_cost_basis, remaining_cost_basis
  ) values (
    v_position_id, v_user_id, v_trade_date, v_quantity, v_quantity,
    v_quantity, v_unit_price, v_fees, v_taxes, v_total_cost, v_total_cost
  );

  if v_position.id is not null and v_asset_id is null then
    update public.positions
    set quantity = quantity + v_quantity,
        cost_basis = cost_basis + v_total_cost,
        total_invested_cost = total_invested_cost + v_total_cost,
        average_cost = (cost_basis + v_total_cost) / (quantity + v_quantity),
        market_price = v_market_price,
        market_value = round((quantity + v_quantity) * v_market_price, 2),
        opened_on = least(opened_on, v_trade_date)
    where id = v_position_id;
  end if;
  perform public.sync_position_asset_projection(v_position_id);
  insert into public.position_valuations (user_id, position_id, valuation_date, market_price, market_value, source)
  select v_user_id, id, v_trade_date, market_price, market_value, 'trade' from public.positions where id = v_position_id;
  return v_position_id;
end;
$$;

create or replace function public.execute_investment_sell(p_sell jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := public.current_app_user_id();
  v_position public.positions%rowtype;
  v_lot public.position_lots%rowtype;
  v_position_id uuid;
  v_account_id uuid;
  v_wallet_id uuid;
  v_trade_date date;
  v_quantity numeric(28,12);
  v_unit_price numeric(28,12);
  v_fees numeric(20,2);
  v_taxes numeric(20,2);
  v_gross numeric(20,2);
  v_net numeric(20,2);
  v_disposed_basis numeric(20,2) := 0;
  v_target_basis numeric(20,2);
  v_remaining_sale numeric(28,12);
  v_lot_qty numeric(28,12);
  v_lot_basis numeric(20,2);
  v_allocated_qty numeric(28,12) := 0;
  v_allocated_basis numeric(20,2) := 0;
  v_last_lot_id uuid;
  v_allocation_lot_ids uuid[] := '{}'::uuid[];
  v_allocation_quantities numeric[] := '{}'::numeric[];
  v_allocation_basis numeric[] := '{}'::numeric[];
  v_allocation_index integer;
  v_trade_id uuid;
  v_transaction_id uuid;
  v_new_quantity numeric(28,12);
  v_new_basis numeric(20,2);
  v_realized numeric(20,2);
begin
  if v_user_id is null then raise exception 'Authenticated application user is required'; end if;
  if p_sell is null or jsonb_typeof(p_sell) <> 'object' then raise exception 'Sell payload must be a JSON object'; end if;
  begin v_position_id := (p_sell ->> 'positionId')::uuid; exception when others then raise exception 'Position is invalid'; end;
  begin v_account_id := (p_sell ->> 'destinationAccountId')::uuid; exception when others then raise exception 'Destination account is invalid'; end;
  select legacy_wallet_id into v_wallet_id from public.financial_accounts
  where id = v_account_id and user_id = v_user_id and status = 'active';
  if not found or v_wallet_id is null then raise exception 'Destination account is unavailable'; end if;
  perform 1 from public.wallets where id = v_wallet_id for update;
  select * into v_position from public.positions where id = v_position_id and user_id = v_user_id and status = 'open' for update;
  if not found then raise exception 'Open position not found'; end if;
  if v_position.data_quality_status <> 'complete' then raise exception 'Position requires remediation before trading'; end if;
  v_quantity := public.investment_quantity(p_sell ->> 'quantity', 'Quantity');
  if v_quantity > v_position.quantity then raise exception 'Sell quantity exceeds the open position'; end if;
  v_unit_price := public.investment_quantity(p_sell ->> 'unitPrice', 'Unit price');
  v_fees := public.investment_amount(coalesce(p_sell ->> 'fees', '0'), 'Fees', true);
  v_taxes := public.investment_amount(coalesce(p_sell ->> 'taxes', '0'), 'Taxes', true);
  v_gross := round(v_quantity * v_unit_price, 2);
  v_net := v_gross - v_fees - v_taxes;
  if v_net < 0 then raise exception 'Fees and taxes cannot exceed sale proceeds'; end if;
  begin v_trade_date := (p_sell ->> 'tradeDate')::date; exception when others then raise exception 'Trade date is invalid'; end;
  if v_trade_date is null or v_trade_date < v_position.opened_on then raise exception 'Trade date is invalid'; end if;
  if v_trade_date < coalesce((select max(t.trade_date) from public.investment_trades t where t.position_id = v_position_id), v_position.opened_on) then
    raise exception 'Trade date cannot precede the latest governed position activity';
  end if;

  if v_position.cost_basis_method = 'fifo' then
    v_remaining_sale := v_quantity;
    for v_lot in
      select * from public.position_lots
      where position_id = v_position_id and remaining_quantity > 0
      order by purchase_date, created_at, id for update
    loop
      exit when v_remaining_sale <= 0;
      v_lot_qty := least(v_lot.remaining_quantity, v_remaining_sale);
      v_lot_basis := case when v_lot_qty = v_lot.remaining_quantity then v_lot.remaining_cost_basis
        else round(v_lot.remaining_cost_basis * v_lot_qty / v_lot.remaining_quantity, 2) end;
      v_disposed_basis := v_disposed_basis + v_lot_basis;
      v_remaining_sale := v_remaining_sale - v_lot_qty;
      v_allocation_lot_ids := array_append(v_allocation_lot_ids, v_lot.id);
      v_allocation_quantities := array_append(v_allocation_quantities, v_lot_qty);
      v_allocation_basis := array_append(v_allocation_basis, v_lot_basis);
      update public.position_lots
      set current_quantity = remaining_quantity - v_lot_qty,
          remaining_quantity = remaining_quantity - v_lot_qty,
          remaining_cost_basis = remaining_cost_basis - v_lot_basis,
          status = case when remaining_quantity - v_lot_qty = 0 then 'closed' else status end
      where id = v_lot.id;
    end loop;
  else
    v_target_basis := case when v_quantity = v_position.quantity then v_position.cost_basis
      else round(v_position.cost_basis * v_quantity / v_position.quantity, 2) end;
    select id into v_last_lot_id from public.position_lots
    where position_id = v_position_id and remaining_quantity > 0
    order by purchase_date desc, created_at desc, id desc limit 1;
    for v_lot in
      select * from public.position_lots
      where position_id = v_position_id and remaining_quantity > 0
      order by purchase_date, created_at, id for update
    loop
      if v_lot.id = v_last_lot_id then
        v_lot_qty := v_quantity - v_allocated_qty;
        v_lot_basis := v_target_basis - v_allocated_basis;
      else
        v_lot_qty := round(v_quantity * v_lot.remaining_quantity / v_position.quantity, 12);
        v_lot_basis := case when v_position.cost_basis = 0 then 0
          else round(v_target_basis * v_lot.remaining_cost_basis / v_position.cost_basis, 2) end;
      end if;
      v_lot_qty := greatest(0, least(v_lot_qty, v_lot.remaining_quantity));
      v_lot_basis := greatest(0, least(v_lot_basis, v_lot.remaining_cost_basis));
      if v_lot_qty = 0 then continue; end if;
      v_allocated_qty := v_allocated_qty + v_lot_qty;
      v_allocated_basis := v_allocated_basis + v_lot_basis;
      v_allocation_lot_ids := array_append(v_allocation_lot_ids, v_lot.id);
      v_allocation_quantities := array_append(v_allocation_quantities, v_lot_qty);
      v_allocation_basis := array_append(v_allocation_basis, v_lot_basis);
      update public.position_lots
      set current_quantity = remaining_quantity - v_lot_qty,
          remaining_quantity = remaining_quantity - v_lot_qty,
          remaining_cost_basis = remaining_cost_basis - v_lot_basis,
          status = case when remaining_quantity - v_lot_qty = 0 then 'closed' else status end
      where id = v_lot.id;
    end loop;
    v_disposed_basis := v_target_basis;
  end if;
  if coalesce(array_length(v_allocation_lot_ids, 1), 0) = 0
     or abs((select coalesce(sum(x), 0) from unnest(v_allocation_quantities) x) - v_quantity) > 0.000000000001 then
    raise exception 'Unable to allocate the requested sale quantity to open lots';
  end if;
  select coalesce(sum(x), 0)::numeric(20,2) into v_disposed_basis
  from unnest(v_allocation_basis) x;
  v_realized := v_net - v_disposed_basis;

  insert into public.investment_trades (
    user_id, position_id, trade_type, trade_date, quantity, unit_price, gross_amount,
    fees, taxes, net_cash_flow, disposed_cost_basis, realized_gain, cost_basis_method, financial_account_id
  ) values (
    v_user_id, v_position_id, 'sell', v_trade_date, v_quantity, v_unit_price, v_gross,
    v_fees, v_taxes, v_net, v_disposed_basis, v_realized, v_position.cost_basis_method, v_account_id
  ) returning id into v_trade_id;

  for v_allocation_index in 1..array_length(v_allocation_lot_ids, 1) loop
    insert into public.lot_disposals (user_id, trade_id, lot_id, quantity, cost_basis)
    values (
      v_user_id, v_trade_id, v_allocation_lot_ids[v_allocation_index],
      v_allocation_quantities[v_allocation_index], v_allocation_basis[v_allocation_index]
    );
  end loop;

  insert into public.transactions (
    user_id, wallet_id, asset_id, transaction_date, transaction_type, amount,
    quantity, unit_price, fee, tax, investment_trade_id, description
  ) values (
    v_user_id, v_wallet_id, v_position.legacy_asset_id, v_trade_date, 'sell', v_gross,
    v_quantity, v_unit_price, v_fees, v_taxes, v_trade_id, 'Investment sell'
  ) returning id into v_transaction_id;
  update public.investment_trades set transaction_id = v_transaction_id where id = v_trade_id;

  v_new_quantity := v_position.quantity - v_quantity;
  v_new_basis := v_position.cost_basis - v_disposed_basis;
  update public.positions
  set quantity = v_new_quantity,
      cost_basis = v_new_basis,
      average_cost = case when v_new_quantity > 0 then v_new_basis / v_new_quantity else 0 end,
      market_price = v_unit_price,
      market_value = round(v_new_quantity * v_unit_price, 2),
      realized_gain = realized_gain + v_realized,
      status = case when v_new_quantity = 0 then 'closed' else 'open' end,
      closed_on = case when v_new_quantity = 0 then v_trade_date else null end
  where id = v_position_id;
  perform public.sync_position_asset_projection(v_position_id);
  insert into public.position_valuations (user_id, position_id, valuation_date, market_price, market_value, source)
  select v_user_id, id, v_trade_date, market_price, market_value, 'trade' from public.positions where id = v_position_id;
  return v_trade_id;
end;
$$;

create or replace function public.update_position_market_price(p_position_id uuid, p_market_price numeric, p_valuation_date date default current_date)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare v_user_id uuid := public.current_app_user_id(); v_value numeric(20,2); v_position public.positions%rowtype;
begin
  if p_market_price is null or p_market_price < 0 then raise exception 'Market price must be zero or greater'; end if;
  if p_valuation_date is null then raise exception 'Valuation date is required'; end if;
  select * into v_position from public.positions
  where id = p_position_id and user_id = v_user_id and status = 'open' and data_quality_status = 'complete'
  for update;
  if not found then raise exception 'Open position not found'; end if;
  if p_valuation_date < coalesce((select max(v.valuation_date) from public.position_valuations v where v.position_id = p_position_id), p_valuation_date) then
    raise exception 'Valuation date cannot precede the latest position valuation';
  end if;
  update public.positions
  set market_price = p_market_price, market_value = round(quantity * p_market_price, 2)
  where id = p_position_id
  returning market_value into v_value;
  perform public.sync_position_asset_projection(p_position_id);
  insert into public.position_valuations (user_id, position_id, valuation_date, market_price, market_value, source)
  values (v_user_id, p_position_id, p_valuation_date, p_market_price, v_value, 'manual');
  return p_position_id;
end;
$$;

revoke all on function public.execute_investment_buy(jsonb) from public;
revoke all on function public.execute_investment_sell(jsonb) from public;
revoke all on function public.update_position_market_price(uuid, numeric, date) from public;
grant execute on function public.execute_investment_buy(jsonb) to authenticated;
grant execute on function public.execute_investment_sell(jsonb) to authenticated;
grant execute on function public.update_position_market_price(uuid, numeric, date) to authenticated;

-- Extend the existing governed account-deletion lifecycle for Contracts and Investments.
create or replace function public.delete_current_user_account(deletion_source text default 'settings_security_privacy')
returns table (deleted_user_id uuid, deleted_auth_user_id uuid, deleted_at timestamptz)
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_user_id uuid;
  v_auth_user_id uuid := auth.uid();
  v_email text;
  v_deleted_at timestamptz := timezone('utc', now());
  v_source text := coalesce(nullif(trim(deletion_source), ''), 'settings_security_privacy');
  v_table record;
begin
  if v_auth_user_id is null then raise exception 'Authenticated session is required'; end if;
  select u.id, u.email into v_user_id, v_email from public.users u
  where u.auth_user_id = v_auth_user_id limit 1;
  if v_user_id is null then raise exception 'Application user profile not found'; end if;

  if to_regclass('public.deleted_accounts_audit') is not null then
    insert into public.deleted_accounts_audit (email_hash, deletion_source)
    values (case when nullif(trim(coalesce(v_email, '')), '') is null then null else md5(lower(trim(v_email))) end, v_source);
  end if;

  perform set_config('wealth_os.account_deletion', 'on', true);

  delete from public.lot_disposals where user_id = v_user_id;
  delete from public.position_valuations where user_id = v_user_id;
  update public.investment_trades set transaction_id = null where user_id = v_user_id;
  update public.transactions set investment_trade_id = null where user_id = v_user_id and investment_trade_id is not null;
  delete from public.investment_trades where user_id = v_user_id;
  delete from public.position_lots where user_id = v_user_id;
  delete from public.corporate_actions where user_id = v_user_id;
  delete from public.positions where user_id = v_user_id;
  delete from public.instruments where user_id = v_user_id;

  delete from public.contract_schedule_entries s using public.contracts c
  where s.contract_id = c.id and c.user_id = v_user_id;
  delete from public.contract_state_history where user_id = v_user_id;
  delete from public.contract_valuations where user_id = v_user_id;
  delete from public.contracts where user_id = v_user_id;

  if to_regclass('public.recurring_rule_runs') is not null then delete from public.recurring_rule_runs where user_id = v_user_id; end if;
  if to_regclass('public.budget_lines') is not null then delete from public.budget_lines where user_id = v_user_id; end if;
  if to_regclass('public.budget_periods') is not null then delete from public.budget_periods where user_id = v_user_id; end if;
  if to_regclass('public.expense_allocation_lines') is not null then delete from public.expense_allocation_lines where user_id = v_user_id; end if;
  if to_regclass('public.expense_allocations') is not null then delete from public.expense_allocations where user_id = v_user_id; end if;
  if to_regclass('public.documents') is not null then delete from public.documents where user_id = v_user_id; end if;
  if to_regclass('public.notifications') is not null then delete from public.notifications where user_id = v_user_id; end if;
  if to_regclass('public.recurring_rules') is not null then delete from public.recurring_rules where user_id = v_user_id; end if;
  if to_regclass('public.asset_income_events') is not null then delete from public.asset_income_events where user_id = v_user_id; end if;

  for v_table in
    select c.table_name
    from information_schema.columns c
    join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
    where c.table_schema = 'public' and t.table_type = 'BASE TABLE' and c.column_name = 'user_id'
      and c.table_name not in (
        'users','wallets','assets','transactions','goals','budget_lines','budget_periods',
        'recurring_rules','recurring_rule_runs','expense_allocations','expense_allocation_lines',
        'documents','notifications','asset_income_events','contracts','contract_state_history',
        'contract_valuations','instruments','positions','position_lots','investment_trades',
        'lot_disposals','position_valuations','corporate_actions'
      )
    group by c.table_name order by c.table_name
  loop
    execute format('delete from public.%I where user_id = $1', v_table.table_name) using v_user_id;
  end loop;

  delete from public.transactions where user_id = v_user_id;
  delete from public.goals where user_id = v_user_id;
  delete from public.assets where user_id = v_user_id;
  delete from public.wallets where user_id = v_user_id;
  delete from public.users where id = v_user_id;
  delete from auth.users where id = v_auth_user_id;

  deleted_user_id := v_user_id;
  deleted_auth_user_id := v_auth_user_id;
  deleted_at := v_deleted_at;
  return next;
end;
$$;

revoke all on function public.delete_current_user_account(text) from public;
grant execute on function public.delete_current_user_account(text) to authenticated;

-- Link complete legacy quantity-aware holdings without inventing quantities or prices.
with candidates as (
  select a.*, at.code as asset_type_code,
    case when at.code = 'dividend_stock' then 'stock' else at.code end as instrument_type_code
  from public.assets a
  join public.users u on u.id = a.user_id
  join public.asset_types at on at.id = a.asset_type_id
  where at.code in ('stock', 'dividend_stock', 'mutual_fund', 'gold', 'crypto', 'business_investment')
    and a.status::text = 'active'
    and a.quantity > 0 and a.unit_cost is not null and a.unit_cost > 0 and a.market_price is not null and a.market_price >= 0
    and not exists (select 1 from public.positions p where p.legacy_asset_id = a.id)
), inserted_instruments as (
  insert into public.instruments (user_id, instrument_type_code, asset_type_id, name, symbol, currency_code, data_quality_status)
  select c.user_id, c.instrument_type_code, c.asset_type_id, c.name, 'LEGACY-' || upper(substr(c.id::text, 1, 8)), 'BDT', 'needs_review'
  from candidates c
  on conflict do nothing
  returning id
)
select count(*) from inserted_instruments;

insert into public.positions (
  user_id, instrument_id, financial_account_id, legacy_asset_id, cost_basis_method,
  quantity, cost_basis, total_invested_cost, average_cost, market_price, market_value,
  status, data_quality_status, opened_on
)
select a.user_id, i.id, fa.id, a.id, 'fifo', a.quantity,
  round(a.quantity * a.unit_cost, 2), coalesce(a.total_cost_basis, a.purchase_value, round(a.quantity * a.unit_cost, 2)),
  a.unit_cost, a.market_price, round(a.quantity * a.market_price, 2),
  'open', 'needs_review', a.purchase_date
from public.assets a
join public.asset_types at on at.id = a.asset_type_id
join public.instruments i on i.user_id = a.user_id and i.symbol = 'LEGACY-' || upper(substr(a.id::text, 1, 8))
join public.financial_accounts fa on fa.legacy_wallet_id = a.custody_wallet_id and fa.user_id = a.user_id
where at.code in ('stock', 'dividend_stock', 'mutual_fund', 'gold', 'crypto', 'business_investment')
  and a.status::text = 'active'
  and a.quantity > 0 and a.unit_cost is not null and a.unit_cost > 0 and a.market_price is not null
on conflict (legacy_asset_id) do nothing;

insert into public.position_lots (
  position_id, user_id, purchase_date, original_quantity, current_quantity, remaining_quantity,
  unit_cost, fees, taxes, original_cost_basis, remaining_cost_basis, status
)
select p.id, p.user_id, coalesce(p.opened_on, current_date), p.quantity, p.quantity, p.quantity,
  p.average_cost, 0, 0, p.cost_basis, p.cost_basis, 'open'
from public.positions p
where p.data_quality_status = 'needs_review'
  and not exists (select 1 from public.position_lots l where l.position_id = p.id);

insert into public.position_valuations (user_id, position_id, valuation_date, market_price, market_value, source)
select p.user_id, p.id, coalesce(p.opened_on, current_date), p.market_price, p.market_value, 'migration'
from public.positions p
where p.data_quality_status = 'needs_review'
  and not exists (select 1 from public.position_valuations v where v.position_id = p.id and v.source = 'migration');

create or replace view public.position_snapshot
with (security_invoker = true)
as
with totals as (
  select user_id, sum(market_value) filter (where status = 'open') as portfolio_market_value
  from public.positions group by user_id
)
select
  p.id as position_id, p.user_id, p.instrument_id, p.legacy_asset_id, p.financial_account_id,
  i.instrument_type_code, i.name as instrument_name, i.symbol, i.exchange_code, i.currency_code,
  p.cost_basis_method, p.quantity, p.cost_basis, p.total_invested_cost, p.average_cost,
  p.market_price, p.market_value,
  (p.market_value - p.cost_basis)::numeric(20,2) as current_profit,
  case when p.cost_basis > 0 then ((p.market_value - p.cost_basis) / p.cost_basis * 100)::numeric(20,4) else null end as current_roi,
  p.realized_gain,
  (p.realized_gain + p.market_value - p.cost_basis)::numeric(20,2) as total_profit,
  case when t.portfolio_market_value > 0 then (p.market_value / t.portfolio_market_value * 100)::numeric(20,4) else null end as allocation_percent,
  p.status, p.data_quality_status, p.opened_on, p.closed_on, p.created_at, p.updated_at
from public.positions p
join public.instruments i on i.id = p.instrument_id
join totals t on t.user_id = p.user_id;

create or replace view public.position_lot_snapshot
with (security_invoker = true)
as
select l.id as lot_id, l.user_id, l.position_id, l.purchase_date, l.original_quantity,
  l.current_quantity, l.remaining_quantity, l.unit_cost, l.fees, l.taxes,
  l.original_cost_basis, l.remaining_cost_basis, l.status, l.created_at, l.updated_at
from public.position_lots l;

-- Tax-aware cash treatment is limited to canonical Investment Engine trades.
create or replace view public.wallet_balances
with (security_invoker = true)
as
with wallet_cash_flows as (
  select w.id as wallet_id, w.user_id, w.name, w.wallet_type, w.currency_code, w.status, w.opening_balance,
    coalesce((select sum(case
      when t.transaction_type in ('deposit','income','dividend','interest','profit','asset_sale','sell','bonus_share')
        then t.amount - t.fee - case when t.investment_trade_id is not null then t.tax else 0 end
      when t.transaction_type in ('withdrawal','expense','buy','asset_purchase','maintenance_fee','transfer')
        then -(t.amount + t.fee + case when t.investment_trade_id is not null then t.tax else 0 end)
      else 0 end) from public.transactions t where t.wallet_id = w.id), 0)::numeric(18,2) as source_wallet_flow,
    coalesce((select sum(t.amount) from public.transactions t where t.transaction_type = 'transfer' and t.to_wallet_id = w.id), 0)::numeric(18,2) as transfer_in_flow
  from public.wallets w
)
select wallet_id, user_id, name, wallet_type, currency_code, status, opening_balance,
  (opening_balance + source_wallet_flow + transfer_in_flow)::numeric(18,2) as current_balance
from wallet_cash_flows;

-- Preserve the approved legacy formula and use Position values only for linked holdings.
create or replace function public.asset_profitability_snapshot()
returns table (
  asset_id uuid, asset_name text, asset_type_id uuid, purchase_value numeric(18,2), current_value numeric(18,2),
  returned_capital numeric(18,2), passive_income numeric(18,2), direct_expense numeric(18,2),
  allocated_expense numeric(18,2), total_expense numeric(18,2), profit numeric(18,2), roi numeric(18,2)
)
language sql stable security definer set search_path = public
as $$
  with asset_values as (
    select a.id, a.user_id, a.name, a.asset_type_id, p.id as position_id,
      case when p.id is not null then p.total_invested_cost
        when at.code in ('stock', 'dividend_stock', 'mutual_fund', 'bond', 'crypto') then coalesce(round(a.quantity * a.unit_cost, 2), 0)
        else coalesce(a.total_cost_basis, a.purchase_value, 0) end::numeric(18,2) as purchase_value,
      case when p.id is not null then p.market_value
        when at.code in ('stock', 'dividend_stock', 'mutual_fund', 'bond', 'crypto') then coalesce(round(a.quantity * a.market_price, 2), 0)
        else coalesce(a.current_value, 0) end::numeric(18,2) as current_value,
      coalesce(p.realized_gain, 0)::numeric(18,2) as realized_gain,
      coalesce(p.cost_basis, 0)::numeric(18,2) as remaining_cost_basis
    from public.assets a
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
    select c.*,
      (c.direct_expense + c.allocated_expense)::numeric(18,2) as total_expense,
      case when c.position_id is not null then
        (c.realized_gain + c.current_value - c.remaining_cost_basis + c.passive_income - c.direct_expense - c.allocated_expense)::numeric(18,2)
      else
        (c.current_value + c.returned_capital + c.passive_income - c.purchase_value - c.direct_expense - c.allocated_expense)::numeric(18,2)
      end as profit
    from calculated c
  )
  select f.id, f.name, f.asset_type_id, f.purchase_value, f.current_value, f.returned_capital,
    f.passive_income, f.direct_expense, f.allocated_expense, f.total_expense, f.profit,
    case when f.purchase_value > 0 then (f.profit / f.purchase_value * 100)::numeric(18,2) else 0::numeric(18,2) end
  from final f;
$$;

revoke all on function public.asset_profitability_snapshot() from public;
grant execute on function public.asset_profitability_snapshot() to authenticated;

alter table public.instrument_types enable row level security;
alter table public.instruments enable row level security;
alter table public.positions enable row level security;
alter table public.position_lots enable row level security;
alter table public.investment_trades enable row level security;
alter table public.lot_disposals enable row level security;
alter table public.position_valuations enable row level security;
alter table public.corporate_actions enable row level security;

drop policy if exists instrument_types_select_authenticated on public.instrument_types;
drop policy if exists instruments_select_own on public.instruments;
drop policy if exists positions_select_own on public.positions;
drop policy if exists position_lots_select_own on public.position_lots;
drop policy if exists investment_trades_select_own on public.investment_trades;
drop policy if exists lot_disposals_select_own on public.lot_disposals;
drop policy if exists position_valuations_select_own on public.position_valuations;
drop policy if exists corporate_actions_select_own on public.corporate_actions;
create policy instrument_types_select_authenticated on public.instrument_types for select to authenticated using (true);
create policy instruments_select_own on public.instruments for select to authenticated using (user_id = public.current_app_user_id());
create policy positions_select_own on public.positions for select to authenticated using (user_id = public.current_app_user_id());
create policy position_lots_select_own on public.position_lots for select to authenticated using (user_id = public.current_app_user_id());
create policy investment_trades_select_own on public.investment_trades for select to authenticated using (user_id = public.current_app_user_id());
create policy lot_disposals_select_own on public.lot_disposals for select to authenticated using (user_id = public.current_app_user_id());
create policy position_valuations_select_own on public.position_valuations for select to authenticated using (user_id = public.current_app_user_id());
create policy corporate_actions_select_own on public.corporate_actions for select to authenticated using (user_id = public.current_app_user_id());

grant select on public.instrument_types, public.instruments, public.positions, public.position_lots,
  public.investment_trades, public.lot_disposals, public.position_valuations, public.corporate_actions,
  public.position_snapshot, public.position_lot_snapshot to authenticated;

-- Backfill is linkage-only and must not change any pre-existing accounting input.
do $$
declare v_before sprint_3_financial_baseline%rowtype; v_after sprint_3_financial_baseline%rowtype;
begin
  select * into v_before from sprint_3_financial_baseline;
  select (select count(*) from public.wallets), (select coalesce(sum(opening_balance), 0) from public.wallets),
    (select count(*) from public.assets), (select coalesce(sum(purchase_value), 0) from public.assets),
    (select coalesce(sum(current_value), 0) from public.assets), (select count(*) from public.transactions),
    (select coalesce(sum(amount), 0) from public.transactions) into v_after;
  if v_before is distinct from v_after then raise exception 'Sprint 3 backfill changed a legacy accounting input; transaction rolled back'; end if;
  if exists (
    (select wallet_id, current_balance from sprint_3_wallet_balance_baseline
     except select wallet_id, current_balance from public.wallet_balances)
    union all
    (select wallet_id, current_balance from public.wallet_balances
     except select wallet_id, current_balance from sprint_3_wallet_balance_baseline)
  ) then raise exception 'Sprint 3 changed a pre-existing wallet balance; transaction rolled back'; end if;
end;
$$;

commit;
