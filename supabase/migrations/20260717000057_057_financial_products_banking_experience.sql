begin;

create or replace function public.financial_products_banking_experience(p_as_of_date date default current_date)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_user_id uuid:=public.current_app_user_id(); v_result jsonb;
begin
  if v_user_id is null then raise exception 'Authenticated application user is required'; end if;
  with products as (
    select f.*,p.deposit_health_score,p.actual_projection,p.expected_maturity_value
    from public.financial_product_snapshot f left join public.current_financial_product_projection p on p.contract_id=f.contract_id
    where f.user_id=v_user_id and f.status not in ('draft','cancelled','archived')
  ), schedule as (
    select s.id,s.contract_id,p.name,p.product_type,s.sequence_number,s.due_date,s.deposit_amount,s.interest_amount,
      s.running_balance,s.settled_amount,s.settled_on,s.grace_due_date,s.settlement_status canonical_status,
      case when s.settlement_status in ('paid','assumed_paid') then 'paid'
        when s.settlement_status='late' then 'late'
        when s.settlement_status in ('waived','cancelled') then 'skipped'
        when s.settlement_status='missed' or (s.settlement_status='pending' and s.due_date<p_as_of_date) then 'missed'
        else 'pending' end display_status
    from public.contract_schedule_entries s join products p on p.contract_id=s.contract_id
    where s.cash_flow_type in ('installment','maturity')
  ), progress as (
    select p.contract_id,p.name,p.product_type,p.start_date,p.maturity_date,p.current_value,
      coalesce(p.actual_projection,p.current_value) actual_value,coalesce(p.expected_maturity_value,p.expected_maturity_amount) expected_value,
      coalesce(p.deposit_health_score,100) deposit_health,
      count(s.id) filter(where s.product_type='dps') total_deposits,
      count(s.id) filter(where s.product_type='dps' and s.display_status in ('paid','late')) completed_deposits,
      count(s.id) filter(where s.product_type='dps' and s.display_status in ('pending','missed')) remaining_deposits
    from products p left join schedule s on s.contract_id=p.contract_id group by p.contract_id,p.name,p.product_type,p.start_date,
      p.maturity_date,p.current_value,p.actual_projection,p.expected_maturity_value,p.expected_maturity_amount,p.deposit_health_score
  )
  select jsonb_build_object(
    'asOfDate',p_as_of_date,
    'summary',(select jsonb_build_object('productCount',count(*),'currentValue',coalesce(sum(pr.current_value),0),
      'expectedValue',coalesce(sum(pr.expected_value),0),'monthlyCommitment',coalesce(sum(fp.monthly_installment) filter(where pr.product_type='dps'),0),
      'dueToday',(select count(*) from schedule where due_date=p_as_of_date and display_status in ('pending','missed')),
      'missed',(select count(*) from schedule where display_status='missed'),
      'averageHealth',round(coalesce(avg(pr.deposit_health),100),2)) from progress pr join products fp using(contract_id)),
    'products',coalesce((select jsonb_agg(jsonb_build_object('contractId',contract_id,'name',name,'productType',product_type,
      'currentValue',current_value,'actualValue',actual_value,'expectedValue',expected_value,'depositHealth',deposit_health,
      'totalDeposits',total_deposits,'completedDeposits',completed_deposits,'remainingDeposits',remaining_deposits,
      'depositProgress',case when total_deposits=0 then 100 else round(completed_deposits::numeric/total_deposits*100,2) end,
      'maturityProgress',case when maturity_date<=start_date then 100 else round(greatest(0,least(100,(p_as_of_date-start_date)::numeric/nullif(maturity_date-start_date,0)*100)),2) end,
      'daysRemaining',greatest(0,maturity_date-p_as_of_date),'maturityDate',maturity_date) order by maturity_date) from progress),'[]'::jsonb),
    'depositCalendar',coalesce((select jsonb_agg(to_jsonb(s) order by due_date,sequence_number) from schedule s),'[]'::jsonb),
    'upcomingDeposits',coalesce((select jsonb_agg(to_jsonb(x) order by x.due_date,x.sequence_number) from (
      select * from schedule where product_type='dps' and display_status='pending' and due_date>=p_as_of_date order by due_date,sequence_number limit 12) x),'[]'::jsonb),
    'upcomingMaturities',coalesce((select jsonb_agg(jsonb_build_object('contractId',contract_id,'name',name,'productType',product_type,
      'maturityDate',maturity_date,'expectedValue',expected_value,'daysRemaining',greatest(0,maturity_date-p_as_of_date)) order by maturity_date)
      from progress where maturity_date>=p_as_of_date),'[]'::jsonb),
    'monthlySchedule',coalesce((select jsonb_agg(to_jsonb(x) order by x.period) from (
      select date_trunc('month',due_date)::date period,sum(deposit_amount) amount,count(*) entries,
        count(*) filter(where display_status='paid') paid,count(*) filter(where display_status='pending') pending,
        count(*) filter(where display_status='missed') missed,count(*) filter(where display_status='late') late,
        count(*) filter(where display_status='skipped') skipped from schedule group by 1) x),'[]'::jsonb),
    'yearlySchedule',coalesce((select jsonb_agg(to_jsonb(x) order by x."year") from (
      select extract(year from due_date)::integer as "year",sum(deposit_amount) amount,count(*) entries,
        count(*) filter(where display_status in ('paid','late')) completed,count(*) filter(where display_status in ('pending','missed')) remaining
      from schedule group by 1) x),'[]'::jsonb),
    'activityFeed',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'contractId',x.contract_id,'productName',x.product_name,
      'activityType',x.activity_type,'title',x.title,'effectiveAt',x.effective_at,'details',x.details) order by x.effective_at desc,x.id desc)
      from (select t.*,c.name product_name from public.financial_product_timeline t join public.contracts c on c.id=t.contract_id
        where t.user_id=v_user_id order by t.effective_at desc,t.id desc limit 50) x),'[]'::jsonb)
  ) into v_result;
  return v_result;
end; $$;

comment on function public.financial_products_banking_experience(date) is
  'Read-only premium banking schedule, calendar, progress, countdown, and activity feed for Financial Products.';
revoke all on function public.financial_products_banking_experience(date) from public;
grant execute on function public.financial_products_banking_experience(date) to authenticated,service_role;

commit;
