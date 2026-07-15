begin;

create temporary table sprint_1_financial_baseline on commit drop as
select
  (select count(*) from public.wallets) as wallet_count,
  (select coalesce(sum(opening_balance), 0) from public.wallets) as wallet_opening_balance,
  (select count(*) from public.assets) as asset_count,
  (select coalesce(sum(current_value), 0) from public.assets) as asset_current_value,
  (select count(*) from public.transactions) as transaction_count,
  (select coalesce(sum(amount), 0) from public.transactions) as transaction_amount;

-- ============================================================================
-- Sprint 1: Financial Accounts Foundation
--
-- Additive compatibility rules:
--   - public.wallets remains the operational cash projection for this sprint.
--   - every wallet with a valid public.users owner receives one canonical
--     financial account record; pre-existing orphan wallets remain unchanged.
--   - existing assets, transactions, balances, reports, and RPCs are untouched.
--   - credit_card is registered for schema/API compatibility but posting is not
--     enabled until the approved liability-ledger phase is implemented.
-- ============================================================================

-- The production wallets table has no updated_at column, but an invalid legacy
-- trigger with this name survived an earlier migration. Remove it only on that
-- exact schema shape so wallet writes performed by this migration remain valid.
do $$
begin
  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'wallets'
      and column_name = 'updated_at'
  ) then
    drop trigger if exists trg_wallets_updated_at on public.wallets;
  end if;
end;
$$;

create table if not exists public.financial_account_types (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  balance_nature text not null,
  operational_status text not null default 'active',
  legacy_wallet_type text,
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint financial_account_types_code_format
    check (code ~ '^[a-z][a-z0-9_]*$'),
  constraint financial_account_types_name_not_blank
    check (length(trim(name)) > 0),
  constraint financial_account_types_balance_nature_valid
    check (balance_nature in ('asset', 'liability')),
  constraint financial_account_types_operational_status_valid
    check (operational_status in ('active', 'foundation', 'retired')),
  constraint financial_account_types_legacy_wallet_type_valid
    check (legacy_wallet_type is null or legacy_wallet_type in ('bank', 'mfs', 'cash', 'broker'))
);

insert into public.financial_account_types (
  code,
  name,
  balance_nature,
  operational_status,
  legacy_wallet_type,
  sort_order
)
values
  ('cash', 'Cash', 'asset', 'active', 'cash', 10),
  ('savings_account', 'Savings Account', 'asset', 'active', 'bank', 20),
  ('broker_account', 'Broker Account', 'asset', 'active', 'broker', 30),
  ('mobile_financial_service', 'Mobile Financial Service', 'asset', 'active', 'mfs', 40),
  ('credit_card', 'Credit Card', 'liability', 'foundation', null, 50)
on conflict (code) do update
set
  name = excluded.name,
  balance_nature = excluded.balance_nature,
  operational_status = excluded.operational_status,
  legacy_wallet_type = excluded.legacy_wallet_type,
  sort_order = excluded.sort_order,
  updated_at = timezone('utc', now());

drop trigger if exists trg_financial_account_types_updated_at on public.financial_account_types;
create trigger trg_financial_account_types_updated_at
before update on public.financial_account_types
for each row execute function public.set_updated_at();

comment on table public.financial_account_types is
  'Governed financial account classifications. Foundation types cannot post until their accounting lifecycle is implemented.';

create table if not exists public.financial_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  account_type_id uuid not null references public.financial_account_types(id) on delete restrict,
  legacy_wallet_id uuid unique references public.wallets(id) on delete restrict,
  name text not null,
  currency_code text not null default 'BDT',
  status text not null default 'active',
  migration_state text not null default 'native',
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  archived_at timestamptz,
  constraint financial_accounts_name_not_blank
    check (length(trim(name)) > 0),
  constraint financial_accounts_currency_code_format
    check (currency_code ~ '^[A-Z]{3}$'),
  constraint financial_accounts_status_valid
    check (status in ('active', 'inactive', 'archived', 'closed')),
  constraint financial_accounts_migration_state_valid
    check (migration_state in ('native', 'wallet_backfill', 'needs_review'))
);

