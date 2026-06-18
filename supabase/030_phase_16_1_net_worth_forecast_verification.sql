-- ============================================================================
-- Phase 16.1 Net Worth Forecast Verification
-- Run after 030_phase_16_1_net_worth_forecast.sql.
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
    'assets',
    'wallets',
    'transactions',
    'recurring_rules'
  )
order by c.relname;

-- 2. Confirm Phase 16.1 Net Worth RPCs exist.
select
  r.routine_schema,
  r.routine_name,
  r.routine_type,
  r.data_type
from information_schema.routines r
where r.routine_schema = 'public'
  and r.routine_name in (
    'normalize_net_worth_forecast_scenario',
    'current_net_worth',
    'net_worth_forecast',
    'net_worth_forecast_scenarios',
    'net_worth_forecast_windows'
  )
order by r.routine_name;

-- 3. Confirm function security mode, volatility, arguments, and return types.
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
    'normalize_net_worth_forecast_scenario',
    'current_net_worth',
    'net_worth_forecast',
    'net_worth_forecast_scenarios',
    'net_worth_forecast_windows'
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
    'normalize_net_worth_forecast_scenario',
    'current_net_worth',
    'net_worth_forecast',
    'net_worth_forecast_scenarios',
    'net_worth_forecast_windows'
  )
  and grantee = 'authenticated'
order by routine_name, privilege_type;

-- 5. Confirm upstream forecast dependencies remain available.
select
  n.nspname as schema_name,
  p.proname as function_name,
  pg_get_function_arguments(p.oid) as arguments
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'current_app_user_id',
    'normalize_forecast_window_days',
    'forecast_projection'
  )
order by p.proname, pg_get_function_arguments(p.oid);

-- 6. Confirm supported scenario normalization.
select
  public.normalize_net_worth_forecast_scenario('conservative') as conservative_scenario,
  public.normalize_net_worth_forecast_scenario('expected') as expected_scenario,
  public.normalize_net_worth_forecast_scenario('optimistic') as optimistic_scenario,
  public.normalize_net_worth_forecast_scenario('unknown') as unsupported_defaults_to_expected,
  public.normalize_net_worth_forecast_scenario(null) as null_defaults_to_expected;

-- 7. Confirm supported forecast window normalization.
select
  public.normalize_forecast_window_days(30) as window_30,
  public.normalize_forecast_window_days(90) as window_90,
  public.normalize_forecast_window_days(180) as window_180,
  public.normalize_forecast_window_days(365) as window_365,
  public.normalize_forecast_window_days(45) as unsupported_defaults_to_90,
  public.normalize_forecast_window_days(null) as null_defaults_to_90;

-- 8. Optional authenticated smoke tests.
-- Run from an authenticated SQL context.
--
-- select *
-- from public.current_net_worth();
--
-- select *
-- from public.net_worth_forecast(30, 'conservative');
--
-- select *
-- from public.net_worth_forecast(90, 'expected');
--
-- select *
-- from public.net_worth_forecast(365, 'optimistic');
--
-- select *
-- from public.net_worth_forecast_scenarios(90);
--
-- select *
-- from public.net_worth_forecast_windows('expected');
