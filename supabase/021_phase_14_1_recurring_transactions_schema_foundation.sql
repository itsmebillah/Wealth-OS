begin;

-- ============================================================================
-- Phase 14.1: Recurring Transactions Schema Foundation
-- Scope:
--   - adapts the existing public.recurring_rules table without recreating it
--   - preserves legacy next_run/is_active columns for compatibility
--   - adds canonical recurring transaction template fields
--   - creates recurring_rule_runs as the idempotent generation ledger
--   - adds indexes and RLS policies
--   - does not add RPCs or frontend behavior
-- ============================================================================

do $$
begin
  if to_regclass('public.recurring_rules') is null then
    raise exception 'Phase 14.1 requires existing table public.recurring_rules. This migration intentionally does not recreate it.';
  end if;
end $$;

-- --------------------------------------------------------------------------
-- Canonical recurring rule fields.
-- Existing data is preserved; legacy columns remain available during rollout.
-- --------------------------------------------------------------------------
alter table public.recurring_rules
  add column if not exists rule_type text,
  add column if not exists fee numeric(18,2) not null default 0,
  add column if not exists tax numeric(18,2) not null default 0,
  add column if not exists wallet_id uuid references public.wallets(id) on delete set null,
  add column if not exists to_wallet_id uuid references public.wallets(id) on delete set null,
  add column if not exists asset_id uuid references public.assets(id) on delete set null,
  add column if not exists interval_count integer not null default 1,
  add column if not exists start_date date,
  add column if not exists end_date date,
  add column if not exists next_run_date date,
  add column if not exists last_run_date date,
  add column if not exists status text,
  add column if not exists description_template text,
  add column if not exists reference_prefix text,
  add column if not exists allocation_enabled boolean not null default false,
  add column if not exists allocation_method text,
  add column if not exists allocation_target_scope text,
  add column if not exists allocation_target_asset_type_id uuid references public.asset_types(id) on delete set null,
  add column if not exists updated_at timestamptz not null default timezone('utc', now());

-- --------------------------------------------------------------------------
-- Backfill canonical columns from legacy fields.
-- --------------------------------------------------------------------------
update public.recurring_rules
set next_run_date = next_run
where next_run_date is null
  and next_run is not null;

update public.recurring_rules
set start_date = coalesce(next_run_date, next_run, created_at::date, current_date)
where start_date is null;

update public.recurring_rules
set status = case
  when is_active is true then 'active'
  when is_active is false then 'paused'
  else 'active'
end
where status is null;

update public.recurring_rules
set rule_type = case
  when rule_type is not null and length(trim(rule_type)) > 0 then rule_type
  when lower(coalesce(transaction_type::text, '')) in ('income', 'profit') then 'generic_income'
  when lower(coalesce(transaction_type::text, '')) in ('expense', 'maintenance_fee') then 'generic_expense'
  else 'generic_expense'
end
where rule_type is null
   or length(trim(rule_type)) = 0;

update public.recurring_rules
set updated_at = coalesce(updated_at, created_at, timezone('utc', now()));

-- --------------------------------------------------------------------------
-- Constraints are added only when missing. NOT VALID avoids blocking rollout
-- if legacy rows need cleanup; they can be validated after review.
-- --------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'recurring_rules_fee_tax_non_negative'
      and conrelid = 'public.recurring_rules'::regclass
  ) then
    alter table public.recurring_rules
      add constraint recurring_rules_fee_tax_non_negative
      check (fee >= 0 and tax >= 0) not valid;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'recurring_rules_interval_count_positive'
      and conrelid = 'public.recurring_rules'::regclass
  ) then
    alter table public.recurring_rules
      add constraint recurring_rules_interval_count_positive
      check (interval_count > 0) not valid;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'recurring_rules_status_allowed'
      and conrelid = 'public.recurring_rules'::regclass
  ) then
    alter table public.recurring_rules
      add constraint recurring_rules_status_allowed
      check (status in ('active', 'paused', 'archived')) not valid;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'recurring_rules_allocation_method_allowed'
      and conrelid = 'public.recurring_rules'::regclass
  ) then
    alter table public.recurring_rules
      add constraint recurring_rules_allocation_method_allowed
      check (allocation_method is null or allocation_method in ('equal', 'value_based')) not valid;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'recurring_rules_allocation_scope_allowed'
      and conrelid = 'public.recurring_rules'::regclass
  ) then
    alter table public.recurring_rules
      add constraint recurring_rules_allocation_scope_allowed
      check (allocation_target_scope is null or allocation_target_scope in ('asset_type')) not valid;
  end if;
