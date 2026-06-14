-- Wealth OS core Supabase schema
-- Scope: users, wallets, assets, transactions, goals
-- Excludes: notifications, documents, recurring rules
-- PostgreSQL / Supabase compatible

begin;

create extension if not exists pgcrypto;

-- ============================================================================
-- Updated-at trigger helper
-- ============================================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- ============================================================================
-- Enums
-- ============================================================================

do $$
begin
  if not exists (select 1 from pg_type where typname = 'user_theme') then
    create type public.user_theme as enum ('dark', 'light');
  end if;

  if not exists (select 1 from pg_type where typname = 'record_status') then
    create type public.record_status as enum ('active', 'archived', 'inactive');
  end if;

  if not exists (select 1 from pg_type where typname = 'wallet_type') then
    create type public.wallet_type as enum ('bank', 'mfs', 'cash', 'broker');
  end if;

  if not exists (select 1 from pg_type where typname = 'asset_status') then
    create type public.asset_status as enum ('active', 'matured', 'sold', 'closed', 'archived');
  end if;

  if not exists (select 1 from pg_type where typname = 'risk_level') then
    create type public.risk_level as enum ('low', 'medium', 'high');
  end if;

  if not exists (select 1 from pg_type where typname = 'goal_priority') then
    create type public.goal_priority as enum ('low', 'medium', 'high');
  end if;

  if not exists (select 1 from pg_type where typname = 'goal_status') then
    create type public.goal_status as enum ('active', 'completed', 'cancelled');
  end if;

  if not exists (select 1 from pg_type where typname = 'transaction_type') then
    create type public.transaction_type as enum (
      'deposit',
      'withdrawal',
      'transfer',
      'buy',
      'sell',
      'dividend',
      'interest',
      'expense',
      'income',
      'maintenance_fee',
      'profit',
      'adjustment',
      'valuation_update',
      'bonus_share',
      'rights_share',
      'asset_purchase',
      'asset_sale'
    );
  end if;
end $$;

-- ============================================================================
-- Users
-- ============================================================================

create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  legacy_user_id text unique,
  auth_user_id uuid unique references auth.users(id) on delete set null,
  full_name text not null,
  email text unique,
  password_hash text,
  pin_hash text,
  theme public.user_theme not null default 'dark',
  status public.record_status not null default 'active',
  last_login_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint users_name_not_blank check (length(trim(full_name)) > 0),
  constraint users_password_hash_present check (
    auth_user_id is not null or password_hash is not null
  )
);

create index if not exists idx_users_auth_user_id on public.users(auth_user_id);
create index if not exists idx_users_status on public.users(status);

drop trigger if exists trg_users_updated_at on public.users;
create trigger trg_users_updated_at
before update on public.users
for each row execute function public.set_updated_at();

comment on table public.users is 'Application users migrated from Google Sheets and/or linked to Supabase Auth.';
comment on column public.users.password_hash is 'Legacy password hash from Apps Script. Replace with managed auth over time.';
comment on column public.users.pin_hash is 'Secondary PIN hash used by the current app.';

-- ============================================================================
-- Asset categories
-- Supporting lookup needed by current assets flow
-- ============================================================================

create table if not exists public.asset_categories (
  id uuid primary key default gen_random_uuid(),
  legacy_category_id text unique,
  name text not null unique,
  icon text,
  description text,
  status public.record_status not null default 'active',
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint asset_categories_name_not_blank check (length(trim(name)) > 0)
);

create index if not exists idx_asset_categories_status on public.asset_categories(status);
create index if not exists idx_asset_categories_sort_order on public.asset_categories(sort_order);

drop trigger if exists trg_asset_categories_updated_at on public.asset_categories;
create trigger trg_asset_categories_updated_at
before update on public.asset_categories
for each row execute function public.set_updated_at();

-- ============================================================================
-- Wallets
-- ============================================================================

create table if not exists public.wallets (
  id uuid primary key default gen_random_uuid(),
  legacy_wallet_id text unique,
  user_id uuid not null references public.users(id) on delete cascade,
  name text not null,
  wallet_type public.wallet_type not null,
  opening_balance numeric(18,2) not null default 0,
  currency_code text not null default 'BDT',
  notes text,
  status public.record_status not null default 'active',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint wallets_name_not_blank check (length(trim(name)) > 0),
  constraint wallets_currency_code_format check (currency_code ~ '^[A-Z]{3}$')
);

create index if not exists idx_wallets_user_id on public.wallets(user_id);
create index if not exists idx_wallets_status on public.wallets(status);
create unique index if not exists uq_wallets_user_name on public.wallets(user_id, lower(name));

drop trigger if exists trg_wallets_updated_at on public.wallets;
create trigger trg_wallets_updated_at
before update on public.wallets
for each row execute function public.set_updated_at();

comment on column public.wallets.opening_balance is 'Imported starting balance before transaction-led recalculation.';

-- ============================================================================
-- Assets
-- ============================================================================

create table if not exists public.assets (
  id uuid primary key default gen_random_uuid(),
  legacy_asset_id text unique,
  user_id uuid not null references public.users(id) on delete cascade,
  category_id uuid references public.asset_categories(id) on delete set null,
  name text not null,
  purchase_date date,
  purchase_value numeric(18,2) not null default 0,
  current_value numeric(18,2) not null default 0,
  status public.asset_status not null default 'active',
  risk_level public.risk_level not null default 'medium',
  notes text,
  tags text[] not null default '{}',
  is_favorite boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  archived_at timestamptz,
  constraint assets_name_not_blank check (length(trim(name)) > 0),
  constraint assets_non_negative_purchase_value check (purchase_value >= 0),
  constraint assets_non_negative_current_value check (current_value >= 0)
);

