begin;

-- Sprint 7: canonical Analytics and Reporting Engine.
-- This layer composes, but never recalculates, canonical Portfolio and Performance
-- outputs. Transactions remain the accounting source for period activity.

do $$
begin
  if to_regprocedure('public.canonical_portfolio_engine(date)') is null
     or to_regprocedure('public.canonical_portfolio_performance(date)') is null
     or to_regprocedure('public.canonical_performance_snapshot(date)') is null
     or to_regprocedure('public.canonical_income_ranking(date,date)') is null
     or to_regclass('public.portfolio_daily_snapshots') is null then
    raise exception 'Sprint 7 requires canonical Performance and Portfolio engines';
  end if;
end;
$$;

create index if not exists idx_transactions_user_date_analytics
  on public.transactions(user_id,transaction_date,transaction_type);

create or replace function public.require_analytics_grain(p_grain text)
returns text language plpgsql immutable set search_path=public as $$
declare v_grain text:=lower(trim(coalesce(p_grain,'')));
begin
  if v_grain not in ('daily','weekly','monthly','quarterly','yearly') then
    raise exception 'Unsupported analytics grain: %',p_grain;
  end if;
  return v_grain;
end;
$$;

create or replace function public.analytics_period_start(p_date date,p_grain text)
returns date language sql immutable set search_path=public as $$
select case public.require_analytics_grain(p_grain)
  when 'daily' then p_date
  when 'weekly' then date_trunc('week',p_date)::date
  when 'monthly' then date_trunc('month',p_date)::date
  when 'quarterly' then date_trunc('quarter',p_date)::date
  when 'yearly' then date_trunc('year',p_date)::date end;
$$;

create or replace function public.analytics_next_period(p_date date,p_grain text)
returns date language sql immutable set search_path=public as $$
select case public.require_analytics_grain(p_grain)
  when 'daily' then p_date+1
  when 'weekly' then p_date+7
  when 'monthly' then (p_date+interval '1 month')::date
  when 'quarterly' then (p_date+interval '3 months')::date
  when 'yearly' then (p_date+interval '1 year')::date end;
$$;

create or replace function public.canonical_transaction_analytics_for_user(
  p_user_id uuid,p_from_date date,p_to_date date,p_grain text default 'monthly'
)
returns table(
  period_start date,period_end date,period_label text,
  income numeric(20,2),expense numeric(20,2),cash_inflow numeric(20,2),
  cash_outflow numeric(20,2),net_cash_flow numeric(20,2),transaction_count integer
)
language sql stable security definer set search_path=public as $$
with recursive params as (
  select p_user_id user_id,
    least(coalesce(p_from_date,current_date),coalesce(p_to_date,current_date),current_date) from_date,
    least(greatest(coalesce(p_from_date,current_date),coalesce(p_to_date,current_date)),current_date) to_date,
    public.require_analytics_grain(p_grain) grain
), periods(period_start) as (
  select public.analytics_period_start(from_date,grain) from params
  union all
  select public.analytics_next_period(period_start,p.grain)
  from periods cross join params p
  where public.analytics_next_period(period_start,p.grain)<=p.to_date
), activity as (
  select public.analytics_period_start(t.transaction_date,p.grain) period_start,
    coalesce(sum(case when t.transaction_type in ('income','dividend','interest','profit')
      then t.amount else 0 end),0)::numeric(20,2) income,
    coalesce(sum(case when t.transaction_type in ('expense','maintenance_fee')
      then t.amount+t.fee+t.tax else 0 end),0)::numeric(20,2) expense,
    coalesce(sum(case when t.transaction_type in ('deposit','income','dividend','interest','profit','asset_sale','sell')
      then greatest(t.amount-t.fee-t.tax,0) else 0 end),0)::numeric(20,2) cash_inflow,
    coalesce(sum(case
      when t.transaction_type='transfer' then t.fee+t.tax
      when t.transaction_type in ('withdrawal','expense','buy','asset_purchase','maintenance_fee') then t.amount+t.fee+t.tax
      else 0 end),0)::numeric(20,2) cash_outflow,
    count(*)::integer transaction_count
  from public.transactions t cross join params p
  where t.user_id=p.user_id and t.transaction_date between p.from_date and p.to_date
  group by public.analytics_period_start(t.transaction_date,p.grain)
)
select s.period_start,
  least(public.analytics_next_period(s.period_start,p.grain)-1,p.to_date),
  case p.grain when 'daily' then to_char(s.period_start,'YYYY-MM-DD')
    when 'weekly' then to_char(s.period_start,'YYYY-MM-DD')
    when 'monthly' then to_char(s.period_start,'Mon YYYY')
    when 'quarterly' then 'Q'||extract(quarter from s.period_start)::integer||' '||extract(year from s.period_start)::integer
    else extract(year from s.period_start)::integer::text end,
  coalesce(a.income,0),coalesce(a.expense,0),coalesce(a.cash_inflow,0),coalesce(a.cash_outflow,0),
  (coalesce(a.cash_inflow,0)-coalesce(a.cash_outflow,0))::numeric(20,2),coalesce(a.transaction_count,0)
