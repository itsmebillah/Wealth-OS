begin;

do $$
declare
  v_buy_definition text := pg_get_functiondef('public.execute_investment_buy(jsonb)'::regprocedure);
  v_guard_definition text := pg_get_functiondef('public.ensure_wallet_funded_asset_purchase()'::regprocedure);
  v_asset_rpc_definition text := pg_get_functiondef(
    'public.create_asset_with_funding(uuid,text,date,numeric,numeric,numeric,numeric,numeric,numeric,text,text,text,text[],uuid,uuid)'::regprocedure
  );
begin
  if position('case when v_asset_id is not null then ''asset_purchase'' else ''buy'' end' in v_buy_definition) = 0 then
    raise exception 'Initial Investment transaction is not classified as asset_purchase';
  end if;

  if position('investment_trade_id' in v_buy_definition) = 0
     or position('v_funding_wallet_id' in v_buy_definition) = 0 then
    raise exception 'Investment transaction lost its canonical trade or Wallet link';
  end if;

  if position('transaction_type = ''asset_purchase''' in v_guard_definition) = 0
     or position('t.wallet_id is not null' in v_guard_definition) = 0 then
    raise exception 'Wallet-funded Asset purchase validation was weakened';
  end if;

  if position('p_funding_wallet_id' in v_asset_rpc_definition) = 0
     or position('''asset_purchase''' in v_asset_rpc_definition) = 0 then
    raise exception 'Canonical Asset creation no longer records its funding Wallet purchase';
  end if;
end;
$$;

select
  'initial Investment uses asset_purchase; later lots use buy; Asset RPC and deferred guard remain intact'
    as verification_result;

rollback;
