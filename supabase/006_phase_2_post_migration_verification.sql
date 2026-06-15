-- ============================================================================
-- Phase 2 post-migration verification
-- Purpose: verify all schema objects created/changed by
--          005_income_producing_assets_foundation.sql
-- ============================================================================

-- --------------------------------------------------------------------------
-- 1. Required enums
-- --------------------------------------------------------------------------
select
  n.nspname as schema_name,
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

-- --------------------------------------------------------------------------
-- 2. Tables created by Phase 2
-- --------------------------------------------------------------------------
select
  n.nspname as schema_name,
  c.relname as table_name,
  c.relrowsecurity as rls_enabled,
  c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in ('asset_types', 'asset_income_events')
order by c.relname;

-- --------------------------------------------------------------------------
-- 3. Exact columns for new and changed tables
-- --------------------------------------------------------------------------
select
  table_name,
  ordinal_position,
  column_name,
  data_type,
  udt_name,
  is_nullable,
  column_default,
  is_generated,
  generation_expression
from information_schema.columns
where table_schema = 'public'
  and (
    table_name in ('asset_types', 'asset_income_events')
    or (table_name = 'assets' and column_name in (
      'asset_type_id',
      'is_income_producing',
      'income_profile',
      'income_frequency_hint',
      'inception_date'
    ))
  )
order by table_name, ordinal_position;

-- --------------------------------------------------------------------------
-- 4. Check constraints, PKs, uniques, and FKs
-- --------------------------------------------------------------------------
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
  and tc.table_name in ('asset_types', 'asset_income_events', 'assets')
group by tc.table_name, tc.constraint_name, tc.constraint_type
order by tc.table_name, tc.constraint_type, tc.constraint_name;

-- --------------------------------------------------------------------------
-- 5. Foreign key details
-- --------------------------------------------------------------------------
select
  tc.table_name,
  tc.constraint_name,
  kcu.column_name,
  ccu.table_name as referenced_table,
  ccu.column_name as referenced_column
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
  and tc.table_name in ('asset_types', 'asset_income_events', 'assets')
order by tc.table_name, tc.constraint_name, kcu.ordinal_position;

-- --------------------------------------------------------------------------
-- 6. Indexes
-- --------------------------------------------------------------------------
select
  schemaname,
  tablename,
  indexname,
  indexdef
from pg_indexes
where schemaname = 'public'
  and tablename in ('asset_types', 'asset_income_events', 'assets')
order by tablename, indexname;

-- --------------------------------------------------------------------------
-- 7. Functions used or created by Phase 2
-- --------------------------------------------------------------------------
select
  n.nspname as schema_name,
  p.proname as function_name,
  pg_get_function_identity_arguments(p.oid) as args,
  pg_get_functiondef(p.oid) as function_definition
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'set_updated_at',
    'current_app_user_id',
    'enforce_asset_income_event_ownership'
  )
order by p.proname;

-- --------------------------------------------------------------------------
-- 8. Triggers
-- --------------------------------------------------------------------------
select
  event_object_table as table_name,
  trigger_name,
  action_timing,
  event_manipulation,
  action_statement
from information_schema.triggers
where trigger_schema = 'public'
  and event_object_table in ('asset_types', 'asset_income_events')
order by event_object_table, trigger_name;

-- --------------------------------------------------------------------------
-- 9. RLS policies
-- --------------------------------------------------------------------------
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
  and tablename in ('asset_types', 'asset_income_events')
order by tablename, policyname;

-- --------------------------------------------------------------------------
-- 10. Seeded asset types
-- --------------------------------------------------------------------------
select
  code,
  name,
  classification_category,
  income_profile,
  default_income_frequency,
  status,
  sort_order
from public.asset_types
order by sort_order, code;

-- --------------------------------------------------------------------------
-- 11. Existing assets after schema extension
-- --------------------------------------------------------------------------
select
  count(*) as total_assets,
  count(*) filter (where asset_type_id is null) as assets_without_asset_type,
  count(*) filter (where is_income_producing = false) as assets_default_non_income,
  count(*) filter (where income_profile = 'appreciation_only') as assets_default_appreciation_profile,
  count(*) filter (where income_frequency_hint is null) as assets_without_frequency_hint,
  count(*) filter (where inception_date is null) as assets_without_inception_date
from public.assets;

-- --------------------------------------------------------------------------
-- 12. Asset income events table readiness
-- --------------------------------------------------------------------------
select
  count(*) as total_asset_income_events
from public.asset_income_events;

-- --------------------------------------------------------------------------
-- 13. Smoke-test insert readiness (no data written)
-- Verifies required referenced rows exist for future manual testing.
-- --------------------------------------------------------------------------
select
  (select count(*) from public.users) as users_count,
  (select count(*) from public.assets) as assets_count,
  (select count(*) from public.wallets) as wallets_count;
