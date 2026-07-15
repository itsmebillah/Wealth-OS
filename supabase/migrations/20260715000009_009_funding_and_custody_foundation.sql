begin;

-- ============================================================================
-- Phase 9: Funding + Custody Foundation
-- Scope:
--   - assets.custody_wallet_id
--   - asset_types.requires_custody_wallet
--   - safe custody backfill for existing wallet-funded assets
--   - asset custody validation
--   - atomic wallet-funded asset creation
-- ============================================================================

alter table public.asset_types
  add column if not exists requires_custody_wallet boolean not null default false;

update public.asset_types
set requires_custody_wallet = true
where code in (
  'stock',
  'dividend_stock',
  'mutual_fund',
  'crypto',
  'bond',
  'fixed_deposit'
);

update public.asset_types
set requires_custody_wallet = false
where code in (
  'land',
  'dairy_farm',
  'fish_farm',
  'rental_property',
  'business_investment',
  'profit_sharing_investment',
  'gold',
  'cash_savings'
);

comment on column public.asset_types.requires_custody_wallet is
  'Flags whether assets of this type must store a current custody wallet.';

alter table public.assets
  add column if not exists custody_wallet_id uuid references public.wallets(id) on delete set null;

create index if not exists idx_assets_custody_wallet_id
  on public.assets(custody_wallet_id);

comment on column public.assets.custody_wallet_id is
  'Current wallet or custody location where the asset is held.';

with single_purchase_wallet as (
  select
    t.asset_id,
    (array_agg(t.wallet_id order by t.wallet_id::text))[1] as wallet_id
  from public.transactions t
  join public.assets a
    on a.id = t.asset_id
  where a.acquisition_mode = 'wallet_funded'
    and t.transaction_type = 'asset_purchase'
    and t.wallet_id is not null
  group by t.asset_id
  having count(distinct t.wallet_id) = 1
)
update public.assets a
set custody_wallet_id = spw.wallet_id
from single_purchase_wallet spw
where a.id = spw.asset_id
  and a.custody_wallet_id is null;

create or replace function public.validate_asset_custody()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  custody_wallet_owner uuid;
  requires_custody boolean := false;
begin
  if new.user_id is null then
    raise exception 'assets.user_id is required';
  end if;

  if new.asset_type_id is not null then
    select at.requires_custody_wallet
      into requires_custody
    from public.asset_types at
    where at.id = new.asset_type_id;

    if requires_custody is null then
      raise exception 'asset_type_id % does not exist', new.asset_type_id;
    end if;
  end if;

  if new.custody_wallet_id is not null then
    select w.user_id
      into custody_wallet_owner
    from public.wallets w
    where w.id = new.custody_wallet_id;

    if custody_wallet_owner is null then
      raise exception 'custody_wallet_id % does not exist', new.custody_wallet_id;
    end if;

    if custody_wallet_owner <> new.user_id then
      raise exception 'custody_wallet_id % does not belong to user %', new.custody_wallet_id, new.user_id;
    end if;
  end if;

  if requires_custody and new.custody_wallet_id is null then
    raise exception 'asset type requires custody_wallet_id';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_assets_validate_custody on public.assets;
create trigger trg_assets_validate_custody
before insert or update of user_id, asset_type_id, custody_wallet_id
on public.assets
for each row execute function public.validate_asset_custody();

create or replace function public.ensure_wallet_funded_asset_purchase()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.acquisition_mode = 'wallet_funded' then
    if not exists (
      select 1
      from public.transactions t
      where t.asset_id = new.id
        and t.user_id = new.user_id
        and t.transaction_type = 'asset_purchase'
        and t.wallet_id is not null
    ) then
      raise exception 'wallet_funded assets require an asset_purchase transaction with wallet_id';
    end if;
  end if;

  return null;
end;
$$;

drop trigger if exists trg_assets_require_funding_transaction on public.assets;
create constraint trigger trg_assets_require_funding_transaction
after insert or update of acquisition_mode, user_id
on public.assets
deferrable initially deferred
for each row execute function public.ensure_wallet_funded_asset_purchase();

create or replace function public.create_asset_with_funding(
  p_asset_type_id uuid,
  p_name text,
  p_purchase_date date,
  p_purchase_price numeric,
  p_acquisition_costs numeric,
  p_current_value numeric,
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
  v_custody_wallet_owner uuid;
  v_requires_custody boolean := false;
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

  if p_asset_type_id is not null then
    select at.requires_custody_wallet
      into v_requires_custody
    from public.asset_types at
    where at.id = p_asset_type_id;

    if v_requires_custody is null then
      raise exception 'asset_type_id % does not exist', p_asset_type_id;
    end if;
  end if;

  if p_custody_wallet_id is not null then
    select w.user_id
      into v_custody_wallet_owner
    from public.wallets w
    where w.id = p_custody_wallet_id;

    if v_custody_wallet_owner is null then
      raise exception 'custody wallet % does not exist', p_custody_wallet_id;
    end if;

    if v_custody_wallet_owner <> v_user_id then
      raise exception 'custody wallet % does not belong to current user', p_custody_wallet_id;
    end if;
  end if;

  if v_requires_custody and p_custody_wallet_id is null then
    raise exception 'selected asset type requires custody wallet';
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

comment on function public.create_asset_with_funding(uuid, text, date, numeric, numeric, numeric, text, text, text, text[], uuid, uuid) is
  'Atomically creates a wallet-funded asset and its required asset_purchase transaction.';

revoke all on function public.create_asset_with_funding(uuid, text, date, numeric, numeric, numeric, text, text, text, text[], uuid, uuid) from public;
grant execute on function public.create_asset_with_funding(uuid, text, date, numeric, numeric, numeric, text, text, text, text[], uuid, uuid) to authenticated;

commit;
