begin;

-- ============================================================================
-- Phase 16.2: Cash Flow Forecast
-- Scope:
--   - canonical cash position forecast RPCs
--   - supported windows: 30, 90, 180, 365 days
--   - uses wallets, transactions, recurring rules, and budgets through Phase 16.0
--   - no UI and no notification integration
-- ============================================================================

do $$
begin
  if to_regclass('public.wallets') is null then
    raise exception 'Phase 16.2 requires public.wallets';
  end if;

  if to_regclass('public.transactions') is null then
    raise exception 'Phase 16.2 requires public.transactions';
  end if;

  if to_regclass('public.recurring_rules') is null then
    raise exception 'Phase 16.2 requires public.recurring_rules';
  end if;

  if to_regclass('public.budget_lines') is null then
    raise exception 'Phase 16.2 requires public.budget_lines';
  end if;

  if to_regclass('public.budget_periods') is null then
    raise exception 'Phase 16.2 requires public.budget_periods';
  end if;

  if not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'forecast_projection'
  ) then
    raise exception 'Phase 16.2 requires public.forecast_projection(integer) from Phase 16.0';
  end if;

  if not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'normalize_forecast_window_days'
  ) then
    raise exception 'Phase 16.2 requires public.normalize_forecast_window_days(integer) from Phase 16.0';
  end if;
end $$;

create or replace function public.current_cash_balance()
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  with transaction_deltas as (
    select
      t.wallet_id,
      case
        when t.transaction_type::text in ('deposit', 'income', 'dividend', 'interest', 'profit', 'asset_sale', 'sell', 'bonus_share')
          then coalesce(t.amount, 0)
        when t.transaction_type::text in ('withdrawal', 'expense', 'maintenance_fee', 'buy', 'asset_purchase')
          then -1 * (coalesce(t.amount, 0) + coalesce(t.fee, 0) + coalesce(t.tax, 0))
        when t.transaction_type::text = 'transfer'
          then -1 * (coalesce(t.amount, 0) + coalesce(t.fee, 0) + coalesce(t.tax, 0))
        else 0
      end as delta
    from public.transactions t
    where t.user_id = public.current_app_user_id()
      and t.wallet_id is not null

    union all

    select
      t.to_wallet_id as wallet_id,
      coalesce(t.amount, 0) as delta
    from public.transactions t
    where t.user_id = public.current_app_user_id()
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
  from public.wallets w
  left join wallet_rollups wr
    on wr.wallet_id = w.id
  where w.user_id = public.current_app_user_id()
    and lower(w.status::text) <> 'archived';
$$;

comment on function public.current_cash_balance() is
  'Calculates current cash balance across non-archived wallets from opening balances and transaction deltas.';

revoke all on function public.current_cash_balance() from public;
grant execute on function public.current_cash_balance() to authenticated;

create or replace function public.cash_flow_forecast(p_window_days integer default 90)
returns table (
  window_days integer,
  forecast_date date,
  current_cash numeric(18,2),
  projected_balance numeric(18,2),
  projected_income numeric(18,2),
  projected_expense numeric(18,2),
  net_change numeric(18,2),
  forecast_status text
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_window_days integer := public.normalize_forecast_window_days(p_window_days);
  v_current_cash numeric(18,2) := 0;
  v_projected_income numeric(18,2) := 0;
  v_projected_expense numeric(18,2) := 0;
  v_net_change numeric(18,2) := 0;
  v_projected_balance numeric(18,2) := 0;
  v_low_cash_threshold numeric(18,2) := 10000;
begin
  v_user_id := public.current_app_user_id();
  if v_user_id is null then
    raise exception 'Authenticated application user is required';
  end if;

  v_current_cash := coalesce(public.current_cash_balance(), 0)::numeric(18,2);

  select
    coalesce(fp.projected_income, 0)::numeric(18,2),
    coalesce(fp.projected_expense, 0)::numeric(18,2)
    into v_projected_income, v_projected_expense
  from public.forecast_projection(v_window_days) fp
  where fp.forecast_type = 'cash_flow_forecast'
  limit 1;

  v_net_change := (coalesce(v_projected_income, 0) - coalesce(v_projected_expense, 0))::numeric(18,2);
  v_projected_balance := (coalesce(v_current_cash, 0) + v_net_change)::numeric(18,2);

  window_days := v_window_days;
  forecast_date := current_date + v_window_days;
  current_cash := v_current_cash;
  projected_balance := v_projected_balance;
  projected_income := v_projected_income;
  projected_expense := v_projected_expense;
  net_change := v_net_change;
  forecast_status := case
    when v_projected_balance < 0 then 'critical'
    when v_projected_balance < v_low_cash_threshold then 'warning'
    else 'healthy'
  end;
  return next;
end;
$$;

comment on function public.cash_flow_forecast(integer) is
  'Forecasts future cash position for a canonical 30/90/180/365 day window using Phase 16.0 income and expense projections.';

revoke all on function public.cash_flow_forecast(integer) from public;
grant execute on function public.cash_flow_forecast(integer) to authenticated;

create or replace function public.cash_flow_forecast_windows()
returns table (
  window_days integer,
  forecast_date date,
  current_cash numeric(18,2),
  projected_balance numeric(18,2),
  projected_income numeric(18,2),
  projected_expense numeric(18,2),
  net_change numeric(18,2),
  forecast_status text
)
language sql
stable
security definer
set search_path = public
as $$
  select *
  from public.cash_flow_forecast(30)
  union all
  select *
  from public.cash_flow_forecast(90)
  union all
  select *
  from public.cash_flow_forecast(180)
  union all
  select *
  from public.cash_flow_forecast(365)
  order by window_days;
$$;

comment on function public.cash_flow_forecast_windows() is
  'Returns cash flow forecast rows for all canonical windows: 30, 90, 180, and 365 days.';

revoke all on function public.cash_flow_forecast_windows() from public;
grant execute on function public.cash_flow_forecast_windows() to authenticated;

commit;
