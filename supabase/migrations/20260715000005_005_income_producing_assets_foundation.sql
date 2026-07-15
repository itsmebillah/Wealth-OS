begin;

-- ============================================================================
-- Phase 2: Income Producing Assets Foundation
-- Scope:
--   - asset type classifications
--   - income-producing asset support on assets
--   - asset_income_events table
--   - indexes, constraints, triggers, and RLS
--
-- Design notes:
--   - preserves existing public.asset_categories for backward compatibility
--   - adds public.asset_types as a finer-grained classification layer
--   - adds only nullable or defaulted columns to public.assets
-- Compatibility notes:
--   - bootstraps shared core dependencies if they are missing
--   - verifies required core tables/columns before applying schema changes
-- ============================================================================

create extension if not exists pgcrypto;

-- --------------------------------------------------------------------------
-- Shared dependency bootstrap
-- --------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

do $$
begin
  if not exists (select 1 from pg_type where typname = 'record_status') then
    create type public.record_status as enum ('active', 'archived', 'inactive');
  end if;
end $$;

-- --------------------------------------------------------------------------
-- Required core schema verification
-- --------------------------------------------------------------------------
do $$
begin
  if to_regclass('public.users') is null then
    raise exception 'Phase 2 requires public.users to exist';
  end if;

  if to_regclass('public.assets') is null then
    raise exception 'Phase 2 requires public.assets to exist';
  end if;

  if to_regclass('public.wallets') is null then
    raise exception 'Phase 2 requires public.wallets to exist';
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'users' and column_name = 'id'
  ) then
    raise exception 'Phase 2 requires public.users.id';
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'assets' and column_name in ('id', 'user_id')
    group by table_name
    having count(*) = 2
  ) then
    raise exception 'Phase 2 requires public.assets.id and public.assets.user_id';
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'wallets' and column_name in ('id', 'user_id')
    group by table_name
    having count(*) = 2
  ) then
    raise exception 'Phase 2 requires public.wallets.id and public.wallets.user_id';
  end if;
end $$;

-- --------------------------------------------------------------------------
-- Enums
-- --------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'asset_classification_category') then
    create type public.asset_classification_category as enum (
      'investment',
      'business',
      'property',
      'agriculture',
      'fixed_income',
      'commodity',
      'digital_asset',
      'cash_equivalent'
    );
  end if;

  if not exists (select 1 from pg_type where typname = 'asset_income_profile') then
    create type public.asset_income_profile as enum (
      'appreciation_only',
      'income_only',
      'hybrid'
    );
  end if;

  if not exists (select 1 from pg_type where typname = 'income_frequency') then
    create type public.income_frequency as enum (
      'daily',
      'weekly',
      'monthly',
      'quarterly',
      'semi_annual',
      'annual',
      'irregular'
    );
  end if;

  if not exists (select 1 from pg_type where typname = 'asset_income_event_type') then
    create type public.asset_income_event_type as enum (
      'rent',
      'dividend',
      'profit_distribution',
      'interest',
      'farm_profit',
      'business_profit',
      'coupon',
      'royalty',
      'other'
    );
  end if;
end $$;

do $$
begin
  if exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'current_app_user_id'
  ) then
    return;
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'users' and column_name in ('id', 'auth_user_id')
    group by table_name
    having count(*) = 2
  ) then
    raise exception 'Phase 2 requires public.current_app_user_id() or public.users(id, auth_user_id)';
  end if;

  execute $sql$
    create function public.current_app_user_id()
    returns uuid
    language sql
    stable
    security definer
    set search_path = public
    as $fn$
      select u.id
      from public.users u
      where u.auth_user_id = auth.uid()
      limit 1;
    $fn$
  $sql$;

  revoke all on function public.current_app_user_id() from public;
  grant execute on function public.current_app_user_id() to authenticated;
end $$;

-- --------------------------------------------------------------------------
-- Asset types lookup
-- --------------------------------------------------------------------------
create table if not exists public.asset_types (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null unique,
  classification_category public.asset_classification_category not null,
  income_profile public.asset_income_profile not null default 'appreciation_only',
  default_income_frequency public.income_frequency,
  description text,
  status public.record_status not null default 'active',
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint asset_types_code_not_blank check (length(trim(code)) > 0),
  constraint asset_types_name_not_blank check (length(trim(name)) > 0)
);

create index if not exists idx_asset_types_status on public.asset_types(status);
create index if not exists idx_asset_types_category on public.asset_types(classification_category);
create index if not exists idx_asset_types_income_profile on public.asset_types(income_profile);
create index if not exists idx_asset_types_sort_order on public.asset_types(sort_order);

