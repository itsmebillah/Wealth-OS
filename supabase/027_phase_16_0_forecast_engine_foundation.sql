begin;

-- ============================================================================
-- Phase 16.0: Forecast Engine Foundation
-- Scope:
--   - canonical forecast RPC layer
--   - savings, goal completion, cash flow, and net worth forecast rows
--   - supported windows: 30, 90, 180, 365 days
--   - uses transactions, recurring rules, budgets, goals, wallets, and assets
--   - no UI, no charts, no notification integration
-- ============================================================================

do $$
begin
  if to_regclass('public.transactions') is null then
    raise exception 'Phase 16.0 requires public.transactions';
  end if;

  if to_regclass('public.wallets') is null then
    raise exception 'Phase 16.0 requires public.wallets';
  end if;

  if to_regclass('public.assets') is null then
    raise exception 'Phase 16.0 requires public.assets';
  end if;

  if to_regclass('public.goals') is null then
    raise exception 'Phase 16.0 requires public.goals';
  end if;

  if to_regclass('public.recurring_rules') is null then
    raise exception 'Phase 16.0 requires public.recurring_rules';
  end if;

  if to_regclass('public.budget_periods') is null then
    raise exception 'Phase 16.0 requires public.budget_periods';
  end if;

  if to_regclass('public.budget_lines') is null then
    raise exception 'Phase 16.0 requires public.budget_lines';
  end if;

  if not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'calculate_recurring_next_run_date'
  ) then
    raise exception 'Phase 16.0 requires public.calculate_recurring_next_run_date(date, text, integer, date)';
  end if;

  if not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'budget_tracking'
  ) then
    raise exception 'Phase 16.0 requires public.budget_tracking(uuid)';
  end if;
end $$;

create or replace function public.normalize_forecast_window_days(p_window_days integer default 90)
returns integer
language sql
immutable
set search_path = public
as $$
  select case
    when coalesce(p_window_days, 90) in (30, 90, 180, 365) then coalesce(p_window_days, 90)
    else 90
  end;
$$;

comment on function public.normalize_forecast_window_days(integer) is
  'Normalizes forecast windows to the canonical supported set: 30, 90, 180, or 365 days.';

revoke all on function public.normalize_forecast_window_days(integer) from public;
grant execute on function public.normalize_forecast_window_days(integer) to authenticated;

create or replace function public.forecast_projection(p_window_days integer default 90)
returns table (
  forecast_type text,
  window_days integer,
  projected_income numeric(18,2),
  projected_expense numeric(18,2),
  projected_savings numeric(18,2),
  projected_net_worth numeric(18,2),
  forecast_confidence numeric(5,2)
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_window_days integer := public.normalize_forecast_window_days(p_window_days);
  v_start_date date := current_date;
  v_end_date date := current_date + (public.normalize_forecast_window_days(p_window_days) - 1);
  v_history_start date := current_date - public.normalize_forecast_window_days(p_window_days);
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
    'asset_purchase'
  ];
  v_historical_income numeric(18,2) := 0;
  v_historical_expense numeric(18,2) := 0;
  v_historical_income_projection numeric(18,2) := 0;
  v_historical_expense_projection numeric(18,2) := 0;
  v_recurring_income numeric(18,2) := 0;
  v_recurring_expense numeric(18,2) := 0;
  v_budget_expense numeric(18,2) := 0;
  v_projected_income numeric(18,2) := 0;
  v_projected_expense numeric(18,2) := 0;
  v_projected_savings numeric(18,2) := 0;
  v_current_wallet_cash numeric(18,2) := 0;
  v_current_asset_value numeric(18,2) := 0;
  v_current_net_worth numeric(18,2) := 0;
  v_projected_net_worth numeric(18,2) := 0;
  v_goal_remaining numeric(18,2) := 0;
  v_transaction_count integer := 0;
  v_recurring_count integer := 0;
  v_budget_count integer := 0;
  v_goal_count integer := 0;
  v_asset_count integer := 0;
  v_base_confidence numeric(5,2) := 0;
  v_cash_flow_confidence numeric(5,2) := 0;
  v_goal_confidence numeric(5,2) := 0;
  v_net_worth_confidence numeric(5,2) := 0;
