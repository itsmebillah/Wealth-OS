begin;

-- ============================================================================
-- Phase 15.1: Budget Foundation
-- Scope:
--   - monthly/yearly budget periods
--   - overall/category/asset-type/wallet budget lines
--   - canonical actual tracking from existing transactions and allocations
--   - CRUD-lite RPCs for budget setup and reporting
--   - no UI and no forecasting
-- ============================================================================

create extension if not exists pgcrypto;

do $$
begin
  if to_regclass('public.users') is null then
    raise exception 'Phase 15.1 requires public.users';
  end if;

  if to_regclass('public.transactions') is null then
    raise exception 'Phase 15.1 requires public.transactions';
  end if;

  if to_regclass('public.wallets') is null then
    raise exception 'Phase 15.1 requires public.wallets';
  end if;

  if to_regclass('public.asset_types') is null then
    raise exception 'Phase 15.1 requires public.asset_types';
  end if;

  if to_regclass('public.assets') is null then
    raise exception 'Phase 15.1 requires public.assets';
  end if;
end $$;

-- ============================================================================
-- Budget periods
-- ============================================================================

create table if not exists public.budget_periods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  period_type text not null,
  period_start date not null,
  period_end date not null,
  name text,
  status text not null default 'active',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint budget_periods_period_type_check
    check (period_type in ('monthly', 'yearly')),
  constraint budget_periods_status_check
    check (status in ('active', 'closed', 'archived')),
  constraint budget_periods_valid_range
    check (period_end >= period_start),
  constraint budget_periods_name_not_blank
    check (name is null or length(trim(name)) > 0),
  constraint budget_periods_user_type_start_unique
    unique (user_id, period_type, period_start)
);

create index if not exists idx_budget_periods_user_period
on public.budget_periods(user_id, period_type, period_start desc);

create index if not exists idx_budget_periods_user_status
on public.budget_periods(user_id, status);

drop trigger if exists trg_budget_periods_updated_at on public.budget_periods;
create trigger trg_budget_periods_updated_at
before update on public.budget_periods
for each row execute function public.set_updated_at();

comment on table public.budget_periods is
  'Canonical monthly/yearly budget windows. Actuals are derived from transactions, not stored here.';

-- ============================================================================
-- Budget lines
-- ============================================================================

create table if not exists public.budget_lines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  budget_period_id uuid not null references public.budget_periods(id) on delete cascade,
  scope_type text not null,
  scope_key text,
  asset_type_id uuid references public.asset_types(id) on delete set null,
  wallet_id uuid references public.wallets(id) on delete set null,
  direction text not null default 'expense',
  budget_amount numeric(18,2) not null default 0,
  alert_threshold_pct numeric(5,2) not null default 80,
  status text not null default 'active',
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint budget_lines_scope_type_check
    check (scope_type in ('overall', 'category', 'asset_type', 'wallet')),
  constraint budget_lines_direction_check
    check (direction in ('income', 'expense', 'net')),
  constraint budget_lines_status_check
    check (status in ('active', 'archived')),
  constraint budget_lines_budget_amount_non_negative
    check (budget_amount >= 0),
  constraint budget_lines_alert_threshold_range
    check (alert_threshold_pct >= 0 and alert_threshold_pct <= 100),
  constraint budget_lines_scope_key_not_blank
    check (scope_key is null or length(trim(scope_key)) > 0),
  constraint budget_lines_scope_shape
    check (
      (
        scope_type = 'overall'
        and scope_key is null
        and asset_type_id is null
        and wallet_id is null
      )
      or (
        scope_type = 'category'
        and scope_key is not null
        and asset_type_id is null
        and wallet_id is null
      )
      or (
        scope_type = 'asset_type'
        and scope_key is null
        and asset_type_id is not null
        and wallet_id is null
      )
      or (
        scope_type = 'wallet'
        and scope_key is null
        and asset_type_id is null
        and wallet_id is not null
      )
    )
);

create index if not exists idx_budget_lines_user_period
on public.budget_lines(user_id, budget_period_id);

