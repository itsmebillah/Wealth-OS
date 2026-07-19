begin;

-- Product-native DPS/FDR rows have no Asset projection. Preserve the original
-- Asset/Financial Account implementation as an internal source, then extend the
-- canonical holdings boundary with the existing Financial Products read model.
alter function public.canonical_portfolio_holdings_for_user(uuid,date)
  rename to canonical_legacy_portfolio_holdings_for_user;

create or replace function public.canonical_portfolio_holdings_for_user(
  p_user_id uuid,
  p_as_of_date date default current_date
)
returns table (
  subject_type text,subject_id uuid,asset_id uuid,financial_account_id uuid,
  position_id uuid,contract_id uuid,custody_financial_account_id uuid,
  subject_name text,product_type text,asset_class text,institution text,currency_code text,
  risk_class text,liquidity_class text,investment_type text,sector text,balance_nature text,
  current_value numeric(20,2),net_worth_value numeric(20,2),allocation_value numeric(20,2),
  allocation_percent numeric(20,4),projected_value numeric(20,2),projected_net_worth_value numeric(20,2),
  raw_profit numeric(20,2),raw_roi numeric(20,4),performance_status text,
  valuation_effective_date date,data_quality_status text,subject_status text,calculation_version text
)
language sql stable security definer set search_path=public as $$
with params as (
  select least(coalesce(p_as_of_date,current_date),current_date) as_of_date
), legacy_rows as (
  select subject_type,subject_id,asset_id,financial_account_id,position_id,contract_id,
    custody_financial_account_id,subject_name,product_type,asset_class,institution,currency_code,
    risk_class,liquidity_class,investment_type,sector,balance_nature,current_value,net_worth_value,
    allocation_value,projected_value,projected_net_worth_value,raw_profit,raw_roi,performance_status,
    valuation_effective_date,data_quality_status,subject_status
  from public.canonical_legacy_portfolio_holdings_for_user(p_user_id,(select as_of_date from params))
), native_products as (
  select 'financial_product'::text subject_type,f.contract_id subject_id,null::uuid asset_id,
    null::uuid financial_account_id,null::uuid position_id,f.contract_id,
    f.servicing_financial_account_id custody_financial_account_id,f.name subject_name,
    f.product_type,'Fixed Income'::text asset_class,
    coalesce(nullif(trim(f.institution_name),''),'Unspecified') institution,'BDT'::text currency_code,
    'low'::text risk_class,'illiquid'::text liquidity_class,
    case when f.product_type='dps' then 'DPS' else 'Fixed Deposit' end investment_type,
    'Unspecified'::text sector,'asset'::text balance_nature,
    coalesce(f.current_value,0)::numeric(20,2) current_value,
    coalesce(f.current_value,0)::numeric(20,2) net_worth_value,
    greatest(coalesce(f.current_value,0),0)::numeric(20,2) allocation_value,
    coalesce(cp.expected_maturity_value,f.expected_maturity_amount,f.current_value,0)::numeric(20,2) projected_value,
    coalesce(cp.expected_maturity_value,f.expected_maturity_amount,f.current_value,0)::numeric(20,2) projected_net_worth_value,
    nullif(cp.actual_components->>'actualProfit','')::numeric(20,2) raw_profit,
    case
      when f.product_type='fixed_deposit' and coalesce(f.principal,0)>0 then
        (nullif(cp.actual_components->>'actualProfit','')::numeric/f.principal*100)::numeric(20,4)
      when f.product_type='dps' and coalesce(f.current_value,0)>0 then
        (nullif(cp.actual_components->>'actualProfit','')::numeric/f.current_value*100)::numeric(20,4)
    end raw_roi,
    case when cp.contract_id is null then 'unavailable' else 'available' end performance_status,
    coalesce(cp.as_of_date,f.updated_at::date) valuation_effective_date,
    case when cp.contract_id is null then 'missing_projection' else 'complete' end data_quality_status,
    f.status::text subject_status
  from public.financial_product_snapshot f
  left join public.current_financial_product_projection cp on cp.contract_id=f.contract_id
  cross join params p
  where f.user_id=p_user_id and f.status not in ('draft','cancelled','archived')
    and f.start_date<=p.as_of_date
    and not exists (
      select 1 from public.contracts c where c.id=f.contract_id and c.legacy_asset_id is not null
    )
), combined as (
  select * from legacy_rows
  union all
  select * from native_products
), valued as (
  select c.*,case when sum(c.allocation_value) over()>0
    then (c.allocation_value/sum(c.allocation_value) over()*100)::numeric(20,4) end allocation_percent
  from combined c
)
select subject_type,subject_id,asset_id,financial_account_id,position_id,contract_id,
  custody_financial_account_id,subject_name,product_type,asset_class,institution,currency_code,
  risk_class,liquidity_class,investment_type,sector,balance_nature,current_value,net_worth_value,
  allocation_value,allocation_percent,projected_value,projected_net_worth_value,raw_profit,raw_roi,
  performance_status,valuation_effective_date,data_quality_status,subject_status,'portfolio-v2'::text
