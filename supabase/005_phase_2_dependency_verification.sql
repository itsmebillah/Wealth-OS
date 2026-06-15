-- ============================================================================
-- Phase 2 dependency verification
-- Run before 005_income_producing_assets_foundation.sql if needed.
-- ============================================================================

-- 1. Required core tables
select
  n.nspname as schema_name,
  c.relname as object_name,
  c.relkind as object_kind
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('users', 'assets', 'wallets', 'asset_types', 'asset_income_events')
order by c.relname;

-- 2. Required core columns
select
  table_name,
  ordinal_position,
  column_name,
  data_type,
  udt_name,
  is_nullable
from information_schema.columns
where table_schema = 'public'
  and (
    (table_name = 'users' and column_name in ('id', 'auth_user_id'))
    or (table_name = 'assets' and column_name in ('id', 'user_id'))
    or (table_name = 'wallets' and column_name in ('id', 'user_id'))
  )
order by table_name, ordinal_position;

-- 3. Required shared enums/types
select
  n.nspname as schema_name,
  t.typname as type_name,
  t.typtype as type_kind
from pg_type t
join pg_namespace n on n.oid = t.typnamespace
where n.nspname = 'public'
  and t.typname in (
    'record_status',
    'asset_classification_category',
    'asset_income_profile',
    'income_frequency',
    'asset_income_event_type'
  )
order by t.typname;

-- 4. Enum values if present
select
  t.typname as enum_name,
  e.enumlabel as enum_value
from pg_type t
join pg_enum e on t.oid = e.enumtypid
join pg_namespace n on n.oid = t.typnamespace
where n.nspname = 'public'
  and t.typname in (
    'record_status',
    'asset_classification_category',
    'asset_income_profile',
    'income_frequency',
    'asset_income_event_type'
  )
order by t.typname, e.enumsortorder;

-- 5. Required functions
select
  n.nspname as schema_name,
  p.proname as function_name,
  pg_get_function_identity_arguments(p.oid) as args
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'set_updated_at',
    'current_app_user_id',
    'enforce_asset_income_event_ownership'
  )
order by p.proname;

-- 6. Existing triggers on future Phase 2 tables if already present
select
  event_object_table as table_name,
  trigger_name,
  action_timing,
  event_manipulation
from information_schema.triggers
where trigger_schema = 'public'
  and event_object_table in ('asset_types', 'asset_income_events')
order by event_object_table, trigger_name;

-- 7. Existing indexes on future Phase 2 tables if already present
select
  schemaname,
  tablename,
  indexname,
  indexdef
from pg_indexes
where schemaname = 'public'
  and tablename in ('asset_types', 'asset_income_events', 'assets')
order by tablename, indexname;

-- 8. Existing policies on future Phase 2 tables if already present
select
  schemaname,
  tablename,
  policyname,
  cmd,
  qual,
  with_check
from pg_policies
where schemaname = 'public'
  and tablename in ('asset_types', 'asset_income_events')
order by tablename, policyname;
