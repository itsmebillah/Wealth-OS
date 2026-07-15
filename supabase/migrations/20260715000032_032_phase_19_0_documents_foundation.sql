begin;

-- ============================================================================
-- Phase 19.0: Documents Foundation
-- Scope:
--   - document metadata for asset, wallet, goal, and general documents
--   - private Supabase Storage bucket for uploaded files
--   - owner-scoped RLS and storage policies
--   - no OCR and no AI extraction
-- ============================================================================

create extension if not exists pgcrypto;

do $$
begin
  if to_regclass('public.users') is null then
    raise exception 'Phase 19.0 requires public.users';
  end if;
end $$;

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  title text not null,
  category text not null default 'General',
  linked_entity_type text not null default 'general',
  linked_entity_id uuid,
  file_name text not null,
  file_path text not null,
  mime_type text,
  file_size bigint,
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),

  -- Compatibility columns for older Wealth OS document references.
  asset_id uuid references public.assets(id) on delete set null,
  file_url text,
  document_type text,

  constraint documents_title_not_blank check (length(trim(title)) > 0),
  constraint documents_file_name_not_blank check (length(trim(file_name)) > 0),
  constraint documents_file_path_not_blank check (length(trim(file_path)) > 0),
  constraint documents_linked_entity_type_allowed
    check (linked_entity_type in ('asset', 'wallet', 'goal', 'general')),
  constraint documents_category_not_blank check (length(trim(category)) > 0)
);

alter table public.documents
  add column if not exists user_id uuid references public.users(id) on delete cascade,
  add column if not exists title text,
  add column if not exists category text not null default 'General',
  add column if not exists linked_entity_type text not null default 'general',
  add column if not exists linked_entity_id uuid,
  add column if not exists file_name text,
  add column if not exists file_path text,
  add column if not exists mime_type text,
  add column if not exists file_size bigint,
  add column if not exists notes text,
  add column if not exists created_at timestamptz not null default timezone('utc', now()),
  add column if not exists updated_at timestamptz not null default timezone('utc', now()),
  add column if not exists asset_id uuid references public.assets(id) on delete set null,
  add column if not exists file_url text,
  add column if not exists document_type text;

update public.documents
set
  title = coalesce(nullif(trim(title), ''), nullif(trim(file_name), ''), 'Untitled Document'),
  category = coalesce(nullif(trim(category), ''), nullif(trim(document_type), ''), 'General'),
  linked_entity_type = case
    when linked_entity_type in ('asset', 'wallet', 'goal', 'general') then linked_entity_type
    when asset_id is not null then 'asset'
    else 'general'
  end,
  linked_entity_id = coalesce(linked_entity_id, asset_id),
  file_path = coalesce(nullif(trim(file_path), ''), nullif(trim(file_url), ''), file_name),
  file_name = coalesce(nullif(trim(file_name), ''), 'document')
where title is null
   or category is null
   or linked_entity_type is null
   or linked_entity_id is null
   or file_path is null
   or file_name is null;

create index if not exists idx_documents_user_id
  on public.documents(user_id);

create index if not exists idx_documents_linked_entity
  on public.documents(user_id, linked_entity_type, linked_entity_id);

create index if not exists idx_documents_category
  on public.documents(user_id, category);

create index if not exists idx_documents_created_at
  on public.documents(user_id, created_at desc);

drop trigger if exists trg_documents_updated_at on public.documents;
create trigger trg_documents_updated_at
before update on public.documents
for each row execute function public.set_updated_at();

alter table public.documents enable row level security;

drop policy if exists documents_select_own on public.documents;
create policy documents_select_own
on public.documents
for select
to authenticated
using (user_id = public.current_app_user_id());

drop policy if exists documents_insert_own on public.documents;
create policy documents_insert_own
on public.documents
for insert
to authenticated
with check (user_id = public.current_app_user_id());

drop policy if exists documents_update_own on public.documents;
create policy documents_update_own
on public.documents
for update
to authenticated
using (user_id = public.current_app_user_id())
with check (user_id = public.current_app_user_id());

drop policy if exists documents_delete_own on public.documents;
create policy documents_delete_own
on public.documents
for delete
to authenticated
using (user_id = public.current_app_user_id());

insert into storage.buckets (id, name, public, file_size_limit)
values ('wealth-documents', 'wealth-documents', false, 52428800)
on conflict (id) do update
set
  public = false,
  file_size_limit = excluded.file_size_limit;

drop policy if exists wealth_documents_storage_select_own on storage.objects;
create policy wealth_documents_storage_select_own
on storage.objects
for select
to authenticated
using (
  bucket_id = 'wealth-documents'
  and (storage.foldername(name))[1] = public.current_app_user_id()::text
);

drop policy if exists wealth_documents_storage_insert_own on storage.objects;
create policy wealth_documents_storage_insert_own
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'wealth-documents'
  and (storage.foldername(name))[1] = public.current_app_user_id()::text
);

drop policy if exists wealth_documents_storage_update_own on storage.objects;
create policy wealth_documents_storage_update_own
on storage.objects
for update
to authenticated
using (
  bucket_id = 'wealth-documents'
  and (storage.foldername(name))[1] = public.current_app_user_id()::text
)
with check (
  bucket_id = 'wealth-documents'
  and (storage.foldername(name))[1] = public.current_app_user_id()::text
);

drop policy if exists wealth_documents_storage_delete_own on storage.objects;
create policy wealth_documents_storage_delete_own
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'wealth-documents'
  and (storage.foldername(name))[1] = public.current_app_user_id()::text
);

comment on table public.documents is
  'Document metadata for asset, wallet, goal, and general Wealth OS files stored in the private wealth-documents bucket.';

commit;
