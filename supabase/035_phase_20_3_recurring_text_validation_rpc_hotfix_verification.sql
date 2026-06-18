-- ============================================================================
-- Phase 20.3 Recurring RPC Text Validation Hotfix Verification
-- Run after 035_phase_20_3_recurring_text_validation_rpc_hotfix.sql.
-- ============================================================================

-- 1. Confirm there is no requirement for public.transaction_type.
-- It is acceptable for this query to return zero rows in production.
select
  n.nspname as schema_name,
  t.typname as type_name
from pg_type t
join pg_namespace n on n.oid = t.typnamespace
where n.nspname = 'public'
  and t.typname = 'transaction_type';

-- 2. Confirm recurring RPCs exist.
select
  n.nspname as schema_name,
  p.proname as function_name,
  pg_get_function_arguments(p.oid) as arguments,
  pg_get_function_result(p.oid) as result_type,
  p.prosecdef as security_definer
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'is_supported_recurring_transaction_type',
    'preview_recurring_rule',
    'create_recurring_rule',
    'update_recurring_rule'
  )
order by p.proname, pg_get_function_arguments(p.oid);

-- 3. Confirm helper accepts current production values.
select
  public.is_supported_recurring_transaction_type('asset_purchase') as supports_asset_purchase,
  public.is_supported_recurring_transaction_type('bonus_share') as supports_bonus_share,
  public.is_supported_recurring_transaction_type('deposit') as supports_deposit,
  public.is_supported_recurring_transaction_type('expense') as supports_expense,
  public.is_supported_recurring_transaction_type('profit') as supports_profit,
  public.is_supported_recurring_transaction_type('rights_share') as supports_rights_share,
  public.is_supported_recurring_transaction_type('not_a_type') as rejects_unknown;

-- 4. Confirm current transaction values are visible from the table.
select distinct
  transaction_type::text as transaction_type
from public.transactions
where transaction_type is not null
order by transaction_type::text;

-- 5. Optional authenticated smoke tests.
-- Run from an authenticated SQL context.
--
-- select public.preview_recurring_rule(jsonb_build_object(
--   'name', 'Deposit smoke test',
--   'rule_type', 'monthly_dps_contribution',
--   'transaction_type', 'deposit',
--   'amount', 100,
--   'frequency', 'monthly',
--   'start_date', current_date
-- ));
--
-- select public.preview_recurring_rule(jsonb_build_object(
--   'name', 'Profit smoke test',
--   'rule_type', 'generic_income',
--   'transaction_type', 'profit',
--   'amount', 100,
--   'frequency', 'monthly',
--   'start_date', current_date
-- ));
--
-- select public.preview_recurring_rule(jsonb_build_object(
--   'name', 'Bonus share smoke test',
--   'rule_type', 'generic_income',
--   'transaction_type', 'bonus_share',
--   'amount', 100,
--   'frequency', 'monthly',
--   'start_date', current_date
-- ));
