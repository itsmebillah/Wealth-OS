begin;

-- ============================================================================
-- Restore missing wallet_balances view
-- Scope:
--   - restores the canonical wallet cash balance view required by
--     create_asset_with_funding()
--   - preserves existing accounting behavior from Phase 10
--   - does not modify wallets, assets, transactions, or balances
-- ============================================================================

create or replace view public.wallet_balances as
with wallet_cash_flows as (
  select
    w.id as wallet_id,
    w.user_id,
    w.name,
    w.wallet_type,
    w.currency_code,
    w.status,
    w.opening_balance,
    coalesce((
      select sum(
        case
          when t.transaction_type in ('deposit','income','dividend','interest','profit','asset_sale','sell','bonus_share')
            then t.amount - t.fee
          when t.transaction_type in ('withdrawal','expense','buy','asset_purchase','maintenance_fee','transfer')
            then -(t.amount + t.fee)
          else 0
        end
      )
      from public.transactions t
      where t.wallet_id = w.id
    ), 0)::numeric(18,2) as source_wallet_flow,
    coalesce((
      select sum(t.amount)
      from public.transactions t
      where t.transaction_type = 'transfer'
        and t.to_wallet_id = w.id
    ), 0)::numeric(18,2) as transfer_in_flow
  from public.wallets w
)
select
  wallet_id,
  user_id,
  name,
  wallet_type,
  currency_code,
  status,
  opening_balance,
  (opening_balance + source_wallet_flow + transfer_in_flow)::numeric(18,2) as current_balance
from wallet_cash_flows;

comment on view public.wallet_balances is
  'Calculated wallet cash balances derived from opening balance plus transactions. Transfer destinations are credited; custody-linked assets are intentionally excluded.';

commit;

-- Verification SQL
-- 1. Confirm view exists
-- select schemaname, viewname
-- from pg_views
-- where schemaname = 'public'
--   and viewname = 'wallet_balances';
--
-- 2. Confirm rows return
-- select *
-- from public.wallet_balances
-- order by wallet_id
-- limit 20;
--
-- 3. Confirm create_asset_with_funding() can resolve the dependency
-- select
--   p.proname as function_name,
--   pg_get_functiondef(p.oid) like '%public.wallet_balances%' as reads_wallet_balances
-- from pg_proc p
-- join pg_namespace n
--   on n.oid = p.pronamespace
-- where n.nspname = 'public'
--   and p.proname = 'create_asset_with_funding';
