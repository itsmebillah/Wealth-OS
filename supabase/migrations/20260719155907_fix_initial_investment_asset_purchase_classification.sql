begin;

-- A newly opened Position creates a required wallet-funded Asset compatibility
-- projection. Its single linked ledger row must satisfy the Asset invariant
-- without creating a second transaction. Later lots do not create an Asset and
-- remain ordinary Investment `buy` transactions.
do $$
declare
  v_definition text;
  v_original text;
begin
  v_definition := pg_get_functiondef('public.execute_investment_buy(jsonb)'::regprocedure);
  v_original := v_definition;

  v_definition := replace(
    v_definition,
    'v_user_id, v_funding_wallet_id, v_position.legacy_asset_id, v_trade_date, ''buy'', v_gross,',
    'v_user_id, v_funding_wallet_id, v_position.legacy_asset_id, v_trade_date,' || chr(10) ||
    '    case when v_asset_id is not null then ''asset_purchase'' else ''buy'' end, v_gross,'
  );

  if v_definition = v_original then
    raise exception 'execute_investment_buy does not contain the expected transaction classification';
  end if;

  execute v_definition;
end;
$$;

comment on function public.execute_investment_buy(jsonb) is
  'Canonical Investment buy engine. A new Position classifies its single ledger row as asset_purchase for the wallet-funded Asset compatibility invariant; later lots remain buy transactions.';

commit;
