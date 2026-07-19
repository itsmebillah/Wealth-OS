begin;

do $$
declare v_definition text;
begin
  if to_regprocedure('public.record_investment_buy(jsonb)') is null then
    raise exception 'record_investment_buy(jsonb) is missing';
  end if;
  if has_function_privilege('anon','public.record_investment_buy(jsonb)','execute') then
    raise exception 'record_investment_buy(jsonb) is executable by anon';
  end if;
  if not has_function_privilege('authenticated','public.record_investment_buy(jsonb)','execute')
     or not has_function_privilege('service_role','public.record_investment_buy(jsonb)','execute') then
    raise exception 'Required record_investment_buy access is missing';
  end if;
  select pg_get_functiondef('public.record_investment_buy(jsonb)'::regprocedure) into v_definition;
  if position('v_instrument_type=''mutual_fund''' in v_definition)=0
     or position('public.execute_investment_buy' in v_definition)=0
     or position('MF-' in v_definition)=0 then
    raise exception 'Mutual Fund identifier fallback or canonical delegation is missing';
  end if;
end;
$$;

select 'MF-' || upper(substr(md5(lower('Shanta Amanah Sharia Fund')),1,16)) derived_identifier;

rollback;
