begin;

do $$
declare
  v_quantity numeric := 10 + 5 + 20;
  v_invested numeric := (10 * 100) + (5 * 110) + (20 * 95);
  v_average numeric;
  v_value numeric;
  v_profit numeric;
  v_roi numeric;
begin
  if to_regprocedure('public.asset_valuation_input_context(uuid)') is null
     or to_regprocedure('public.calculate_asset_type_aware_valuation(uuid,numeric,numeric)') is null then
    raise exception 'Smart valuation RPCs are missing';
  end if;
  if has_function_privilege('anon', 'public.calculate_asset_type_aware_valuation(uuid,numeric,numeric)', 'execute') then
    raise exception 'Smart valuation calculator is executable by anon';
  end if;

  v_average := v_invested / v_quantity;
  v_value := v_quantity * 103;
  v_profit := v_value - v_invested;
  v_roi := round(v_profit / v_invested * 100, 4);
  if v_quantity <> 35 or v_invested <> 3450 or v_value <> 3605 or v_profit <> 155
     or round(v_average, 6) <> 98.571429 or v_roi <> 4.4928 then
    raise exception 'GP brokerage valuation example failed';
  end if;
end;
$$;

select at.code,
  case
    when at.code in ('stock','dividend_stock') then 'Current Price Per Share'
    when at.code='mutual_fund' then 'Current NAV Per Unit'
    when at.code in ('etf','gold_etf','bond','bond_unit','sukuk','sukuk_unit') then 'Current Price Per Unit'
    when at.code='gold' then 'Current Price Per Gram'
    when at.code='crypto' then 'Current Coin Price'
    when at.code in ('land','rental_property','real_estate','business_investment','artwork','collectible','collectibles','livestock') then 'Current Estimated Value'
  end expected_label
from public.asset_types at
where at.code in ('stock','dividend_stock','mutual_fund','etf','gold','gold_etf','bond','bond_unit','sukuk','sukuk_unit','crypto','land','rental_property','real_estate','business_investment','artwork','collectible','collectibles','livestock')
order by at.code;

rollback;
