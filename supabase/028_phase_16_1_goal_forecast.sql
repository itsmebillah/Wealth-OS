begin;

-- ============================================================================
-- Phase 16.1: Goal Forecast
-- Scope:
--   - forecasts active and completed goal completion dates
--   - uses existing goals plus Phase 16.0 forecast savings capacity
--   - no UI and no notification integration
-- ============================================================================

do $$
begin
  if to_regclass('public.goals') is null then
    raise exception 'Phase 16.1 requires public.goals';
  end if;

  if not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'forecast_projection'
  ) then
    raise exception 'Phase 16.1 requires public.forecast_projection(integer) from Phase 16.0';
  end if;
end $$;

create or replace function public.goal_completion_forecast()
returns table (
  goal_id uuid,
  goal_name text,
  target_amount numeric(18,2),
  current_amount numeric(18,2),
  remaining_amount numeric(18,2),
  monthly_contribution_rate numeric(18,2),
  estimated_completion_date date,
  projected_months_remaining numeric(18,2),
  forecast_status text
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_projected_annual_savings numeric(18,2) := 0;
  v_goal_remaining_total numeric(18,2) := 0;
  v_goal record;
  v_elapsed_months numeric;
  v_history_rate numeric(18,2);
  v_capacity_rate numeric(18,2);
  v_monthly_rate numeric(18,2);
  v_remaining numeric(18,2);
  v_months_remaining numeric(18,2);
  v_estimated_date date;
  v_status text;
begin
  v_user_id := public.current_app_user_id();
  if v_user_id is null then
    raise exception 'Authenticated application user is required';
  end if;

  select coalesce(fp.projected_savings, 0)::numeric(18,2)
    into v_projected_annual_savings
  from public.forecast_projection(365) fp
  where fp.forecast_type = 'savings_forecast'
  limit 1;

  select coalesce(sum(greatest(coalesce(g.target_amount, 0) - coalesce(g.current_amount, 0), 0)), 0)::numeric(18,2)
    into v_goal_remaining_total
  from public.goals g
  where g.user_id = v_user_id
    and lower(g.status::text) = 'active';

  for v_goal in
    select
      g.id,
      g.name,
      coalesce(g.target_amount, 0)::numeric(18,2) as target_amount,
      coalesce(g.current_amount, 0)::numeric(18,2) as current_amount,
      g.target_date,
      lower(g.status::text) as status,
      g.created_at
    from public.goals g
    where g.user_id = v_user_id
      and lower(g.status::text) in ('active', 'completed')
    order by
      case when lower(g.status::text) = 'completed' then 1 else 0 end,
      g.target_date nulls last,
      g.created_at asc
  loop
    v_remaining := greatest(v_goal.target_amount - v_goal.current_amount, 0)::numeric(18,2);
    v_elapsed_months := greatest(
      1,
      (
        extract(epoch from (current_timestamp - coalesce(v_goal.created_at, current_timestamp)))
        / 2629800
      )::numeric
    );
    v_history_rate := case
      when v_goal.current_amount > 0 then (v_goal.current_amount / v_elapsed_months)::numeric(18,2)
      else 0::numeric(18,2)
    end;
    v_capacity_rate := case
      when v_goal_remaining_total > 0 and v_projected_annual_savings > 0
        then ((v_projected_annual_savings / 12) * (v_remaining / v_goal_remaining_total))::numeric(18,2)
      else 0::numeric(18,2)
    end;
    v_monthly_rate := greatest(v_history_rate, v_capacity_rate)::numeric(18,2);

    if v_goal.status = 'completed' or v_remaining <= 0 then
      v_months_remaining := 0;
      v_estimated_date := current_date;
      v_status := 'completed';
    elsif v_monthly_rate <= 0 then
      v_months_remaining := null;
      v_estimated_date := null;
      v_status := 'delayed';
    else
      v_months_remaining := round((v_remaining / v_monthly_rate)::numeric, 2);
      v_estimated_date := (current_date + make_interval(months => ceil(v_months_remaining)::integer))::date;
      v_status := case
        when v_goal.target_date is null then 'on_track'
        when v_estimated_date <= v_goal.target_date then 'on_track'
        else 'delayed'
      end;
    end if;

    goal_id := v_goal.id;
    goal_name := v_goal.name;
    target_amount := v_goal.target_amount;
    current_amount := v_goal.current_amount;
    remaining_amount := v_remaining;
    monthly_contribution_rate := v_monthly_rate;
    estimated_completion_date := v_estimated_date;
    projected_months_remaining := v_months_remaining;
    forecast_status := v_status;
    return next;
  end loop;
end;
$$;

comment on function public.goal_completion_forecast() is
  'Forecasts completion timing for active and completed goals using goal progress and Phase 16 savings capacity.';

revoke all on function public.goal_completion_forecast() from public;
grant execute on function public.goal_completion_forecast() to authenticated;

commit;
