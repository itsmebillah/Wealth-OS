begin;

create or replace function public.record_investment_buy(p_buy jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := public.current_app_user_id();
  v_position_id uuid;
  v_notes text := nullif(trim(coalesce(p_buy->>'notes', '')), '');
  v_buy jsonb := p_buy;
  v_instrument_type text := lower(trim(coalesce(p_buy->>'instrumentType','')));
  v_name text := trim(coalesce(p_buy->>'name',''));
  v_symbol text := trim(coalesce(p_buy->>'symbol',''));
begin
  if p_buy is null or jsonb_typeof(p_buy)<>'object' then
    raise exception 'Buy payload must be a JSON object';
  end if;

  if nullif(p_buy->>'positionId','') is null
     and v_instrument_type='mutual_fund'
     and v_symbol='' then
    v_buy := jsonb_set(
      v_buy,
      '{symbol}',
      to_jsonb('MF-' || upper(substr(md5(lower(v_name)),1,16))),
      true
    );
  end if;

  v_position_id := public.execute_investment_buy(v_buy - 'notes');

  if v_notes is not null then
    update public.investment_trades
       set notes = v_notes
     where id = (
       select trade.id
       from public.investment_trades trade
       where trade.user_id = v_user_id
         and trade.position_id = v_position_id
         and trade.trade_type = 'buy'
       order by trade.created_at desc, trade.id desc
       limit 1
     );
  end if;

  return v_position_id;
end;
$$;

comment on function public.record_investment_buy(jsonb) is
  'Records a canonical buy; tickerless Mutual Funds receive a deterministic internal identifier before delegation to execute_investment_buy.';

revoke all on function public.record_investment_buy(jsonb) from public,anon;
grant execute on function public.record_investment_buy(jsonb) to authenticated,service_role;

commit;
