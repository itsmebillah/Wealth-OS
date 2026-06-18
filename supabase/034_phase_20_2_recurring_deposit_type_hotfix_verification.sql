-- ============================================================================
-- Phase 20.2 Recurring Transaction Type Text Validation Verification
-- Run after 034_phase_20_2_recurring_deposit_type_hotfix.sql.
-- ============================================================================

-- 1. Confirm production tables exist. This audit intentionally does not look
-- for public.transaction_type because production stores transaction values
-- without that PostgreSQL enum.
select
  n.nspname as schema_name,
  c.relname as table_name
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in ('transactions', 'recurring_rules')
order by c.relname;

-- 2. Confirm current production transaction values.
select distinct
  transaction_type::text as transaction_type
from public.transactions
where transaction_type is not null
order by transaction_type::text;

-- 3. Confirm helper exists.
select
  n.nspname as schema_name,
  p.proname as function_name,
  pg_get_function_arguments(p.oid) as arguments,
  pg_get_function_result(p.oid) as result_type
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname = 'is_supported_recurring_transaction_type';

-- 4. Confirm helper accepts production-supported workflows.
select
  public.is_supported_recurring_transaction_type('asset_purchase') as supports_asset_purchase,
  public.is_supported_recurring_transaction_type('bonus_share') as supports_bonus_share,
  public.is_supported_recurring_transaction_type('deposit') as supports_deposit,
  public.is_supported_recurring_transaction_type('expense') as supports_expense,
  public.is_supported_recurring_transaction_type('profit') as supports_profit,
  public.is_supported_recurring_transaction_type('rights_share') as supports_rights_share,
  public.is_supported_recurring_transaction_type('not_a_type') as rejects_unknown;

-- 5. Optional authenticated smoke tests.
-- Run from an authenticated SQL context. These should not throw
-- "Unsupported transaction_type deposit" and should not reference
-- public.transaction_type.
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
--   'name', 'Expense smoke test',
--   'rule_type', 'generic_expense',
--   'transaction_type', 'expense',
--   'amount', 100,
--   'frequency', 'monthly',
--   'start_date', current_date
-- ));
