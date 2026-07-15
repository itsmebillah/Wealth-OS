begin;

-- ============================================================================
-- Phase 8: Accounting Hardening
-- Scope:
--   - acquisition_mode on assets
--   - transaction validation hardening
--   - backfill funded vs imported assets
-- ============================================================================

do $$
begin
  if not exists (select 1 from pg_type where typname = 'asset_acquisition_mode') then
    create type public.asset_acquisition_mode as enum (
      'wallet_funded',
      'imported'
    );
  end if;
end $$;

alter table public.assets
  add column if not exists acquisition_mode public.asset_acquisition_mode;

with asset_purchase_links as (
  select
    t.asset_id,
    count(*) filter (where t.wallet_id is not null) as purchase_txn_with_wallet_count
  from public.transactions t
  where t.transaction_type = 'asset_purchase'
    and t.asset_id is not null
  group by t.asset_id
)
update public.assets a
set acquisition_mode = case
  when coalesce(apl.purchase_txn_with_wallet_count, 0) > 0 then 'wallet_funded'::public.asset_acquisition_mode
  else 'imported'::public.asset_acquisition_mode
end
from asset_purchase_links apl
where a.id = apl.asset_id
  and a.acquisition_mode is null;

update public.assets
set acquisition_mode = 'imported'::public.asset_acquisition_mode
where acquisition_mode is null;

alter table public.assets
  alter column acquisition_mode set not null;

comment on column public.assets.acquisition_mode is
  'Defines whether the asset was funded from a tracked wallet or imported as an existing holding.';

create or replace function public.enforce_transaction_ownership()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  wallet_owner uuid;
  to_wallet_owner uuid;
  asset_owner uuid;
begin
  if new.user_id is null then
    raise exception 'transactions.user_id is required';
  end if;

  if new.transaction_type = 'transfer' then
    if new.wallet_id is null then
      raise exception 'transfer transactions require wallet_id';
    end if;

    if new.to_wallet_id is null then
      raise exception 'transfer transactions require to_wallet_id';
    end if;

    if new.wallet_id = new.to_wallet_id then
      raise exception 'transfer transactions require different source and destination wallets';
    end if;
  end if;

  if new.transaction_type <> 'transfer' and new.to_wallet_id is not null then
    raise exception 'to_wallet_id is only allowed for transfer transactions';
  end if;

  if new.transaction_type in ('asset_purchase', 'asset_sale') then
    if new.wallet_id is null then
      raise exception '% transactions require wallet_id', new.transaction_type;
    end if;

    if new.asset_id is null then
      raise exception '% transactions require asset_id', new.transaction_type;
    end if;
  end if;

  if new.wallet_id is not null then
    select w.user_id into wallet_owner
    from public.wallets w
    where w.id = new.wallet_id;

    if wallet_owner is null then
      raise exception 'wallet_id % does not exist', new.wallet_id;
    end if;

    if wallet_owner <> new.user_id then
      raise exception 'wallet_id % does not belong to user %', new.wallet_id, new.user_id;
    end if;
  end if;

  if new.to_wallet_id is not null then
    select w.user_id into to_wallet_owner
    from public.wallets w
    where w.id = new.to_wallet_id;

    if to_wallet_owner is null then
      raise exception 'to_wallet_id % does not exist', new.to_wallet_id;
    end if;

    if to_wallet_owner <> new.user_id then
      raise exception 'to_wallet_id % does not belong to user %', new.to_wallet_id, new.user_id;
    end if;
  end if;

  if new.asset_id is not null then
    select a.user_id into asset_owner
    from public.assets a
    where a.id = new.asset_id;

    if asset_owner is null then
      raise exception 'asset_id % does not exist', new.asset_id;
    end if;

    if asset_owner <> new.user_id then
      raise exception 'asset_id % does not belong to user %', new.asset_id, new.user_id;
    end if;
  end if;

  return new;
end;
$$;

comment on function public.enforce_transaction_ownership() is
  'Validates transaction ownership and accounting-critical transaction shape rules.';

commit;
