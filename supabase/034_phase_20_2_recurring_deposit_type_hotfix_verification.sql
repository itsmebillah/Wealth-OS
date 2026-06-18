-- ============================================================================
-- Phase 20.2 Recurring Deposit Transaction Type Hotfix Verification
-- Run after 034_phase_20_2_recurring_deposit_type_hotfix.sql.
-- ============================================================================

-- 1. Confirm canonical transaction enum contains recurring-supported workflows.
select
  e.enumlabel as transaction_type
from pg_enum e
join pg_type t on t.oid = e.enumtypid
join pg_namespace n on n.oid = t.typnamespace
where n.nspname = 'public'
  and t.typname = 'transaction_type'
  and e.enumlabel in (
    'deposit',
    'income',
    'expense',
    'maintenance_fee',
    'transfer',
    'asset_purchase',
    'asset_sale'
  )
order by e.enumsortorder;

-- 2. Confirm helper exists.
select
  n.nspname as schema_name,
  p.proname as function_name,
  pg_get_function_arguments(p.oid) as arguments,
  pg_get_function_result(p.oid) as result_type
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname = 'is_supported_recurring_transaction_type';

-- 3. Confirm helper accepts supported workflows and rejects unsupported values.
select
  public.is_supported_recurring_transaction_type('deposit') as supports_deposit,
  public.is_supported_recurring_transaction_type('income') as supports_income,
  public.is_supported_recurring_transaction_type('expense') as supports_expense,
  public.is_supported_recurring_transaction_type('transfer') as supports_transfer,
  public.is_supported_recurring_transaction_type('not_a_type') as rejects_unknown;

-- 4. Optional authenticated smoke tests.
-- Run from an authenticated SQL context. These should not throw
-- "Unsupported transaction_type deposit".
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
--   'name', 'Income smoke test',
--   'rule_type', 'generic_income',
--   'transaction_type', 'income',
--   'amount', 100,
--   'frequency', 'monthly',
--   'start_date', current_date
-- ));
--
-- select public.preview_recurring_rule(jsonb_build_object(
--   'name', 'Expense smoke test',
--   'rule_type', 'generic_expense',
--   'transaction_type', 'expense',
--   'amount', 100,
--   'frequency', 'monthly',
--   'start_date', current_date
-- ));
