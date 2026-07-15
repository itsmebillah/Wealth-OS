begin;

-- ============================================================================
-- Phase 12: Global Expense Allocation Engine foundation
-- Scope:
--   - introduces immutable expense allocation master/detail tables
--   - preserves transaction-led cash accounting by linking allocations to one
--     real expense transaction instead of creating synthetic asset transactions
--   - adds canonical SQL helpers for direct + allocated asset expense rollups
--   - does not implement UI workflows yet
-- ============================================================================

create table if not exists public.expense_allocations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  source_transaction_id uuid not null unique references public.transactions(id) on delete restrict,
  allocation_date date not null,
  allocation_method text not null,
  target_scope text not null,
  target_asset_type_id uuid references public.asset_types(id) on delete set null,
  target_scope_key text,
  target_scope_label text,
  source_transaction_type text not null,
  source_wallet_id uuid references public.wallets(id) on delete set null,
  source_transaction_amount numeric(18,2) not null default 0,
  source_transaction_fee numeric(18,2) not null default 0,
  source_transaction_tax numeric(18,2) not null default 0,
  source_total_amount numeric(18,2) generated always as (
    source_transaction_amount + source_transaction_fee + source_transaction_tax
  ) stored,
  target_snapshot jsonb not null default '{}'::jsonb,
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  constraint expense_allocations_method_allowed check (
    allocation_method in ('equal', 'value_based')
  ),
  constraint expense_allocations_scope_allowed check (
    target_scope in ('asset_type', 'portfolio', 'tag', 'group')
  ),
  constraint expense_allocations_source_amount_non_negative check (
    source_transaction_amount >= 0
    and source_transaction_fee >= 0
    and source_transaction_tax >= 0
  ),
  constraint expense_allocations_scope_columns_valid check (
    (
      target_scope = 'asset_type'
      and target_asset_type_id is not null
      and target_scope_key is null
    )
    or (
      target_scope in ('portfolio', 'tag', 'group')
      and target_asset_type_id is null
      and target_scope_key is not null
      and length(trim(target_scope_key)) > 0
    )
  )
);

create index if not exists idx_expense_allocations_user_id
  on public.expense_allocations(user_id);
create index if not exists idx_expense_allocations_source_transaction_id
  on public.expense_allocations(source_transaction_id);
create index if not exists idx_expense_allocations_date
  on public.expense_allocations(allocation_date desc);
create index if not exists idx_expense_allocations_target_scope
  on public.expense_allocations(user_id, target_scope);

comment on table public.expense_allocations is
  'Immutable master records for asset expense allocations linked to one real source expense transaction.';
comment on column public.expense_allocations.target_snapshot is
  'Frozen audit snapshot of the resolved target selection at allocation time. Historical allocations must never recalculate.';
comment on column public.expense_allocations.target_scope_key is
  'Scope identifier for tag, portfolio, or group allocations. Asset type allocations use target_asset_type_id instead.';

create table if not exists public.expense_allocation_lines (
  id uuid primary key default gen_random_uuid(),
  allocation_id uuid not null references public.expense_allocations(id) on delete restrict,
  user_id uuid not null references public.users(id) on delete cascade,
  asset_id uuid not null references public.assets(id) on delete restrict,
  asset_name_snapshot text not null,
  asset_type_id_snapshot uuid,
  asset_type_code_snapshot text,
  asset_type_name_snapshot text,
  asset_tags_snapshot text[] not null default '{}'::text[],
  basis_value numeric(20,8) not null default 0,
  basis_weight numeric(20,8) not null default 0,
  allocated_amount numeric(18,2) not null,
  created_at timestamptz not null default timezone('utc', now()),
  constraint expense_allocation_lines_unique_asset unique (allocation_id, asset_id),
  constraint expense_allocation_lines_basis_non_negative check (
    basis_value >= 0
    and basis_weight >= 0
  ),
  constraint expense_allocation_lines_amount_positive check (
    allocated_amount > 0
  )
);