end $$;

drop trigger if exists trg_recurring_rules_updated_at on public.recurring_rules;
create trigger trg_recurring_rules_updated_at
before update on public.recurring_rules
for each row execute function public.set_updated_at();

-- --------------------------------------------------------------------------
-- Idempotent run ledger.
-- --------------------------------------------------------------------------
create table if not exists public.recurring_rule_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  rule_id uuid not null references public.recurring_rules(id) on delete cascade,
  scheduled_for date not null,
  run_mode text not null,
  run_status text not null,
  transaction_id uuid references public.transactions(id) on delete set null,
  allocation_id uuid references public.expense_allocations(id) on delete set null,
  error_message text,
  created_at timestamptz not null default timezone('utc', now()),
  constraint recurring_rule_runs_unique_rule_date unique (rule_id, scheduled_for),
  constraint recurring_rule_runs_mode_allowed check (run_mode in ('manual', 'scheduled')),
  constraint recurring_rule_runs_status_allowed check (run_status in ('generated', 'skipped', 'failed'))
);

comment on table public.recurring_rule_runs is
  'Idempotent audit ledger for recurring rule execution attempts and generated transactions.';
comment on column public.recurring_rule_runs.scheduled_for is
  'The intended recurrence date. Unique with rule_id to prevent duplicate generation.';
comment on column public.recurring_rule_runs.transaction_id is
  'Generated source transaction, when a run creates one.';
comment on column public.recurring_rule_runs.allocation_id is
  'Generated allocation master, when a run creates an allocated expense.';

-- --------------------------------------------------------------------------
-- Indexes.
-- --------------------------------------------------------------------------
create index if not exists idx_recurring_rules_user_status_next_run
  on public.recurring_rules(user_id, status, next_run_date);

create index if not exists idx_recurring_rules_user_rule_type
  on public.recurring_rules(user_id, rule_type);

create index if not exists idx_recurring_rules_wallet_id
  on public.recurring_rules(wallet_id);

create index if not exists idx_recurring_rules_asset_id
  on public.recurring_rules(asset_id);

create index if not exists idx_recurring_rule_runs_user_created
  on public.recurring_rule_runs(user_id, created_at desc);

create index if not exists idx_recurring_rule_runs_rule_scheduled
  on public.recurring_rule_runs(rule_id, scheduled_for);

create index if not exists idx_recurring_rule_runs_transaction_id
  on public.recurring_rule_runs(transaction_id);

create index if not exists idx_recurring_rule_runs_allocation_id
  on public.recurring_rule_runs(allocation_id);

-- --------------------------------------------------------------------------
-- RLS.
-- --------------------------------------------------------------------------
alter table public.recurring_rules enable row level security;
alter table public.recurring_rule_runs enable row level security;

drop policy if exists recurring_rules_select_own on public.recurring_rules;
create policy recurring_rules_select_own
on public.recurring_rules
for select
to authenticated
using (user_id = public.current_app_user_id());

drop policy if exists recurring_rules_insert_own on public.recurring_rules;
create policy recurring_rules_insert_own
on public.recurring_rules
for insert
to authenticated
with check (user_id = public.current_app_user_id());

drop policy if exists recurring_rules_update_own on public.recurring_rules;
create policy recurring_rules_update_own
on public.recurring_rules
for update
to authenticated
using (user_id = public.current_app_user_id())
with check (user_id = public.current_app_user_id());

drop policy if exists recurring_rules_delete_own on public.recurring_rules;
create policy recurring_rules_delete_own
on public.recurring_rules
for delete
to authenticated
using (user_id = public.current_app_user_id());

drop policy if exists recurring_rule_runs_select_own on public.recurring_rule_runs;
create policy recurring_rule_runs_select_own
on public.recurring_rule_runs
for select
to authenticated
using (user_id = public.current_app_user_id());

drop policy if exists recurring_rule_runs_insert_own on public.recurring_rule_runs;
create policy recurring_rule_runs_insert_own
on public.recurring_rule_runs
for insert
to authenticated
with check (user_id = public.current_app_user_id());

drop policy if exists recurring_rule_runs_update_own on public.recurring_rule_runs;
create policy recurring_rule_runs_update_own
on public.recurring_rule_runs
for update
to authenticated
using (user_id = public.current_app_user_id())
with check (user_id = public.current_app_user_id());

drop policy if exists recurring_rule_runs_delete_own on public.recurring_rule_runs;
create policy recurring_rule_runs_delete_own
on public.recurring_rule_runs
for delete
to authenticated
using (user_id = public.current_app_user_id());

commit;
