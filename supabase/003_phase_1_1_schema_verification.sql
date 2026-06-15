-- ============================================================================
-- Phase 1.1 schema verification
-- Run this first against the live Supabase database.
-- Purpose: inspect actual table structure before applying remaining RLS.
-- ============================================================================

-- 1. Confirm table existence and RLS status.
select
  n.nspname as schema_name,
  c.relname as table_name,
  c.relrowsecurity as row_security_enabled,
  c.relforcerowsecurity as row_security_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in (
    'asset_notes',
    'goal_contributions',
    'notifications',
    'recurring_rules',
    'documents'
  )
order by c.relname;

-- 2. Inspect actual columns, data types, nullability, and defaults.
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
  and c.table_name in (
    'asset_notes',
    'goal_contributions',
    'notifications',
    'recurring_rules',
    'documents'
  )
order by c.table_name, c.ordinal_position;

-- 3. Inspect primary keys and unique constraints.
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
  and tc.table_name in (
    'asset_notes',
    'goal_contributions',
    'notifications',
    'recurring_rules',
    'documents'
  )
group by tc.table_name, tc.constraint_name, tc.constraint_type
order by tc.table_name, tc.constraint_type, tc.constraint_name;

-- 4. Inspect foreign keys and referenced columns.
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
  and tc.table_name in (
    'asset_notes',
    'goal_contributions',
    'notifications',
    'recurring_rules',
    'documents'
  )
order by tc.table_name, tc.constraint_name, kcu.ordinal_position;

-- 5. Inspect existing policies, if any.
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
  and tablename in (
    'asset_notes',
    'goal_contributions',
    'notifications',
    'recurring_rules',
    'documents'
  )
order by tablename, policyname;

-- 6. Helpful ownership-column check for fast review.
select
  c.table_name,
  max(case when c.column_name = 'user_id' then 1 else 0 end) as has_user_id,
  max(case when c.column_name = 'asset_id' then 1 else 0 end) as has_asset_id,
  max(case when c.column_name = 'goal_id' then 1 else 0 end) as has_goal_id,
  max(case when c.column_name = 'wallet_id' then 1 else 0 end) as has_wallet_id
from information_schema.columns c
where c.table_schema = 'public'
  and c.table_name in (
    'asset_notes',
    'goal_contributions',
    'notifications',
    'recurring_rules',
    'documents'
  )
group by c.table_name
order by c.table_name;
