-- ============================================================================
-- Phase 20.1 Global Search Type Safety Verification
-- Run after 033_phase_20_1_global_search_type_safety.sql.
-- ============================================================================

-- 1. Confirm global_search exists with expected signature.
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
  and p.proname = 'global_search'
order by pg_get_function_arguments(p.oid);

-- 2. Confirm authenticated execute grant.
select
  routine_schema,
  routine_name,
  grantee,
  privilege_type
from information_schema.routine_privileges
where routine_schema = 'public'
  and routine_name = 'global_search'
  and grantee = 'authenticated';

-- 3. Confirm array-backed asset tags are still text[].
select
  table_name,
  column_name,
  data_type,
  udt_name
from information_schema.columns
where table_schema = 'public'
  and table_name = 'assets'
  and column_name = 'tags';

-- 4. Optional authenticated smoke tests.
-- These should not throw "COALESCE types text and text[] cannot be matched".
--
-- select * from public.global_search('asset', 20);
-- select * from public.global_search('wallet', 20);
-- select * from public.global_search('expense', 20);
-- select * from public.global_search('goal', 20);
-- select * from public.global_search('recurring', 20);
-- select * from public.global_search('budget', 20);
-- select * from public.global_search('bank', 20);