create index if not exists idx_financial_accounts_user_id
  on public.financial_accounts(user_id);
create index if not exists idx_financial_accounts_user_status
  on public.financial_accounts(user_id, status);
create index if not exists idx_financial_accounts_account_type_id
  on public.financial_accounts(account_type_id);
create unique index if not exists uq_financial_accounts_active_name
  on public.financial_accounts(user_id, lower(name))
  where status = 'active';

drop trigger if exists trg_financial_accounts_updated_at on public.financial_accounts;
create trigger trg_financial_accounts_updated_at
before update on public.financial_accounts
for each row execute function public.set_updated_at();

comment on table public.financial_accounts is
  'Canonical financial account identity. legacy_wallet_id is the Sprint 1 compatibility projection used by existing accounting and UI paths.';
comment on column public.financial_accounts.legacy_wallet_id is
  'One-to-one link to the operational wallet projection. It does not add another balance to net worth.';
comment on column public.financial_accounts.migration_state is
  'Records whether the account was created natively or backfilled from a legacy wallet.';

-- Existing wallet mapping is deterministic and value-neutral. No wallet, asset,
-- transaction, or balance value is changed by this backfill.
insert into public.financial_accounts (
  user_id,
  account_type_id,
  legacy_wallet_id,
  name,
  currency_code,
  status,
  migration_state,
  notes,
  created_at,
  updated_at,
  archived_at
)
select
  w.user_id,
  fat.id,
  w.id,
  w.name,
  w.currency_code,
  case w.status::text
    when 'active' then 'active'
    when 'inactive' then 'inactive'
    else 'archived'
  end,
  'wallet_backfill',
  w.notes,
  w.created_at,
  w.created_at,
  null::timestamptz
from public.wallets w
join public.users u
  on u.id = w.user_id
join public.financial_account_types fat
  on fat.legacy_wallet_type = w.wallet_type::text
on conflict (legacy_wallet_id) do nothing;

create or replace function public.validate_financial_account_compatibility()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_wallet_owner uuid;
  v_wallet_type text;
  v_expected_wallet_type text;
  v_operational_status text;
begin
  select fat.legacy_wallet_type, fat.operational_status
    into v_expected_wallet_type, v_operational_status
  from public.financial_account_types fat
  where fat.id = new.account_type_id;

  if not found then
    raise exception 'account_type_id % does not exist', new.account_type_id;
  end if;

  if new.legacy_wallet_id is null then
    if v_operational_status = 'active' then
      raise exception 'active financial account types require a legacy wallet projection during Sprint 1';
    end if;
    return new;
  end if;

  select w.user_id, w.wallet_type::text
    into v_wallet_owner, v_wallet_type
  from public.wallets w
  where w.id = new.legacy_wallet_id;

  if not found then
    raise exception 'legacy_wallet_id % does not exist', new.legacy_wallet_id;
  end if;

  if v_wallet_owner <> new.user_id then
    raise exception 'legacy_wallet_id % does not belong to user %', new.legacy_wallet_id, new.user_id;
  end if;

  if v_expected_wallet_type is null or v_wallet_type <> v_expected_wallet_type then
    raise exception 'financial account type is incompatible with legacy wallet type %', v_wallet_type;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_financial_accounts_validate_compatibility on public.financial_accounts;
create trigger trg_financial_accounts_validate_compatibility
before insert or update of user_id, account_type_id, legacy_wallet_id
on public.financial_accounts
for each row execute function public.validate_financial_account_compatibility();

create or replace function public.sync_financial_account_from_wallet()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_account_type_id uuid;
  v_account_status text;