create index if not exists idx_expense_allocation_lines_allocation_id
  on public.expense_allocation_lines(allocation_id);
create index if not exists idx_expense_allocation_lines_user_id
  on public.expense_allocation_lines(user_id);
create index if not exists idx_expense_allocation_lines_asset_id
  on public.expense_allocation_lines(asset_id);

comment on table public.expense_allocation_lines is
  'Immutable per-asset allocation charges. These lines freeze membership and amount at allocation time.';
comment on column public.expense_allocation_lines.basis_value is
  'Frozen basis used to compute this line, such as current value for value-based allocations or 1 for equal allocations.';
comment on column public.expense_allocation_lines.basis_weight is
  'Frozen proportional weight used to derive the allocated amount.';

create or replace function public.validate_expense_allocation_master()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_txn public.transactions%rowtype;
begin
  if new.user_id is null then
    raise exception 'expense_allocations.user_id is required';
  end if;

  select *
    into v_txn
  from public.transactions t
  where t.id = new.source_transaction_id;

  if v_txn.id is null then
    raise exception 'source_transaction_id % does not exist', new.source_transaction_id;
  end if;

  if v_txn.user_id <> new.user_id then
    raise exception 'source_transaction_id % does not belong to user %', new.source_transaction_id, new.user_id;
  end if;

  if v_txn.transaction_type not in ('expense', 'maintenance_fee') then
    raise exception 'source transaction type % cannot be allocated', v_txn.transaction_type;
  end if;

  if v_txn.asset_id is not null then
    raise exception 'source transaction % is already a direct asset expense and cannot also be allocated', new.source_transaction_id;
  end if;

  if new.allocation_date is null then
    new.allocation_date := v_txn.transaction_date;
  end if;

  if new.allocation_date <> v_txn.transaction_date then
    raise exception 'allocation_date must match source transaction_date for immutable historical allocation';
  end if;

  new.source_transaction_type := v_txn.transaction_type::text;
  new.source_wallet_id := v_txn.wallet_id;
  new.source_transaction_amount := coalesce(v_txn.amount, 0);
  new.source_transaction_fee := coalesce(v_txn.fee, 0);
  new.source_transaction_tax := coalesce(v_txn.tax, 0);

  if (coalesce(new.source_transaction_amount, 0) + coalesce(new.source_transaction_fee, 0) + coalesce(new.source_transaction_tax, 0)) <= 0 then
    raise exception 'allocated expense source transaction must have positive total amount';
  end if;

  if new.target_scope = 'tag' and new.target_scope_key is not null then
    new.target_scope_key := trim(new.target_scope_key);
  end if;

  if new.target_scope in ('portfolio', 'group') and new.target_scope_key is not null then
    new.target_scope_key := trim(new.target_scope_key);
  end if;

  return new;
end;
$$;

comment on function public.validate_expense_allocation_master() is
  'Validates allocation master records against the real source expense transaction and freezes source transaction snapshots.';

create or replace function public.validate_expense_allocation_line()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_allocation public.expense_allocations%rowtype;
  v_asset public.assets%rowtype;
  v_asset_type_code text := '';
  v_asset_type_name text := '';
