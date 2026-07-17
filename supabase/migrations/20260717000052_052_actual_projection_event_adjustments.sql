begin;

create or replace function public.append_financial_product_projection_snapshot(
  p_contract_id uuid, p_source_event_id uuid default null, p_as_of_date date default current_date
)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_user_id uuid:=public.current_app_user_id(); v_contract public.contracts%rowtype; v_type text;
  v_assumption_id uuid; v_expected numeric(18,2); v_current numeric(18,2); v_actual numeric(18,2);
  v_difference numeric(18,2); v_accuracy numeric(7,4); v_health numeric(7,4); v_missed integer;
  v_due integer; v_healthy integer; v_remaining numeric(18,2); v_deductions numeric(18,2);
  v_closure_value numeric(18,2); v_closure_impact numeric(18,2):=0; v_snapshot_id uuid;
  v_original_rate numeric(9,4); v_actual_rate numeric(9,4); v_actual_profit numeric(18,2);
begin
  select c.* into v_contract from public.contracts c join public.contract_types ct on ct.id=c.contract_type_id
  where c.id=p_contract_id and c.user_id=v_user_id and ct.code in ('dps','fixed_deposit');
  if not found then raise exception 'Financial product not found'; end if;
  select ct.code into v_type from public.contract_types ct where ct.id=v_contract.contract_type_id;
  select id into v_assumption_id from public.financial_product_assumption_versions where contract_id=p_contract_id order by version_number desc limit 1;
  if v_assumption_id is null then
    insert into public.financial_product_assumption_versions(contract_id,user_id,version_number,effective_from,assumptions,reason)
    values(p_contract_id,v_user_id,1,v_contract.start_date,jsonb_build_object('expectedMaturityValue',v_contract.expected_maturity_amount,
      'expectedProfitAmount',v_contract.expected_profit_amount,'maturityDate',v_contract.maturity_date,'productType',v_type),'Original contract assumptions')
    returning id into v_assumption_id;
  end if;

  v_expected:=coalesce(v_contract.expected_maturity_amount,0);
  select count(*) filter(where due_date<=p_as_of_date),
    count(*) filter(where due_date<=p_as_of_date and settlement_status in ('paid','late','assumed_paid')),
    count(*) filter(where due_date<p_as_of_date and settlement_status in ('pending','missed')),
    coalesce(sum(greatest(0,deposit_amount-coalesce(settled_amount,0))) filter(where due_date>p_as_of_date or settlement_status='pending'),0)
  into v_due,v_healthy,v_missed,v_remaining from public.contract_schedule_entries
  where contract_id=p_contract_id and cash_flow_type='installment';
  select greatest(v_missed,count(*) filter(where event_type='deposit_missed')),
    coalesce(sum(amount) filter(where event_type in ('penalty','tax','fee')),0),
    (array_agg(amount order by effective_date desc,created_at desc) filter(where event_type='early_closure'))[1],
    (array_agg(rate order by effective_date desc,created_at desc) filter(where event_type='interest_change'))[1]
  into v_missed,v_deductions,v_closure_value,v_actual_rate from public.financial_product_events where contract_id=p_contract_id;
  if v_type='dps' then select expected_profit_rate into v_original_rate from public.dps_contract_terms where contract_id=p_contract_id;
  else select expected_profit_rate into v_original_rate from public.fixed_deposit_contract_terms where contract_id=p_contract_id; end if;
  v_actual_rate:=coalesce(v_actual_rate,v_original_rate,0);
  v_actual_profit:=case when coalesce(v_original_rate,0)>0 then coalesce(v_contract.expected_profit_amount,0)*v_actual_rate/v_original_rate
    else coalesce(v_contract.expected_profit_amount,0) end;
  v_health:=case when v_due=0 then 100 else greatest(0,least(100,100.0*v_healthy/v_due)) end;
  v_current:=case when v_contract.maturity_date<=v_contract.start_date then v_expected else round(v_expected*
    greatest(0,least(1,(p_as_of_date-v_contract.start_date)::numeric/(v_contract.maturity_date-v_contract.start_date))),2) end;
  if v_closure_value is not null then
    v_actual:=greatest(0,v_closure_value); v_closure_impact:=v_actual-v_expected;
  elsif v_type='fixed_deposit' then
    v_actual:=greatest(0,coalesce(v_contract.native_current_value,0)+v_actual_profit-v_deductions);
  else
    v_actual:=greatest(0,round(coalesce(v_contract.native_current_value,0)+v_remaining+v_actual_profit*(v_health/100)-v_deductions,2));
  end if;
  v_difference:=v_actual-v_expected;
  v_accuracy:=case when v_expected=0 then 100 else greatest(0,least(100,100-abs(v_difference)/v_expected*100)) end;
  insert into public.financial_product_projection_snapshots(
    contract_id,user_id,assumption_version_id,source_event_id,as_of_date,expected_maturity_value,current_projection,
    actual_projection,difference_amount,projection_accuracy,deposit_health_score,missed_deposit_count,
    early_closure_impact,future_wealth_impact,projected_components,actual_components
  ) values (
    p_contract_id,v_user_id,v_assumption_id,p_source_event_id,p_as_of_date,v_expected,v_current,v_actual,v_difference,
    v_accuracy,v_health,v_missed,v_closure_impact,v_actual-coalesce(v_contract.native_current_value,0),
    jsonb_build_object('expectedProfit',v_contract.expected_profit_amount,'originalInterestRate',v_original_rate,'maturityDate',v_contract.maturity_date),
    jsonb_build_object('currentValue',v_contract.native_current_value,'remainingDeposits',v_remaining,
      'actualInterestRate',v_actual_rate,'actualProfit',v_actual_profit,'deductions',v_deductions,'closureValue',v_closure_value)
  ) returning id into v_snapshot_id;
  return v_snapshot_id;
end;
$$;

revoke all on function public.append_financial_product_projection_snapshot(uuid,uuid,date) from public;
grant execute on function public.append_financial_product_projection_snapshot(uuid,uuid,date) to authenticated,service_role;

commit;