begin
  v_user_id := public.current_app_user_id();
  if v_user_id is null then
    raise exception 'Authenticated application user is required';
  end if;

  select
    coalesce(sum(t.amount) filter (where t.transaction_type::text = any(v_income_types)), 0)::numeric(18,2),
    coalesce(sum(coalesce(t.amount, 0) + coalesce(t.fee, 0) + coalesce(t.tax, 0)) filter (where t.transaction_type::text = any(v_expense_types)), 0)::numeric(18,2),
    count(*)::integer
    into v_historical_income, v_historical_expense, v_transaction_count
  from public.transactions t
  where t.user_id = v_user_id
    and t.transaction_date >= v_history_start
    and t.transaction_date < v_start_date;

  v_historical_income_projection := coalesce(v_historical_income, 0);
  v_historical_expense_projection := coalesce(v_historical_expense, 0);

  with recursive recurring_runs as (
    select
      r.id,
      r.transaction_type::text as transaction_type,
      coalesce(r.amount, 0)::numeric as amount,
      coalesce(r.fee, 0)::numeric as fee,
      coalesce(r.tax, 0)::numeric as tax,
      lower(coalesce(r.frequency, 'monthly')) as frequency,
      greatest(coalesce(r.interval_count, 1), 1) as interval_count,
      public.calculate_recurring_next_run_date(
        coalesce(r.next_run_date, r.start_date, v_start_date),
        r.frequency,
        greatest(coalesce(r.interval_count, 1), 1),
        v_start_date
      ) as scheduled_for,
      1 as depth
    from public.recurring_rules r
    where r.user_id = v_user_id
      and lower(coalesce(r.status, '')) = 'active'
      and coalesce(r.next_run_date, r.start_date) is not null

    union all

    select
      rr.id,
      rr.transaction_type::text,
      coalesce(rr.amount, 0)::numeric,
      coalesce(rr.fee, 0)::numeric,
      coalesce(rr.tax, 0)::numeric,
      lower(coalesce(rr.frequency, 'monthly')),
      greatest(coalesce(rr.interval_count, 1), 1),
      public.calculate_recurring_next_run_date(
        rr_run.scheduled_for,
        rr.frequency,
        greatest(coalesce(rr.interval_count, 1), 1),
        rr_run.scheduled_for + 1
      ),
      rr_run.depth + 1
    from recurring_runs rr_run
    join public.recurring_rules rr
      on rr.id = rr_run.id
    where rr_run.depth < 400
      and public.calculate_recurring_next_run_date(
        rr_run.scheduled_for,
        rr.frequency,
        greatest(coalesce(rr.interval_count, 1), 1),
        rr_run.scheduled_for + 1
      ) <= v_end_date
  )
  select
    coalesce(sum(amount) filter (
      where scheduled_for between v_start_date and v_end_date
        and transaction_type = any(v_income_types)
    ), 0)::numeric(18,2),
    coalesce(sum(amount + fee + tax) filter (
      where scheduled_for between v_start_date and v_end_date
        and transaction_type = any(v_expense_types)
    ), 0)::numeric(18,2),
    count(*) filter (where scheduled_for between v_start_date and v_end_date)::integer
    into v_recurring_income, v_recurring_expense, v_recurring_count
  from recurring_runs
  where scheduled_for <= v_end_date;

  with overlapping_budget_lines as (
    select
      bl.scope_type,
      bl.budget_amount,
      greatest(0, least(bp.period_end, v_end_date) - greatest(bp.period_start, v_start_date) + 1) as overlap_days,
      greatest(1, bp.period_end - bp.period_start + 1) as period_days,
      bool_or(bl.scope_type = 'overall') over () as has_overall
    from public.budget_lines bl
    join public.budget_periods bp
      on bp.id = bl.budget_period_id
     and bp.user_id = bl.user_id
    where bl.user_id = v_user_id
      and bl.status = 'active'
      and bp.status = 'active'
      and bl.direction = 'expense'
      and bp.period_start <= v_end_date
      and bp.period_end >= v_start_date
  )
  select
    coalesce(sum(
      case
        when has_overall and scope_type <> 'overall' then 0
        else budget_amount * (overlap_days::numeric / period_days::numeric)
      end
    ), 0)::numeric(18,2),
    count(*)::integer
    into v_budget_expense, v_budget_count
  from overlapping_budget_lines
  where overlap_days > 0;

  with transaction_deltas as (
    select
      t.wallet_id,
      case
        when t.transaction_type::text = any(v_income_types)
          then coalesce(t.amount, 0)
        when t.transaction_type::text = any(v_expense_types)
          then -1 * (coalesce(t.amount, 0) + coalesce(t.fee, 0) + coalesce(t.tax, 0))
        when t.transaction_type::text = 'transfer'
          then -1 * (coalesce(t.amount, 0) + coalesce(t.fee, 0) + coalesce(t.tax, 0))
        else 0
      end as delta
    from public.transactions t
    where t.user_id = v_user_id
      and t.wallet_id is not null

    union all

    select
      t.to_wallet_id as wallet_id,
      coalesce(t.amount, 0) as delta
    from public.transactions t
    where t.user_id = v_user_id
      and t.transaction_type::text = 'transfer'
      and t.to_wallet_id is not null
  ),
  wallet_rollups as (
    select
      wallet_id,
      sum(delta) as transaction_delta
    from transaction_deltas
    group by wallet_id
  )
  select coalesce(sum(coalesce(w.opening_balance, 0) + coalesce(wr.transaction_delta, 0)), 0)::numeric(18,2)
    into v_current_wallet_cash
  from public.wallets w
  left join wallet_rollups wr
    on wr.wallet_id = w.id
  where w.user_id = v_user_id
    and lower(w.status::text) <> 'archived';

  select
    coalesce(sum(coalesce(a.current_value, 0)), 0)::numeric(18,2),
    count(*)::integer
    into v_current_asset_value, v_asset_count
  from public.assets a
  where a.user_id = v_user_id
    and lower(a.status::text) not in ('archived', 'sold', 'closed');

  select
    coalesce(sum(greatest(coalesce(g.target_amount, 0) - coalesce(g.current_amount, 0), 0)), 0)::numeric(18,2),
    count(*)::integer
    into v_goal_remaining, v_goal_count
  from public.goals g
  where g.user_id = v_user_id
    and lower(g.status::text) = 'active';

  v_projected_income := (coalesce(v_historical_income_projection, 0) + coalesce(v_recurring_income, 0))::numeric(18,2);
  v_projected_expense := greatest(
    coalesce(v_historical_expense_projection, 0) + coalesce(v_recurring_expense, 0),
    coalesce(v_budget_expense, 0)
  )::numeric(18,2);
  v_projected_savings := (v_projected_income - v_projected_expense)::numeric(18,2);
  v_current_net_worth := (coalesce(v_current_wallet_cash, 0) + coalesce(v_current_asset_value, 0))::numeric(18,2);
  v_projected_net_worth := (v_current_net_worth + v_projected_savings)::numeric(18,2);

  v_base_confidence := least(
    95,
    35
    + least(coalesce(v_transaction_count, 0), 30)
    + least(coalesce(v_recurring_count, 0) * 5, 20)
    + least(coalesce(v_budget_count, 0) * 5, 15)
  )::numeric(5,2);
  v_cash_flow_confidence := least(95, v_base_confidence + case when v_recurring_count > 0 then 5 else 0 end)::numeric(5,2);
  v_goal_confidence := case
    when v_goal_count = 0 then least(v_base_confidence, 45)::numeric(5,2)
    else v_base_confidence
  end;
  v_net_worth_confidence := least(95, v_base_confidence + case when v_asset_count > 0 then 5 else 0 end)::numeric(5,2);

  return query select
    'savings_forecast'::text,
    v_window_days,
    v_projected_income,
    v_projected_expense,
    v_projected_savings,
    v_projected_net_worth,
    v_base_confidence;

  return query select
    'goal_completion_forecast'::text,
    v_window_days,
    v_projected_income,
    v_projected_expense,
    case
      when v_goal_remaining > 0 then greatest(0, least(v_projected_savings, v_goal_remaining))::numeric(18,2)
      else 0::numeric(18,2)
    end,
    v_projected_net_worth,
    v_goal_confidence;

  return query select
    'cash_flow_forecast'::text,
    v_window_days,
    v_projected_income,
    v_projected_expense,
    v_projected_savings,
    v_projected_net_worth,
    v_cash_flow_confidence;

  return query select
    'net_worth_forecast'::text,
    v_window_days,
    v_projected_income,
    v_projected_expense,
    v_projected_savings,
    v_projected_net_worth,
    v_net_worth_confidence;
end;
$$;

comment on function public.forecast_projection(integer) is
  'Canonical Phase 16.0 forecast projection RPC for savings, goals, cash flow, and net worth over 30/90/180/365 day windows.';

revoke all on function public.forecast_projection(integer) from public;
grant execute on function public.forecast_projection(integer) to authenticated;

commit;