begin
  if new.user_id is null then
    raise exception 'expense_allocation_lines.user_id is required';
  end if;

  select *
    into v_allocation
  from public.expense_allocations ea
  where ea.id = new.allocation_id;

  if v_allocation.id is null then
    raise exception 'allocation_id % does not exist', new.allocation_id;
  end if;

  if v_allocation.user_id <> new.user_id then
    raise exception 'allocation_id % does not belong to user %', new.allocation_id, new.user_id;
  end if;

  select *
    into v_asset
  from public.assets a
  where a.id = new.asset_id;

  if v_asset.id is null then
    raise exception 'asset_id % does not exist', new.asset_id;
  end if;

  if v_asset.user_id <> new.user_id then
    raise exception 'asset_id % does not belong to user %', new.asset_id, new.user_id;
  end if;

  if v_allocation.target_scope = 'asset_type'
     and v_allocation.target_asset_type_id is distinct from v_asset.asset_type_id then
    raise exception 'asset % does not match the asset_type allocation scope', v_asset.name;
  end if;

  if v_allocation.target_scope = 'tag'
     and not (coalesce(v_allocation.target_scope_key, '') = any(coalesce(v_asset.tags, '{}'::text[]))) then
    raise exception 'asset % does not match the tag allocation scope', v_asset.name;
  end if;

  select
    coalesce(at.code, ''),
    coalesce(at.name, '')
  into
    v_asset_type_code,
    v_asset_type_name
  from public.asset_types at
  where at.id = v_asset.asset_type_id;

  new.asset_name_snapshot := v_asset.name;
  new.asset_type_id_snapshot := v_asset.asset_type_id;
  new.asset_type_code_snapshot := nullif(v_asset_type_code, '');
  new.asset_type_name_snapshot := nullif(v_asset_type_name, '');
  new.asset_tags_snapshot := coalesce(v_asset.tags, '{}'::text[]);

  return new;
end;
$$;

comment on function public.validate_expense_allocation_line() is
  'Validates allocation lines against allocation ownership and freezes asset snapshots for historical reporting.';

create or replace function public.prevent_expense_allocation_mutation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'expense allocations are immutable once created';
end;
$$;

comment on function public.prevent_expense_allocation_mutation() is
  'Prevents update and delete operations on expense allocation masters and lines.';

create or replace function public.validate_expense_allocation_balanced()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_allocation_id uuid;
  v_expected_total numeric(18,2);
  v_allocated_total numeric(18,2);
  v_line_count bigint;
begin
  if tg_table_name = 'expense_allocations' then
    v_allocation_id := coalesce(new.id, old.id);
  else
    v_allocation_id := coalesce(new.allocation_id, old.allocation_id);
  end if;

  select
    ea.source_total_amount,
    coalesce(sum(eal.allocated_amount), 0)::numeric(18,2),
    count(eal.id)
  into
    v_expected_total,
    v_allocated_total,
    v_line_count
  from public.expense_allocations ea
  left join public.expense_allocation_lines eal
    on eal.allocation_id = ea.id
  where ea.id = v_allocation_id
  group by ea.id, ea.source_total_amount;

  if v_expected_total is null then
    return null;
  end if;

  if v_line_count = 0 then
    raise exception 'expense allocation % must contain at least one allocation line', v_allocation_id;
  end if;

  if v_allocated_total <> v_expected_total then
    raise exception 'expense allocation % is not balanced. Allocated: %, expected: %', v_allocation_id, v_allocated_total, v_expected_total;
  end if;

  return null;
end;
$$;

comment on function public.validate_expense_allocation_balanced() is
  'Deferred integrity check that enforces line totals equal the frozen source expense total.';

drop trigger if exists trg_expense_allocations_validate on public.expense_allocations;
create trigger trg_expense_allocations_validate
before insert on public.expense_allocations
for each row execute function public.validate_expense_allocation_master();

drop trigger if exists trg_expense_allocations_immutable_update on public.expense_allocations;
create trigger trg_expense_allocations_immutable_update
before update on public.expense_allocations
for each row execute function public.prevent_expense_allocation_mutation();

drop trigger if exists trg_expense_allocations_immutable_delete on public.expense_allocations;
create trigger trg_expense_allocations_immutable_delete
before delete on public.expense_allocations
for each row execute function public.prevent_expense_allocation_mutation();

drop trigger if exists trg_expense_allocation_lines_validate on public.expense_allocation_lines;
create trigger trg_expense_allocation_lines_validate
before insert on public.expense_allocation_lines
for each row execute function public.validate_expense_allocation_line();

drop trigger if exists trg_expense_allocation_lines_immutable_update on public.expense_allocation_lines;
create trigger trg_expense_allocation_lines_immutable_update
before update on public.expense_allocation_lines
for each row execute function public.prevent_expense_allocation_mutation();

