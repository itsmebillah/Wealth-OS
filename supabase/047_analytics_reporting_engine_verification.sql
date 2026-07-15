begin;

-- Read-only management-session verification. No JWT is fabricated; private
-- explicit-user cores evaluate the exact calculations used by public wrappers.
do $$
declare
  v_user record;
  v_grain text;
  v_result jsonb;
  v_portfolio jsonb;
  v_expected_income numeric;
  v_expected_expense numeric;
  v_expected_inflow numeric;
  v_expected_outflow numeric;
  v_actual_income numeric;
  v_actual_expense numeric;
  v_actual_inflow numeric;
  v_actual_outflow numeric;
  v_actual_net_flow numeric;
begin
  if to_regprocedure('public.canonical_analytics_engine(date,date,text)') is null
     or to_regprocedure('public.canonical_analytics_engine_for_user(uuid,date,date,text)') is null
     or to_regprocedure('public.canonical_transaction_analytics(date,date,text)') is null
     or to_regprocedure('public.canonical_transaction_analytics_for_user(uuid,date,date,text)') is null then
    raise exception 'Sprint 7 Analytics objects are missing';
  end if;

  for v_user in select id from public.users loop
    v_result:=public.canonical_analytics_engine_for_user(
      v_user.id,(current_date-interval '5 months')::date,current_date,'monthly'
    );
    v_portfolio:=public.canonical_portfolio_engine_for_user(v_user.id,current_date);

    if not (v_result ?& array['period','kpis','portfolio','performance','analytics','rankings',
      'comparisons','timeSeries','breakdowns','visualizations','reports']) then
      raise exception 'Analytics response is incomplete for user %',v_user.id;
    end if;
    if v_result->'period'->>'calculationVersion'<>'analytics-v1' then
      raise exception 'Analytics calculation version is invalid for user %',v_user.id;
    end if;
    if (v_result->'kpis'->>'currentNetWorth')::numeric is distinct from
       (v_portfolio->'summary'->>'netWorth')::numeric then
      raise exception 'Analytics Net Worth diverges from Portfolio Engine for user %',v_user.id;
    end if;
    if (v_result->'kpis'->>'liquidityRatio')::numeric is distinct from
       (v_portfolio->'summary'->>'liquidityPercent')::numeric then
      raise exception 'Analytics liquidity diverges from Portfolio Engine for user %',v_user.id;
    end if;

    select
      coalesce(sum(amount) filter(where transaction_type in ('income','dividend','interest','profit')),0),
      coalesce(sum(amount+fee+tax) filter(where transaction_type in ('expense','maintenance_fee')),0)
    into v_expected_income,v_expected_expense
    from public.transactions
    where user_id=v_user.id and transaction_date between date_trunc('month',current_date)::date and current_date;

    select coalesce(sum(income),0),coalesce(sum(expense),0)
    into v_actual_income,v_actual_expense
    from public.canonical_transaction_analytics_for_user(
      v_user.id,date_trunc('month',current_date)::date,current_date,'monthly'
    );
    if v_actual_income is distinct from v_expected_income
       or v_actual_expense is distinct from v_expected_expense then
      raise exception 'Income or expense classification diverges for user %',v_user.id;
    end if;

    select
      coalesce(sum(case when transaction_type in ('deposit','income','dividend','interest','profit','asset_sale','sell')
        then greatest(amount-fee-tax,0) else 0 end),0),
      coalesce(sum(case when transaction_type='transfer' then fee+tax
        when transaction_type in ('withdrawal','expense','buy','asset_purchase','maintenance_fee')
          then amount+fee+tax else 0 end),0)
    into v_expected_inflow,v_expected_outflow
    from public.transactions
    where user_id=v_user.id and transaction_date between date_trunc('year',current_date)::date and current_date;

    select coalesce(sum(cash_inflow),0),coalesce(sum(cash_outflow),0),coalesce(sum(net_cash_flow),0)
    into v_actual_inflow,v_actual_outflow,v_actual_net_flow
    from public.canonical_transaction_analytics_for_user(
      v_user.id,date_trunc('year',current_date)::date,current_date,'monthly'
    );
    if v_actual_inflow is distinct from v_expected_inflow
       or v_actual_outflow is distinct from v_expected_outflow
       or v_actual_net_flow is distinct from (v_actual_inflow-v_actual_outflow) then
      raise exception 'Cash Flow classification or reconciliation diverges for user %',v_user.id;
    end if;

    foreach v_grain in array array['daily','weekly','monthly','quarterly','yearly'] loop
      if not exists(
        select 1 from public.canonical_transaction_analytics_for_user(
          v_user.id,(current_date-interval '40 days')::date,current_date,v_grain
        )
      ) then raise exception 'Analytics grain % returned no buckets for user %',v_grain,v_user.id; end if;
      if exists(
        select period_start
        from public.canonical_transaction_analytics_for_user(
          v_user.id,(current_date-interval '40 days')::date,current_date,v_grain
        )
        group by period_start having count(*)<>1
      ) then raise exception 'Analytics grain % returned duplicate buckets for user %',v_grain,v_user.id; end if;
      if exists(
        select 1 from public.canonical_transaction_analytics_for_user(
          v_user.id,(current_date-interval '40 days')::date,current_date,v_grain
        ) where period_start>period_end
      ) then raise exception 'Analytics grain % returned an invalid range for user %',v_grain,v_user.id; end if;
    end loop;

    if v_result->'kpis'->'bestPerformer'->>'asset_id' is not null
       and v_result->'kpis'->'lowestReturn'->>'asset_id' is not null
       and v_result->'kpis'->'bestPerformer'->>'asset_id'
         = v_result->'kpis'->'lowestReturn'->>'asset_id' then
      raise exception 'Best and Lowest performer overlap for user %',v_user.id;
    end if;
    if exists(
      select 1 from jsonb_array_elements(v_result->'rankings'->'top') top_row
      join jsonb_array_elements(v_result->'rankings'->'bottom') bottom_row
        on top_row->>'asset_id'=bottom_row->>'asset_id'
    ) then raise exception 'Top and Bottom rankings overlap for user %',v_user.id; end if;

    if (v_result->'reports'->'incomeStatement'->>'netIncome')::numeric is distinct from
       ((v_result->'reports'->'incomeStatement'->>'income')::numeric
        -(v_result->'reports'->'incomeStatement'->>'expense')::numeric) then
      raise exception 'Income Statement does not balance for user %',v_user.id;
    end if;
    if (v_result->'reports'->'cashFlowReport'->>'netCashFlow')::numeric is distinct from
       ((v_result->'reports'->'cashFlowReport'->>'inflow')::numeric
        -(v_result->'reports'->'cashFlowReport'->>'outflow')::numeric) then
      raise exception 'Cash Flow report does not balance for user %',v_user.id;
    end if;
    if not (v_result->'visualizations' ?& array['pie','line','bar','area','treemap']) then
      raise exception 'Visualization datasets are incomplete for user %',v_user.id;
    end if;
  end loop;

  if not has_function_privilege('authenticated','public.canonical_analytics_engine(date,date,text)','EXECUTE')
     or not has_function_privilege('authenticated','public.canonical_transaction_analytics(date,date,text)','EXECUTE') then
    raise exception 'Authenticated analytics RPC permissions are missing';
  end if;
  if has_function_privilege('authenticated','public.canonical_analytics_engine_for_user(uuid,date,date,text)','EXECUTE')
     or has_function_privilege('authenticated','public.canonical_transaction_analytics_for_user(uuid,date,date,text)','EXECUTE') then
    raise exception 'Private explicit-user analytics cores are exposed to authenticated clients';
  end if;
  if not exists(select 1 from pg_indexes where schemaname='public'
    and indexname='idx_transactions_user_date_analytics') then
    raise exception 'Analytics transaction index is missing';
  end if;
end;
$$;

select verification_user.id user_id,
  public.canonical_analytics_engine_for_user(
    verification_user.id,(current_date-interval '5 months')::date,current_date,'monthly'
  ) analytics_engine
from public.users verification_user
order by verification_user.id;

rollback;