create index if not exists idx_assets_user_id on public.assets(user_id);
create index if not exists idx_assets_category_id on public.assets(category_id);
create index if not exists idx_assets_status on public.assets(status);
create index if not exists idx_assets_favorite on public.assets(user_id, is_favorite);

drop trigger if exists trg_assets_updated_at on public.assets;
create trigger trg_assets_updated_at
before update on public.assets
for each row execute function public.set_updated_at();

-- ============================================================================
-- Transactions
-- ============================================================================

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  legacy_transaction_id text unique,
  user_id uuid not null references public.users(id) on delete cascade,
  wallet_id uuid references public.wallets(id) on delete set null,
  to_wallet_id uuid references public.wallets(id) on delete set null,
  asset_id uuid references public.assets(id) on delete set null,
  transaction_date date not null,
  transaction_type public.transaction_type not null,
  amount numeric(18,2) not null,
  quantity numeric(20,8),
  unit_price numeric(18,8),
  fee numeric(18,2) not null default 0,
  tax numeric(18,2) not null default 0,
  description text,
  reference_no text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint transactions_amount_non_negative check (amount >= 0),
  constraint transactions_fee_non_negative check (fee >= 0),
  constraint transactions_tax_non_negative check (tax >= 0),
  constraint transactions_transfer_wallets_distinct check (
    to_wallet_id is null or wallet_id is distinct from to_wallet_id
  )
);

create index if not exists idx_transactions_user_id on public.transactions(user_id);
create index if not exists idx_transactions_wallet_id on public.transactions(wallet_id);
create index if not exists idx_transactions_to_wallet_id on public.transactions(to_wallet_id);
create index if not exists idx_transactions_asset_id on public.transactions(asset_id);
create index if not exists idx_transactions_date on public.transactions(transaction_date desc);
create index if not exists idx_transactions_type on public.transactions(transaction_type);
create index if not exists idx_transactions_reference_no on public.transactions(reference_no);

drop trigger if exists trg_transactions_updated_at on public.transactions;
create trigger trg_transactions_updated_at
before update on public.transactions
for each row execute function public.set_updated_at();

comment on column public.transactions.to_wallet_id is 'Target wallet for transfer transactions.';

-- ============================================================================
-- Goals
-- ============================================================================

create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  legacy_goal_id text unique,
  user_id uuid not null references public.users(id) on delete cascade,
  name text not null,
  target_amount numeric(18,2) not null default 0,
  current_amount numeric(18,2) not null default 0,
  target_date date,
  priority public.goal_priority not null default 'medium',
  notes text,
  status public.goal_status not null default 'active',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  completed_at timestamptz,
  constraint goals_name_not_blank check (length(trim(name)) > 0),
  constraint goals_target_amount_non_negative check (target_amount >= 0),
  constraint goals_current_amount_non_negative check (current_amount >= 0)
);

create index if not exists idx_goals_user_id on public.goals(user_id);
create index if not exists idx_goals_status on public.goals(status);
create index if not exists idx_goals_target_date on public.goals(target_date);

drop trigger if exists trg_goals_updated_at on public.goals;
create trigger trg_goals_updated_at
before update on public.goals
for each row execute function public.set_updated_at();

-- ============================================================================
-- Derived balance view
-- Mirrors current Apps Script behavior where balances are transaction-led
-- ============================================================================

create or replace view public.wallet_balances as
select
  w.id as wallet_id,
  w.user_id,
  w.name,
  w.wallet_type,
  w.currency_code,
  w.status,
  w.opening_balance
    + coalesce(sum(
        case
          when t.transaction_type in ('deposit','income','dividend','interest','profit','asset_sale','sell','bonus_share')
            then t.amount - t.fee
          when t.transaction_type in ('withdrawal','expense','buy','asset_purchase','maintenance_fee','transfer')
            then -(t.amount + t.fee)
          else 0
        end
      ), 0)::numeric(18,2) as current_balance
from public.wallets w
left join public.transactions t on t.wallet_id = w.id
group by w.id, w.user_id, w.name, w.wallet_type, w.currency_code, w.status, w.opening_balance;

comment on view public.wallet_balances is 'Calculated wallet balances derived from opening balance plus transactions.';

-- ============================================================================
-- Seed categories used by the current app
-- ============================================================================

insert into public.asset_categories (legacy_category_id, name, icon, description, sort_order, status)
values
  ('CAT001', 'Stocks', '📈', 'Stock market investments', 1, 'active'),
  ('CAT002', 'DPS', '🏦', 'Deposit Pension Scheme', 2, 'active'),
  ('CAT003', 'FDR', '💳', 'Fixed Deposit Receipt', 3, 'active'),
  ('CAT004', 'Savings', '💰', 'Savings account', 4, 'active'),
  ('CAT005', 'Gold', '🪙', 'Gold investments', 5, 'active'),
  ('CAT006', 'Land', '🏗️', 'Land & property', 6, 'active'),
  ('CAT007', 'Livestock', '🐄', 'Livestock & animals', 7, 'active'),
  ('CAT008', 'Business', '💼', 'Business investments', 8, 'active'),
  ('CAT009', 'Crypto', '₿', 'Cryptocurrency', 9, 'active'),
  ('CAT010', 'Cash', '💵', 'Cash holdings', 10, 'active'),
  ('CAT011', 'Custom', '⭐', 'Custom assets', 11, 'active')
on conflict (legacy_category_id) do update
set
  name = excluded.name,
  icon = excluded.icon,
  description = excluded.description,
  sort_order = excluded.sort_order,
  status = excluded.status,
  updated_at = timezone('utc', now());

commit;
