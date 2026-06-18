begin;

-- ============================================================================
-- Phase 16.1: Net Worth Forecast
-- Scope:
--   - canonical current net worth and net worth forecast RPCs
--   - supported windows: 30, 90, 180, 365 days
--   - supported scenarios: conservative, expected, optimistic
--   - uses assets, wallets, recurring transactions, and historical cash flow
--   - no UI and no notification integration
-- ============================================================================

do $$
begin
  if to_regclass('public.assets') is null then
    raise exception 'Phase 16.1 Net Worth Forecast requires public.assets';
  end if;

  if to_regclass('public.wallets') is null then
    raise exception 'Phase 16.1 Net Worth Forecast requires public.wallets';
  end if;

  if to_regclass('public.transactions') is null then
    raise exception 'Phase 16.1 Net Worth Forecast requires public.transactions';
  end if;

  if to_regclass('public.recurring_rules') is null then
    raise exception 'Phase 16.1 Net Worth Forecast requires public.recurring_rules';
  end if;

  if not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'forecast_projection'
  ) then
    raise exception 'Phase 16.1 Net Worth Forecast requires public.forecast_projection(integer) from Phase 16.0';
  end if;

  if not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'normalize_forecast_window_days'
  ) then
    raise exception 'Phase 16.1 Net Worth Forecast requires public.normalize_forecast_window_days(integer) from Phase 16.0';
  end if;
end $$;

create or replace function public.normalize_net_worth_forecast_scenario(p_scenario text default 'expected')
returns text
language sql
immutable
set search_path = public
as $$
  select case
    when lower(trim(coalesce(p_scenario, 'expected'))) in ('conservative', 'expected', 'optimistic')
      then lower(trim(coalesce(p_scenario, 'expected')))
    else 'expected'
  end;
$$;

comment on function public.normalize_net_worth_forecast_scenario(text) is
  'Normalizes net worth forecast scenario to conservative, expected, or optimistic.';

revoke all on function public.normalize_net_worth_forecast_scenario(text) from public;
grant execute on function public.normalize_net_worth_forecast_scenario(text) to authenticated;

