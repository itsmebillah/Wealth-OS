-- ============================================================================
-- Phase 14.3 Recurring Rule Run Once Verification
-- Run after 023_phase_14_3_recurring_rule_run_once.sql.
-- ============================================================================

-- 1. Confirm RPC exists.
select
  r.routine_schema,
  r.routine_name,
  r.routine_type,
  r.data_type
from information_schema.routines r
where r.routine_schema = 'public'
  and r.routine_name = 'run_recurring_rule_once';

-- 2. Confirm function security mode and signature.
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
  and p.proname = 'run_recurring_rule_once'
order by pg_get_function_arguments(p.oid);

-- 3. Confirm authenticated execute grant.
select
  routine_schema,
  routine_name,
  grantee,
  privilege_type
from information_schema.routine_privileges
where routine_schema = 'public'
  and routine_name = 'run_recurring_rule_once'
  and grantee = 'authenticated'
order by privilege_type;

-- 4. Confirm required dependencies exist.
select
  c.relname as table_name,
  c.relrowsecurity as row_security_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in (
    'recurring_rules',
    'recurring_rule_runs',
    'transactions',
    'expense_allocations'
  )
order by c.relname;

-- 5. Confirm duplicate-protection constraint exists.
select
  tc.table_name,
  tc.constraint_name,
  tc.constraint_type,
  string_agg(kcu.column_name, ', ' order by kcu.ordinal_position) as constrained_columns
from information_schema.table_constraints tc
left join information_schema.key_column_usage kcu
  on tc.constraint_schema = kcu.constraint_schema
 and tc.constraint_name = kcu.constraint_name
 and tc.table_name = kcu.table_name
where tc.table_schema = 'public'
  and tc.table_name = 'recurring_rule_runs'
  and tc.constraint_name = 'recurring_rule_runs_unique_rule_date'
group by tc.table_name, tc.constraint_name, tc.constraint_type;

-- 6. Confirm generated run ledger links are present.
select
  column_name,
  data_type,
  udt_name,
  is_nullable
from information_schema.columns
where table_schema = 'public'
  and table_name = 'recurring_rule_runs'
  and column_name in (
    'user_id',
    'rule_id',
    'scheduled_for',
    'run_mode',
    'run_status',
    'transaction_id',
    'allocation_id',
    'error_message',
    'created_at'
  )
order by ordinal_position;

-- 7. Optional authenticated direct-transaction smoke test.
-- Run from an authenticated SQL context only, then rollback.
-- This creates a recurring rule, generated transaction, and run ledger inside
-- the transaction, then rolls all of it back.
--
-- begin;
--   with created_rule as (
--     select *
--     from public.create_recurring_rule(jsonb_build_object(
--       'name', 'Run once smoke test income',
--       'rule_type', 'generic_income',
--       'transaction_type', 'income',
--       'amount', 1,
--       'frequency', 'monthly',
--       'start_date', current_date
--     ))
--   )
--   select *
--   from public.run_recurring_rule_once(
--     (select rule_id from created_rule),
--     current_date
--   );
-- rollback;

-- 8. Optional idempotency check.
-- Run from an authenticated SQL context only, then rollback.
-- The second call should return the existing recurring_rule_runs result and
-- should not create a second transaction for the same rule/date.
--
-- begin;
--   create temp table tmp_run_once_rule as
--   select *
--   from public.create_recurring_rule(jsonb_build_object(
--     'name', 'Run once idempotency smoke test',
--     'rule_type', 'generic_income',
--     'transaction_type', 'income',
--     'amount', 1,
--     'frequency', 'monthly',
--     'start_date', current_date
--   ));
--
--   select *
--   from public.run_recurring_rule_once(
--     (select rule_id from tmp_run_once_rule),
--     current_date
--   );
--
--   select *
--   from public.run_recurring_rule_once(
--     (select rule_id from tmp_run_once_rule),
--     current_date
--   );
--
--   select count(*) as run_ledger_count
--   from public.recurring_rule_runs
--   where rule_id = (select rule_id from tmp_run_once_rule)
--     and scheduled_for = current_date;
-- rollback;

-- 9. Optional allocated recurring expense smoke test.
-- Run from an authenticated SQL context only, with a real wallet_id and
-- asset_type_id that belongs to active assets, then rollback.
-- Expected: transaction_id contains create_allocated_expense source_transaction_id
-- and allocation_id contains the generated expense_allocations id.
--
-- begin;
--   with created_rule as (
--     select *
--     from public.create_recurring_rule(jsonb_build_object(
--       'name', 'Run once allocated feed cost smoke test',
--       'rule_type', 'monthly_feed_cost',
--       'transaction_type', 'expense',
--       'wallet_id', 'REPLACE_WITH_WALLET_ID',
--       'amount', 100,
--       'frequency', 'monthly',
--       'start_date', current_date,
--       'allocation_enabled', true,
--       'allocation_method', 'equal',
--       'allocation_target_scope', 'asset_type',
--       'allocation_target_asset_type_id', 'REPLACE_WITH_ASSET_TYPE_ID'
--     ))
--   )
--   select *
--   from public.run_recurring_rule_once(
--     (select rule_id from created_rule),
--     current_date
--   );
-- rollback;
