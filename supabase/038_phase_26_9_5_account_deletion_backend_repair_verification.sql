-- ============================================================================
-- Phase 26.9.5 Account Deletion Backend Repair Verification
-- Run after 038_phase_26_9_5_account_deletion_backend_repair.sql.
-- ============================================================================

-- 1. Confirm deletion audit table exists and RLS is enabled.
select
  n.nspname as schema_name,
  c.relname as table_name,
  c.relrowsecurity as row_security_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname = 'deleted_accounts_audit';

-- 2. Confirm audit table no longer requires pgcrypto/digest output.
select
  column_name,
  data_type,
  is_nullable,
  column_default
from information_schema.columns
where table_schema = 'public'
  and table_name = 'deleted_accounts_audit'
order by ordinal_position;

-- 3. Confirm frontend RPC exists with the expected name/signature.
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
  and p.proname = 'delete_current_user_account'
order by pg_get_function_arguments(p.oid);

-- 4. Confirm authenticated execute grant.
select
  routine_schema,
  routine_name,
  grantee,
  privilege_type
from information_schema.routine_privileges
where routine_schema = 'public'
  and routine_name = 'delete_current_user_account'
  and grantee = 'authenticated';

-- 5. Confirm function body does not call digest().
select
  p.proname as function_name,
  position('digest(' in lower(pg_get_functiondef(p.oid))) as digest_call_position,
  position('md5(' in lower(pg_get_functiondef(p.oid))) as md5_call_position
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname = 'delete_current_user_account';

-- 6. Optional authenticated destructive test.
-- Do not run against a real account.
--
-- select *
-- from public.delete_current_user_account('verification_test');
