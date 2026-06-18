-- ============================================================================
-- Phase 14.7 Recurring Automation Runner Verification
-- Run after 024_phase_14_7_recurring_automation_runner.sql.
-- ============================================================================

-- 1. Confirm RPC exists.
select
  r.routine_schema,
  r.routine_name,
  r.routine_type,
  r.data_type
from information_schema.routines r
where r.routine_schema = 'public'
  and r.routine_name = 'run_due_recurring_rules';

-- 2. Confirm security mode and signature.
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
  and p.proname = 'run_due_recurring_rules'
order by pg_get_function_arguments(p.oid);

-- 3. Confirm authenticated execute grant.
select
  routine_schema,
  routine_name,
  grantee,
  privilege_type
from information_schema.routine_privileges
where routine_schema = 'public'
  and routine_name = 'run_due_recurring_rules'
  and grantee = 'authenticated'
order by privilege_type;

-- 4. Confirm dependencies.
select
  c.relname as table_name,
  c.relrowsecurity as row_security_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('recurring_rules', 'recurring_rule_runs', 'transactions', 'expense_allocations')
order by c.relname;

-- 5. Preview rules that would be picked up today for the current user.
select
  id,
  name,
  transaction_type,
  amount,
  next_run_date,
  status
from public.recurring_rules
where user_id = public.current_app_user_id()
  and lower(coalesce(status, '')) = 'active'
  and next_run_date is not null
  and next_run_date <= current_date
order by next_run_date asc, created_at asc, id asc;

-- 6. Optional authenticated smoke test.
-- Run from an authenticated SQL context only, then rollback.
--
-- begin;
--   select *
--   from public.run_due_recurring_rules(current_date);
-- rollback;

-- 7. Confirm generated/failed runs are visible to notification engine.
select
  id,
  rule_id,
  scheduled_for,
  run_mode,
  run_status,
  transaction_id,
  allocation_id,
  error_message,
  created_at
from public.recurring_rule_runs
where user_id = public.current_app_user_id()
order by created_at desc
limit 25;
