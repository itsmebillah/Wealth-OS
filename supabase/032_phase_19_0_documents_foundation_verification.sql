-- ============================================================================
-- Phase 19.0 Documents Foundation Verification
-- Run after 032_phase_19_0_documents_foundation.sql.
-- ============================================================================

-- 1. Confirm documents table exists and RLS is enabled.
select
  n.nspname as schema_name,
  c.relname as table_name,
  c.relrowsecurity as row_security_enabled,
  c.relforcerowsecurity as row_security_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname = 'documents';

-- 2. Confirm document metadata columns.
select
  table_name,
  ordinal_position,
  column_name,
  data_type,
  udt_name,
  is_nullable,
  column_default
from information_schema.columns
where table_schema = 'public'
  and table_name = 'documents'
  and column_name in (
    'id',
    'user_id',
    'title',
    'category',
    'linked_entity_type',
    'linked_entity_id',
    'file_name',
    'file_path',
    'mime_type',
    'file_size',
    'notes',
    'created_at',
    'updated_at',
    'asset_id',
    'file_url',
    'document_type'
  )
order by ordinal_position;

-- 3. Confirm indexes.
select
  schemaname,
  tablename,
  indexname,
  indexdef
from pg_indexes
where schemaname = 'public'
  and tablename = 'documents'
order by indexname;

-- 4. Confirm constraints.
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
  and tc.table_name = 'documents'
group by tc.table_name, tc.constraint_name, tc.constraint_type
order by tc.constraint_type, tc.constraint_name;

-- 5. Confirm RLS policies.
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
  and tablename = 'documents'
order by policyname;

-- 6. Confirm private storage bucket.
select
  id,
  name,
  public,
  file_size_limit
from storage.buckets
where id = 'wealth-documents';

-- 7. Confirm storage policies.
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
where schemaname = 'storage'
  and tablename = 'objects'
  and policyname like 'wealth_documents_storage_%'
order by policyname;

-- 8. Optional authenticated smoke tests.
-- Run from an authenticated SQL context after uploading a file through the UI.
--
-- select *
-- from public.documents
-- where user_id = public.current_app_user_id()
-- order by created_at desc
-- limit 20;
