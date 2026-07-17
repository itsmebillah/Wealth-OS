begin;

create or replace function public.asset_valuation_input_context(p_asset_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'assetId', a.id,
    'assetType', at.code,
    'assetName', a.name,
    'positionId', p.id,
    'inputMode', case
      when at.code in ('stock','dividend_stock','mutual_fund','etf','gold','gold_etf','bond','bond_unit','sukuk','sukuk_unit','crypto') then 'unit_price'
      when coalesce(p.quantity, a.quantity, 0) > 0
        and at.code not in ('land','rental_property','real_estate','business_investment','artwork','collectible','collectibles','livestock') then 'unit_price'
      else 'direct_value' end,
    'inputLabel', case
      when at.code in ('stock','dividend_stock') then 'Current Price Per Share'
      when at.code = 'mutual_fund' then 'Current NAV Per Unit'
      when at.code in ('etf','gold_etf','bond','bond_unit','sukuk','sukuk_unit') then 'Current Price Per Unit'
      when at.code = 'gold' then 'Current Price Per Gram'
      when at.code = 'crypto' then 'Current Coin Price'
      when at.code in ('land','rental_property','real_estate','business_investment','artwork','collectible','collectibles','livestock') then 'Current Estimated Value'
      when coalesce(p.quantity, a.quantity, 0) > 0 then 'Current Price Per Unit'
      else 'Current Estimated Value' end,
    'quantity', case
      when at.code in ('land','rental_property','real_estate','business_investment','artwork','collectible','collectibles','livestock') then null
      else coalesce(p.quantity, a.quantity) end,
    'averageCost', coalesce(p.average_cost, a.unit_cost),
    'investedAmount', coalesce(p.cost_basis, a.purchase_value),
    'currentUnitPrice', case
      when coalesce(p.quantity, a.quantity, 0) > 0
        then coalesce(p.market_price, a.market_price, a.current_value / nullif(coalesce(p.quantity, a.quantity), 0))
      else null end,
    'currentTotalValue', coalesce(p.market_value, a.current_value),
    'valuationMethod', public.default_asset_valuation_method(a.asset_type_id)
  )
  from public.assets a
  join public.asset_types at on at.id = a.asset_type_id
  left join public.positions p on p.legacy_asset_id = a.id
    and p.data_quality_status = 'complete' and p.status = 'open'
  where a.id = p_asset_id
    and a.user_id = public.current_app_user_id();
$$;

create or replace function public.calculate_asset_type_aware_valuation(
  p_asset_id uuid,
  p_unit_price numeric default null,
  p_direct_value numeric default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_context jsonb; v_mode text; v_input numeric; v_quantity numeric; v_total numeric(20,2);
  v_position_id uuid; v_average_cost numeric; v_invested numeric; v_profit numeric(20,2);
  v_roi numeric; v_portfolio_total numeric; v_existing_position_value numeric; v_contribution numeric;
begin
  v_context := public.asset_valuation_input_context(p_asset_id);
  if v_context is null then raise exception 'Asset not found'; end if;
  v_mode := v_context->>'inputMode';
  v_position_id := nullif(v_context->>'positionId','')::uuid;
  v_average_cost := nullif(v_context->>'averageCost','')::numeric;
  v_invested := coalesce(nullif(v_context->>'investedAmount','')::numeric, 0);

  if v_mode = 'unit_price' then
    v_input := p_unit_price;
    v_quantity := nullif(v_context->>'quantity','')::numeric;
    if v_input is null or v_input < 0 then raise exception '% must be zero or greater', v_context->>'inputLabel'; end if;
    if v_quantity is null or v_quantity <= 0 then raise exception 'Canonical holding quantity is required for unit-price valuation'; end if;
    v_total := round(v_quantity * v_input, 2);
    v_profit := round(v_total - v_invested, 2);
    v_roi := case when v_invested > 0 then round(v_profit / v_invested * 100, 4) end;

    select coalesce(sum(market_value) filter (where status = 'open'), 0),
           coalesce(max(market_value) filter (where id = v_position_id), 0)
      into v_portfolio_total, v_existing_position_value
      from public.positions
     where user_id = public.current_app_user_id();
    v_portfolio_total := v_portfolio_total - v_existing_position_value + v_total;
    v_contribution := case when v_portfolio_total > 0 then round(v_total / v_portfolio_total * 100, 4) end;
  else
    v_input := p_direct_value;
    if v_input is null or v_input < 0 then raise exception '% must be zero or greater', v_context->>'inputLabel'; end if;
    v_total := round(v_input, 2);
    v_quantity := null;
    v_profit := null;
    v_roi := null;
    v_contribution := null;
  end if;

  return v_context || jsonb_build_object(
    'input', v_input,
    'totalValue', v_total,
    'quantity', v_quantity,
    'currentPositionValue', v_total,
    'unrealizedProfit', v_profit,
    'roi', v_roi,
    'gainPercent', v_roi,
    'portfolioContribution', v_contribution,
    'averageCost', v_average_cost,
    'investedAmount', v_invested
  );
end;
$$;

comment on function public.asset_valuation_input_context(uuid) is
  'Returns governed real-world valuation input metadata and canonical holding facts for one user-owned asset.';
comment on function public.calculate_asset_type_aware_valuation(uuid,numeric,numeric) is
  'Canonical smart valuation preview. Derives market value and position performance from the governed holding quantity and cost basis.';

revoke all on function public.asset_valuation_input_context(uuid) from public, anon;
grant execute on function public.asset_valuation_input_context(uuid) to authenticated, service_role;
revoke all on function public.calculate_asset_type_aware_valuation(uuid,numeric,numeric) from public, anon;
grant execute on function public.calculate_asset_type_aware_valuation(uuid,numeric,numeric) to authenticated, service_role;

commit;
