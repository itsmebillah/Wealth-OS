-- ============================================================================
-- Phase 16.0 Forecast Engine Foundation Verification
-- Run after 027_phase_16_0_forecast_engine_foundation.sql.
-- ============================================================================

-- 1. Confirm required source tables exist.
select
  n.nspname as schema_name,
  c.relname as table_name,
  c.relrowsecurity as row_security_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in (
    'transactions',
    'wallets',
    'assets',
    'goals',
    'recurring_rules',
    'budget_periods',
    'budget_lines'
  )
order by c.relname;

-- 2. Confirm forecast RPCs exist.
select
  r.routine_schema,
  r.routine_name,
  r.routine_type,
  r.data_type
from information_schema.routines r
where r.routine_schema = 'public'
  and r.routine_name in (
    'normalize_forecast_window_days',
    'forecast_projection'
  )
order by r.routine_name;

-- 3. Confirm function security mode and volatility.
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
    'normalize_forecast_window_days',
    'forecast_projection'
  )
order by p.proname, pg_get_function_arguments(p.oid);

-- 4. Confirm authenticated execute grants.
select
  routine_schema,
  routine_name,
  grantee,
  privilege_type
from information_schema.routine_privileges
where routine_schema = 'public'
  and routine_name in (
    'normalize_forecast_window_days',
    'forecast_projection'
  )
  and grantee = 'authenticated'
order by routine_name, privilege_type;

-- 5. Confirm supported forecast window normalization.
select
  public.normalize_forecast_window_days(30) as window_30,
  public.normalize_forecast_window_days(90) as window_90,
  public.normalize_forecast_window_days(180) as window_180,
  public.normalize_forecast_window_days(365) as window_365,
  public.normalize_forecast_window_days(45) as unsupported_defaults_to_90,
  public.normalize_forecast_window_days(null) as null_defaults_to_90;

-- 6. Confirm required upstream RPC dependencies remain available.
select
  n.nspname as schema_name,
  p.proname as function_name,
  pg_get_function_arguments(p.oid) as arguments
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'current_app_user_id',
    'calculate_recurring_next_run_date',
    'budget_tracking'
  )
order by p.proname;

-- 7. Optional authenticated smoke test.
-- Run from an authenticated SQL context.
--
-- select *
-- from public.forecast_projection(30)
-- order by forecast_type;
--
-- select *
-- from public.forecast_projection(90)
-- order by forecast_type;
--
-- select *
-- from public.forecast_projection(180)
-- order by forecast_type;
--
-- select *
-- from public.forecast_projection(365)
-- order by forecast_type;
