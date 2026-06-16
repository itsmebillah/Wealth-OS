begin;

-- ============================================================================
-- Migration chain alignment
-- Scope:
--   - make the 012 -> 014 -> 015 chain safe across fresh and drifted databases
--   - converge custody validation, position columns, accounting triggers, RPCs,
--     and drift audit onto the final intended definitions
-- ============================================================================

alter table public.assets
  add column if not exists quantity numeric,
  add column if not exists unit_cost numeric,
  add column if not exists market_price numeric;

comment on column public.assets.quantity is
  'Optional position quantity foundation for future unit-based holdings such as shares, units, grams, or crypto.';
comment on column public.assets.unit_cost is
  'Optional per-unit acquisition cost foundation for future position-aware asset tracking.';
comment on column public.assets.market_price is
  'Optional per-unit market price foundation for future position-aware valuation tracking.';

create or replace function public.required_custody_wallet_types_for_asset_type(p_asset_type_id uuid)
returns text[]
language sql
stable
set search_path = public
as $$
  select case at.code
    when 'stock' then array['broker']::text[]
    when 'dividend_stock' then array['broker']::text[]
    when 'mutual_fund' then array['broker']::text[]
    when 'bond' then array['broker', 'bank']::text[]
    when 'crypto' then array['broker']::text[]
    when 'fixed_deposit' then array['bank']::text[]
    else null::text[]
  end
  from public.asset_types at
  where at.id = p_asset_type_id
  limit 1;
$$;

comment on function public.required_custody_wallet_types_for_asset_type(uuid) is
  'Returns allowed custody wallet types for the given asset type when a custody restriction applies.';

create or replace function public.validate_asset_custody()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  custody_wallet_owner uuid;
  custody_wallet_type text;
  requires_custody boolean := false;
  asset_type_name text := 'Selected asset type';
  allowed_wallet_types text[];
  allowed_wallet_type_labels text;
begin
  if new.user_id is null then
    raise exception 'assets.user_id is required';
  end if;

  if new.asset_type_id is not null then
    select
      at.requires_custody_wallet,
      at.name
    into
      requires_custody,
      asset_type_name
    from public.asset_types at
    where at.id = new.asset_type_id;

    if asset_type_name is null then
      raise exception 'asset_type_id % does not exist', new.asset_type_id;
    end if;

    allowed_wallet_types := public.required_custody_wallet_types_for_asset_type(new.asset_type_id);
  end if;

  if new.custody_wallet_id is not null then
    select
      w.user_id,
      w.wallet_type::text
    into
      custody_wallet_owner,
      custody_wallet_type
    from public.wallets w
    where w.id = new.custody_wallet_id;

    if custody_wallet_owner is null then
      raise exception 'custody_wallet_id % does not exist', new.custody_wallet_id;
    end if;

    if custody_wallet_owner <> new.user_id then
      raise exception 'custody_wallet_id % does not belong to user %', new.custody_wallet_id, new.user_id;
    end if;

    if allowed_wallet_types is not null and not (custody_wallet_type = any(allowed_wallet_types)) then
      select string_agg(initcap(value), ' or ')
        into allowed_wallet_type_labels
      from unnest(allowed_wallet_types) value;

      raise exception '% requires % custody wallet', asset_type_name, allowed_wallet_type_labels;
    end if;
  end if;

  if requires_custody and new.custody_wallet_id is null then
    raise exception 'asset type requires custody_wallet_id';
  end if;

  return new;
end;
$$;

comment on function public.validate_asset_custody() is
  'Validates custody ownership, required custody assignment, and asset-type-specific custody wallet type rules.';

drop trigger if exists trg_assets_validate_custody on public.assets;
create trigger trg_assets_validate_custody
before insert or update of user_id, asset_type_id, custody_wallet_id
on public.assets
for each row execute function public.validate_asset_custody();

create or replace function public.is_market_asset_type(p_asset_type_id uuid)
returns boolean
language sql
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.asset_types at
    where at.id = p_asset_type_id
      and at.code in ('stock', 'dividend_stock', 'mutual_fund', 'bond', 'crypto')
  );