from periods s cross join params p left join activity a using(period_start)
order by s.period_start;
$$;

create or replace function public.canonical_transaction_analytics(
  p_from_date date,p_to_date date,p_grain text default 'monthly'
)
returns table(
  period_start date,period_end date,period_label text,
  income numeric(20,2),expense numeric(20,2),cash_inflow numeric(20,2),
  cash_outflow numeric(20,2),net_cash_flow numeric(20,2),transaction_count integer
)
language sql stable security definer set search_path=public as $$
  select * from public.canonical_transaction_analytics_for_user(
    public.performance_app_user_id(),p_from_date,p_to_date,p_grain
  );
$$;

comment on function public.canonical_transaction_analytics(date,date,text) is
  'Canonical zero-filled Income, Expense, and Cash Flow series. Internal transfer principal and non-cash actions are excluded from external cash flow.';

create or replace function public.canonical_analytics_engine_for_user(
  p_user_id uuid,p_from_date date default (current_date-interval '5 months')::date,
  p_to_date date default current_date,p_grain text default 'monthly'
)
returns jsonb language sql stable security definer set search_path=public as $$
with params as (
  select p_user_id user_id,
    least(coalesce(p_from_date,current_date),coalesce(p_to_date,current_date),current_date) from_date,
    least(greatest(coalesce(p_from_date,current_date),coalesce(p_to_date,current_date)),current_date) to_date,
    public.require_analytics_grain(p_grain) grain
), portfolio as materialized (
  select public.canonical_portfolio_engine_for_user(p_user_id,(select to_date from params)) value
), performance as materialized (
  select * from public.canonical_portfolio_performance_for_user(p_user_id,(select to_date from params))
), transaction_series as materialized (
  select * from public.canonical_transaction_analytics_for_user(p_user_id,(select from_date from params),(select to_date from params),(select grain from params))
), transaction_totals as (
  select coalesce(sum(income),0)::numeric(20,2) income,coalesce(sum(expense),0)::numeric(20,2) expense,
    coalesce(sum(cash_inflow),0)::numeric(20,2) cash_inflow,coalesce(sum(cash_outflow),0)::numeric(20,2) cash_outflow,
    coalesce(sum(net_cash_flow),0)::numeric(20,2) net_cash_flow,coalesce(sum(transaction_count),0)::integer transaction_count
  from transaction_series
), income_breakdown as (
  select t.transaction_type bucket,sum(t.amount)::numeric(20,2) value,count(*)::integer transaction_count
  from public.transactions t cross join params p where t.user_id=p.user_id and t.transaction_date between p.from_date and p.to_date
    and t.transaction_type in ('income','dividend','interest','profit') group by t.transaction_type
), expense_breakdown as (
  select t.transaction_type bucket,sum(t.amount+t.fee+t.tax)::numeric(20,2) value,count(*)::integer transaction_count
  from public.transactions t cross join params p where t.user_id=p.user_id and t.transaction_date between p.from_date and p.to_date
    and t.transaction_type in ('expense','maintenance_fee') group by t.transaction_type
), eligible as (
  select p.*,row_number() over(order by case when p.raw_roi is null then 1 else 0 end,
    p.raw_roi desc nulls last,p.raw_profit desc nulls last,p.subject_id) performance_rank,
    count(*) over() eligible_count
  from public.canonical_performance_snapshot_for_user(p_user_id,(select to_date from params)) p
  where p.subject_type='asset' and p.ranking_eligible
), ranked as (
  select e.*,case when e.raw_roi is not null then 'ROI'
    when e.raw_profit is not null then 'Profit fallback' else 'Asset ID fallback' end ranking_reason
  from eligible e
), income_rank as materialized (
  select * from public.canonical_income_ranking_for_user(p_user_id,(select from_date from params),(select to_date from params))
), snapshot_ranked as (
  select public.analytics_period_start(s.snapshot_date,p.grain) bucket,s.*,
    row_number() over(partition by public.analytics_period_start(s.snapshot_date,p.grain)
      order by s.snapshot_date desc,s.recorded_at desc,s.id desc) rn
  from public.portfolio_daily_snapshots s cross join params p
  where s.user_id=p.user_id and s.snapshot_date between p.from_date and p.to_date
), net_worth_series as (
  select bucket period_start,snapshot_date,net_worth,total_assets,total_liabilities,portfolio_value,recorded_at
  from snapshot_ranked where rn=1
), previous_month as (
  select s.net_worth from public.portfolio_daily_snapshots s cross join params p
  where s.user_id=p.user_id and s.snapshot_date<date_trunc('month',p.to_date)::date
  order by s.snapshot_date desc,s.recorded_at desc,s.id desc limit 1
), previous_year_performance as materialized (
  select * from public.canonical_portfolio_performance_for_user(p_user_id,(date_trunc('year',(select to_date from params))-interval '1 day')::date)
), ytd_history as (
  select exists(select 1 from public.valuations v cross join params p where v.user_id=p.user_id
    and v.effective_date<date_trunc('year',p.to_date)::date and v.verification_status<>'rejected') available
), all_time as (
  select coalesce(sum(t.amount) filter(where t.transaction_type in ('withdrawal','expense')),0)::numeric(20,2) total_withdrawn
  from public.transactions t cross join params p where t.user_id=p.user_id and t.transaction_date<=p.to_date
), holdings as (
  select value->'holdings' rows,value->'allocations' allocations,value->'accountExposures' account_exposures,value->'summary' summary from portfolio
), account_totals as (
  select coalesce(sum((e->>'account_value')::numeric) filter(where e->>'account_value' is not null),0)::numeric(20,2) account_value,
    coalesce(sum((e->>'held_asset_value')::numeric) filter(where e->>'held_asset_value' is not null),0)::numeric(20,2) held_asset_value
  from holdings h left join lateral jsonb_array_elements(h.account_exposures) e on true
)
select jsonb_build_object(
  'period',jsonb_build_object('fromDate',p.from_date,'toDate',p.to_date,'grain',p.grain,'calculationVersion','analytics-v1','calculatedAt',now()),
  'kpis',jsonb_build_object(
    'currentNetWorth',(h.summary->>'netWorth')::numeric,'monthlyGrowth',case when pm.net_worth<>0 then
      (((h.summary->>'netWorth')::numeric-pm.net_worth)/abs(pm.net_worth)*100)::numeric(20,4) end,
    'ytdReturn',case when yh.available and pf.total_purchase_value>0 then
      ((pf.net_return-coalesce(py.net_return,0))/pf.total_purchase_value*100)::numeric(20,4) end,
    'bestPerformer',(select to_jsonb(r) from ranked r where performance_rank=1),
    'lowestReturn',(select to_jsonb(r) from ranked r where performance_rank=eligible_count and eligible_count>=2),
    'largestHolding',h.summary->'largestHolding','incomeGenerated',tt.income,
    'expenseRatio',case when tt.income>0 then (tt.expense/tt.income*100)::numeric(20,4) end,
    'liquidityRatio',(h.summary->>'liquidityPercent')::numeric,
    'allocationPercent',(select sum((x->>'percentage')::numeric)::numeric(20,4)
      from jsonb_array_elements(h.allocations->'assetClass') x),'totalWithdrawn',a.total_withdrawn,
    'eligibleAssetCount',coalesce((select max(eligible_count) from ranked),0),
    'calculationVersion','analytics-v1','calculatedAt',now()
  ),
  'portfolio',p0.value,'performance',to_jsonb(pf),
  'analytics',jsonb_build_object(
    'portfolio',h.summary,'performance',to_jsonb(pf),
    'income',jsonb_build_object('total',tt.income,'ranking',coalesce((select jsonb_agg(to_jsonb(i) order by i.income_rank) from income_rank i),'[]'::jsonb)),
    'expense',jsonb_build_object('total',tt.expense,'ratio',case when tt.income>0 then (tt.expense/tt.income*100)::numeric(20,4) end),
    'cashFlow',jsonb_build_object('inflow',tt.cash_inflow,'outflow',tt.cash_outflow,'net',tt.net_cash_flow),
    'allocation',h.allocations,'diversification',h.summary->'diversificationScore',
    'liquidity',jsonb_build_object('value',h.summary->'liquidAssets','ratio',h.summary->'liquidityPercent'),
    'institution',h.allocations->'institution','risk',jsonb_build_object('status','foundation','allocation',h.allocations->'risk'),
    'accountExposure',jsonb_build_object('accountValue',at.account_value,'heldAssetValue',at.held_asset_value)
  ),
  'rankings',jsonb_build_object(
    'ranked',coalesce((select jsonb_agg(to_jsonb(r) order by performance_rank) from ranked r),'[]'::jsonb),
    'top',coalesce((select jsonb_agg(to_jsonb(r) order by performance_rank) from ranked r where performance_rank<=3),'[]'::jsonb),
    'bottom',coalesce((select jsonb_agg(to_jsonb(r) order by performance_rank desc) from ranked r
      where performance_rank>greatest(3,eligible_count-3)),'[]'::jsonb)
  ),
  'comparisons',jsonb_build_object(
    'previousMonthNetWorth',pm.net_worth,
    'monthlyGrowth',case when pm.net_worth<>0 then (((h.summary->>'netWorth')::numeric-pm.net_worth)/abs(pm.net_worth)*100)::numeric(20,4) end,
    'ytdOpeningNetReturn',case when yh.available then py.net_return end,
    'ytdNetReturnChange',case when yh.available then (pf.net_return-coalesce(py.net_return,0))::numeric(20,2) end,
    'ytdReturn',case when yh.available and pf.total_purchase_value>0 then ((pf.net_return-coalesce(py.net_return,0))/pf.total_purchase_value*100)::numeric(20,4) end,
    'historyAvailable',yh.available
  ),
  'timeSeries',jsonb_build_object(
    'cashFlow',coalesce((select jsonb_agg(jsonb_build_object('periodStart',period_start,'periodEnd',period_end,'label',period_label,
      'income',income,'expense',expense,'inflow',cash_inflow,'outflow',cash_outflow,'netCashFlow',net_cash_flow,'transactionCount',transaction_count)
      order by period_start) from transaction_series),'[]'::jsonb),
    'netWorth',coalesce((select jsonb_agg(jsonb_build_object('periodStart',period_start,'snapshotDate',snapshot_date,
      'netWorth',net_worth,'totalAssets',total_assets,'totalLiabilities',total_liabilities,'portfolioValue',portfolio_value,'recordedAt',recorded_at)
      order by period_start) from net_worth_series),'[]'::jsonb)
  ),
  'breakdowns',jsonb_build_object(
    'income',coalesce((select jsonb_agg(jsonb_build_object('bucket',bucket,'value',value,'transactionCount',transaction_count) order by value desc,bucket) from income_breakdown),'[]'::jsonb),
    'expense',coalesce((select jsonb_agg(jsonb_build_object('bucket',bucket,'value',value,'transactionCount',transaction_count) order by value desc,bucket) from expense_breakdown),'[]'::jsonb)
  ),
  'visualizations',jsonb_build_object(
    'pie',jsonb_build_object('allocation',(select coalesce(jsonb_agg(jsonb_build_object('label',x->>'bucket','value',(x->>'value')::numeric,'percentage',nullif(x->>'percentage','')::numeric) order by (x->>'value')::numeric desc,x->>'bucket'),'[]'::jsonb) from jsonb_array_elements(h.allocations->'assetClass') x),'income',(select coalesce(jsonb_agg(jsonb_build_object('label',bucket,'value',value) order by value desc,bucket),'[]'::jsonb) from income_breakdown),'expense',(select coalesce(jsonb_agg(jsonb_build_object('label',bucket,'value',value) order by value desc,bucket),'[]'::jsonb) from expense_breakdown)),
    'line',jsonb_build_object('netWorth',coalesce((select jsonb_agg(jsonb_build_object('x',snapshot_date,'y',net_worth) order by period_start) from net_worth_series),'[]'::jsonb)),
    'bar',jsonb_build_object('cashFlow',coalesce((select jsonb_agg(jsonb_build_object('x',period_label,'inflow',cash_inflow,'outflow',cash_outflow) order by period_start) from transaction_series),'[]'::jsonb)),
    'area',jsonb_build_object('netWorth',coalesce((select jsonb_agg(jsonb_build_object('x',snapshot_date,'y',net_worth) order by period_start) from net_worth_series),'[]'::jsonb)),
    'treemap',jsonb_build_object('holdings',coalesce((select jsonb_agg(jsonb_build_object('id',x->>'subject_id','label',x->>'subject_name','parent',x->>'asset_class','value',(x->>'allocation_value')::numeric,'percentage',nullif(x->>'allocation_percent','')::numeric) order by (x->>'allocation_value')::numeric desc) from jsonb_array_elements(h.rows) x where (x->>'allocation_value')::numeric>0),'[]'::jsonb))
  ),
  'reports',jsonb_build_object(
    'portfolioSummary',h.summary,'performanceSummary',to_jsonb(pf),
    'assetSummary',jsonb_build_object('holdings',h.rows,'count',h.summary->'assetCount'),
    'incomeStatement',jsonb_build_object('income',tt.income,'expense',tt.expense,'netIncome',tt.income-tt.expense),
    'cashFlowReport',jsonb_build_object('inflow',tt.cash_inflow,'outflow',tt.cash_outflow,'netCashFlow',tt.net_cash_flow,'transactionCount',tt.transaction_count),
    'netWorthTimeline',coalesce((select jsonb_agg(to_jsonb(n) order by period_start) from net_worth_series n),'[]'::jsonb)
  )
)
from params p cross join portfolio p0 cross join holdings h cross join performance pf cross join transaction_totals tt
cross join all_time a cross join account_totals at cross join ytd_history yh
left join previous_month pm on true left join previous_year_performance py on true;
$$;

