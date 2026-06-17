-- ============================================================================
-- Phase 14.2 Recurring Rule CRUD RPC Verification
-- Run after 022_phase_14_2_recurring_rule_crud_rpcs.sql.
-- ============================================================================

-- 1. Confirm RPCs exist.
select
  r.routine_schema,
  r.routine_name,
  r.routine_type,
  r.data_type
from information_schema.routines r
where r.routine_schema = 'public'
  and r.routine_name in (
    'calculate_recurring_next_run_date',
    'preview_recurring_rule',
    'create_recurring_rule',
    'update_recurring_rule',
    'toggle_recurring_rule',
    'archive_recurring_rule'
  )
order by r.routine_name;

-- 2. Confirm function security mode and volatility.
select
  n.nspname as schema_name,
  p.proname as function_name,
  pg_get_function_arguments(p.oid) as arguments,
  pg_get_function_result(p.oid) as result_type,
  p.prosecdef as security_definer,
  p.provolatile as volatility
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'calculate_recurring_next_run_date',
    'preview_recurring_rule',
    'create_recurring_rule',
    'update_recurring_rule',
    'toggle_recurring_rule',
    'archive_recurring_rule'
  )
order by p.proname, pg_get_function_arguments(p.oid);

-- 3. Confirm authenticated execute grants.
select
  routine_schema,
  routine_name,
  grantee,
  privilege_type
from information_schema.routine_privileges
where routine_schema = 'public'
  and routine_name in (
    'calculate_recurring_next_run_date',
    'preview_recurring_rule',
    'create_recurring_rule',
    'update_recurring_rule',
    'toggle_recurring_rule',
    'archive_recurring_rule'
  )
  and grantee = 'authenticated'
order by routine_name, privilege_type;

-- 4. Smoke-test date calculation.
select
  public.calculate_recurring_next_run_date(date '2026-01-01', 'daily', 1, date '2026-01-03') as daily_next,
  public.calculate_recurring_next_run_date(date '2026-01-01', 'weekly', 1, date '2026-01-08') as weekly_next,
  public.calculate_recurring_next_run_date(date '2026-01-31', 'monthly', 1, date '2026-02-01') as monthly_next,
  public.calculate_recurring_next_run_date(date '2026-01-01', 'quarterly', 1, date '2026-04-01') as quarterly_next,
  public.calculate_recurring_next_run_date(date '2026-01-01', 'yearly', 1, date '2027-01-01') as yearly_next;

-- 5. Confirm Phase 14.1 table dependencies are present.
select
  c.relname as table_name,
  c.relrowsecurity as row_security_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('recurring_rules', 'recurring_rule_runs')
order by c.relname;

-- 6. Confirm CRUD target columns exist.
select
  table_name,
  column_name,
  data_type,
  udt_name,
  is_nullable
from information_schema.columns
where table_schema = 'public'
  and table_name = 'recurring_rules'
  and column_name in (
    'user_id',
    'name',
    'rule_type',
    'transaction_type',
    'amount',
    'fee',
    'tax',
    'wallet_id',
    'to_wallet_id',
    'asset_id',
    'frequency',
    'interval_count',
    'start_date',
    'end_date',
    'next_run',
    'next_run_date',
    'status',
    'is_active',
    'description_template',
    'reference_prefix',
    'allocation_enabled',
    'allocation_method',
    'allocation_target_scope',
    'allocation_target_asset_type_id'
  )
order by ordinal_position;

-- 7. Optional authenticated smoke test.
-- Run this from an authenticated SQL context only, then rollback.
-- It creates no transactions and can be safely rolled back.
--
-- begin;
--   select *
--   from public.create_recurring_rule(jsonb_build_object(
--     'name', 'RPC smoke test recurring expense',
--     'rule_type', 'generic_expense',
--     'transaction_type', 'expense',
--     'amount', 1,
--     'frequency', 'monthly',
--     'start_date', current_date
--   ));
-- rollback;
