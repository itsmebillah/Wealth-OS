begin;

do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='position_valuations' and column_name='source_label') then
    raise exception 'position_valuations.source_label is missing';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='position_valuations' and column_name='notes') then
    raise exception 'position_valuations.notes is missing';
  end if;
  if to_regprocedure('public.preview_position_market_price(uuid,numeric)') is null then
    raise exception 'preview_position_market_price is missing';
  end if;
  if to_regprocedure('public.record_position_market_price(jsonb)') is null then
    raise exception 'record_position_market_price is missing';
  end if;
  if to_regprocedure('public.position_valuation_history(uuid,integer,integer)') is null then
    raise exception 'position_valuation_history is missing';
  end if;
  if has_function_privilege('anon','public.preview_position_market_price(uuid,numeric)','execute')
    or has_function_privilege('anon','public.record_position_market_price(jsonb)','execute')
    or has_function_privilege('anon','public.position_valuation_history(uuid,integer,integer)','execute') then
    raise exception 'anon can execute a valuation UX function';
  end if;
  if not has_function_privilege('authenticated','public.preview_position_market_price(uuid,numeric)','execute')
    or not has_function_privilege('authenticated','public.record_position_market_price(jsonb)','execute')
    or not has_function_privilege('authenticated','public.position_valuation_history(uuid,integer,integer)','execute') then
    raise exception 'authenticated valuation UX access is incomplete';
  end if;
  if not has_function_privilege('service_role','public.preview_position_market_price(uuid,numeric)','execute')
    or not has_function_privilege('service_role','public.record_position_market_price(jsonb)','execute')
    or not has_function_privilege('service_role','public.position_valuation_history(uuid,integer,integer)','execute') then
    raise exception 'service_role valuation UX access is incomplete';
  end if;
end;
$$;

select p.oid::regprocedure::text function_name,p.prosecdef security_definer,p.proconfig settings
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.oid in (
  'public.preview_position_market_price(uuid,numeric)'::regprocedure,
  'public.record_position_market_price(jsonb)'::regprocedure,
  'public.position_valuation_history(uuid,integer,integer)'::regprocedure
)
order by function_name;

rollback;
