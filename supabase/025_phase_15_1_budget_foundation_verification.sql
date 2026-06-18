-- ============================================================================
-- Phase 15.1 Budget Foundation Verification
-- Run after 025_phase_15_1_budget_foundation.sql.
-- ============================================================================

-- 1. Confirm budget tables exist and RLS is enabled.
select
  n.nspname as schema_name,
  c.relname as table_name,
  c.relrowsecurity as row_security_enabled,
  c.relforcerowsecurity as row_security_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in ('budget_periods', 'budget_lines')
order by c.relname;

-- 2. Confirm budget_periods columns.
select
  c.table_name,
  c.ordinal_position,
  c.column_name,
  c.data_type,
  c.udt_name,
  c.is_nullable,
  c.column_default
from information_schema.columns c
where c.table_schema = 'public'
  and c.table_name = 'budget_periods'
order by c.ordinal_position;

-- 3. Confirm budget_lines columns.
select
  c.table_name,
  c.ordinal_position,
  c.column_name,
  c.data_type,
  c.udt_name,
  c.is_nullable,
  c.column_default
from information_schema.columns c
where c.table_schema = 'public'
  and c.table_name = 'budget_lines'
order by c.ordinal_position;

-- 4. Confirm indexes, including active-scope uniqueness.
select
  schemaname,
  tablename,
  indexname,
  indexdef
from pg_indexes
where schemaname = 'public'
  and tablename in ('budget_periods', 'budget_lines')
order by tablename, indexname;

-- 5. Confirm constraints.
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
  and tc.table_name in ('budget_periods', 'budget_lines')
group by tc.table_name, tc.constraint_name, tc.constraint_type
order by tc.table_name, tc.constraint_type, tc.constraint_name;

-- 6. Confirm foreign keys.
select
  tc.table_name,
  tc.constraint_name,
  kcu.column_name,
  ccu.table_schema as foreign_table_schema,
  ccu.table_name as foreign_table_name,
  ccu.column_name as foreign_column_name
from information_schema.table_constraints tc
join information_schema.key_column_usage kcu
  on tc.constraint_schema = kcu.constraint_schema
 and tc.constraint_name = kcu.constraint_name
 and tc.table_name = kcu.table_name
join information_schema.constraint_column_usage ccu
  on tc.constraint_schema = ccu.constraint_schema
 and tc.constraint_name = ccu.constraint_name
where tc.table_schema = 'public'
  and tc.constraint_type = 'FOREIGN KEY'
  and tc.table_name in ('budget_periods', 'budget_lines')
order by tc.table_name, tc.constraint_name, kcu.ordinal_position;

-- 7. Confirm RLS policies.
select
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
from pg_policies
where schemaname = 'public'
  and tablename in ('budget_periods', 'budget_lines')
order by tablename, policyname;

-- 8. Confirm triggers.
select
  event_object_schema,
  event_object_table,
  trigger_name,
  action_timing,
  event_manipulation,
  action_statement
from information_schema.triggers
where event_object_schema = 'public'
  and event_object_table in ('budget_periods', 'budget_lines')
order by event_object_table, trigger_name;

-- 9. Confirm RPCs exist.
select
  r.routine_schema,
  r.routine_name,
  r.routine_type,
  r.data_type
from information_schema.routines r
where r.routine_schema = 'public'
  and r.routine_name in (
    'calculate_budget_line_actual',
    'create_budget_period',
    'upsert_budget_line',
    'archive_budget_line',
    'budget_actuals',
    'budget_summary'
  )
order by r.routine_name;

-- 10. Confirm function security mode and volatility.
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
    'calculate_budget_line_actual',
    'create_budget_period',
    'upsert_budget_line',
    'archive_budget_line',
    'budget_actuals',
    'budget_summary'
  )
order by p.proname, pg_get_function_arguments(p.oid);

-- 11. Confirm authenticated execute grants on public RPCs.
select
  routine_schema,
  routine_name,
  grantee,
  privilege_type
from information_schema.routine_privileges
where routine_schema = 'public'
  and routine_name in (
    'create_budget_period',
    'upsert_budget_line',
    'archive_budget_line',
    'budget_actuals',
    'budget_summary'
  )
  and grantee = 'authenticated'
order by routine_name, privilege_type;

-- 12. Confirm budget actual dependencies remain available.
select
  c.relname as table_name
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in (
    'transactions',
    'wallets',
    'assets',
    'asset_types',
    'expense_allocations',
    'expense_allocation_lines'
  )
order by c.relname;

select
  n.nspname as schema_name,
  p.proname as function_name,
  pg_get_function_arguments(p.oid) as arguments
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('current_app_user_id', 'asset_expense_charge_lines')
order by p.proname;

-- 13. Optional authenticated smoke test.
-- Run from an authenticated SQL context only, then rollback.
--
-- begin;
--   select *
--   from public.create_budget_period(jsonb_build_object(
--     'period_type', 'monthly',
--     'period_start', current_date,
--     'name', 'Smoke Test Budget'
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
--     'budget_amount', 1000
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
--   select * from public.budget_actuals((select id from period_row));
--
--   with period_row as (
--     select id
--     from public.budget_periods
--     where user_id = public.current_app_user_id()
--       and period_type = 'monthly'
--       and period_start = date_trunc('month', current_date)::date
--     limit 1
--   )
--   select * from public.budget_summary((select id from period_row));
-- rollback;
