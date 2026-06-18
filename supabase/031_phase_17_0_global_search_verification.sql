-- ============================================================================
-- Phase 17.0 Global Search Verification
-- Run after 031_phase_17_0_global_search.sql.
-- ============================================================================

-- 1. Confirm required persisted search tables exist.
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
    'goals',
    'recurring_rules',
    'budget_periods',
    'budget_lines'
  )
order by c.relname;

-- 2. Confirm global search RPC exists.
select
  r.routine_schema,
  r.routine_name,
  r.routine_type,
  r.data_type
from information_schema.routines r
where r.routine_schema = 'public'
  and r.routine_name = 'global_search';

-- 3. Confirm function security mode, volatility, arguments, and return type.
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

-- 4. Confirm authenticated execute grant.
select
  routine_schema,
  routine_name,
  grantee,
  privilege_type
from information_schema.routine_privileges
where routine_schema = 'public'
  and routine_name = 'global_search'
  and grantee = 'authenticated';

-- 5. Confirm search target columns exist.
select
  table_name,
  column_name,
  data_type,
  udt_name,
  is_nullable
from information_schema.columns
where table_schema = 'public'
  and (
    (table_name = 'assets' and column_name in ('id', 'user_id', 'name', 'notes', 'tags', 'status', 'current_value', 'created_at'))
    or (table_name = 'wallets' and column_name in ('id', 'user_id', 'name', 'wallet_type', 'currency_code', 'notes', 'status', 'created_at'))
    or (table_name = 'transactions' and column_name in ('id', 'user_id', 'wallet_id', 'asset_id', 'transaction_date', 'transaction_type', 'amount', 'description', 'reference_no', 'created_at'))
    or (table_name = 'goals' and column_name in ('id', 'user_id', 'name', 'target_amount', 'notes', 'priority', 'status', 'created_at'))
    or (table_name = 'recurring_rules' and column_name in ('id', 'user_id', 'name', 'rule_type', 'transaction_type', 'amount', 'frequency', 'description_template', 'reference_prefix', 'created_at'))
    or (table_name = 'budget_periods' and column_name in ('id', 'user_id', 'period_type', 'period_start', 'name'))
    or (table_name = 'budget_lines' and column_name in ('id', 'user_id', 'budget_period_id', 'scope_type', 'scope_key', 'asset_type_id', 'wallet_id', 'direction', 'budget_amount', 'notes', 'status', 'created_at'))
  )
order by table_name, column_name;

-- 6. Optional authenticated smoke tests.
-- Run from an authenticated SQL context.
--
-- select *
-- from public.global_search('bank', 20);
--
-- select *
-- from public.global_search('expense', 20);
--
-- select *
-- from public.global_search('goal', 20);
