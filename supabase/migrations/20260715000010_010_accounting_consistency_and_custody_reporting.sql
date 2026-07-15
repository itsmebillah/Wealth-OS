begin;

-- ============================================================================
-- Phase 10A: Accounting Consistency Fixes
-- Phase 10B: Custody / Broker Reporting Foundation
-- Scope:
--   - align wallet_balances with transfer destination behavior used by frontend
--   - keep custody metadata excluded from wallet cash balances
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
