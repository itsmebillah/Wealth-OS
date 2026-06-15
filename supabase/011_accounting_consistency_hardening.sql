begin;

-- ============================================================================
-- Phase 10.2: Accounting Consistency Hardening
-- Scope:
--   - prevent wallet-funded assets from drifting away from transaction history
--   - add transaction-led accounting drift audit
-- ============================================================================

create or replace function public.prevent_wallet_funded_asset_edit_drift()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.acquisition_mode = 'wallet_funded' then
    if new.asset_type_id is distinct from old.asset_type_id
       or new.name is distinct from old.name
       or new.purchase_date is distinct from old.purchase_date
       or new.purchase_price is distinct from old.purchase_price
       or new.acquisition_costs is distinct from old.acquisition_costs
       or new.purchase_value is distinct from old.purchase_value
       or new.risk_level is distinct from old.risk_level
       or new.acquisition_mode is distinct from old.acquisition_mode then
      raise exception 'wallet_funded assets can only edit current_value, notes, tags, status, and custody_wallet_id; cost basis is derived from purchase transactions';
    end if;
  end if;

  return new;
end;
$$;

comment on function public.prevent_wallet_funded_asset_edit_drift() is
  'Prevents wallet-funded assets from editing accounting fields that must stay aligned to purchase transactions.';

drop trigger if exists trg_assets_prevent_wallet_funded_edit_drift on public.assets;
create trigger trg_assets_prevent_wallet_funded_edit_drift
before update on public.assets
for each row execute function public.prevent_wallet_funded_asset_edit_drift();

create or replace function public.asset_accounting_drift_audit()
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
  buy_transaction_count bigint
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
      coalesce(ts.buy_transaction_count, 0) as buy_transaction_count
    from public.assets a
    left join txn_summary ts
      on ts.asset_id = a.id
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
    b.buy_transaction_count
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
    b.buy_transaction_count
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
    b.buy_transaction_count
  from base b
  where b.asset_purchase_transaction_count > 0
    and b.buy_transaction_count > 0

  order by 1, 9 desc, 3;
$$;

comment on function public.asset_accounting_drift_audit() is
  'Returns wallet-funded asset accounting inconsistencies and transaction double-counting risks for the current user.';

revoke all on function public.asset_accounting_drift_audit() from public;
grant execute on function public.asset_accounting_drift_audit() to authenticated;

commit;
