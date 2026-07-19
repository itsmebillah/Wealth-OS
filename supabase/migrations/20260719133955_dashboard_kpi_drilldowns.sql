begin;

create or replace function public.dashboard_kpi_drilldowns(p_as_of_date date default current_date)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
with app_user as (
  select public.performance_app_user_id() user_id
), holdings as materialized (
  select *
  from public.canonical_portfolio_holdings_for_user(
    (select user_id from app_user),
    least(coalesce(p_as_of_date,current_date),current_date)
  )
), detailed as (
  select h.*,
    p.quantity,
    p.market_price current_price,
    p.average_cost,
    case
      when h.product_type in ('stock','dividend_stock') then 'Stocks'
      when h.product_type='mutual_fund' then 'Mutual Funds'
      when h.product_type in ('etf','gold_etf') then 'ETFs'
      when h.product_type='gold' then 'Gold'
      when h.product_type='land' then 'Land'
      when h.product_type in ('rental_property','real_estate') then 'Rental Property'
      when h.product_type in ('business_investment','profit_sharing_investment') then 'Business'
      when h.product_type='dairy_farm' then 'Dairy Farm'
      when h.product_type='fish_farm' then 'Fish Farm'
      when h.product_type in ('dps','fixed_deposit','fdr') then 'Financial Products (DPS/FDR)'
      else 'Others'
    end portfolio_group
  from holdings h
  left join public.positions p on p.id=h.position_id
), portfolio_groups as (
  select portfolio_group category,
    sum(allocation_value)::numeric(20,2) value,
    case when sum(sum(allocation_value)) over()>0
      then (sum(allocation_value)/sum(sum(allocation_value)) over()*100)::numeric(20,4) end percentage
  from detailed
  where allocation_value>0
  group by portfolio_group
), net_worth_groups as (
  select case
      when balance_nature='liability' then 'Liabilities'
      when subject_type='financial_account' then 'Cash'
      when product_type in ('dps','fixed_deposit','fdr') then 'Financial Products'
      else 'Assets'
    end category,
    sum(case when balance_nature='liability' then abs(current_value) else current_value end)::numeric(20,2) value,
    sum(net_worth_value)::numeric(20,2) contribution
  from detailed
  group by 1
), net_worth_totals as (
  select coalesce(sum(current_value) filter(where balance_nature='asset'),0)::numeric(20,2) total_assets,
    coalesce(sum(abs(current_value)) filter(where balance_nature='liability'),0)::numeric(20,2) total_liabilities,
    coalesce(sum(net_worth_value),0)::numeric(20,2) net_worth
  from detailed
), cash_rows as (
  select h.financial_account_id id,fa.legacy_wallet_id wallet_id,h.subject_name name,
    h.product_type account_type,h.investment_type account_type_name,
    'Not specified'::text institution,
    h.current_value balance,fa.updated_at last_updated,
    case
      when h.product_type='cash' then 'Cash'
      when h.product_type='savings_account' then 'Savings Accounts'
      when h.product_type='broker_account' then 'Broker Cash'
      when h.product_type='mobile_financial_service' then 'MFS'
      when lower(h.subject_name) like '%petty%' then 'Petty Cash'
      else 'Wallets'
    end category
  from detailed h
  join public.financial_accounts fa on fa.id=h.financial_account_id
  where h.subject_type='financial_account' and h.balance_nature='asset'
), cash_groups as (
  select category,sum(balance)::numeric(20,2) value,
    case when sum(sum(balance)) over()>0
      then (sum(balance)/sum(sum(balance)) over()*100)::numeric(20,4) end percentage
  from cash_rows group by category
), portfolio_summary as (
  select
    (select to_jsonb(d) from detailed d where d.allocation_value>0 order by d.allocation_value desc,d.subject_id limit 1) largest,
    (select to_jsonb(d) from detailed d where d.allocation_value>0 order by d.allocation_value,d.subject_id limit 1) smallest,
    (select to_jsonb(d) from detailed d where d.raw_roi is not null order by d.raw_roi desc,d.subject_id limit 1) highest_roi,
    (select to_jsonb(d) from detailed d where d.raw_roi is not null order by d.raw_roi,d.subject_id limit 1) lowest_roi,
    (select to_jsonb(d) from detailed d where d.raw_profit is not null order by d.raw_profit desc,d.subject_id limit 1) most_profitable,
    (select to_jsonb(d) from detailed d where d.raw_profit is not null order by d.raw_profit,d.subject_id limit 1) least_profitable
), cash_total as (
  select coalesce(sum(balance),0)::numeric(20,2) value from cash_rows
)
select jsonb_build_object(
  'asOfDate',least(coalesce(p_as_of_date,current_date),current_date),
  'portfolio',jsonb_build_object(
    'total',(select coalesce(sum(allocation_value),0)::numeric(20,2) from detailed),
    'groups',coalesce((select jsonb_agg(to_jsonb(g) order by g.value desc,g.category) from portfolio_groups g),'[]'::jsonb),
    'rows',coalesce((select jsonb_agg(jsonb_build_object(
      'subjectType',d.subject_type,'subjectId',d.subject_id,'assetId',d.asset_id,'name',d.subject_name,
      'category',d.portfolio_group,'currentValue',d.current_value,'portfolioPercent',d.allocation_percent,
      'profitLoss',d.raw_profit,'roi',d.raw_roi,'currentPrice',d.current_price,
      'averageCost',d.average_cost,'quantity',d.quantity,'performanceStatus',d.performance_status
    ) order by d.allocation_value desc,d.subject_id) from detailed d where d.allocation_value>0),'[]'::jsonb),
    'summary',jsonb_build_object('largestContributor',s.largest,'smallestContributor',s.smallest,
      'highestRoi',s.highest_roi,'lowestRoi',s.lowest_roi,'mostProfitable',s.most_profitable,
      'leastProfitable',s.least_profitable)
  ),
  'netWorth',jsonb_build_object(
    'total',n.net_worth,'totalAssets',n.total_assets,'totalLiabilities',n.total_liabilities,
    'reconciliation',jsonb_build_object('assets',n.total_assets,'liabilities',n.total_liabilities,'netWorth',n.net_worth),
    'groups',coalesce((select jsonb_agg(jsonb_build_object('category',g.category,'currentValue',g.value,
      'percentage',case when n.total_assets+n.total_liabilities>0 then (g.value/(n.total_assets+n.total_liabilities)*100)::numeric(20,4) end,
      'contribution',g.contribution) order by case g.category when 'Assets' then 1 when 'Cash' then 2 when 'Financial Products' then 3 else 4 end) from net_worth_groups g),'[]'::jsonb)
  ),
  'cash',jsonb_build_object(
    'total',c.value,
    'groups',coalesce((select jsonb_agg(to_jsonb(g) order by g.value desc,g.category) from cash_groups g),'[]'::jsonb),
    'accounts',coalesce((select jsonb_agg(to_jsonb(r) order by r.balance desc,r.id) from cash_rows r),'[]'::jsonb),
    'summary',jsonb_build_object(
      'largestContributor',(select to_jsonb(r) from cash_rows r order by r.balance desc,r.id limit 1),
      'smallestContributor',(select to_jsonb(r) from cash_rows r order by r.balance,r.id limit 1)
    )
  ),
  'calculationVersion','dashboard-drilldown-v1'
)
from net_worth_totals n cross join portfolio_summary s cross join cash_total c;
$$;

comment on function public.dashboard_kpi_drilldowns(date) is
  'Read-only Dashboard KPI composition over canonical Portfolio, Net Worth, Performance, Position, and Financial Account read models.';

revoke all on function public.dashboard_kpi_drilldowns(date) from public,anon;
grant execute on function public.dashboard_kpi_drilldowns(date) to authenticated,service_role;

commit;
