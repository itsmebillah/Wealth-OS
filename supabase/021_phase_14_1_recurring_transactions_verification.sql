-- ============================================================================
-- Phase 14.1 Recurring Transactions Schema Verification
-- Run after 021_phase_14_1_recurring_transactions_schema_foundation.sql.
-- ============================================================================

-- 1. Confirm tables exist and RLS is enabled.
select
  n.nspname as schema_name,
  c.relname as table_name,
  c.relrowsecurity as row_security_enabled,
  c.relforcerowsecurity as row_security_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in ('recurring_rules', 'recurring_rule_runs')
order by c.relname;

-- 2. Confirm canonical recurring_rules columns.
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
  and c.table_name = 'recurring_rules'
  and c.column_name in (
    'id',
    'name',
    'transaction_type',
    'amount',
    'frequency',
    'next_run',
    'is_active',
    'created_at',
    'user_id',
    'rule_type',
    'fee',
    'tax',
    'wallet_id',
    'to_wallet_id',
    'asset_id',
    'interval_count',
    'start_date',
    'end_date',
    'next_run_date',
    'last_run_date',
    'status',
    'description_template',
    'reference_prefix',
    'allocation_enabled',
    'allocation_method',
    'allocation_target_scope',
    'allocation_target_asset_type_id',
    'updated_at'
  )
order by c.ordinal_position;

-- 3. Confirm recurring_rule_runs columns.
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
  and c.table_name = 'recurring_rule_runs'
order by c.ordinal_position;

-- 4. Confirm indexes and unique duplicate-protection constraint.
select
  schemaname,
  tablename,
  indexname,
  indexdef
from pg_indexes
where schemaname = 'public'
  and tablename in ('recurring_rules', 'recurring_rule_runs')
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
  and tc.table_name in ('recurring_rules', 'recurring_rule_runs')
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
  and tc.table_name in ('recurring_rules', 'recurring_rule_runs')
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
  and tablename in ('recurring_rules', 'recurring_rule_runs')
order by tablename, policyname;

-- 8. Confirm backfill coverage.
select
  count(*) as total_rules,
  count(*) filter (where user_id is null) as missing_user_id,
  count(*) filter (where next_run is not null and next_run_date is null) as missing_next_run_date_backfill,
  count(*) filter (where status is null) as missing_status,
  count(*) filter (where start_date is null) as missing_start_date,
  count(*) filter (where rule_type is null or length(trim(rule_type)) = 0) as missing_rule_type
from public.recurring_rules;

-- 9. Confirm trigger exists.
select
  event_object_schema,
  event_object_table,
  trigger_name,
  action_timing,
  event_manipulation,
  action_statement
from information_schema.triggers
where event_object_schema = 'public'
  and event_object_table = 'recurring_rules'
  and trigger_name = 'trg_recurring_rules_updated_at';