create index if not exists idx_budget_lines_user_scope
on public.budget_lines(user_id, scope_type);

create index if not exists idx_budget_lines_asset_type
on public.budget_lines(asset_type_id);

create index if not exists idx_budget_lines_wallet
on public.budget_lines(wallet_id);

create unique index if not exists uq_budget_lines_active_overall
on public.budget_lines(budget_period_id, direction)
where scope_type = 'overall' and status = 'active';

create unique index if not exists uq_budget_lines_active_category
on public.budget_lines(budget_period_id, direction, lower(scope_key))
where scope_type = 'category' and status = 'active';

create unique index if not exists uq_budget_lines_active_asset_type
on public.budget_lines(budget_period_id, direction, asset_type_id)
where scope_type = 'asset_type' and status = 'active';

create unique index if not exists uq_budget_lines_active_wallet
on public.budget_lines(budget_period_id, direction, wallet_id)
where scope_type = 'wallet' and status = 'active';

drop trigger if exists trg_budget_lines_updated_at on public.budget_lines;
create trigger trg_budget_lines_updated_at
before update on public.budget_lines
for each row execute function public.set_updated_at();

comment on table public.budget_lines is
  'Budget targets by scope. Actual, remaining, and utilization are calculated by RPCs from existing ledger data.';

-- ============================================================================
-- RLS
-- ============================================================================

alter table public.budget_periods enable row level security;
alter table public.budget_lines enable row level security;

drop policy if exists budget_periods_select_own on public.budget_periods;
create policy budget_periods_select_own
on public.budget_periods
for select
to authenticated
using (user_id = public.current_app_user_id());

drop policy if exists budget_periods_insert_own on public.budget_periods;
create policy budget_periods_insert_own
on public.budget_periods
for insert
to authenticated
with check (user_id = public.current_app_user_id());

drop policy if exists budget_periods_update_own on public.budget_periods;
create policy budget_periods_update_own
on public.budget_periods
for update
to authenticated
using (user_id = public.current_app_user_id())
with check (user_id = public.current_app_user_id());

drop policy if exists budget_periods_delete_own on public.budget_periods;
create policy budget_periods_delete_own
on public.budget_periods
for delete
to authenticated
using (user_id = public.current_app_user_id());

drop policy if exists budget_lines_select_own on public.budget_lines;
create policy budget_lines_select_own
on public.budget_lines
for select
to authenticated
using (user_id = public.current_app_user_id());

drop policy if exists budget_lines_insert_own on public.budget_lines;
create policy budget_lines_insert_own
on public.budget_lines
for insert
to authenticated
with check (
  user_id = public.current_app_user_id()
  and exists (
    select 1
    from public.budget_periods bp
    where bp.id = budget_period_id
      and bp.user_id = public.current_app_user_id()
  )
);

drop policy if exists budget_lines_update_own on public.budget_lines;
create policy budget_lines_update_own
on public.budget_lines
for update
to authenticated
using (user_id = public.current_app_user_id())
with check (
  user_id = public.current_app_user_id()
  and exists (
    select 1
    from public.budget_periods bp
    where bp.id = budget_period_id
      and bp.user_id = public.current_app_user_id()
  )
);

drop policy if exists budget_lines_delete_own on public.budget_lines;
create policy budget_lines_delete_own
on public.budget_lines
for delete
to authenticated
using (user_id = public.current_app_user_id());

-- ============================================================================
-- RPC helpers
-- ============================================================================

create or replace function public.calculate_budget_line_actual(
  p_user_id uuid,
  p_period_start date,
  p_period_end date,
  p_scope_type text,
  p_direction text,
  p_scope_key text default null,
  p_asset_type_id uuid default null,
  p_wallet_id uuid default null
)
returns numeric
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_income_types text[] := array[
    'deposit',
    'income',
    'dividend',
    'interest',
    'profit',
    'asset_sale',
    'sell',
    'bonus_share'
  ];
  v_expense_types text[] := array[
    'withdrawal',
    'expense',
    'maintenance_fee',
    'buy',
    'asset_purchase',
    'transfer'
  ];
  v_income numeric(18,2) := 0;
  v_expense numeric(18,2) := 0;
