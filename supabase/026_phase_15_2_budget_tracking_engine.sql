begin;

-- ============================================================================
-- Phase 15.2: Budget Tracking Engine
-- Scope:
--   - canonical tracking RPCs over Phase 15.1 budget actuals
--   - budget status calculation: healthy, warning, exceeded
--   - current monthly/yearly budget tracking helpers
--   - no UI and no notification integration
-- ============================================================================

do $$
begin
  if to_regclass('public.budget_periods') is null then
    raise exception 'Phase 15.2 requires public.budget_periods from Phase 15.1';
  end if;

  if to_regclass('public.budget_lines') is null then
    raise exception 'Phase 15.2 requires public.budget_lines from Phase 15.1';
  end if;

  if not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'budget_actuals'
  ) then
    raise exception 'Phase 15.2 requires public.budget_actuals(uuid) from Phase 15.1';
  end if;
end $$;

create or replace function public.budget_status_for_values(
  p_budget_amount numeric,
  p_actual_amount numeric,
  p_remaining_amount numeric,
  p_utilization_percent numeric,
  p_alert_threshold_pct numeric default 80
)
returns text
language sql
immutable
set search_path = public
as $$
  select case
    when coalesce(p_remaining_amount, 0) < 0 then 'exceeded'
    when coalesce(p_utilization_percent, 0) >= 100 then 'exceeded'
    when coalesce(p_budget_amount, 0) = 0 and coalesce(p_actual_amount, 0) > 0 then 'exceeded'
    when coalesce(p_utilization_percent, 0) >= coalesce(p_alert_threshold_pct, 80) then 'warning'
    else 'healthy'
  end;
$$;

comment on function public.budget_status_for_values(numeric, numeric, numeric, numeric, numeric) is
  'Maps budget tracking values to healthy, warning, or exceeded.';

revoke all on function public.budget_status_for_values(numeric, numeric, numeric, numeric, numeric) from public;
grant execute on function public.budget_status_for_values(numeric, numeric, numeric, numeric, numeric) to authenticated;

