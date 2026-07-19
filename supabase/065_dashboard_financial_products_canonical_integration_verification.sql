begin;

do $$
begin
  if to_regprocedure('public.dashboard_financial_products_drilldown(date)') is null then
    raise exception 'Dashboard Financial Products drill-down RPC is missing';
  end if;
  if has_function_privilege('anon','public.dashboard_financial_products_drilldown(date)','EXECUTE') then
    raise exception 'Dashboard Financial Products drill-down remains executable by anon';
  end if;
  if not has_function_privilege('authenticated','public.dashboard_financial_products_drilldown(date)','EXECUTE')
     or not has_function_privilege('service_role','public.dashboard_financial_products_drilldown(date)','EXECUTE') then
    raise exception 'Dashboard Financial Products drill-down required grants are missing';
  end if;
end;
$$;

do $$
declare v_missing integer; v_mismatch integer;
begin
  select count(*) into v_missing
  from public.financial_product_snapshot f
  where f.status not in ('draft','cancelled','archived')
    and not exists (
      select 1 from public.canonical_portfolio_holdings_for_user(f.user_id,current_date) h
      where h.subject_type='financial_product' and h.contract_id=f.contract_id
    );
  if v_missing<>0 then raise exception '% active product-native records are absent from canonical holdings',v_missing; end if;

  with expected as (
    select user_id,coalesce(sum(current_value),0)::numeric(20,2) value
    from public.financial_product_snapshot
    where status not in ('draft','cancelled','archived') group by user_id
  ), actual as (
    select e.user_id,coalesce(sum(h.current_value),0)::numeric(20,2) value
    from expected e cross join lateral public.canonical_portfolio_holdings_for_user(e.user_id,current_date) h
    where h.subject_type='financial_product' group by e.user_id
  ) select count(*) into v_mismatch from expected e join actual a using(user_id) where e.value<>a.value;
  if v_mismatch<>0 then raise exception 'Canonical Financial Product totals do not reconcile'; end if;
end;
$$;

select f.product_type,count(*) product_count,sum(f.current_value)::numeric(20,2) current_value,
  count(h.*) canonical_holding_count,sum(h.current_value)::numeric(20,2) canonical_holding_value
from public.financial_product_snapshot f
left join lateral public.canonical_portfolio_holdings_for_user(f.user_id,current_date) h
  on h.contract_id=f.contract_id and h.subject_type='financial_product'
where f.status not in ('draft','cancelled','archived')
group by f.product_type order by f.product_type;

rollback;