from valued;
$$;

comment on function public.canonical_portfolio_holdings_for_user(uuid,date) is
  'Canonical deduplicated holdings including product-native DPS/FDR values from the Financial Products engine.';

-- Preserve the compatibility response while treating product-native contracts as
-- non-cash assets. Cash remains Financial Account rows only.
create or replace function public.current_net_worth()
returns table(current_cash numeric(18,2),current_asset_value numeric(18,2),current_net_worth numeric(18,2))
language sql stable security definer set search_path=public as $$
with h as (select * from public.canonical_portfolio_holdings(current_date))
select coalesce(sum(net_worth_value) filter(where subject_type='financial_account'),0)::numeric(18,2),
  coalesce(sum(net_worth_value) filter(where subject_type<>'financial_account'),0)::numeric(18,2),
  coalesce(sum(net_worth_value),0)::numeric(18,2) from h;
$$;

create or replace function public.dashboard_financial_products_drilldown(p_as_of_date date default current_date)
returns jsonb
language sql stable security definer set search_path=public as $$
with app_user as (
  select public.performance_app_user_id() user_id,
    least(coalesce(p_as_of_date,current_date),current_date) as_of_date
), products as (
  select f.*,cp.actual_projection,cp.expected_maturity_value,cp.deposit_health_score,
    nullif(cp.actual_components->>'actualProfit','')::numeric actual_profit,
    case
      when f.product_type='fixed_deposit' and coalesce(f.principal,0)>0 then
        (nullif(cp.actual_components->>'actualProfit','')::numeric/f.principal*100)::numeric(20,4)
      when f.product_type='dps' and coalesce(f.current_value,0)>0 then
        (nullif(cp.actual_components->>'actualProfit','')::numeric/f.current_value*100)::numeric(20,4)
    end roi,
    greatest(f.maturity_date-a.as_of_date,0) remaining_days
  from public.financial_product_snapshot f
  left join public.current_financial_product_projection cp on cp.contract_id=f.contract_id
  cross join app_user a
  where f.user_id=a.user_id and f.status not in ('draft','cancelled','archived')
    and f.start_date<=a.as_of_date
), rows as (
  select p.*,
    (select min(s.due_date) from public.contract_schedule_entries s
      where s.contract_id=p.contract_id and s.cash_flow_type='installment'
        and s.settlement_status in ('pending','missed') and s.due_date>=(select as_of_date from app_user)) next_deposit
  from products p
), summary as (
  select coalesce(sum(current_value),0)::numeric(20,2) total,
    coalesce(sum(current_value) filter(where product_type='dps'),0)::numeric(20,2) dps_total,
    coalesce(sum(current_value) filter(where product_type='fixed_deposit'),0)::numeric(20,2) fdr_total,
    count(*)::integer product_count
  from rows
)
select jsonb_build_object(
  'total',s.total,'dpsTotal',s.dps_total,'fdrTotal',s.fdr_total,'productCount',s.product_count,
  'rows',coalesce((select jsonb_agg(jsonb_build_object(
    'contractId',r.contract_id,'productType',r.product_type,'name',r.name,
    'institution',coalesce(nullif(trim(r.institution_name),''),'Unspecified'),
    'currentValue',r.current_value,'expectedMaturity',coalesce(r.expected_maturity_value,r.expected_maturity_amount),
    'actualValue',coalesce(r.actual_projection,r.current_value),'health',coalesce(r.deposit_health_score,100),
    'remainingTenureDays',r.remaining_days,'nextDeposit',r.next_deposit,'roi',r.roi,'status',r.status
  ) order by r.current_value desc,r.contract_id) from rows r),'[]'::jsonb),
  'calculationVersion','dashboard-financial-products-v1'
)
from summary s;
$$;

comment on function public.dashboard_financial_products_drilldown(date) is
  'Dashboard Financial Products detail composed from canonical product snapshots, immutable projections, and schedules.';

revoke all on function public.canonical_legacy_portfolio_holdings_for_user(uuid,date) from public,anon,authenticated;
revoke all on function public.canonical_portfolio_holdings_for_user(uuid,date) from public,anon,authenticated;
revoke all on function public.dashboard_financial_products_drilldown(date) from public,anon;
revoke all on function public.current_net_worth() from public,anon;
grant execute on function public.dashboard_financial_products_drilldown(date) to authenticated,service_role;
grant execute on function public.current_net_worth() to authenticated,service_role;

commit;
