begin;

do $$
declare v_definition text;
begin
  if to_regprocedure('public.dashboard_kpi_drilldowns(date)') is null then
    raise exception 'dashboard_kpi_drilldowns(date) is missing';
  end if;
  if has_function_privilege('anon','public.dashboard_kpi_drilldowns(date)','execute') then
    raise exception 'Dashboard drill-down RPC is executable by anon';
  end if;
  if not has_function_privilege('authenticated','public.dashboard_kpi_drilldowns(date)','execute')
     or not has_function_privilege('service_role','public.dashboard_kpi_drilldowns(date)','execute') then
    raise exception 'Required Dashboard drill-down access is missing';
  end if;
  select pg_get_functiondef('public.dashboard_kpi_drilldowns(date)'::regprocedure) into v_definition;
  if position('canonical_portfolio_holdings_for_user' in v_definition)=0
     or position('public.positions' in v_definition)=0
     or position('public.financial_accounts' in v_definition)=0 then
    raise exception 'Dashboard drill-down does not compose canonical engines';
  end if;
  if position('when lower(h.subject_name) like ''%petty%'' then ''Petty Cash''' in v_definition)=0
     or position('when h.product_type=''cash'' then ''Cash''' in v_definition)=0
     or position('when lower(h.subject_name) like ''%petty%'' then ''Petty Cash''' in v_definition)
        > position('when h.product_type=''cash'' then ''Cash''' in v_definition) then
    raise exception 'Petty Cash is not classified before generic Cash';
  end if;
  if position('insert into' in lower(v_definition))>0
     or position('update public.' in lower(v_definition))>0
     or position('delete from' in lower(v_definition))>0 then
    raise exception 'Dashboard drill-down contains a mutation';
  end if;
end;
$$;

select p.oid::regprocedure::text function_name,p.prosecdef security_definer,p.provolatile volatility,p.proconfig settings
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.oid='public.dashboard_kpi_drilldowns(date)'::regprocedure;

rollback;