begin
  if p_user_id is null or p_period_start is null or p_period_end is null then
    raise exception 'User and budget period are required';
  end if;

  if p_scope_type = 'asset_type' then
    select coalesce(sum(t.amount), 0)::numeric(18,2)
      into v_income
    from public.transactions t
    join public.assets a
      on a.id = t.asset_id
     and a.user_id = t.user_id
    where t.user_id = p_user_id
      and t.transaction_date between p_period_start and p_period_end
      and t.transaction_type::text = any(v_income_types)
      and a.asset_type_id = p_asset_type_id
      and (p_scope_key is null or t.transaction_type::text = p_scope_key);

    select coalesce(sum(l.amount), 0)::numeric(18,2)
      into v_expense
    from public.asset_expense_charge_lines() l
    join public.assets a
      on a.id = l.asset_id
     and a.user_id = l.user_id
    where l.user_id = p_user_id
      and l.expense_date between p_period_start and p_period_end
      and a.asset_type_id = p_asset_type_id;
  else
    select coalesce(sum(t.amount), 0)::numeric(18,2)
      into v_income
    from public.transactions t
    where t.user_id = p_user_id
      and t.transaction_date between p_period_start and p_period_end
      and (
        (
          t.transaction_type::text = any(v_income_types)
          and (
            p_scope_type <> 'wallet'
            or t.wallet_id = p_wallet_id
          )
        )
        or (
          p_scope_type = 'wallet'
          and t.transaction_type = 'transfer'
          and t.to_wallet_id = p_wallet_id
        )
      )
      and (
        p_scope_type <> 'category'
        or t.transaction_type::text = p_scope_key
      );

    select coalesce(sum(coalesce(t.amount, 0) + coalesce(t.fee, 0) + coalesce(t.tax, 0)), 0)::numeric(18,2)
      into v_expense
    from public.transactions t
    where t.user_id = p_user_id
      and t.transaction_date between p_period_start and p_period_end
      and t.transaction_type::text = any(v_expense_types)
      and (
        p_scope_type <> 'category'
        or t.transaction_type::text = p_scope_key
      )
      and (
        p_scope_type <> 'wallet'
        or t.wallet_id = p_wallet_id
      );
  end if;

  if p_direction = 'income' then
    return coalesce(v_income, 0)::numeric(18,2);
  elsif p_direction = 'expense' then
    return coalesce(v_expense, 0)::numeric(18,2);
  elsif p_direction = 'net' then
    return (coalesce(v_income, 0) - coalesce(v_expense, 0))::numeric(18,2);
  end if;

  raise exception 'Unsupported budget direction: %', p_direction;
end;
$$;

comment on function public.calculate_budget_line_actual(uuid, date, date, text, text, text, uuid, uuid) is
  'Internal Phase 15.1 helper that derives a budget line actual from existing transactions and allocation charge lines.';

revoke all on function public.calculate_budget_line_actual(uuid, date, date, text, text, text, uuid, uuid) from public;

-- ============================================================================
-- Budget management RPCs
-- ============================================================================