$$;

comment on function public.is_market_asset_type(uuid) is
  'Returns true when the asset type is tracked as a quantity-based market position.';

create or replace function public.sync_asset_cost_basis_legacy()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_is_market_asset boolean := false;
begin
  if new.asset_type_id is not null then
    v_is_market_asset := public.is_market_asset_type(new.asset_type_id);
  end if;

  if v_is_market_asset then
    if new.quantity is null or new.quantity <= 0 then
      raise exception 'Market assets require quantity greater than zero';
    end if;

    if new.unit_cost is null or new.unit_cost < 0 then
      raise exception 'Market assets require unit_cost greater than or equal to zero';
    end if;

    if new.market_price is null or new.market_price < 0 then
      raise exception 'Market assets require market_price greater than or equal to zero';
    end if;

    new.purchase_price = round((new.quantity * new.unit_cost)::numeric, 2);
    new.acquisition_costs = 0;
    new.purchase_value = new.purchase_price;
    new.current_value = round((new.quantity * new.market_price)::numeric, 2);
    return new;
  end if;

  if new.purchase_price is null then
    new.purchase_price = coalesce(new.purchase_value, 0);
  end if;

  if new.acquisition_costs is null then
    new.acquisition_costs = 0;
  end if;

  if coalesce(new.purchase_price, 0) = 0
     and coalesce(new.purchase_value, 0) > 0
     and coalesce(new.acquisition_costs, 0) = 0 then
    new.purchase_price = new.purchase_value;
  end if;

  new.purchase_value = coalesce(new.purchase_price, 0) + coalesce(new.acquisition_costs, 0);
  return new;
end;
$$;

comment on function public.sync_asset_cost_basis_legacy() is
  'Keeps legacy purchase values aligned for non-market assets and derives canonical values from quantity/unit pricing for market assets.';

drop trigger if exists trg_assets_sync_cost_basis_legacy on public.assets;
create trigger trg_assets_sync_cost_basis_legacy
before insert or update of asset_type_id, purchase_price, acquisition_costs, purchase_value, current_value, quantity, unit_cost, market_price
on public.assets
for each row execute function public.sync_asset_cost_basis_legacy();

create or replace function public.prevent_wallet_funded_asset_edit_drift()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_is_market_asset boolean := false;
begin
  if old.asset_type_id is not null then
    v_is_market_asset := public.is_market_asset_type(old.asset_type_id);
  end if;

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

comment on function public.prevent_wallet_funded_asset_edit_drift() is
  'Prevents wallet-funded assets from editing transaction-led accounting fields, including quantity and unit cost for market positions.';

drop trigger if exists trg_assets_prevent_wallet_funded_edit_drift on public.assets;
create trigger trg_assets_prevent_wallet_funded_edit_drift
before update on public.assets
for each row execute function public.prevent_wallet_funded_asset_edit_drift();

