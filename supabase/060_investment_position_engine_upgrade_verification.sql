begin;

do $$
begin
  if to_regprocedure('public.record_investment_buy(jsonb)') is null then
    raise exception 'record_investment_buy(jsonb) is missing';
  end if;
  if to_regprocedure('public.investment_position_engine(uuid)') is null then
    raise exception 'investment_position_engine(uuid) is missing';
  end if;
  if to_regprocedure('public.preview_investment_trade(jsonb)') is null then
    raise exception 'preview_investment_trade(jsonb) is missing';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'investment_trades' and column_name = 'notes'
  ) then raise exception 'investment_trades.notes is missing'; end if;
  if has_function_privilege('anon', 'public.record_investment_buy(jsonb)', 'execute')
     or has_function_privilege('anon', 'public.investment_position_engine(uuid)', 'execute') then
    raise exception 'Investment position RPC remains executable by anon';
  end if;
  if not has_function_privilege('authenticated', 'public.record_investment_buy(jsonb)', 'execute')
     or not has_function_privilege('authenticated', 'public.investment_position_engine(uuid)', 'execute') then
    raise exception 'Authenticated investment position access is missing';
  end if;
end;
$$;

select public.investment_position_engine(null) ?& array['summary','positions','history'] as complete_payload;

rollback;