begin
  -- Production contains historical wallets whose owners no longer exist in
  -- public.users or auth.users. Preserve those legacy rows without fabricating
  -- an identity or violating the canonical account ownership foreign key.
  if not exists (select 1 from public.users u where u.id = new.user_id) then
    return new;
  end if;

  select fat.id
    into v_account_type_id
  from public.financial_account_types fat
  where fat.legacy_wallet_type = new.wallet_type::text
    and fat.operational_status = 'active';

  if not found then
    raise exception 'No active financial account type maps wallet type %', new.wallet_type::text;
  end if;

  v_account_status := case new.status::text
    when 'active' then 'active'
    when 'inactive' then 'inactive'
    else 'archived'
  end;

  insert into public.financial_accounts (
    user_id,
    account_type_id,
    legacy_wallet_id,
    name,
    currency_code,
    status,
    migration_state,
    notes,
    created_at,
    updated_at,
    archived_at
  ) values (
    new.user_id,
    v_account_type_id,
    new.id,
    new.name,
    new.currency_code,
    v_account_status,
    'wallet_backfill',
    new.notes,
    new.created_at,
    timezone('utc', now()),
    case when v_account_status = 'archived' then timezone('utc', now()) else null end
  )
  on conflict (legacy_wallet_id) do update
  set
    user_id = excluded.user_id,
    account_type_id = excluded.account_type_id,
    name = excluded.name,
    currency_code = excluded.currency_code,
    status = excluded.status,
    notes = excluded.notes,
    updated_at = excluded.updated_at,
    archived_at = excluded.archived_at;

  return new;
end;
$$;

comment on function public.sync_financial_account_from_wallet() is
  'Maintains the canonical Financial Account identity for legacy wallet inserts and metadata updates during Sprint 1.';

revoke all on function public.sync_financial_account_from_wallet() from public;

drop trigger if exists trg_wallets_sync_financial_account on public.wallets;
create trigger trg_wallets_sync_financial_account
after insert or update of user_id, name, wallet_type, currency_code, notes, status
on public.wallets
for each row execute function public.sync_financial_account_from_wallet();

alter table public.financial_account_types enable row level security;
alter table public.financial_accounts enable row level security;

drop policy if exists financial_account_types_select_authenticated on public.financial_account_types;
create policy financial_account_types_select_authenticated
on public.financial_account_types
for select
to authenticated
using (true);

drop policy if exists financial_accounts_select_own on public.financial_accounts;
create policy financial_accounts_select_own
on public.financial_accounts
for select
to authenticated
using (user_id = public.current_app_user_id());

-- Writes intentionally go through the atomic RPC. No direct authenticated
-- insert/update/delete policies are granted for canonical account records.

