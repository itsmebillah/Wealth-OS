begin;

-- ============================================================================
-- Phase 10.3: Custody, Exposure, and Position Consistency Fixes
-- Scope:
--   - add optional position foundation fields on assets
--   - enforce custody wallet type validation in the existing trigger/RPC path
--   - extend accounting drift audit with custody consistency checks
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
returns public.wallet_type[]
language sql
stable
set search_path = public
as $$
  select case at.code
    when 'stock' then array['broker'::public.wallet_type]
    when 'dividend_stock' then array['broker'::public.wallet_type]
    when 'mutual_fund' then array['broker'::public.wallet_type]
    when 'bond' then array['broker'::public.wallet_type, 'bank'::public.wallet_type]
    when 'crypto' then array['broker'::public.wallet_type]
    when 'fixed_deposit' then array['bank'::public.wallet_type]
    else null::public.wallet_type[]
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
  custody_wallet_type public.wallet_type;
  requires_custody boolean := false;
  asset_type_name text := 'Selected asset type';
  allowed_wallet_types public.wallet_type[];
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
      w.wallet_type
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
      select string_agg(initcap(value::text), ' or ')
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

drop function if exists public.create_asset_with_funding(uuid, text, date, numeric, numeric, numeric, text, text, text, text[], uuid, uuid);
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
  v_available_balance numeric(18,2);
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

  v_total_cost_basis := coalesce(p_purchase_price, 0) + coalesce(p_acquisition_costs, 0);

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
    coalesce(p_purchase_price, 0),
    coalesce(p_acquisition_costs, 0),
    v_total_cost_basis,
    coalesce(p_current_value, 0),
    p_quantity,
    p_unit_cost,
    p_market_price,
    coalesce(p_status, 'active'),
    coalesce(p_risk_level, 'medium'),
    coalesce(p_notes, ''),
    coalesce(p_tags, '{}'::text[])
  )
  returning id into v_asset_id;

  if v_total_cost_basis > 0 then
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
  else
    raise exception 'wallet_funded assets require total cost basis greater than zero';
  end if;

  return v_asset_id;
end;
$$;

comment on function public.create_asset_with_funding(uuid, text, date, numeric, numeric, numeric, numeric, numeric, numeric, text, text, text, text[], uuid, uuid) is
  'Atomically creates a wallet-funded asset, optional position fields, and its required asset_purchase transaction.';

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
        select string_agg(initcap(value::text), ' or ')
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
      where allowed::text = b.custody_wallet_type
    )

  order by 1, 9 desc, 3;
$$;

comment on function public.asset_accounting_drift_audit() is
  'Returns accounting drift, custody assignment gaps, custody wallet type mismatches, and zero-exposure custody anomalies for the current user.';

revoke all on function public.asset_accounting_drift_audit() from public;
grant execute on function public.asset_accounting_drift_audit() to authenticated;

commit;