drop trigger if exists trg_asset_types_updated_at on public.asset_types;
create trigger trg_asset_types_updated_at
before update on public.asset_types
for each row execute function public.set_updated_at();

comment on table public.asset_types is 'Fine-grained asset classification lookup for appreciation and income-producing assets.';
comment on column public.asset_types.classification_category is 'Broad asset grouping used for future analytics and product logic.';
comment on column public.asset_types.income_profile is 'Default expected return profile for the asset type.';

-- Seed a minimal set of forward-compatible asset types.
insert into public.asset_types (
  code,
  name,
  classification_category,
  income_profile,
  default_income_frequency,
  description,
  sort_order,
  status
)
values
  ('stock', 'Stock', 'investment', 'appreciation_only', null, 'Equity investment primarily tracked for capital appreciation.', 10, 'active'),
  ('dividend_stock', 'Dividend Stock', 'investment', 'hybrid', 'quarterly', 'Equity investment that also produces periodic dividends.', 20, 'active'),
  ('mutual_fund', 'Mutual Fund', 'investment', 'appreciation_only', null, 'Fund investment tracked mainly for growth.', 30, 'active'),
  ('gold', 'Gold', 'commodity', 'appreciation_only', null, 'Commodity asset tracked for capital preservation and appreciation.', 40, 'active'),
  ('crypto', 'Crypto', 'digital_asset', 'appreciation_only', null, 'Digital asset primarily tracked for value movement.', 50, 'active'),
  ('land', 'Land', 'property', 'appreciation_only', null, 'Property asset tracked mainly for underlying value appreciation.', 60, 'active'),
  ('rental_property', 'Rental Property', 'property', 'hybrid', 'monthly', 'Property asset that produces recurring rental income.', 70, 'active'),
  ('business_investment', 'Business Investment', 'business', 'hybrid', 'monthly', 'Capital invested into a business with both value and income characteristics.', 80, 'active'),
  ('profit_sharing_investment', 'Profit Sharing Investment', 'business', 'income_only', 'monthly', 'Investment that returns profits periodically without a strong mark-to-market value.', 90, 'active'),
  ('dairy_farm', 'Dairy Farm', 'agriculture', 'hybrid', 'monthly', 'Agriculture asset producing recurring operating profit.', 100, 'active'),
  ('fish_farm', 'Fish Farm', 'agriculture', 'hybrid', 'monthly', 'Aquaculture asset producing recurring operating profit.', 110, 'active'),
  ('fixed_deposit', 'Fixed Deposit', 'fixed_income', 'hybrid', 'monthly', 'Fixed income instrument with principal and periodic interest.', 120, 'active'),
  ('bond', 'Bond', 'fixed_income', 'hybrid', 'semi_annual', 'Fixed income security producing coupon income.', 130, 'active'),
  ('cash_savings', 'Cash Savings', 'cash_equivalent', 'income_only', 'monthly', 'Cash-equivalent or savings instrument producing low periodic income.', 140, 'active')
on conflict (code) do update
set
  name = excluded.name,
  classification_category = excluded.classification_category,
  income_profile = excluded.income_profile,
  default_income_frequency = excluded.default_income_frequency,
  description = excluded.description,
  sort_order = excluded.sort_order,
  status = excluded.status,
  updated_at = timezone('utc', now());

-- --------------------------------------------------------------------------
-- Assets: income-producing foundation fields
-- --------------------------------------------------------------------------
alter table public.assets
  add column if not exists asset_type_id uuid references public.asset_types(id) on delete set null,
  add column if not exists is_income_producing boolean not null default false,
  add column if not exists income_profile public.asset_income_profile not null default 'appreciation_only',
  add column if not exists income_frequency_hint public.income_frequency,
  add column if not exists inception_date date;

create index if not exists idx_assets_asset_type_id on public.assets(asset_type_id);
create index if not exists idx_assets_income_producing on public.assets(user_id, is_income_producing);
create index if not exists idx_assets_income_profile on public.assets(user_id, income_profile);

comment on column public.assets.asset_type_id is 'Fine-grained asset type classification for income-producing and appreciation assets.';
comment on column public.assets.is_income_producing is 'Flags whether the asset is expected to generate recurring income.';
comment on column public.assets.income_profile is 'Current return profile classification for the specific asset record.';
comment on column public.assets.income_frequency_hint is 'Expected cadence of income events for this asset.';
comment on column public.assets.inception_date is 'Optional operating start or ownership start date for long-lived assets.';

