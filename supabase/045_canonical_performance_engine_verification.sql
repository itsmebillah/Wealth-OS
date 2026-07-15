begin;

do $$
begin
  if to_regclass('public.performance_metric_definitions') is null
    or to_regprocedure('public.canonical_performance_snapshot(date)') is null
    or to_regprocedure('public.canonical_portfolio_performance(date)') is null
    or to_regprocedure('public.canonical_income_ranking(date,date)') is null then
    raise exception 'Sprint 5 Performance Engine objects are missing';
  end if;
  if (select count(*) from public.performance_metric_definitions
      where availability in ('available', 'conditional')) < 11 then
    raise exception 'Canonical metric definitions are incomplete';
  end if;
  if (select count(*) from public.performance_metric_definitions where availability='not_yet_available') <> 6 then
    raise exception 'Advanced metric framework is incomplete';
  end if;
  if exists(select 1 from public.users verification_user
    cross join lateral public.canonical_performance_snapshot_for_user(verification_user.id,current_date) performance
    where performance.raw_profit is distinct from performance.net_return) then
    raise exception 'Profit and Net Return diverged';
  end if;
  if exists(select 1 from public.users verification_user
    cross join lateral public.canonical_performance_snapshot_for_user(verification_user.id,current_date) performance
    where performance.raw_roi is not null and performance.purchase_value <= 0) then
    raise exception 'ROI exists without a positive denominator';
  end if;
  if exists(select 1 from public.users verification_user
    cross join lateral public.canonical_performance_snapshot_for_user(verification_user.id,current_date) performance
    where performance.raw_loss is distinct from case when performance.raw_profit is null then null else greatest(-performance.raw_profit,0)::numeric(20,2) end) then
    raise exception 'Loss diverged from canonical Profit';
  end if;
  if exists(select 1 from public.users verification_user
    cross join lateral public.canonical_performance_snapshot_for_user(verification_user.id,current_date) performance
    where performance.total_return is distinct from case
      when performance.subject_type='financial_account' then performance.passive_income
      when performance.capital_gain is null then null else (performance.capital_gain+performance.passive_income)::numeric(20,2) end) then
    raise exception 'Total Return diverged from Capital Gain plus Passive Income';
  end if;
  if exists(select 1 from public.users verification_user
    cross join lateral public.canonical_performance_snapshot_for_user(verification_user.id,current_date) performance
    where performance.net_return is distinct from case when performance.total_return is null then null else (performance.total_return-performance.direct_expense-performance.allocated_expense)::numeric(20,2) end) then
    raise exception 'Net Return diverged from Total Return less expenses';
  end if;
  if exists(select 1 from public.users verification_user
    cross join lateral public.canonical_performance_snapshot_for_user(verification_user.id,current_date) performance
    where performance.raw_roi is distinct from case when performance.purchase_value>0 and performance.raw_profit is not null
      then (performance.raw_profit/performance.purchase_value*100)::numeric(20,4) end) then
    raise exception 'Simple ROI diverged from canonical Profit divided by Purchase Value';
  end if;
  if exists(select verification_user.id,performance.subject_type,performance.subject_id
    from public.users verification_user
    cross join lateral public.canonical_performance_snapshot_for_user(verification_user.id,current_date) performance
    group by verification_user.id,performance.subject_type,performance.subject_id having count(*)<>1) then
    raise exception 'Canonical snapshot returned duplicate subjects';
  end if;
  if exists(select 1 from public.users verification_user
    cross join lateral public.canonical_performance_snapshot_for_user(verification_user.id,current_date) performance
    where performance.xirr is not null or performance.twr is not null or performance.risk_adjusted_return is not null
      or performance.benchmark_comparison is not null or performance.volatility is not null or performance.sharpe_ratio is not null) then
    raise exception 'An advanced metric was populated without an approved implementation';
  end if;
  if exists(
    select 1
    from public.users verification_user
    cross join lateral public.canonical_performance_snapshot_for_user(verification_user.id,current_date) canonical
    where canonical.subject_type='asset'
      and (canonical.raw_profit::numeric(18,2) is distinct from canonical.net_return::numeric(18,2)
        or coalesce(canonical.raw_roi,0)::numeric(18,2) is distinct from
          coalesce(case when canonical.purchase_value>0
            then canonical.raw_profit/canonical.purchase_value*100 end,0)::numeric(18,2))
  ) then
    raise exception 'Legacy profitability RPC diverged from the canonical engine';
  end if;
end;
$$;

select subject_type,subject_name,product_type,purchase_value,current_value,raw_profit,raw_loss,raw_roi,
  annualized_return,income_yield,realized_gain,unrealized_gain,total_return,dividend_return,
  capital_gain,net_return,performance_status,calculation_version,data_quality_status
from public.users verification_user
cross join lateral public.canonical_performance_snapshot_for_user(verification_user.id,current_date) performance
order by verification_user.id,performance.subject_type,lower(performance.subject_name),performance.subject_id;

rollback;
