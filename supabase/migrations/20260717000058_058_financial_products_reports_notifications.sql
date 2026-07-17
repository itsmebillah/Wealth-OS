begin;

create or replace function public.financial_products_reports(p_year integer default null,p_month integer default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_user_id uuid:=public.current_app_user_id(); v_from date; v_to date; v_result jsonb;
begin
  if v_user_id is null then raise exception 'Authenticated application user is required'; end if;
  v_from:=case when p_year is null then date_trunc('year',current_date)::date when p_month is null then make_date(p_year,1,1) else make_date(p_year,p_month,1) end;
  v_to:=case when p_year is null then current_date when p_month is null then make_date(p_year,12,31) else (v_from+interval '1 month'-interval '1 day')::date end;
  with products as (
    select f.*,p.actual_projection,p.expected_maturity_value,p.actual_components
    from public.financial_product_snapshot f left join public.current_financial_product_projection p on p.contract_id=f.contract_id
    where f.user_id=v_user_id and f.status not in ('draft','cancelled','archived')
  ) select jsonb_build_object(
    'period',jsonb_build_object('fromDate',v_from,'toDate',v_to),
    'dpsStatements',coalesce((select jsonb_agg(jsonb_build_object('contractId',contract_id,'name',name,'institution',institution_name,
      'accountNumber',account_number,'startDate',start_date,'maturityDate',maturity_date,'monthlyInstallment',monthly_installment,
      'completedDeposits',completed_deposits,'currentValue',current_value,'expectedValue',coalesce(expected_maturity_value,expected_maturity_amount),
      'actualValue',coalesce(actual_projection,current_value)) order by name) from products where product_type='dps'),'[]'::jsonb),
    'fdrStatements',coalesce((select jsonb_agg(jsonb_build_object('contractId',contract_id,'name',name,'institution',institution_name,
      'certificateNumber',certificate_number,'principal',principal,'startDate',start_date,'maturityDate',maturity_date,
      'currentValue',current_value,'expectedProfit',expected_profit_amount,'actualProfit',coalesce(nullif(actual_components->>'actualProfit','')::numeric,0),
      'expectedValue',coalesce(expected_maturity_value,expected_maturity_amount),'actualValue',coalesce(actual_projection,current_value)) order by name)
      from products where product_type='fixed_deposit'),'[]'::jsonb),
    'depositHistory',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'contractId',d.contract_id,'productName',c.name,
      'depositedOn',d.deposited_on,'amount',d.amount,'status',d.status,'transactionId',d.transaction_id,'notes',d.notes)
      order by d.deposited_on desc,d.created_at desc) from public.contract_deposit_events d join public.contracts c on c.id=d.contract_id
      where d.user_id=v_user_id and d.deposited_on between v_from and v_to),'[]'::jsonb),
    'interestSummary',(select jsonb_build_object('expectedInterest',coalesce(sum(expected_profit_amount),0),
      'actualInterest',coalesce(sum(coalesce(nullif(actual_components->>'actualProfit','')::numeric,0)),0),
      'products',coalesce(jsonb_agg(jsonb_build_object('contractId',contract_id,'name',name,'productType',product_type,
        'expectedInterest',coalesce(expected_profit_amount,0),'actualInterest',coalesce(nullif(actual_components->>'actualProfit','')::numeric,0)) order by name),'[]'::jsonb)) from products),
    'upcomingMaturities',coalesce((select jsonb_agg(jsonb_build_object('contractId',contract_id,'name',name,'productType',product_type,
      'institution',institution_name,'maturityDate',maturity_date,'daysRemaining',maturity_date-current_date,
      'expectedValue',coalesce(expected_maturity_value,expected_maturity_amount),'autoRenewal',auto_renewal) order by maturity_date)
      from products where maturity_date>=current_date),'[]'::jsonb)
  ) into v_result;
  return v_result;
end; $$;

create or replace function public.financial_products_notifications(p_as_of_date date default current_date)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_user_id uuid:=public.current_app_user_id(); v_result jsonb;
begin
  if v_user_id is null then raise exception 'Authenticated application user is required'; end if;
  with products as (
    select f.* from public.financial_product_snapshot f where f.user_id=v_user_id and f.status='active'
  ), schedule as (
    select s.*,p.name from public.contract_schedule_entries s join products p on p.contract_id=s.contract_id
    where p.product_type='dps' and s.cash_flow_type='installment'
  ), alerts as (
    select 'product-deposit-due-'||id id,'Due' category,name||' deposit is due today' title,
      'A deposit of '||deposit_amount||' BDT is due today.' message,'Review Product' action_label,contract_id target_id,due_date,0 priority
      from schedule where due_date=p_as_of_date and settlement_status in ('pending','missed')
    union all select 'product-deposit-missed-'||id,'Critical',name||' deposit was missed',
      'The '||due_date||' deposit of '||deposit_amount||' BDT remains unpaid.','Review Product',contract_id,due_date,0
      from schedule where due_date<p_as_of_date and settlement_status in ('pending','missed')
    union all select 'product-deposit-reminder-'||id,'Insight',name||' deposit reminder',
      'A deposit of '||deposit_amount||' BDT is due on '||due_date||'.','Review Product',contract_id,due_date,1
      from schedule where due_date between p_as_of_date+1 and p_as_of_date+7 and settlement_status='pending'
    union all select 'product-maturity-'||contract_id,case when maturity_date<=p_as_of_date+7 then 'Due' else 'Insight' end,
      name||' maturity reminder','This product matures on '||maturity_date||' with an expected value of '||expected_maturity_amount||' BDT.',
      'Review Product',contract_id,maturity_date,2 from products where maturity_date between p_as_of_date and p_as_of_date+30
    union all select 'product-renewal-'||contract_id,'Insight',name||' auto-renewal reminder',
      'Auto renewal is enabled for maturity on '||maturity_date||'.','Review Renewal',contract_id,maturity_date,3
      from products where auto_renewal and maturity_date between p_as_of_date and p_as_of_date+30
  ) select coalesce(jsonb_agg(jsonb_build_object('id',id,'category',category,'title',title,'message',message,
    'actionLabel',action_label,'actionType','page','targetId','contracts','productId',target_id,'dueDate',due_date,
    'createdAt',p_as_of_date) order by priority,due_date,id),'[]'::jsonb) into v_result from alerts;
  return v_result;
end; $$;

revoke all on function public.financial_products_reports(integer,integer) from public;
revoke all on function public.financial_products_notifications(date) from public;
grant execute on function public.financial_products_reports(integer,integer) to authenticated,service_role;
grant execute on function public.financial_products_notifications(date) to authenticated,service_role;
comment on function public.financial_products_reports(integer,integer) is 'Canonical DPS/FDR statements, deposit history, interest, and maturity reports.';
comment on function public.financial_products_notifications(date) is 'Idempotent Financial Product reminders derived from canonical schedules and maturity terms.';

commit;
