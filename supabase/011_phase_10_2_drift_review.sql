-- ============================================================================
-- Phase 10.2 one-time accounting drift review
-- Purpose:
--   Review all current wallet-funded asset inconsistencies without changing data.
-- ============================================================================

select
  issue_type,
  asset_id,
  asset_name,
  acquisition_mode,
  asset_purchase_value,
  asset_purchase_transaction_value,
  buy_transaction_value,
  transaction_derived_invested_capital,
  variance_amount,
  asset_purchase_transaction_count,
  buy_transaction_count
from public.asset_accounting_drift_audit()
order by issue_type, abs(variance_amount) desc, asset_name;

select
  issue_type,
  count(*) as affected_asset_count,
  coalesce(sum(abs(variance_amount)), 0)::numeric(18,2) as total_absolute_variance
from public.asset_accounting_drift_audit()
group by issue_type
order by issue_type;
