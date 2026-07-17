begin;

alter table public.investment_trades
  add column if not exists notes text;

comment on column public.investment_trades.notes is
  'Optional real-world trade note. Financial results remain calculated by the canonical investment trade RPCs.';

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
begin
  v_position_id := public.execute_investment_buy(p_buy - 'notes');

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
  'Records a buy through execute_investment_buy, preserving its canonical accounting, then attaches an optional note.';

create or replace function public.investment_position_engine(p_position_id uuid default null)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with app_user as (
    select public.current_app_user_id() as user_id
  ), scoped_positions as (
    select p.*, i.name, i.symbol, i.instrument_type_code, i.exchange_code, i.currency_code
    from public.positions p
    join public.instruments i on i.id = p.instrument_id
    join app_user u on u.user_id = p.user_id
    where p_position_id is null or p.id = p_position_id
  ), previous_values as (
    select p.id position_id, previous.market_value previous_market_value
    from scoped_positions p
    left join lateral (
      select v.market_value
      from public.position_valuations v
      where v.position_id = p.id
        and (v.valuation_date, v.created_at) < (current_date, timezone('utc', now()))
      order by v.valuation_date desc, v.created_at desc
      offset 1 limit 1
    ) previous on true
  ), portfolio as (
    select coalesce(sum(market_value) filter (where status = 'open'), 0)::numeric(20,2) market_value
    from public.positions p join app_user u on u.user_id = p.user_id
  ), position_rows as (
    select p.*,
      (p.market_value - p.cost_basis)::numeric(20,2) unrealized_profit,
      (p.realized_gain + p.market_value - p.cost_basis)::numeric(20,2) total_return,
      case when p.cost_basis > 0 then round((p.market_value - p.cost_basis) / p.cost_basis * 100, 4) end roi,
      case when p.cost_basis > 0 then round((p.market_value - p.cost_basis) / p.cost_basis * 100, 4) end gain_percent,
      (p.market_value - coalesce(v.previous_market_value, p.market_value))::numeric(20,2) day_gain,
      case when portfolio.market_value > 0 then round(p.market_value / portfolio.market_value * 100, 4) end portfolio_contribution
    from scoped_positions p
    join previous_values v on v.position_id = p.id
    cross join portfolio
  ), history as (
    select t.position_id, t.trade_date event_date, t.created_at, t.trade_type event_type,
      t.quantity, t.unit_price, t.gross_amount amount, t.fees, t.taxes, t.realized_gain,
      t.notes, '{}'::jsonb metadata
    from public.investment_trades t
    join scoped_positions p on p.id = t.position_id
    union all
    select coalesce(a.position_id, p.id), a.effective_date, a.created_at,
      case a.action_type
        when 'bonus_shares' then 'bonus'
        when 'rights_issue' then 'rights'
        when 'stock_split' then 'split'
        when 'reverse_split' then 'split'
        when 'cash_dividend' then 'dividend'
        when 'stock_dividend' then 'dividend'
        else 'adjustment'
      end,
      null::numeric, null::numeric, a.cash_amount, 0::numeric, 0::numeric, null::numeric,
      null::text, jsonb_build_object('actionType', a.action_type, 'status', a.status,
        'ratioNumerator', a.ratio_numerator, 'ratioDenominator', a.ratio_denominator) || a.metadata
    from public.corporate_actions a
    join scoped_positions p on p.instrument_id = a.instrument_id
      and (a.position_id is null or a.position_id = p.id)
  )
  select jsonb_build_object(
    'summary', jsonb_build_object(
      'positionCount', count(*) filter (where status = 'open'),
      'quantity', coalesce(sum(quantity) filter (where status = 'open'), 0),
      'costBasis', coalesce(sum(cost_basis) filter (where status = 'open'), 0),
      'totalInvested', coalesce(sum(total_invested_cost), 0),
      'currentValue', coalesce(sum(market_value) filter (where status = 'open'), 0),
      'realizedProfit', coalesce(sum(realized_gain), 0),
      'unrealizedProfit', coalesce(sum(unrealized_profit) filter (where status = 'open'), 0),
      'totalReturn', coalesce(sum(total_return), 0),
      'roi', case when coalesce(sum(cost_basis) filter (where status = 'open'), 0) > 0
        then round(sum(unrealized_profit) filter (where status = 'open') /
          sum(cost_basis) filter (where status = 'open') * 100, 4) end
    ),
    'positions', coalesce(jsonb_agg(jsonb_build_object(
      'positionId', id, 'instrumentId', instrument_id, 'legacyAssetId', legacy_asset_id,
      'financialAccountId', financial_account_id, 'instrumentType', instrument_type_code,
      'name', name, 'symbol', symbol, 'exchangeCode', exchange_code, 'currencyCode', currency_code,
      'quantity', quantity, 'averageCost', average_cost, 'currentPrice', market_price,
      'currentValue', market_value, 'totalInvested', total_invested_cost,
      'remainingCostBasis', cost_basis, 'realizedProfit', realized_gain,
      'unrealizedProfit', unrealized_profit, 'totalReturn', total_return, 'roi', roi,
      'gainPercent', gain_percent, 'dayGain', day_gain, 'portfolioContribution', portfolio_contribution,
      'costBasisMethod', cost_basis_method, 'status', status, 'dataQualityStatus', data_quality_status,
      'openedOn', opened_on, 'closedOn', closed_on
    ) order by market_value desc), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(jsonb_build_object(
      'positionId', position_id, 'date', event_date, 'createdAt', created_at,
      'type', event_type, 'quantity', quantity, 'pricePerShare', unit_price,
      'amount', amount, 'brokerFee', fees, 'tax', taxes, 'realizedProfit', realized_gain,
      'notes', notes, 'metadata', metadata
    ) order by event_date desc, created_at desc) from history), '[]'::jsonb)
  )
  from position_rows;