drop trigger if exists trg_expense_allocation_lines_immutable_delete on public.expense_allocation_lines;
create trigger trg_expense_allocation_lines_immutable_delete
before delete on public.expense_allocation_lines
for each row execute function public.prevent_expense_allocation_mutation();

drop trigger if exists trg_expense_allocations_balanced on public.expense_allocations;
create constraint trigger trg_expense_allocations_balanced
after insert on public.expense_allocations
deferrable initially deferred
for each row execute function public.validate_expense_allocation_balanced();

drop trigger if exists trg_expense_allocation_lines_balanced on public.expense_allocation_lines;
create constraint trigger trg_expense_allocation_lines_balanced
after insert on public.expense_allocation_lines
deferrable initially deferred
for each row execute function public.validate_expense_allocation_balanced();

alter table public.expense_allocations enable row level security;
alter table public.expense_allocation_lines enable row level security;

drop policy if exists expense_allocations_select_own on public.expense_allocations;
create policy expense_allocations_select_own
on public.expense_allocations
for select
to authenticated
using (user_id = public.current_app_user_id());

drop policy if exists expense_allocations_insert_own on public.expense_allocations;
create policy expense_allocations_insert_own
on public.expense_allocations
for insert
to authenticated
with check (user_id = public.current_app_user_id());

drop policy if exists expense_allocation_lines_select_own on public.expense_allocation_lines;
create policy expense_allocation_lines_select_own
on public.expense_allocation_lines
for select
to authenticated
using (user_id = public.current_app_user_id());

drop policy if exists expense_allocation_lines_insert_own on public.expense_allocation_lines;
create policy expense_allocation_lines_insert_own
on public.expense_allocation_lines
for insert
to authenticated
with check (user_id = public.current_app_user_id());

create or replace function public.asset_expense_charge_lines()
returns table (
  user_id uuid,
  asset_id uuid,
  expense_date date,
  charge_type text,
  source_transaction_id uuid,
  allocation_id uuid,
  amount numeric(18,2)
)
language sql
stable
security definer
set search_path = public
as $$
  with direct_expenses as (
    select
      t.user_id,
      t.asset_id,
      t.transaction_date as expense_date,
      'direct'::text as charge_type,
      t.id as source_transaction_id,
      null::uuid as allocation_id,
      (coalesce(t.amount, 0) + coalesce(t.fee, 0) + coalesce(t.tax, 0))::numeric(18,2) as amount
    from public.transactions t
    where t.user_id = public.current_app_user_id()
      and t.asset_id is not null
      and t.transaction_type in ('expense', 'maintenance_fee')
  ),
  allocated_expenses as (
    select
      l.user_id,
      l.asset_id,
      a.allocation_date as expense_date,
      'allocated'::text as charge_type,
      a.source_transaction_id,
      a.id as allocation_id,
      l.allocated_amount::numeric(18,2) as amount
    from public.expense_allocation_lines l
    join public.expense_allocations a
      on a.id = l.allocation_id
    where l.user_id = public.current_app_user_id()
  )
  select * from direct_expenses
  union all
  select * from allocated_expenses;
$$;

comment on function public.asset_expense_charge_lines() is
  'Canonical direct + allocated asset expense charge lines for the current user.';

revoke all on function public.asset_expense_charge_lines() from public;
grant execute on function public.asset_expense_charge_lines() to authenticated;