create or replace function public.current_net_worth()
returns table (
  current_cash numeric(18,2),
  current_asset_value numeric(18,2),
  current_net_worth numeric(18,2)
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_cash numeric(18,2) := 0;
  v_assets numeric(18,2) := 0;
begin
  v_user_id := public.current_app_user_id();
  if v_user_id is null then
    raise exception 'Authenticated application user is required';
  end if;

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
    into v_cash
  from public.wallets w
  left join wallet_rollups wr
    on wr.wallet_id = w.id
  where w.user_id = v_user_id
    and lower(w.status::text) <> 'archived';

  select coalesce(sum(coalesce(a.current_value, 0)), 0)::numeric(18,2)
    into v_assets
  from public.assets a
  where a.user_id = v_user_id
    and lower(a.status::text) not in ('archived', 'sold', 'closed');

  current_cash := coalesce(v_cash, 0)::numeric(18,2);
  current_asset_value := coalesce(v_assets, 0)::numeric(18,2);
  current_net_worth := (coalesce(v_cash, 0) + coalesce(v_assets, 0))::numeric(18,2);
  return next;
end;
$$;

comment on function public.current_net_worth() is
  'Calculates current net worth from non-archived wallet cash and active asset current values.';

revoke all on function public.current_net_worth() from public;
grant execute on function public.current_net_worth() to authenticated;

create or replace function public.net_worth_forecast(
  p_window_days integer default 90,
  p_scenario text default 'expected'
)
returns table (
  window_days integer,
  scenario text,
  forecast_date date,
  current_net_worth numeric(18,2),
  projected_net_worth numeric(18,2),
  projected_growth numeric(18,2),
  growth_percentage numeric(18,2)
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_window_days integer := public.normalize_forecast_window_days(p_window_days);
  v_scenario text := public.normalize_net_worth_forecast_scenario(p_scenario);
  v_multiplier numeric(8,4);
  v_current_net_worth numeric(18,2) := 0;
  v_projected_savings numeric(18,2) := 0;
  v_projected_growth numeric(18,2) := 0;
  v_projected_net_worth numeric(18,2) := 0;
begin
  v_user_id := public.current_app_user_id();
  if v_user_id is null then
    raise exception 'Authenticated application user is required';
  end if;

  v_multiplier := case v_scenario
    when 'conservative' then 0.75
    when 'optimistic' then 1.25
    else 1.00
  end;

  select cnw.current_net_worth
    into v_current_net_worth
  from public.current_net_worth() cnw
  limit 1;

  select coalesce(fp.projected_savings, 0)::numeric(18,2)
    into v_projected_savings
  from public.forecast_projection(v_window_days) fp
  where fp.forecast_type = 'net_worth_forecast'
  limit 1;

  v_projected_growth := (coalesce(v_projected_savings, 0) * v_multiplier)::numeric(18,2);
  v_projected_net_worth := (coalesce(v_current_net_worth, 0) + v_projected_growth)::numeric(18,2);

  window_days := v_window_days;
  scenario := v_scenario;
  forecast_date := current_date + v_window_days;
  current_net_worth := coalesce(v_current_net_worth, 0)::numeric(18,2);
  projected_net_worth := v_projected_net_worth;
  projected_growth := v_projected_growth;
  growth_percentage := case
    when coalesce(v_current_net_worth, 0) = 0 then 0
    else round((v_projected_growth / v_current_net_worth) * 100, 2)
  end::numeric(18,2);
  return next;
end;
$$;

comment on function public.net_worth_forecast(integer, text) is
  'Forecasts future net worth growth for a canonical window and conservative/expected/optimistic scenario.';

revoke all on function public.net_worth_forecast(integer, text) from public;
grant execute on function public.net_worth_forecast(integer, text) to authenticated;

create or replace function public.net_worth_forecast_scenarios(p_window_days integer default 90)
returns table (
  window_days integer,
  scenario text,
  forecast_date date,
  current_net_worth numeric(18,2),
  projected_net_worth numeric(18,2),
  projected_growth numeric(18,2),
  growth_percentage numeric(18,2)
)
language sql
stable
security definer
set search_path = public
as $$
  select *
  from (
    select *
    from public.net_worth_forecast(p_window_days, 'conservative')
    union all
    select *
    from public.net_worth_forecast(p_window_days, 'expected')
    union all
    select *
    from public.net_worth_forecast(p_window_days, 'optimistic')
  ) forecast_rows
  order by
    case scenario
      when 'conservative' then 1
      when 'expected' then 2
      when 'optimistic' then 3
      else 4
    end;
$$;

comment on function public.net_worth_forecast_scenarios(integer) is
  'Returns conservative, expected, and optimistic net worth forecasts for one canonical window.';

revoke all on function public.net_worth_forecast_scenarios(integer) from public;
grant execute on function public.net_worth_forecast_scenarios(integer) to authenticated;

create or replace function public.net_worth_forecast_windows(p_scenario text default 'expected')
returns table (
  window_days integer,
  scenario text,
  forecast_date date,
  current_net_worth numeric(18,2),
  projected_net_worth numeric(18,2),
  projected_growth numeric(18,2),
  growth_percentage numeric(18,2)
)
language sql
stable
security definer
set search_path = public
as $$
  select *
  from public.net_worth_forecast(30, p_scenario)
  union all
  select *
  from public.net_worth_forecast(90, p_scenario)
  union all
  select *
  from public.net_worth_forecast(180, p_scenario)
  union all
  select *
  from public.net_worth_forecast(365, p_scenario)
  order by window_days;
$$;

comment on function public.net_worth_forecast_windows(text) is
  'Returns net worth forecasts for all canonical windows for one scenario.';

revoke all on function public.net_worth_forecast_windows(text) from public;
grant execute on function public.net_worth_forecast_windows(text) to authenticated;

commit;