-- --------------------------------------------------------------------------
-- Asset income events
-- --------------------------------------------------------------------------
create table if not exists public.asset_income_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  asset_id uuid not null references public.assets(id) on delete cascade,
  wallet_id uuid references public.wallets(id) on delete set null,
  income_date date not null,
  income_type public.asset_income_event_type not null,
  gross_amount numeric(18,2) not null,
  expense_amount numeric(18,2) not null default 0,
  net_amount numeric(18,2) generated always as ((gross_amount - expense_amount)) stored,
  frequency_hint public.income_frequency,
  period_start date,
  period_end date,
  notes text,
  reference_no text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint asset_income_events_gross_non_negative check (gross_amount >= 0),
  constraint asset_income_events_expense_non_negative check (expense_amount >= 0),
  constraint asset_income_events_period_valid check (
    period_start is null
    or period_end is null
    or period_end >= period_start
  )
);

create index if not exists idx_asset_income_events_user_id
  on public.asset_income_events(user_id);

create index if not exists idx_asset_income_events_asset_date
  on public.asset_income_events(asset_id, income_date desc);

create index if not exists idx_asset_income_events_user_date
  on public.asset_income_events(user_id, income_date desc);

create index if not exists idx_asset_income_events_wallet_date
  on public.asset_income_events(wallet_id, income_date desc);

create index if not exists idx_asset_income_events_type_date
  on public.asset_income_events(user_id, income_type, income_date desc);

drop trigger if exists trg_asset_income_events_updated_at on public.asset_income_events;
create trigger trg_asset_income_events_updated_at
before update on public.asset_income_events
for each row execute function public.set_updated_at();

comment on table public.asset_income_events is 'Periodic income records for income-producing assets such as rental property, farms, dividends, and fixed income assets.';
comment on column public.asset_income_events.net_amount is 'Stored net result of gross income minus directly recorded expenses for the event.';

-- --------------------------------------------------------------------------
-- Ownership enforcement for asset income events
-- --------------------------------------------------------------------------
create or replace function public.enforce_asset_income_event_ownership()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  asset_owner uuid;
  wallet_owner uuid;
begin
  if new.user_id is null then
    raise exception 'asset_income_events.user_id is required';
  end if;

  select a.user_id into asset_owner
  from public.assets a
  where a.id = new.asset_id;

  if asset_owner is null then
    raise exception 'asset_id % does not exist', new.asset_id;
  end if;

  if asset_owner <> new.user_id then
    raise exception 'asset_id % does not belong to user %', new.asset_id, new.user_id;
  end if;

  if new.wallet_id is not null then
    select w.user_id into wallet_owner
    from public.wallets w
    where w.id = new.wallet_id;

    if wallet_owner is null then
      raise exception 'wallet_id % does not exist', new.wallet_id;
    end if;

    if wallet_owner <> new.user_id then
      raise exception 'wallet_id % does not belong to user %', new.wallet_id, new.user_id;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_asset_income_events_enforce_ownership on public.asset_income_events;
create trigger trg_asset_income_events_enforce_ownership
before insert or update on public.asset_income_events
for each row execute function public.enforce_asset_income_event_ownership();

-- --------------------------------------------------------------------------
-- RLS
-- --------------------------------------------------------------------------
alter table public.asset_types enable row level security;
alter table public.asset_income_events enable row level security;

drop policy if exists asset_types_select_authenticated on public.asset_types;
create policy asset_types_select_authenticated
on public.asset_types
for select
to authenticated
using (true);

drop policy if exists asset_income_events_select_own on public.asset_income_events;
create policy asset_income_events_select_own
on public.asset_income_events
for select
to authenticated
using (user_id = public.current_app_user_id());

drop policy if exists asset_income_events_insert_own on public.asset_income_events;
create policy asset_income_events_insert_own
on public.asset_income_events
for insert
to authenticated
with check (user_id = public.current_app_user_id());

drop policy if exists asset_income_events_update_own on public.asset_income_events;
create policy asset_income_events_update_own
on public.asset_income_events
for update
to authenticated
using (user_id = public.current_app_user_id())
with check (user_id = public.current_app_user_id());

drop policy if exists asset_income_events_delete_own on public.asset_income_events;
create policy asset_income_events_delete_own
on public.asset_income_events
for delete
to authenticated
using (user_id = public.current_app_user_id());

commit;