create or replace function public.asset_profitability_snapshot()
returns table (
  asset_id uuid,
  asset_name text,
  asset_type_id uuid,
  purchase_value numeric(18,2),
  current_value numeric(18,2),
  returned_capital numeric(18,2),
  passive_income numeric(18,2),
  direct_expense numeric(18,2),
  allocated_expense numeric(18,2),
  total_expense numeric(18,2),
  profit numeric(18,2),
  roi numeric(18,2)
)
language sql
stable
security definer
set search_path = public
as $$
  with txn_rollups as (
    select
      a.id as asset_id,
      coalesce(sum(
        case
          when t.transaction_type in ('sell', 'asset_sale')
            then t.amount - t.fee
          else 0
        end
      ), 0)::numeric(18,2) as returned_capital,
      coalesce(sum(
        case
          when t.transaction_type in ('dividend', 'interest', 'profit')
            then t.amount
          else 0
        end
      ), 0)::numeric(18,2) as passive_income
    from public.assets a
    left join public.transactions t
      on t.asset_id = a.id
     and t.user_id = a.user_id
    where a.user_id = public.current_app_user_id()
    group by a.id
  ),
  expense_rollups as (
    select
      l.asset_id,
      coalesce(sum(case when l.charge_type = 'direct' then l.amount else 0 end), 0)::numeric(18,2) as direct_expense,
      coalesce(sum(case when l.charge_type = 'allocated' then l.amount else 0 end), 0)::numeric(18,2) as allocated_expense
    from public.asset_expense_charge_lines() l
    group by l.asset_id
  )
  select
    a.id as asset_id,
    a.name as asset_name,
    a.asset_type_id,
    coalesce(a.purchase_value, 0)::numeric(18,2) as purchase_value,
    coalesce(a.current_value, 0)::numeric(18,2) as current_value,
    coalesce(tx.returned_capital, 0)::numeric(18,2) as returned_capital,
    coalesce(tx.passive_income, 0)::numeric(18,2) as passive_income,
    coalesce(er.direct_expense, 0)::numeric(18,2) as direct_expense,
    coalesce(er.allocated_expense, 0)::numeric(18,2) as allocated_expense,
    (coalesce(er.direct_expense, 0) + coalesce(er.allocated_expense, 0))::numeric(18,2) as total_expense,
    (
      coalesce(a.current_value, 0)
      + coalesce(tx.returned_capital, 0)
      + coalesce(tx.passive_income, 0)
      - (
        coalesce(a.purchase_value, 0)
        + coalesce(er.direct_expense, 0)
        + coalesce(er.allocated_expense, 0)
      )
    )::numeric(18,2) as profit,
    (
      case
        when coalesce(a.purchase_value, 0) > 0 then
          (
            (
              coalesce(a.current_value, 0)
              + coalesce(tx.returned_capital, 0)
              + coalesce(tx.passive_income, 0)
              - (
                coalesce(a.purchase_value, 0)
                + coalesce(er.direct_expense, 0)
                + coalesce(er.allocated_expense, 0)
              )
            ) / coalesce(a.purchase_value, 0)
          ) * 100
        else 0
      end
    )::numeric(18,2) as roi
  from public.assets a
  left join txn_rollups tx
    on tx.asset_id = a.id
  left join expense_rollups er
    on er.asset_id = a.id
  where a.user_id = public.current_app_user_id();
$$;

comment on function public.asset_profitability_snapshot() is
  'Canonical per-asset profitability rollup for the current user, including direct and allocated expenses.';

revoke all on function public.asset_profitability_snapshot() from public;
grant execute on function public.asset_profitability_snapshot() to authenticated;

commit;

-- Verification SQL
-- 1. Confirm foundation tables exist
-- select table_name
-- from information_schema.tables
-- where table_schema = 'public'
--   and table_name in ('expense_allocations', 'expense_allocation_lines')
-- order by table_name;
--
-- 2. Confirm helper functions exist
-- select routine_name
-- from information_schema.routines
-- where routine_schema = 'public'
--   and routine_name in ('asset_expense_charge_lines', 'asset_profitability_snapshot')
-- order by routine_name;
--
-- 3. Confirm no allocations recalculate and lines are immutable
-- select tgname
-- from pg_trigger
-- where tgrelid in ('public.expense_allocations'::regclass, 'public.expense_allocation_lines'::regclass)
--   and not tgisinternal
-- order by tgname;