create or replace function public.create_financial_account(p_account jsonb)
returns table(financial_account_id uuid, legacy_wallet_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_type public.financial_account_types%rowtype;
  v_name text;
  v_currency_code text;
  v_opening_balance numeric(18,2);
  v_notes text;
  v_wallet_id uuid;
  v_account_id uuid;
begin
  v_user_id := public.current_app_user_id();
  if v_user_id is null then
    raise exception 'Authenticated application user is required';
  end if;

  if p_account is null or jsonb_typeof(p_account) <> 'object' then
    raise exception 'Account payload must be a JSON object';
  end if;

  v_name := trim(coalesce(p_account ->> 'name', ''));
  if length(v_name) < 1 or length(v_name) > 120 then
    raise exception 'Account name must contain between 1 and 120 characters';
  end if;

  select * into v_type
  from public.financial_account_types fat
  where fat.code = lower(trim(coalesce(p_account ->> 'accountType', '')));

  if not found then
    raise exception 'Unsupported financial account type';
  end if;

  if v_type.operational_status <> 'active' then
    raise exception 'Financial account type % is foundation-only and cannot post yet', v_type.code;
  end if;

  if v_type.legacy_wallet_type is null then
    raise exception 'Financial account type % has no Sprint 1 compatibility projection', v_type.code;
  end if;

  v_currency_code := upper(trim(coalesce(p_account ->> 'currencyCode', 'BDT')));
  if v_currency_code !~ '^[A-Z]{3}$' then
    raise exception 'Currency code must contain exactly three uppercase letters';
  end if;

  -- Sprint 1 retains the existing single-reporting-currency behavior. Enabling
  -- other currencies before FX accounting exists would change net worth.
  if v_currency_code <> 'BDT' then
    raise exception 'Sprint 1 supports BDT accounts only';
  end if;

  if coalesce(p_account ->> 'openingBalance', '0') !~ '^[0-9]+([.][0-9]{1,2})?$' then
    raise exception 'Opening balance must be a non-negative amount with at most two decimal places';
  end if;

  begin
    v_opening_balance := coalesce((p_account ->> 'openingBalance')::numeric, 0);
  exception when invalid_text_representation or numeric_value_out_of_range then
    raise exception 'Opening balance must be a valid number';
  end;

  if v_opening_balance < 0 then
    raise exception 'Opening balance cannot be negative';
  end if;

  v_notes := nullif(trim(coalesce(p_account ->> 'notes', '')), '');
  if v_notes is not null and length(v_notes) > 2000 then
    raise exception 'Notes cannot exceed 2000 characters';
  end if;

  insert into public.wallets (
    user_id,
    name,
    wallet_type,
    opening_balance,
    currency_code,
    notes,
    status
  ) values (
    v_user_id,
    v_name,
    v_type.legacy_wallet_type::public.wallet_type,
    v_opening_balance,
    v_currency_code,
    v_notes,
    'active'
  )
  returning id into v_wallet_id;

  -- The compatibility trigger creates the linked account for both legacy and
  -- current clients. Mark RPC-created records as native.
  update public.financial_accounts
  set migration_state = 'native'
  where legacy_wallet_id = v_wallet_id
  returning id into v_account_id;

  if v_account_id is null then
    raise exception 'Financial Account compatibility projection was not created';
  end if;

  return query select v_account_id, v_wallet_id;
end;
$$;

comment on function public.create_financial_account(jsonb) is
  'Creates a canonical financial account and its legacy wallet projection atomically for Sprint 1 compatibility.';

revoke all on function public.create_financial_account(jsonb) from public;
grant execute on function public.create_financial_account(jsonb) to authenticated;

create or replace view public.financial_account_balances
with (security_invoker = true)
as
select
  fa.id as financial_account_id,
  fa.user_id,
  fa.legacy_wallet_id,
  fa.name,
  fat.code as account_type,
  fat.name as account_type_name,
  fat.balance_nature,
  fat.operational_status,
  fa.currency_code,
  fa.status,
  fa.migration_state,
  wb.opening_balance,
  wb.current_balance,
  fa.created_at,
  fa.updated_at
from public.financial_accounts fa
join public.financial_account_types fat
  on fat.id = fa.account_type_id
left join public.wallet_balances wb
  on wb.wallet_id = fa.legacy_wallet_id;

comment on view public.financial_account_balances is
  'Financial Account read model backed by legacy wallet balances. It is not an additional net-worth source.';

grant select on public.financial_account_types to authenticated;
grant select on public.financial_accounts to authenticated;
grant select on public.financial_account_balances to authenticated;

do $$
declare
  v_before sprint_1_financial_baseline%rowtype;
  v_after sprint_1_financial_baseline%rowtype;
begin
  select * into v_before from sprint_1_financial_baseline;
  select
    (select count(*) from public.wallets),
    (select coalesce(sum(opening_balance), 0) from public.wallets),
    (select count(*) from public.assets),
    (select coalesce(sum(current_value), 0) from public.assets),
    (select count(*) from public.transactions),
    (select coalesce(sum(amount), 0) from public.transactions)
  into v_after;

  if v_before is distinct from v_after then
    raise exception 'Sprint 1 migration changed a legacy accounting input; transaction rolled back';
  end if;
end;
$$;

commit;
