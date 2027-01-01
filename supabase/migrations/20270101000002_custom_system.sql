-- Wealth OS: custom system. Every user shapes the app their own way:
-- 1) user_feature_preferences: per-user module on/off (daan, loan, budget,
--    share/invest, API entry, ...), synced across devices.
-- 2) user_custom_categories: per-user custom categories (transaction, asset,
--    budget, daan section). Accounts are already custom via public.wallets /
--    financial_accounts, so no new account table is needed.
-- Multi-user: RLS own-rows only via public.current_app_user_id().
-- Turning a module off only hides it; no data is deleted.
begin;

create table if not exists public.user_feature_preferences (
  user_id uuid primary key references public.users(id) on delete cascade,
  prefs jsonb not null default '{}'::jsonb
    check (jsonb_typeof(prefs) = 'object'),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.user_custom_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  kind text not null check (kind in ('transaction','asset','budget','daan_section')),
  name text not null check (length(trim(name)) between 1 and 80),
  icon text not null default '',
  color text not null default '',
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);
create unique index if not exists uq_custom_categories_user_kind_name
  on public.user_custom_categories(user_id, kind, lower(name));
create index if not exists idx_custom_categories_user_kind
  on public.user_custom_categories(user_id, kind, sort_order);

drop trigger if exists trg_feature_prefs_updated_at on public.user_feature_preferences;
create trigger trg_feature_prefs_updated_at before update on public.user_feature_preferences
  for each row execute function public.set_updated_at();
drop trigger if exists trg_custom_categories_updated_at on public.user_custom_categories;
create trigger trg_custom_categories_updated_at before update on public.user_custom_categories
  for each row execute function public.set_updated_at();

alter table public.user_feature_preferences enable row level security;
alter table public.user_custom_categories enable row level security;

drop policy if exists feature_prefs_own on public.user_feature_preferences;
create policy feature_prefs_own on public.user_feature_preferences
  for all to authenticated
  using (user_id = public.current_app_user_id())
  with check (user_id = public.current_app_user_id());

drop policy if exists custom_categories_own on public.user_custom_categories;
create policy custom_categories_own on public.user_custom_categories
  for all to authenticated
  using (user_id = public.current_app_user_id())
  with check (user_id = public.current_app_user_id());

revoke all on public.user_feature_preferences, public.user_custom_categories from anon;
grant select, insert, update, delete
  on public.user_feature_preferences, public.user_custom_categories to authenticated;

commit;
