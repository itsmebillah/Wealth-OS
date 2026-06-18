-- ============================================================================
-- Phase 15.2 Budget Tracking Engine Verification
-- Run after 026_phase_15_2_budget_tracking_engine.sql.
-- ============================================================================

-- 1. Confirm Phase 15.1 budget tables still exist.
select
  n.nspname as schema_name,
  c.relname as table_name,
  c.relrowsecurity as row_security_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in ('budget_periods', 'budget_lines')
order by c.relname;

-- 2. Confirm Phase 15.2 RPCs exist.
select
  r.routine_schema,
  r.routine_name,
  r.routine_type,
  r.data_type
from information_schema.routines r
where r.routine_schema = 'public'
  and r.routine_name in (
    'budget_status_for_values',
    'budget_tracking',
    'current_budget_tracking',
    'budget_tracking_summary',
    'current_budget_tracking_summary'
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
    'budget_status_for_values',
    'budget_tracking',
    'current_budget_tracking',
    'budget_tracking_summary',
    'current_budget_tracking_summary'
  )
order by p.proname, pg_get_function_arguments(p.oid);

-- 4. Confirm authenticated execute grants on public tracking RPCs.
select
  routine_schema,
  routine_name,
  grantee,
  privilege_type
from information_schema.routine_privileges
where routine_schema = 'public'
  and routine_name in (
    'budget_status_for_values',
    'budget_tracking',
    'current_budget_tracking',
    'budget_tracking_summary',
    'current_budget_tracking_summary'
  )
  and grantee = 'authenticated'
order by routine_name, privilege_type;

-- 5. Confirm status mapping behavior.
select
  public.budget_status_for_values(100, 25, 75, 25, 80) as healthy_status,
  public.budget_status_for_values(100, 80, 20, 80, 80) as warning_status,
  public.budget_status_for_values(100, 100, 0, 100, 80) as fully_used_exceeded_status,
  public.budget_status_for_values(100, 125, -25, 125, 80) as exceeded_status,
  public.budget_status_for_values(0, 10, -10, 100, 80) as zero_budget_exceeded_status;

-- 6. Confirm Phase 15.1 dependency RPCs remain available.
select
  n.nspname as schema_name,
  p.proname as function_name,
  pg_get_function_arguments(p.oid) as arguments
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'budget_actuals',
    'budget_summary',
    'calculate_budget_line_actual'
  )
order by p.proname;

-- 7. Optional authenticated smoke test.
-- Run from an authenticated SQL context only, then rollback.
--
-- begin;
--   select *
--   from public.create_budget_period(jsonb_build_object(
--     'period_type', 'monthly',
--     'period_start', current_date,
--     'name', 'Phase 15.2 Smoke Monthly'
--   ));
--
--   with period_row as (
--     select id
--     from public.budget_periods
--     where user_id = public.current_app_user_id()
--       and period_type = 'monthly'
--       and period_start = date_trunc('month', current_date)::date
--     limit 1
--   )
--   select *
--   from public.upsert_budget_line(jsonb_build_object(
--     'budget_period_id', (select id from period_row),
--     'scope_type', 'overall',
--     'direction', 'expense',
--     'budget_amount', 1000,
--     'alert_threshold_pct', 80
--   ));
--
--   with period_row as (
--     select id
--     from public.budget_periods
--     where user_id = public.current_app_user_id()
--       and period_type = 'monthly'
--       and period_start = date_trunc('month', current_date)::date
--     limit 1
--   )
--   select * from public.budget_tracking((select id from period_row));
--
--   select * from public.current_budget_tracking('monthly', current_date);
--   select * from public.current_budget_tracking('yearly', current_date);
--
--   with period_row as (
--     select id
--     from public.budget_periods
--     where user_id = public.current_app_user_id()
--       and period_type = 'monthly'
--       and period_start = date_trunc('month', current_date)::date
--     limit 1
--   )
--   select * from public.budget_tracking_summary((select id from period_row));
--
--   select * from public.current_budget_tracking_summary('monthly', current_date);
--   select * from public.current_budget_tracking_summary('yearly', current_date);
-- rollback;
