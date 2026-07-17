begin;

do $$
begin
  if to_regprocedure('public.asset_valuation_input_context(uuid)') is null then
    raise exception 'asset_valuation_input_context(uuid) is missing';
  end if;
  if to_regprocedure('public.record_asset_type_aware_valuation(jsonb)') is null then
    raise exception 'record_asset_type_aware_valuation(jsonb) is missing';
  end if;
  if to_regprocedure('public.calculate_asset_type_aware_valuation(uuid,numeric,numeric)') is null then
    raise exception 'calculate_asset_type_aware_valuation(uuid,numeric,numeric) is missing';
  end if;
  if has_function_privilege('anon', 'public.asset_valuation_input_context(uuid)', 'execute')
     or has_function_privilege('anon', 'public.record_asset_type_aware_valuation(jsonb)', 'execute') then
    raise exception 'Asset-aware valuation RPC is executable by anon';
  end if;
  if has_function_privilege('authenticated', 'public.record_asset_valuation(jsonb)', 'execute') then
    raise exception 'Authenticated clients can still bypass asset-aware valuation';
  end if;
  if not has_function_privilege('authenticated', 'public.asset_valuation_input_context(uuid)', 'execute')
     or not has_function_privilege('authenticated', 'public.record_asset_type_aware_valuation(jsonb)', 'execute') then
    raise exception 'Authenticated asset-aware valuation access is missing';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='valuations' and column_name='input_unit_price'
  ) then raise exception 'Valuation input evidence columns are missing'; end if;
end;
$$;

select at.code,
  case
    when at.code in ('stock','dividend_stock') then 'Current Price Per Share'
    when at.code in ('etf','mutual_fund') then 'Current Price Per Unit'
    when at.code='gold' then 'Current Price Per Gram'
    when at.code='crypto' then 'Current Coin Price'
    when at.code='land' then 'Current Estimated Market Value'
    when at.code in ('rental_property','real_estate') then 'Current Estimated Property Value'
    when at.code='business_investment' then 'Current Estimated Business Value'
  end expected_label
from public.asset_types at
where at.code in ('stock','dividend_stock','etf','mutual_fund','gold','crypto','land','rental_property','real_estate','business_investment')
order by at.code;

rollback;