drop function if exists public.create_asset_with_funding(uuid, text, date, numeric, numeric, numeric, numeric, numeric, numeric, text, text, text, text[], uuid, uuid);
create function public.create_asset_with_funding(
  p_asset_type_id uuid,
  p_name text,
  p_purchase_date date,
  p_purchase_price numeric,
  p_acquisition_costs numeric,
  p_current_value numeric,
  p_quantity numeric,
  p_unit_cost numeric,
  p_market_price numeric,
  p_status text,
  p_risk_level text,
  p_notes text,
  p_tags text[],
  p_funding_wallet_id uuid,
  p_custody_wallet_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_asset_id uuid;
  v_funding_wallet_owner uuid;
  v_total_cost_basis numeric(18,2);
  v_current_value numeric(18,2);
  v_available_balance numeric(18,2);
  v_is_market_asset boolean := false;
begin
  v_user_id := public.current_app_user_id();

  if v_user_id is null then
    raise exception 'Authenticated application user is required';
  end if;

  if p_funding_wallet_id is null then
    raise exception 'wallet_funded assets require funding wallet';
  end if;

  select w.user_id
    into v_funding_wallet_owner
  from public.wallets w
  where w.id = p_funding_wallet_id;

  if v_funding_wallet_owner is null then
    raise exception 'funding wallet % does not exist', p_funding_wallet_id;
  end if;

  if v_funding_wallet_owner <> v_user_id then
    raise exception 'funding wallet % does not belong to current user', p_funding_wallet_id;
  end if;

  if p_asset_type_id is not null then
    v_is_market_asset := public.is_market_asset_type(p_asset_type_id);
  end if;

  if v_is_market_asset then
    if p_quantity is null or p_quantity <= 0 then
      raise exception 'Market assets require quantity greater than zero';
    end if;

    if p_unit_cost is null or p_unit_cost < 0 then
      raise exception 'Market assets require unit_cost greater than or equal to zero';
    end if;

    if p_market_price is null or p_market_price < 0 then
      raise exception 'Market assets require market_price greater than or equal to zero';
    end if;

    v_total_cost_basis := round((p_quantity * p_unit_cost)::numeric, 2);
    v_current_value := round((p_quantity * p_market_price)::numeric, 2);
  else
    v_total_cost_basis := coalesce(p_purchase_price, 0) + coalesce(p_acquisition_costs, 0);
    v_current_value := coalesce(p_current_value, 0);
  end if;

  select wb.current_balance
    into v_available_balance
  from public.wallet_balances wb
  where wb.wallet_id = p_funding_wallet_id;

  if v_available_balance is null then
    raise exception 'Unable to determine funding wallet balance';
  end if;

  if v_total_cost_basis > v_available_balance then
    raise exception 'Insufficient funds in funding wallet. Available: %, required: %', v_available_balance, v_total_cost_basis;
  end if;

  insert into public.assets (
    user_id,
    asset_type_id,
    acquisition_mode,
    custody_wallet_id,
    name,
    purchase_date,
    purchase_price,
    acquisition_costs,
    purchase_value,
    current_value,
    quantity,
    unit_cost,
    market_price,
    status,
    risk_level,
    notes,
    tags
  )
  values (
    v_user_id,
    p_asset_type_id,
    'wallet_funded',
    p_custody_wallet_id,
    p_name,
    p_purchase_date,
    case when v_is_market_asset then v_total_cost_basis else coalesce(p_purchase_price, 0) end,
    case when v_is_market_asset then 0 else coalesce(p_acquisition_costs, 0) end,
    v_total_cost_basis,
    v_current_value,
    p_quantity,
    p_unit_cost,
    p_market_price,
    coalesce(p_status, 'active'),
    coalesce(p_risk_level, 'medium'),
    coalesce(p_notes, ''),
    coalesce(p_tags, '{}'::text[])
  )
  returning id into v_asset_id;

  if v_total_cost_basis <= 0 then
    raise exception 'wallet_funded assets require total cost basis greater than zero';
  end if;

  insert into public.transactions (
    user_id,
    wallet_id,
    asset_id,
    transaction_date,
    transaction_type,
    amount,
    fee,
    tax,
    description
  )
  values (
    v_user_id,
    p_funding_wallet_id,
    v_asset_id,
    coalesce(p_purchase_date, current_date),
    'asset_purchase',
    v_total_cost_basis,
    0,
    0,
    'Initial purchase: ' || p_name
  );

  return v_asset_id;
end;
$$;

comment on function public.create_asset_with_funding(uuid, text, date, numeric, numeric, numeric, numeric, numeric, numeric, text, text, text, text[], uuid, uuid) is
  'Atomically creates a wallet-funded asset, derives market positions from quantity pricing when applicable, and records exactly one asset_purchase transaction.';

revoke all on function public.create_asset_with_funding(uuid, text, date, numeric, numeric, numeric, numeric, numeric, numeric, text, text, text, text[], uuid, uuid) from public;
grant execute on function public.create_asset_with_funding(uuid, text, date, numeric, numeric, numeric, numeric, numeric, numeric, text, text, text, text[], uuid, uuid) to authenticated;

drop function if exists public.asset_accounting_drift_audit();
create function public.asset_accounting_drift_audit()
returns table (
  issue_type text,
  asset_id uuid,
  asset_name text,
  acquisition_mode text,
  asset_purchase_value numeric(18,2),
  asset_purchase_transaction_value numeric(18,2),
  buy_transaction_value numeric(18,2),
  transaction_derived_invested_capital numeric(18,2),
  variance_amount numeric(18,2),
  asset_purchase_transaction_count bigint,
  buy_transaction_count bigint,
  asset_type_code text,
  asset_type_name text,
  asset_status text,
  requires_custody_wallet boolean,
  custody_wallet_id uuid,
  custody_wallet_name text,
  custody_wallet_type text,
  expected_custody_wallet_types text,
  current_value numeric(18,2),
  effective_exposure_value numeric(18,2)
)
language sql
stable
security definer
set search_path = public
as $$
  with txn_summary as (
    select
      a.id as asset_id,
      coalesce(sum(
        case
          when t.transaction_type = 'asset_purchase' then t.amount + t.fee
          else 0
        end
      ), 0)::numeric(18,2) as asset_purchase_transaction_value,
      coalesce(sum(
        case
          when t.transaction_type = 'buy' then t.amount + t.fee
          else 0
        end
      ), 0)::numeric(18,2) as buy_transaction_value,
      count(*) filter (where t.transaction_type = 'asset_purchase') as asset_purchase_transaction_count,
      count(*) filter (where t.transaction_type = 'buy') as buy_transaction_count
    from public.assets a
    left join public.transactions t
      on t.asset_id = a.id
     and t.user_id = a.user_id
    where a.user_id = public.current_app_user_id()
    group by a.id
  ),
  base as (
    select
      a.id as asset_id,
      a.asset_type_id as asset_type_id_ref,
      a.name as asset_name,
      a.acquisition_mode::text as acquisition_mode,
      coalesce(a.purchase_value, 0)::numeric(18,2) as asset_purchase_value,
      coalesce(ts.asset_purchase_transaction_value, 0)::numeric(18,2) as asset_purchase_transaction_value,
      coalesce(ts.buy_transaction_value, 0)::numeric(18,2) as buy_transaction_value,
      (
        coalesce(ts.asset_purchase_transaction_value, 0)
        + coalesce(ts.buy_transaction_value, 0)
      )::numeric(18,2) as transaction_derived_invested_capital,
      (
        coalesce(a.purchase_value, 0)
        - (
          coalesce(ts.asset_purchase_transaction_value, 0)
          + coalesce(ts.buy_transaction_value, 0)
        )
      )::numeric(18,2) as variance_amount,
      coalesce(ts.asset_purchase_transaction_count, 0) as asset_purchase_transaction_count,
      coalesce(ts.buy_transaction_count, 0) as buy_transaction_count,
      coalesce(at.code, '')::text as asset_type_code,
      coalesce(at.name, '')::text as asset_type_name,
      coalesce(a.status::text, '')::text as asset_status,
      coalesce(at.requires_custody_wallet, false) as requires_custody_wallet,
      a.custody_wallet_id,
      coalesce(w.name, '')::text as custody_wallet_name,
      coalesce(w.wallet_type::text, '')::text as custody_wallet_type,
      coalesce((
        select string_agg(initcap(value), ' or ')
        from unnest(public.required_custody_wallet_types_for_asset_type(a.asset_type_id)) value
      ), '')::text as expected_custody_wallet_types,
      coalesce(a.current_value, 0)::numeric(18,2) as current_value,
      (
        case
          when lower(coalesce(a.status::text, '')) = 'active' and a.custody_wallet_id is not null then
            case
              when coalesce(a.current_value, 0) > 0 then coalesce(a.current_value, 0)
              else coalesce(a.total_cost_basis, a.purchase_value, 0)
            end
          else 0
        end
      )::numeric(18,2) as effective_exposure_value
    from public.assets a
    left join txn_summary ts
      on ts.asset_id = a.id
    left join public.asset_types at
      on at.id = a.asset_type_id
    left join public.wallets w
      on w.id = a.custody_wallet_id
     and w.user_id = a.user_id
    where a.user_id = public.current_app_user_id()
  )
  select
    'wallet_funded_purchase_value_mismatch' as issue_type,
    b.asset_id,
    b.asset_name,
    b.acquisition_mode,
    b.asset_purchase_value,
    b.asset_purchase_transaction_value,
    b.buy_transaction_value,
    b.transaction_derived_invested_capital,
    b.variance_amount,
    b.asset_purchase_transaction_count,
    b.buy_transaction_count,
    b.asset_type_code,
    b.asset_type_name,
    b.asset_status,
    b.requires_custody_wallet,
    b.custody_wallet_id,
    b.custody_wallet_name,
    b.custody_wallet_type,
    b.expected_custody_wallet_types,
    b.current_value,
    b.effective_exposure_value
  from base b
  where b.acquisition_mode = 'wallet_funded'
    and b.asset_purchase_value is distinct from b.asset_purchase_transaction_value

  union all

  select
    'wallet_funded_without_asset_purchase' as issue_type,
    b.asset_id,
    b.asset_name,
    b.acquisition_mode,
    b.asset_purchase_value,
    b.asset_purchase_transaction_value,
    b.buy_transaction_value,
    b.transaction_derived_invested_capital,
    b.variance_amount,
    b.asset_purchase_transaction_count,
    b.buy_transaction_count,
    b.asset_type_code,
    b.asset_type_name,
    b.asset_status,
    b.requires_custody_wallet,
    b.custody_wallet_id,
    b.custody_wallet_name,
    b.custody_wallet_type,
    b.expected_custody_wallet_types,
    b.current_value,
    b.effective_exposure_value
  from base b
  where b.acquisition_mode = 'wallet_funded'
    and b.asset_purchase_transaction_count = 0

  union all

  select
    'buy_and_asset_purchase_double_count_risk' as issue_type,
    b.asset_id,
    b.asset_name,
    b.acquisition_mode,
    b.asset_purchase_value,
    b.asset_purchase_transaction_value,
    b.buy_transaction_value,
    b.transaction_derived_invested_capital,
    b.variance_amount,
    b.asset_purchase_transaction_count,
    b.buy_transaction_count,
    b.asset_type_code,
    b.asset_type_name,
    b.asset_status,
    b.requires_custody_wallet,
    b.custody_wallet_id,
    b.custody_wallet_name,
    b.custody_wallet_type,
    b.expected_custody_wallet_types,
    b.current_value,
    b.effective_exposure_value
  from base b
  where b.asset_purchase_transaction_count > 0
    and b.buy_transaction_count > 0

  union all

  select
    'custody_required_asset_without_custody' as issue_type,
    b.asset_id,
    b.asset_name,
    b.acquisition_mode,
    b.asset_purchase_value,
    b.asset_purchase_transaction_value,
    b.buy_transaction_value,
    b.transaction_derived_invested_capital,
    0::numeric(18,2) as variance_amount,
    b.asset_purchase_transaction_count,
    b.buy_transaction_count,
    b.asset_type_code,
    b.asset_type_name,
    b.asset_status,
    b.requires_custody_wallet,
    b.custody_wallet_id,
    b.custody_wallet_name,
    b.custody_wallet_type,
    b.expected_custody_wallet_types,
    b.current_value,
    b.effective_exposure_value
  from base b
  where lower(b.asset_status) = 'active'
    and b.requires_custody_wallet
    and b.custody_wallet_id is null

  union all

  select
    'stock_non_broker_custody' as issue_type,
    b.asset_id,
    b.asset_name,
    b.acquisition_mode,
    b.asset_purchase_value,
    b.asset_purchase_transaction_value,
    b.buy_transaction_value,
    b.transaction_derived_invested_capital,
    0::numeric(18,2) as variance_amount,
    b.asset_purchase_transaction_count,
    b.buy_transaction_count,
    b.asset_type_code,
    b.asset_type_name,
    b.asset_status,
    b.requires_custody_wallet,
    b.custody_wallet_id,
    b.custody_wallet_name,
    b.custody_wallet_type,
    b.expected_custody_wallet_types,
    b.current_value,
    b.effective_exposure_value
  from base b
  where lower(b.asset_status) = 'active'
    and b.asset_type_code = 'stock'
    and b.custody_wallet_id is not null
    and b.custody_wallet_type <> 'broker'

  union all

  select
    'fixed_deposit_not_in_bank' as issue_type,
    b.asset_id,
    b.asset_name,
    b.acquisition_mode,
    b.asset_purchase_value,
    b.asset_purchase_transaction_value,
    b.buy_transaction_value,
    b.transaction_derived_invested_capital,
    0::numeric(18,2) as variance_amount,
    b.asset_purchase_transaction_count,
    b.buy_transaction_count,
    b.asset_type_code,
    b.asset_type_name,
    b.asset_status,
    b.requires_custody_wallet,
    b.custody_wallet_id,
    b.custody_wallet_name,
    b.custody_wallet_type,
    b.expected_custody_wallet_types,
    b.current_value,
    b.effective_exposure_value
  from base b
  where lower(b.asset_status) = 'active'
    and b.asset_type_code = 'fixed_deposit'
    and b.custody_wallet_id is not null
    and b.custody_wallet_type <> 'bank'

  union all

  select
    'active_custody_asset_zero_exposure' as issue_type,
    b.asset_id,
    b.asset_name,
    b.acquisition_mode,
    b.asset_purchase_value,
    b.asset_purchase_transaction_value,
    b.buy_transaction_value,
    b.transaction_derived_invested_capital,
    0::numeric(18,2) as variance_amount,
    b.asset_purchase_transaction_count,
    b.buy_transaction_count,
    b.asset_type_code,
    b.asset_type_name,
    b.asset_status,
    b.requires_custody_wallet,
    b.custody_wallet_id,
    b.custody_wallet_name,
    b.custody_wallet_type,
    b.expected_custody_wallet_types,
    b.current_value,
    b.effective_exposure_value
  from base b
  where lower(b.asset_status) = 'active'
    and b.custody_wallet_id is not null
    and b.effective_exposure_value = 0

  union all

  select
    'custody_wallet_type_mismatch' as issue_type,
    b.asset_id,
    b.asset_name,
    b.acquisition_mode,
    b.asset_purchase_value,
    b.asset_purchase_transaction_value,
    b.buy_transaction_value,
    b.transaction_derived_invested_capital,
    0::numeric(18,2) as variance_amount,
    b.asset_purchase_transaction_count,
    b.buy_transaction_count,
    b.asset_type_code,
    b.asset_type_name,
    b.asset_status,
    b.requires_custody_wallet,
    b.custody_wallet_id,
    b.custody_wallet_name,
    b.custody_wallet_type,
    b.expected_custody_wallet_types,
    b.current_value,
    b.effective_exposure_value
  from base b
  where lower(b.asset_status) = 'active'
    and b.custody_wallet_id is not null
    and b.expected_custody_wallet_types <> ''
    and not exists (
      select 1
      from unnest(public.required_custody_wallet_types_for_asset_type(b.asset_type_id_ref)) allowed
      where allowed = b.custody_wallet_type
    )

  order by 1, 9 desc, 3;
$$;

comment on function public.asset_accounting_drift_audit() is
  'Returns accounting drift, custody assignment gaps, custody wallet type mismatches, and zero-exposure custody anomalies for the current user.';

revoke all on function public.asset_accounting_drift_audit() from public;
grant execute on function public.asset_accounting_drift_audit() to authenticated;

commit;