$$;

comment on function public.investment_position_engine(uuid) is
  'Canonical brokerage position summary and history. All financial values come from posted positions, trades, valuations, and corporate actions.';

create or replace function public.preview_investment_trade(p_trade jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_position public.positions%rowtype;
  v_kind text := lower(coalesce(p_trade->>'tradeType', 'buy'));
  v_quantity numeric := coalesce((p_trade->>'quantity')::numeric, 0);
  v_price numeric := coalesce((p_trade->>'unitPrice')::numeric, 0);
  v_fees numeric := coalesce((p_trade->>'fees')::numeric, 0);
  v_taxes numeric := coalesce((p_trade->>'taxes')::numeric, 0);
  v_trade_value numeric;
  v_basis numeric := 0;
begin
  if v_quantity < 0 or v_price < 0 or v_fees < 0 or v_taxes < 0 then
    raise exception 'Preview values cannot be negative';
  end if;
  v_trade_value := round(v_quantity * v_price, 2);

  if nullif(p_trade->>'positionId', '') is not null then
    select * into v_position from public.positions
    where id = (p_trade->>'positionId')::uuid
      and user_id = public.current_app_user_id();
    if not found then raise exception 'Position not found'; end if;
  end if;

  if v_kind = 'buy' then
    return jsonb_build_object(
      'tradeValue', v_trade_value,
      'totalCost', round(v_trade_value + v_fees + v_taxes, 2),
      'runningQuantity', coalesce(v_position.quantity, 0) + v_quantity,
      'runningCostBasis', round(coalesce(v_position.cost_basis, 0) + v_trade_value + v_fees + v_taxes, 2),
      'weightedAverageCost', case when coalesce(v_position.quantity, 0) + v_quantity > 0
        then round((coalesce(v_position.cost_basis, 0) + v_trade_value + v_fees + v_taxes) /
          (coalesce(v_position.quantity, 0) + v_quantity), 12) else 0 end,
      'positionValue', round((coalesce(v_position.quantity, 0) + v_quantity) *
        coalesce(nullif(v_position.market_price, 0), v_price), 2)
    );
  end if;

  if v_kind <> 'sell' or v_position.id is null then raise exception 'Valid trade type and position are required'; end if;
  if v_quantity > v_position.quantity then raise exception 'Sell quantity exceeds the open position'; end if;

  if v_position.cost_basis_method = 'average_cost' then
    v_basis := case when v_quantity = v_position.quantity then v_position.cost_basis
      else round(v_position.cost_basis * v_quantity / v_position.quantity, 2) end;
  else
    select coalesce(sum(case
      when running_quantity <= v_quantity then remaining_cost_basis
      when running_quantity - remaining_quantity < v_quantity then
        round(remaining_cost_basis * (v_quantity - (running_quantity - remaining_quantity)) / remaining_quantity, 2)
      else 0 end), 0)
    into v_basis
    from (
      select remaining_quantity, remaining_cost_basis,
        sum(remaining_quantity) over (order by purchase_date, created_at, id) running_quantity
      from public.position_lots
      where position_id = v_position.id and remaining_quantity > 0
    ) lots;
  end if;

  return jsonb_build_object(
    'saleValue', v_trade_value,
    'netProceeds', round(v_trade_value - v_fees - v_taxes, 2),
    'realizedProfit', round(v_trade_value - v_fees - v_taxes - v_basis, 2),
    'remainingQuantity', v_position.quantity - v_quantity,
    'remainingCostBasis', round(v_position.cost_basis - v_basis, 2),
    'updatedWeightedAverage', case when v_position.quantity - v_quantity > 0
      then round((v_position.cost_basis - v_basis) / (v_position.quantity - v_quantity), 12) else 0 end,
    'remainingPosition', round((v_position.quantity - v_quantity) * v_position.market_price, 2)
  );
end;
$$;

revoke all on function public.record_investment_buy(jsonb) from public;
revoke all on function public.record_investment_buy(jsonb) from anon;
grant execute on function public.record_investment_buy(jsonb) to authenticated, service_role;

revoke all on function public.investment_position_engine(uuid) from public;
revoke all on function public.investment_position_engine(uuid) from anon;
grant execute on function public.investment_position_engine(uuid) to authenticated, service_role;

revoke all on function public.preview_investment_trade(jsonb) from public;
revoke all on function public.preview_investment_trade(jsonb) from anon;
grant execute on function public.preview_investment_trade(jsonb) to authenticated, service_role;

commit;