create or replace function public.create_budget_period(payload jsonb)
returns table (
  budget_period_id uuid,
  period_start date,
  period_end date,
  status text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_period_type text := lower(coalesce(payload->>'period_type', 'monthly'));
  v_requested_start date := coalesce(nullif(payload->>'period_start', '')::date, current_date);
  v_name text := nullif(trim(payload->>'name'), '');
  v_status text := lower(coalesce(payload->>'status', 'active'));
  v_period_start date;
  v_period_end date;
  v_row public.budget_periods%rowtype;
begin
  v_user_id := public.current_app_user_id();
  if v_user_id is null then
    raise exception 'Authenticated application user is required';
  end if;

  if v_period_type not in ('monthly', 'yearly') then
    raise exception 'Unsupported budget period type: %', v_period_type;
  end if;

  if v_status not in ('active', 'closed', 'archived') then
    raise exception 'Unsupported budget period status: %', v_status;
  end if;

  if v_period_type = 'monthly' then
    v_period_start := date_trunc('month', v_requested_start)::date;
    v_period_end := (v_period_start + interval '1 month' - interval '1 day')::date;
  else
    v_period_start := make_date(extract(year from v_requested_start)::int, 1, 1);
    v_period_end := make_date(extract(year from v_requested_start)::int, 12, 31);
  end if;

  insert into public.budget_periods (
    user_id,
    period_type,
    period_start,
    period_end,
    name,
    status
  )
  values (
    v_user_id,
    v_period_type,
    v_period_start,
    v_period_end,
    v_name,
    v_status
  )
  on conflict (user_id, period_type, period_start) do update
  set
    period_end = excluded.period_end,
    name = coalesce(excluded.name, public.budget_periods.name),
    status = excluded.status
  returning * into v_row;

  budget_period_id := v_row.id;
  period_start := v_row.period_start;
  period_end := v_row.period_end;
  status := v_row.status;
  return next;
end;
$$;

comment on function public.create_budget_period(jsonb) is
  'Creates or updates a canonical monthly/yearly budget period for the current user.';

revoke all on function public.create_budget_period(jsonb) from public;
grant execute on function public.create_budget_period(jsonb) to authenticated;

create or replace function public.upsert_budget_line(payload jsonb)
returns table (
  budget_line_id uuid,
  budget_period_id uuid,
  scope_type text,
  budget_amount numeric(18,2)
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_period_id uuid := (payload->>'budget_period_id')::uuid;
  v_scope_type text := lower(coalesce(payload->>'scope_type', 'overall'));
  v_scope_key text := nullif(lower(trim(payload->>'scope_key')), '');
  v_asset_type_id uuid := nullif(payload->>'asset_type_id', '')::uuid;
  v_wallet_id uuid := nullif(payload->>'wallet_id', '')::uuid;
  v_direction text := lower(coalesce(payload->>'direction', 'expense'));
  v_budget_amount numeric(18,2) := coalesce(nullif(payload->>'budget_amount', '')::numeric, 0);
  v_alert_threshold_pct numeric(5,2) := coalesce(nullif(payload->>'alert_threshold_pct', '')::numeric, 80);
  v_notes text := nullif(trim(payload->>'notes'), '');
  v_existing_id uuid;
  v_row public.budget_lines%rowtype;
begin
  v_user_id := public.current_app_user_id();
  if v_user_id is null then
    raise exception 'Authenticated application user is required';
  end if;

  if v_period_id is null then
    raise exception 'budget_period_id is required';
  end if;

  if not exists (
    select 1
    from public.budget_periods bp
    where bp.id = v_period_id
      and bp.user_id = v_user_id
  ) then
    raise exception 'Budget period not found or not owned by current user';
  end if;

  if v_scope_type not in ('overall', 'category', 'asset_type', 'wallet') then
    raise exception 'Unsupported budget scope type: %', v_scope_type;
  end if;

  if v_direction not in ('income', 'expense', 'net') then
    raise exception 'Unsupported budget direction: %', v_direction;
  end if;

  if v_budget_amount < 0 then
    raise exception 'Budget amount must be non-negative';
  end if;

  if v_alert_threshold_pct < 0 or v_alert_threshold_pct > 100 then
    raise exception 'Alert threshold must be between 0 and 100';
  end if;

  if v_scope_type = 'overall' then
    v_scope_key := null;
    v_asset_type_id := null;
    v_wallet_id := null;
  elsif v_scope_type = 'category' then
    if v_scope_key is null then
      raise exception 'scope_key is required for category budgets';
    end if;

    if v_scope_key not in (
      'asset_purchase',
      'bonus_share',
      'deposit',
      'expense',
      'profit',
      'rights_share',
      'withdrawal',
      'transfer',
      'buy',
      'sell',
      'dividend',
      'interest',
      'income',
      'maintenance_fee',
      'adjustment',
      'valuation_update',
      'asset_sale'
    ) then
      raise exception 'Unsupported budget category transaction type: %', v_scope_key;
    end if;

    v_asset_type_id := null;
    v_wallet_id := null;
  elsif v_scope_type = 'asset_type' then
    if v_asset_type_id is null then
      raise exception 'asset_type_id is required for asset-type budgets';
    end if;

    if not exists (
      select 1
      from public.asset_types ast
      where ast.id = v_asset_type_id
    ) then
      raise exception 'Asset type not found';
    end if;

    v_scope_key := null;
    v_wallet_id := null;
  elsif v_scope_type = 'wallet' then
    if v_wallet_id is null then
      raise exception 'wallet_id is required for wallet budgets';
    end if;

    if not exists (
      select 1
      from public.wallets w
      where w.id = v_wallet_id
        and w.user_id = v_user_id
    ) then
      raise exception 'Wallet not found or not owned by current user';
    end if;

    v_scope_key := null;
    v_asset_type_id := null;
  end if;

  select bl.id
    into v_existing_id
  from public.budget_lines bl
  where bl.user_id = v_user_id
    and bl.budget_period_id = v_period_id
    and bl.status = 'active'
    and bl.scope_type = v_scope_type
    and bl.direction = v_direction
    and (
      (v_scope_type = 'overall')
      or (v_scope_type = 'category' and lower(bl.scope_key) = v_scope_key)
      or (v_scope_type = 'asset_type' and bl.asset_type_id = v_asset_type_id)
      or (v_scope_type = 'wallet' and bl.wallet_id = v_wallet_id)
    )
  limit 1;

  if v_existing_id is null then
    insert into public.budget_lines (
      user_id,
      budget_period_id,
      scope_type,
      scope_key,
      asset_type_id,
      wallet_id,
      direction,
      budget_amount,
      alert_threshold_pct,
      notes
    )
    values (
      v_user_id,
      v_period_id,
      v_scope_type,
      v_scope_key,
      v_asset_type_id,
      v_wallet_id,
      v_direction,
      v_budget_amount,
      v_alert_threshold_pct,
      v_notes
    )
    returning * into v_row;
  else
    update public.budget_lines bl
    set
      budget_amount = v_budget_amount,
      alert_threshold_pct = v_alert_threshold_pct,
      notes = v_notes
    where bl.id = v_existing_id
      and bl.user_id = v_user_id
    returning * into v_row;
  end if;

  budget_line_id := v_row.id;
  budget_period_id := v_row.budget_period_id;
  scope_type := v_row.scope_type;
  budget_amount := v_row.budget_amount;
  return next;
end;
$$;

comment on function public.upsert_budget_line(jsonb) is
  'Creates or updates an active budget line for the current user and validates scoped ownership.';

revoke all on function public.upsert_budget_line(jsonb) from public;
grant execute on function public.upsert_budget_line(jsonb) to authenticated;

create or replace function public.archive_budget_line(p_budget_line_id uuid)
returns table (
  budget_line_id uuid,
  status text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_row public.budget_lines%rowtype;
begin
  v_user_id := public.current_app_user_id();
  if v_user_id is null then
    raise exception 'Authenticated application user is required';
  end if;

  update public.budget_lines bl
  set status = 'archived'
  where bl.id = p_budget_line_id
    and bl.user_id = v_user_id
  returning * into v_row;

  if v_row.id is null then
    raise exception 'Budget line not found or not owned by current user';
  end if;

  budget_line_id := v_row.id;
  status := v_row.status;
  return next;
end;
$$;

comment on function public.archive_budget_line(uuid) is
  'Soft-archives a budget line owned by the current user.';

revoke all on function public.archive_budget_line(uuid) from public;
grant execute on function public.archive_budget_line(uuid) to authenticated;

create or replace function public.budget_actuals(p_budget_period_id uuid)
returns table (
  budget_line_id uuid,
  budget_period_id uuid,
  scope_type text,
  scope_label text,
  direction text,
  budget_amount numeric(18,2),
  actual_amount numeric(18,2),
  remaining_amount numeric(18,2),
  utilization_pct numeric(18,2)
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_period public.budget_periods%rowtype;
  v_line record;
  v_actual numeric(18,2);
begin
  v_user_id := public.current_app_user_id();
  if v_user_id is null then
    raise exception 'Authenticated application user is required';
  end if;

  select *
    into v_period
  from public.budget_periods bp
  where bp.id = p_budget_period_id
    and bp.user_id = v_user_id;

  if v_period.id is null then
    raise exception 'Budget period not found or not owned by current user';
  end if;

  for v_line in
    select
      bl.*,
      case
        when bl.scope_type = 'overall' then 'Overall Budget'
        when bl.scope_type = 'category' then initcap(replace(bl.scope_key, '_', ' '))
        when bl.scope_type = 'asset_type' then ast.name
        when bl.scope_type = 'wallet' then w.name
        else bl.scope_type
      end as resolved_scope_label
    from public.budget_lines bl
    left join public.asset_types ast
      on ast.id = bl.asset_type_id
    left join public.wallets w
      on w.id = bl.wallet_id
     and w.user_id = bl.user_id
    where bl.user_id = v_user_id
      and bl.budget_period_id = v_period.id
      and bl.status = 'active'
    order by
      case bl.scope_type
        when 'overall' then 1
        when 'category' then 2
        when 'asset_type' then 3
        when 'wallet' then 4
        else 5
      end,
      bl.created_at asc
  loop
    v_actual := public.calculate_budget_line_actual(
      v_user_id,
      v_period.period_start,
      v_period.period_end,
      v_line.scope_type,
      v_line.direction,
      v_line.scope_key,
      v_line.asset_type_id,
      v_line.wallet_id
    );

    budget_line_id := v_line.id;
    budget_period_id := v_line.budget_period_id;
    scope_type := v_line.scope_type;
    scope_label := coalesce(v_line.resolved_scope_label, v_line.scope_type);
    direction := v_line.direction;
    budget_amount := v_line.budget_amount;
    actual_amount := coalesce(v_actual, 0)::numeric(18,2);
    remaining_amount := (v_line.budget_amount - coalesce(v_actual, 0))::numeric(18,2);
    utilization_pct := case
      when v_line.budget_amount = 0 then 0
      else round((coalesce(v_actual, 0) / v_line.budget_amount) * 100, 2)
    end::numeric(18,2);
    return next;
  end loop;
end;
$$;

comment on function public.budget_actuals(uuid) is
  'Returns budget amount, actual amount, remaining amount, and utilization for a budget period.';

revoke all on function public.budget_actuals(uuid) from public;
grant execute on function public.budget_actuals(uuid) to authenticated;

create or replace function public.budget_summary(p_budget_period_id uuid)
returns table (
  budget_period_id uuid,
  total_budget_amount numeric(18,2),
  total_actual_amount numeric(18,2),
  total_remaining_amount numeric(18,2),
  average_utilization_pct numeric(18,2)
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p_budget_period_id as budget_period_id,
    coalesce(sum(ba.budget_amount), 0)::numeric(18,2) as total_budget_amount,
    coalesce(sum(ba.actual_amount), 0)::numeric(18,2) as total_actual_amount,
    coalesce(sum(ba.remaining_amount), 0)::numeric(18,2) as total_remaining_amount,
    coalesce(avg(ba.utilization_pct), 0)::numeric(18,2) as average_utilization_pct
  from public.budget_actuals(p_budget_period_id) ba;
$$;

comment on function public.budget_summary(uuid) is
  'Aggregated budget tracking totals for a budget period.';

revoke all on function public.budget_summary(uuid) from public;
grant execute on function public.budget_summary(uuid) to authenticated;

commit;
