begin;

-- assets.total_cost_basis is GENERATED ALWAYS from purchase_price and
-- acquisition_costs. Keep the compatibility Asset projection, but let
-- PostgreSQL derive the generated value instead of writing it explicitly.
do $$
declare
  v_definition text;
  v_original text;
begin
  v_definition := pg_get_functiondef('public.execute_investment_buy(jsonb)'::regprocedure);
  v_original := v_definition;

  v_definition := replace(
    v_definition,
    'purchase_price, acquisition_costs, purchase_value, total_cost_basis, current_value,',
    'purchase_price, acquisition_costs, purchase_value, current_value,'
  );
  v_definition := replace(
    v_definition,
    'v_total_cost, 0, v_total_cost, v_total_cost, round(v_quantity * v_market_price, 2),',
    'v_total_cost, 0, v_total_cost, round(v_quantity * v_market_price, 2),'
  );

  if v_definition = v_original then
    raise exception 'execute_investment_buy does not contain the expected generated-column write';
  end if;

  execute v_definition;

  v_definition := pg_get_functiondef('public.sync_position_asset_projection(uuid)'::regprocedure);
  v_original := v_definition;
  v_definition := regexp_replace(
    v_definition,
    '[[:space:]]*total_cost_basis[[:space:]]*=[[:space:]]*v_position\.total_invested_cost,',
    '',
    'g'
  );

  if v_definition = v_original then
    raise exception 'sync_position_asset_projection does not contain the expected generated-column write';
  end if;

  execute v_definition;
end;
$$;

comment on function public.execute_investment_buy(jsonb) is
  'Canonical investment buy engine. Asset compatibility projections rely on the generated total_cost_basis column.';

comment on function public.sync_position_asset_projection(uuid) is
  'Synchronizes canonical investment positions to legacy Asset projections without writing generated columns.';

commit;
