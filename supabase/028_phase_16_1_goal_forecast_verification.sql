-- ============================================================================
-- Phase 16.1 Goal Forecast Verification
-- Run after 028_phase_16_1_goal_forecast.sql.
-- ============================================================================

-- 1. Confirm goals table exists.
select
  n.nspname as schema_name,
  c.relname as table_name,
  c.relrowsecurity as row_security_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname = 'goals';

-- 2. Confirm goal forecast RPC exists.
select
  r.routine_schema,
  r.routine_name,
  r.routine_type,
  r.data_type
from information_schema.routines r
where r.routine_schema = 'public'
  and r.routine_name = 'goal_completion_forecast';

-- 3. Confirm function security mode and result shape.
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
  and p.proname = 'goal_completion_forecast';

-- 4. Confirm authenticated execute grant.
select
  routine_schema,
  routine_name,
  grantee,
  privilege_type
from information_schema.routine_privileges
where routine_schema = 'public'
  and routine_name = 'goal_completion_forecast'
  and grantee = 'authenticated'
order by routine_name, privilege_type;

-- 5. Confirm Phase 16.0 dependency remains available.
select
  n.nspname as schema_name,
  p.proname as function_name,
  pg_get_function_arguments(p.oid) as arguments
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('current_app_user_id', 'forecast_projection')
order by p.proname;

-- 6. Optional authenticated smoke test.
-- Run from an authenticated SQL context.
--
-- select *
-- from public.goal_completion_forecast()
-- order by forecast_status, estimated_completion_date nulls last, goal_name;
