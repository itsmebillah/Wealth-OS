begin;

create or replace function public.financial_products_dashboard_metrics(p_as_of_date date default current_date)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare v_user_id uuid:=public.current_app_user_id(); v_result jsonb;
begin
  if v_user_id is null then raise exception 'Authenticated application user is required'; end if;
  with products as (
    select f.*,p.current_projection,p.actual_projection,p.deposit_health_score,p.missed_deposit_count
    from public.financial_product_snapshot f
    left join public.current_financial_product_projection p on p.contract_id=f.contract_id
    where f.user_id=v_user_id and f.status not in ('draft','cancelled','archived')
  ), active_schedule as (
    select s.*,c.name,ct.code product_type
    from public.contract_schedule_entries s join public.contracts c on c.id=s.contract_id
    join public.contract_types ct on ct.id=c.contract_type_id
    where c.user_id=v_user_id and c.status='active' and ct.code in ('dps','fixed_deposit')
  ), next_deposit as (
    select contract_id,name,due_date,planned_amount from active_schedule
    where product_type='dps' and status='planned' and due_date>=p_as_of_date
    order by due_date,sequence_number limit 1
  ), next_maturity as (
    select contract_id,name,maturity_date,coalesce(expected_maturity_amount,0) amount from products
    where maturity_date>=p_as_of_date order by maturity_date,contract_id limit 1
  )
  select jsonb_build_object(
    'asOfDate',p_as_of_date,
    'totalDpsValue',coalesce(sum(current_value) filter(where product_type='dps'),0),
    'totalFdrValue',coalesce(sum(current_value) filter(where product_type='fixed_deposit'),0),
    'totalMonthlyCommitment',coalesce(sum(monthly_installment) filter(where product_type='dps' and status='active'),0),
    'currentProjectedValue',coalesce(sum(coalesce(current_projection,expected_maturity_amount)),0),
    'currentActualValue',coalesce(sum(coalesce(actual_projection,current_value)),0),
    'totalExpectedProfit',coalesce(sum(expected_profit_amount),0),
    'upcomingDeposit',(select coalesce(to_jsonb(n),'null'::jsonb) from next_deposit n),
    'upcomingMaturity',(select coalesce(to_jsonb(n),'null'::jsonb) from next_maturity n),
    'depositProgress',case when coalesce(sum(dps_tenure_months) filter(where product_type='dps'),0)=0 then 0 else round(
      coalesce(sum(completed_deposits) filter(where product_type='dps'),0)::numeric/
      sum(dps_tenure_months) filter(where product_type='dps')*100,2) end,
    'maturityProgress',round(coalesce(avg(case when maturity_date<=start_date then 100 else greatest(0,least(100,
      (p_as_of_date-start_date)::numeric/nullif(maturity_date-start_date,0)*100)) end),0),2),
    'remainingDepositCount',(select count(*) from active_schedule where product_type='dps' and status='planned'),
    'remainingDays',coalesce((select maturity_date-p_as_of_date from next_maturity),0),
    'todaysDueDeposits',(select jsonb_build_object('count',count(*),'amount',coalesce(sum(planned_amount),0)) from active_schedule
      where product_type='dps' and status='planned' and due_date=p_as_of_date),
    'missedDeposits',coalesce(sum(missed_deposit_count) filter(where product_type='dps'),0),
    'depositHealthScore',round(coalesce(avg(deposit_health_score) filter(where product_type='dps'),100),2)
  ) into v_result from products;
  return v_result;
end; $$;

comment on function public.financial_products_dashboard_metrics(date) is
  'Canonical read-only Phase 2A Financial Products Dashboard metrics sourced from product, projection, and schedule engines.';
revoke all on function public.financial_products_dashboard_metrics(date) from public;
grant execute on function public.financial_products_dashboard_metrics(date) to authenticated,service_role;

commit;