create or replace function public.canonical_analytics_engine(
  p_from_date date default (current_date-interval '5 months')::date,
  p_to_date date default current_date,p_grain text default 'monthly'
)
returns jsonb language sql stable security definer set search_path=public as $$
  select public.canonical_analytics_engine_for_user(
    public.performance_app_user_id(),p_from_date,p_to_date,p_grain
  );
$$;

comment on function public.canonical_analytics_engine(date,date,text) is
  'Canonical versioned Analytics, KPI, Reporting, time-series, ranking, and normalized visualization response.';

revoke all on function public.require_analytics_grain(text) from public;
revoke all on function public.analytics_period_start(date,text) from public;
revoke all on function public.analytics_next_period(date,text) from public;
revoke all on function public.canonical_transaction_analytics(date,date,text) from public;
revoke all on function public.canonical_transaction_analytics_for_user(uuid,date,date,text) from public;
revoke all on function public.canonical_transaction_analytics_for_user(uuid,date,date,text) from anon;
revoke all on function public.canonical_transaction_analytics_for_user(uuid,date,date,text) from authenticated;
revoke all on function public.canonical_analytics_engine(date,date,text) from public;
revoke all on function public.canonical_analytics_engine_for_user(uuid,date,date,text) from public;
revoke all on function public.canonical_analytics_engine_for_user(uuid,date,date,text) from anon;
revoke all on function public.canonical_analytics_engine_for_user(uuid,date,date,text) from authenticated;
grant execute on function public.canonical_transaction_analytics(date,date,text) to authenticated;
grant execute on function public.canonical_analytics_engine(date,date,text) to authenticated;

commit;
