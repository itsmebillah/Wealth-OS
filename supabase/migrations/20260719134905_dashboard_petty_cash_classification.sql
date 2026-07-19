begin;

do $$
declare
  v_body text;
  v_old text := $replace$
      when h.product_type='cash' then 'Cash'
      when h.product_type='savings_account' then 'Savings Accounts'
      when h.product_type='broker_account' then 'Broker Cash'
      when h.product_type='mobile_financial_service' then 'MFS'
      when lower(h.subject_name) like '%petty%' then 'Petty Cash'
      else 'Wallets'
    end category
$replace$;
  v_new text := $replace$
      when lower(h.subject_name) like '%petty%' then 'Petty Cash'
      when h.product_type='cash' then 'Cash'
      when h.product_type='savings_account' then 'Savings Accounts'
      when h.product_type='broker_account' then 'Broker Cash'
      when h.product_type='mobile_financial_service' then 'MFS'
      else 'Wallets'
    end category
$replace$;
begin
  select p.prosrc into v_body
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.oid='public.dashboard_kpi_drilldowns(date)'::regprocedure;
  if v_body is null or position(v_old in v_body)=0 then
    raise exception 'Expected Dashboard cash classification source was not found';
  end if;
  v_body := replace(v_body,v_old,v_new);
  execute format(
    'create or replace function public.dashboard_kpi_drilldowns(p_as_of_date date default current_date) returns jsonb language sql stable security definer set search_path=public as %L',
    v_body
  );
end;
$$;

comment on function public.dashboard_kpi_drilldowns(date) is
  'Read-only Dashboard KPI composition with Petty Cash classified before generic Cash.';
revoke all on function public.dashboard_kpi_drilldowns(date) from public,anon;
grant execute on function public.dashboard_kpi_drilldowns(date) to authenticated,service_role;

commit;