create or replace function public.budget_tracking(p_budget_period_id uuid)
returns table (
  budget_line_id uuid,
  budget_period_id uuid,
  period_type text,
  period_start date,
  period_end date,
  scope_type text,
  scope_label text,
  direction text,
  budget_amount numeric(18,2),
  actual_amount numeric(18,2),
  remaining_amount numeric(18,2),
  utilization_percent numeric(18,2),
  budget_status text
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_period public.budget_periods%rowtype;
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

  return query
  select
    ba.budget_line_id,
    ba.budget_period_id,
    v_period.period_type,
    v_period.period_start,
    v_period.period_end,
    ba.scope_type,
    ba.scope_label,
    ba.direction,
    ba.budget_amount,
    ba.actual_amount,
    ba.remaining_amount,
    case
      when ba.budget_amount = 0 and ba.actual_amount > 0 then 100
      else ba.utilization_pct
    end::numeric(18,2) as utilization_percent,
    public.budget_status_for_values(
      ba.budget_amount,
      ba.actual_amount,
      ba.remaining_amount,
      case
        when ba.budget_amount = 0 and ba.actual_amount > 0 then 100
        else ba.utilization_pct
      end,
      bl.alert_threshold_pct
    ) as budget_status
  from public.budget_actuals(v_period.id) ba
  join public.budget_lines bl
    on bl.id = ba.budget_line_id
   and bl.user_id = v_user_id
  order by
    case ba.scope_type
      when 'overall' then 1
      when 'category' then 2
      when 'asset_type' then 3
      when 'wallet' then 4
      else 5
    end,
    bl.created_at asc;
end;
$$;

comment on function public.budget_tracking(uuid) is
  'Canonical budget tracking rows with amount, actual, remaining, utilization percent, and status.';

revoke all on function public.budget_tracking(uuid) from public;
grant execute on function public.budget_tracking(uuid) to authenticated;

create or replace function public.current_budget_tracking(
  p_period_type text default 'monthly',
  p_as_of date default current_date
)
returns table (
  budget_line_id uuid,
  budget_period_id uuid,
  period_type text,
  period_start date,
  period_end date,
  scope_type text,
  scope_label text,
  direction text,
  budget_amount numeric(18,2),
  actual_amount numeric(18,2),
  remaining_amount numeric(18,2),
  utilization_percent numeric(18,2),
  budget_status text
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_period_type text := lower(coalesce(p_period_type, 'monthly'));
  v_as_of date := coalesce(p_as_of, current_date);
  v_budget_period_id uuid;
begin
  v_user_id := public.current_app_user_id();
  if v_user_id is null then
    raise exception 'Authenticated application user is required';
  end if;

  if v_period_type not in ('monthly', 'yearly') then
    raise exception 'Unsupported budget period type: %', v_period_type;
  end if;

  select bp.id
    into v_budget_period_id
  from public.budget_periods bp
  where bp.user_id = v_user_id
    and bp.period_type = v_period_type
    and bp.status = 'active'
    and v_as_of between bp.period_start and bp.period_end
  order by bp.period_start desc, bp.created_at desc
  limit 1;

  if v_budget_period_id is null then
    return;
  end if;

  return query
  select *
  from public.budget_tracking(v_budget_period_id);
end;
$$;

comment on function public.current_budget_tracking(text, date) is
  'Returns tracking rows for the active monthly or yearly budget containing the supplied date.';

revoke all on function public.current_budget_tracking(text, date) from public;
grant execute on function public.current_budget_tracking(text, date) to authenticated;

create or replace function public.budget_tracking_summary(p_budget_period_id uuid)
returns table (
  budget_period_id uuid,
  period_type text,
  period_start date,
  period_end date,
  total_budget_amount numeric(18,2),
  total_actual_amount numeric(18,2),
  total_remaining_amount numeric(18,2),
  average_utilization_percent numeric(18,2),
  budget_status text,
  exceeded_count integer,
  warning_count integer,
  healthy_count integer
)
language sql
stable
security definer
set search_path = public
as $$
  with owned_period as (
    select
      bp.id,
      bp.period_type,
      bp.period_start,
      bp.period_end
    from public.budget_periods bp
    where bp.id = p_budget_period_id
      and bp.user_id = public.current_app_user_id()
  ),
  tracking_rows as (
    select *
    from public.budget_tracking(p_budget_period_id)
  )
  select
    op.id as budget_period_id,
    op.period_type,
    op.period_start,
    op.period_end,
    coalesce(sum(tr.budget_amount), 0)::numeric(18,2) as total_budget_amount,
    coalesce(sum(tr.actual_amount), 0)::numeric(18,2) as total_actual_amount,
    coalesce(sum(tr.remaining_amount), 0)::numeric(18,2) as total_remaining_amount,
    coalesce(avg(tr.utilization_percent), 0)::numeric(18,2) as average_utilization_percent,
    case
      when count(*) filter (where tr.budget_status = 'exceeded') > 0 then 'exceeded'
      when count(*) filter (where tr.budget_status = 'warning') > 0 then 'warning'
      else 'healthy'
    end as budget_status,
    count(*) filter (where tr.budget_status = 'exceeded')::integer as exceeded_count,
    count(*) filter (where tr.budget_status = 'warning')::integer as warning_count,
    count(*) filter (where tr.budget_status = 'healthy')::integer as healthy_count
  from owned_period op
  left join tracking_rows tr
    on tr.budget_period_id = op.id
  group by op.id, op.period_type, op.period_start, op.period_end;
$$;

comment on function public.budget_tracking_summary(uuid) is
  'Aggregated Phase 15.2 budget tracking status for a budget period.';

revoke all on function public.budget_tracking_summary(uuid) from public;
grant execute on function public.budget_tracking_summary(uuid) to authenticated;

create or replace function public.current_budget_tracking_summary(
  p_period_type text default 'monthly',
  p_as_of date default current_date
)
returns table (
  budget_period_id uuid,
  period_type text,
  period_start date,
  period_end date,
  total_budget_amount numeric(18,2),
  total_actual_amount numeric(18,2),
  total_remaining_amount numeric(18,2),
  average_utilization_percent numeric(18,2),
  budget_status text,
  exceeded_count integer,
  warning_count integer,
  healthy_count integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_period_type text := lower(coalesce(p_period_type, 'monthly'));
  v_as_of date := coalesce(p_as_of, current_date);
  v_budget_period_id uuid;
begin
  v_user_id := public.current_app_user_id();
  if v_user_id is null then
    raise exception 'Authenticated application user is required';
  end if;

  if v_period_type not in ('monthly', 'yearly') then
    raise exception 'Unsupported budget period type: %', v_period_type;
  end if;

  select bp.id
    into v_budget_period_id
  from public.budget_periods bp
  where bp.user_id = v_user_id
    and bp.period_type = v_period_type
    and bp.status = 'active'
    and v_as_of between bp.period_start and bp.period_end
  order by bp.period_start desc, bp.created_at desc
  limit 1;

  if v_budget_period_id is null then
    return;
  end if;

  return query
  select *
  from public.budget_tracking_summary(v_budget_period_id);
end;
$$;

comment on function public.current_budget_tracking_summary(text, date) is
  'Aggregated tracking status for the active monthly or yearly budget containing the supplied date.';

revoke all on function public.current_budget_tracking_summary(text, date) from public;
grant execute on function public.current_budget_tracking_summary(text, date) to authenticated;

commit;
