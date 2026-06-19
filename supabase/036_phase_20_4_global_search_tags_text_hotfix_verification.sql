-- ============================================================================
-- Phase 20.4 Global Search Tags Text Hotfix Verification
-- Run after 036_phase_20_4_global_search_tags_text_hotfix.sql.
-- ============================================================================

-- 1. Confirm global_search exists.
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

-- 2. Confirm asset tags and transaction notes/description are text.
select
  table_name,
  column_name,
  data_type,
  udt_name,
  is_nullable
from information_schema.columns
where table_schema = 'public'
  and (
    (table_name = 'assets' and column_name in ('id', 'user_id', 'name', 'notes', 'tags'))
    or (table_name = 'transactions' and column_name in ('id', 'user_id', 'description', 'notes', 'transaction_type'))
  )
order by table_name, column_name;

-- 3. Confirm the safe production tags expression resolves as text.
select
  pg_typeof(coalesce(tags, '')::text) as safe_tags_text_type
from public.assets
limit 1;

-- 4. Optional authenticated smoke tests.
-- These should not throw "COALESCE types text and text[] cannot be matched".
--
-- select * from public.global_search('asset', 20);
-- select * from public.global_search('bank', 20);
-- select * from public.global_search('expense', 20);
-- select * from public.global_search('goal', 20);
-- select * from public.global_search('recurring', 20);
-- select * from public.global_search('budget', 20);
