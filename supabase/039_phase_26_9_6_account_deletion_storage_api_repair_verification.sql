-- ============================================================================
-- Phase 26.9.6 Account Deletion Storage API Repair Verification
-- Run after 039_phase_26_9_6_account_deletion_storage_api_repair.sql.
-- ============================================================================

-- 1. Confirm deletion RPC exists.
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

-- 2. Confirm authenticated execute grant.
select
  routine_schema,
  routine_name,
  grantee,
  privilege_type
from information_schema.routine_privileges
where routine_schema = 'public'
  and routine_name = 'delete_current_user_account'
  and grantee = 'authenticated';

-- 3. Confirm RPC body does not directly delete from storage tables.
select
  p.proname as function_name,
  position('storage.objects' in lower(pg_get_functiondef(p.oid))) as storage_objects_position,
  position('storage.buckets' in lower(pg_get_functiondef(p.oid))) as storage_buckets_position,
  position('delete from storage' in lower(pg_get_functiondef(p.oid))) as storage_delete_position
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname = 'delete_current_user_account';

-- 4. Confirm documents metadata table exists where installed.
select
  n.nspname as schema_name,
  c.relname as table_name,
  c.relrowsecurity as row_security_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in ('documents', 'deleted_accounts_audit');

-- 5. Optional authenticated destructive test.
-- Do not run against a real account.
--
-- First use the frontend Storage API cleanup, then:
-- select * from public.delete_current_user_account('verification_test');
