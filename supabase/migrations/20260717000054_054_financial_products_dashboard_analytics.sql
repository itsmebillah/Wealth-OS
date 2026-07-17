begin;

create or replace function public.financial_products_dashboard_analytics(p_as_of_date date default current_date)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare v_user_id uuid:=public.current_app_user_id(); v_result jsonb;
begin
  if v_user_id is null then raise exception 'Authenticated application user is required'; end if;

  with products as (
    select f.*,p.expected_maturity_value,p.current_projection,p.actual_projection,p.difference_amount,
      p.projection_accuracy,p.deposit_health_score,p.missed_deposit_count,p.actual_components
    from public.financial_product_snapshot f
    left join public.current_financial_product_projection p on p.contract_id=f.contract_id
    where f.user_id=v_user_id and f.status not in ('draft','cancelled','archived')
  ), schedule as (
    select s.*,c.user_id,ct.code product_type,c.name,c.maturity_date,c.auto_renewal
    from public.contract_schedule_entries s join public.contracts c on c.id=s.contract_id
    join public.contract_types ct on ct.id=c.contract_type_id
    where c.user_id=v_user_id and c.status='active' and ct.code in ('dps','fixed_deposit')
  ), summary as (
    select count(*) filter(where product_type='dps') total_dps,count(*) filter(where product_type='fixed_deposit') total_fdr,
      coalesce(sum(coalesce(current_projection,expected_maturity_value,expected_maturity_amount)),0) projected_value,
      coalesce(sum(current_value),0) current_value,coalesce(sum(expected_profit_amount),0) expected_profit,
      coalesce(sum(monthly_installment) filter(where product_type='dps'),0) monthly_commitment,
      coalesce(avg(deposit_health_score) filter(where product_type='dps'),100) deposit_progress
    from products
  )
  select jsonb_build_object(
    'asOfDate',p_as_of_date,
    'summary',(select jsonb_build_object('totalDps',total_dps,'totalFdr',total_fdr,'projectedValue',projected_value,
      'currentValue',current_value,'expectedProfit',expected_profit,'monthlyCommitment',monthly_commitment,
      'depositProgress',round(deposit_progress,2),
      'upcomingDeposits',(select count(*) from schedule where product_type='dps' and status='planned' and due_date between p_as_of_date and p_as_of_date+30),
      'upcomingMaturity',(select min(maturity_date) from products where maturity_date>=p_as_of_date)) from summary),
    'expectedVsActual',coalesce((select jsonb_agg(jsonb_build_object('contractId',contract_id,'name',name,'productType',product_type,
      'expected',coalesce(expected_maturity_value,expected_maturity_amount),'actual',coalesce(actual_projection,current_value),
      'difference',coalesce(difference_amount,0),'accuracy',coalesce(projection_accuracy,100)) order by name) from products),'[]'::jsonb),
    'institutionDistribution',coalesce((select jsonb_agg(to_jsonb(x) order by x.value desc) from (
      select coalesce(nullif(institution_name,''),'Unspecified') label,sum(current_value) value,count(*) product_count from products group by 1) x),'[]'::jsonb),
    'monthlyDepositTrend',coalesce((select jsonb_agg(to_jsonb(x) order by x."month") from (
      select date_trunc('month',deposited_on)::date as "month",sum(amount) value,count(*) deposits from public.contract_deposit_events
      where user_id=v_user_id and deposited_on>=date_trunc('month',p_as_of_date)-interval '11 months' group by 1) x),'[]'::jsonb),
    'maturityTimeline',coalesce((select jsonb_agg(to_jsonb(x) order by x."month") from (
      select date_trunc('month',maturity_date)::date as "month",sum(coalesce(expected_maturity_value,expected_maturity_amount)) value,count(*) products
      from products where maturity_date>=p_as_of_date group by 1) x),'[]'::jsonb),
    'cashCommitment',coalesce((select jsonb_agg(to_jsonb(x) order by x."month") from (
      select date_trunc('month',due_date)::date as "month",sum(planned_amount) value,count(*) deposits from schedule
      where product_type='dps' and status='planned' and due_date>=p_as_of_date group by 1 order by 1 limit 12) x),'[]'::jsonb),
    'productAllocation',coalesce((select jsonb_agg(to_jsonb(x) order by x.value desc) from (
      select product_type label,sum(current_value) value,count(*) product_count from products group by product_type) x),'[]'::jsonb),
    'interestEarned',coalesce((select sum(coalesce(nullif(actual_components->>'actualProfit','')::numeric,0)) from products),0),
    'roiSummary',(select jsonb_build_object('expectedProfit',coalesce(sum(expected_profit_amount),0),
      'investedValue',coalesce(sum(case when product_type='fixed_deposit' then principal else current_value end),0),
      'expectedRoi',case when coalesce(sum(case when product_type='fixed_deposit' then principal else current_value end),0)=0 then null
        else round(coalesce(sum(expected_profit_amount),0)/sum(case when product_type='fixed_deposit' then principal else current_value end)*100,2) end,
      'averageAccuracy',round(coalesce(avg(projection_accuracy),100),2)) from products),
    'timeline',coalesce((select jsonb_agg(to_jsonb(x) order by x.event_date,x.priority,x.contract_id) from (
      select contract_id,name,'upcoming_deposit' event_type,due_date event_date,planned_amount amount,1 priority from schedule
        where product_type='dps' and status='planned' and due_date between p_as_of_date and p_as_of_date+30
      union all select contract_id,name,'missed_deposit',due_date,planned_amount,0 from schedule
        where product_type='dps' and status='planned' and due_date<p_as_of_date
      union all select contract_id,name,'maturity',maturity_date,coalesce(expected_maturity_value,expected_maturity_amount),2 from products
        where maturity_date>=p_as_of_date
      union all select contract_id,name,'renewal',maturity_date,coalesce(expected_maturity_value,expected_maturity_amount),3 from products
        where auto_renewal and maturity_date>=p_as_of_date
    ) x),'[]'::jsonb)
  ) into v_result;
  return v_result;
end; $$;

comment on function public.financial_products_dashboard_analytics(date) is
  'Read-only canonical Financial Products dashboard, analytics, and upcoming lifecycle timeline.';
revoke all on function public.financial_products_dashboard_analytics(date) from public;
grant execute on function public.financial_products_dashboard_analytics(date) to authenticated,service_role;

commit;
