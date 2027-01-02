begin;
create table if not exists public.drive_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  drive_file_id text not null,
  name text not null,
  mime_type text,
  size_bytes bigint,
  owner_email text,
  created_at timestamptz not null default now(),
  unique (user_id, drive_file_id)
);
alter table public.drive_documents enable row level security;
revoke all on public.drive_documents from anon, authenticated;
grant select, insert, delete on public.drive_documents to authenticated;
drop policy if exists drive_documents_own on public.drive_documents;
create policy drive_documents_own on public.drive_documents for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
commit;
