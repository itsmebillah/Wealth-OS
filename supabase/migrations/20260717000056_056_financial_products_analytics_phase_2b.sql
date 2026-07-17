begin;

create or replace function public.financial_products_analytics_phase_2b(p_as_of_date date default current_date)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare v_user_id uuid:=public.current_app_user_id(); v_base jsonb; v_products jsonb; v_roi jsonb; v_wealth jsonb;
begin
  if v_user_id is null then raise exception 'Authenticated application user is required'; end if;
  v_base:=public.financial_products_dashboard_analytics(p_as_of_date);

  with current_products as (
    select f.contract_id,f.name,f.product_type,f.institution_name,f.current_value,f.expected_profit_amount,
      p.expected_maturity_value,p.actual_projection,p.difference_amount,p.projection_accuracy,p.deposit_health_score,
      p.early_closure_impact,p.future_wealth_impact,p.projected_components,p.actual_components
    from public.financial_product_snapshot f join public.current_financial_product_projection p on p.contract_id=f.contract_id
    where f.user_id=v_user_id and f.status not in ('draft','cancelled','archived')
  ), missed as (
    select e.contract_id,coalesce(sum(coalesce(e.amount,s.deposit_amount,s.planned_amount)),0) impact
    from public.financial_product_events e left join public.contract_schedule_entries s on s.id=e.schedule_entry_id
    where e.user_id=v_user_id and e.event_type='deposit_missed' group by e.contract_id
  ), latest_partial as (
    select distinct on(e.schedule_entry_id) e.contract_id,e.schedule_entry_id,
      coalesce((e.metadata->>'remainingAmount')::numeric,0) remaining
    from public.financial_product_events e where e.user_id=v_user_id and e.event_type='deposit_partial'
    order by e.schedule_entry_id,e.effective_date desc,e.created_at desc,e.id desc
  ), partial as (select contract_id,sum(remaining) impact from latest_partial group by contract_id)
  select coalesce(jsonb_agg(jsonb_build_object(
    'contractId',p.contract_id,'name',p.name,'productType',p.product_type,'institution',p.institution_name,
    'expectedValue',p.expected_maturity_value,'actualValue',p.actual_projection,'difference',p.difference_amount,
    'projectionAccuracy',p.projection_accuracy,'depositHealth',p.deposit_health_score,
    'expectedProfit',coalesce(nullif(p.projected_components->>'expectedProfit','')::numeric,p.expected_profit_amount,0),
    'actualProfit',coalesce(nullif(p.actual_components->>'actualProfit','')::numeric,0),
    'missedDepositImpact',-coalesce(m.impact,0),'partialDepositImpact',-coalesce(pa.impact,0),
    'earlyClosureImpact',p.early_closure_impact,'wealthContribution',p.future_wealth_impact
  ) order by p.name),'[]'::jsonb) into v_products
  from current_products p left join missed m on m.contract_id=p.contract_id left join partial pa on pa.contract_id=p.contract_id;

  with history as (
    select s.calculated_at::date snapshot_date,
      coalesce(nullif(s.actual_components->>'actualProfit','')::numeric,0) actual_profit,
      coalesce(nullif(s.actual_components->>'currentValue','')::numeric,0) invested_value
    from public.financial_product_projection_snapshots s where s.user_id=v_user_id
  ) select coalesce(jsonb_agg(to_jsonb(x) order by x.snapshot_date),'[]'::jsonb) into v_roi from (
    select snapshot_date,sum(actual_profit) actual_profit,sum(invested_value) invested_value,
      case when sum(invested_value)=0 then null else round(sum(actual_profit)/sum(invested_value)*100,4) end roi
    from history group by snapshot_date
  ) x;

  select coalesce(jsonb_agg(jsonb_build_object('contractId',f.contract_id,'name',f.name,'productType',f.product_type,
    'currentValue',f.current_value,'futureWealthContribution',p.future_wealth_impact) order by p.future_wealth_impact desc),'[]'::jsonb)
  into v_wealth from public.financial_product_snapshot f join public.current_financial_product_projection p on p.contract_id=f.contract_id
  where f.user_id=v_user_id and f.status not in ('draft','cancelled','archived');

  return v_base||jsonb_build_object('products',v_products,'roiTrend',v_roi,'wealthContribution',v_wealth,
    'calculationSource','immutable_projection_and_event_history');
end; $$;

comment on function public.financial_products_analytics_phase_2b(date) is
  'Read-only Phase 2B analytics over immutable projected and actual product histories.';
revoke all on function public.financial_products_analytics_phase_2b(date) from public;
grant execute on function public.financial_products_analytics_phase_2b(date) to authenticated,service_role;

commit;
