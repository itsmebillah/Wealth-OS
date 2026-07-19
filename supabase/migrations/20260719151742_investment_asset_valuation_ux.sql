begin;

-- Add presentation metadata to canonical position price observations. Existing
-- price, value, ownership, and compatibility behavior remains unchanged.
alter table public.position_valuations
  add column if not exists source_label text,
  add column if not exists notes text;

alter table public.position_valuations
  drop constraint if exists position_valuations_source_label_length,
  add constraint position_valuations_source_label_length
    check (source_label is null or length(trim(source_label)) between 1 and 80),
  drop constraint if exists position_valuations_notes_length,
  add constraint position_valuations_notes_length
    check (notes is null or length(notes) <= 500);

comment on column public.position_valuations.source_label is
  'Optional user-facing evidence source such as Manual, DSE, CSE, Broker, Bank, Website, or API.';
comment on column public.position_valuations.notes is
  'Optional non-accounting context for a canonical position price observation.';

create or replace function public.preview_position_market_price(
  p_position_id uuid,
  p_market_price numeric
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user_id uuid := public.current_app_user_id();
  v_position public.positions%rowtype;
  v_market_value numeric(20,2);
  v_profit numeric(20,2);
  v_roi numeric(20,4);
begin
  if v_user_id is null then raise exception 'Authenticated application user is required'; end if;
  if p_market_price is null or p_market_price < 0 then raise exception 'Market price must be zero or greater'; end if;

  select * into v_position
  from public.positions
  where id = p_position_id and user_id = v_user_id
    and status = 'open' and data_quality_status = 'complete';
  if not found then raise exception 'Open position not found'; end if;

  v_market_value := round(v_position.quantity * p_market_price, 2);
  v_profit := round(v_market_value - v_position.cost_basis, 2);
  v_roi := case when v_position.cost_basis > 0
    then round(v_profit / v_position.cost_basis * 100, 4) end;

  return jsonb_build_object(
    'positionId', v_position.id,
    'quantity', v_position.quantity,
    'averageCost', v_position.average_cost,
    'marketPrice', p_market_price,
    'marketValue', v_market_value,
    'unrealizedProfit', v_profit,
    'roi', v_roi,
    'gainPercent', v_roi
  );
end;
$$;

create or replace function public.record_position_market_price(p_payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := public.current_app_user_id();
  v_position_id uuid := nullif(p_payload->>'positionId', '')::uuid;
  v_market_price numeric := nullif(p_payload->>'marketPrice', '')::numeric;
  v_valuation_date date := coalesce(nullif(p_payload->>'valuationDate', '')::date, current_date);
  v_source_label text := coalesce(nullif(trim(p_payload->>'source'), ''), 'Manual');
  v_notes text := nullif(trim(p_payload->>'notes'), '');
  v_started_at timestamptz := clock_timestamp();
  v_valuation_id uuid;
begin
  if v_user_id is null then raise exception 'Authenticated application user is required'; end if;
  if length(v_source_label) > 80 then raise exception 'Price source cannot exceed 80 characters'; end if;
  if v_notes is not null and length(v_notes) > 500 then raise exception 'Price notes cannot exceed 500 characters'; end if;

  perform public.update_position_market_price(v_position_id, v_market_price, v_valuation_date);

  select v.id into v_valuation_id
  from public.position_valuations v
  where v.user_id = v_user_id and v.position_id = v_position_id
    and v.valuation_date = v_valuation_date and v.market_price = v_market_price
    and v.created_at >= v_started_at - interval '1 second'
  order by v.created_at desc, v.id desc
  limit 1;
  if v_valuation_id is null then raise exception 'Recorded position valuation could not be resolved'; end if;

  update public.position_valuations
  set source_label = v_source_label, notes = v_notes
  where id = v_valuation_id and user_id = v_user_id;

  return v_valuation_id;
end;
$$;

create or replace function public.position_valuation_history(
  p_position_id uuid,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user_id uuid := public.current_app_user_id();
  v_limit integer := least(greatest(coalesce(p_limit, 25), 1), 100);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_result jsonb;
begin
  if v_user_id is null then raise exception 'Authenticated application user is required'; end if;
  if not exists (select 1 from public.positions p where p.id = p_position_id and p.user_id = v_user_id) then
    raise exception 'Position not found';
  end if;

  with scoped as (
    select v.*,
      lag(v.market_price) over(order by v.valuation_date, v.created_at, v.id) previous_price,
      lag(v.created_at) over(order by v.valuation_date, v.created_at, v.id) previous_recorded_at
    from public.position_valuations v
    where v.position_id = p_position_id and v.user_id = v_user_id
  ), analytics as (
    select s.*,
      coalesce((select sum(case t.trade_type
        when 'buy' then t.gross_amount + t.fees + t.taxes
        when 'sell' then -coalesce(t.disposed_cost_basis, 0)
        else 0 end)
        from public.investment_trades t
        where t.position_id = s.position_id
          and (t.trade_date < s.valuation_date or
            (t.trade_date = s.valuation_date and t.created_at <= s.created_at))), 0)::numeric(20,2) historical_cost_basis
    from scoped s
  ), rows as (
    select a.*,
      (a.market_price - a.previous_price)::numeric(28,12) change_amount,
      case when a.previous_price > 0 then
        round((a.market_price - a.previous_price) / a.previous_price * 100, 4) end change_percent,
      (a.market_value - a.historical_cost_basis)::numeric(20,2) unrealized_profit,
      case when a.historical_cost_basis > 0 then
        round((a.market_value - a.historical_cost_basis) / a.historical_cost_basis * 100, 4) end roi
    from analytics a
  )
  select jsonb_build_object(
    'total', (select count(*) from rows),
    'limit', v_limit,
    'offset', v_offset,
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
      'id', r.id,
      'date', r.valuation_date,
      'previousPrice', r.previous_price,
      'currentPrice', r.market_price,
      'changeAmount', r.change_amount,
      'changePercent', r.change_percent,
      'marketValue', r.market_value,
      'unrealizedProfit', r.unrealized_profit,
      'roi', r.roi,
      'source', coalesce(r.source_label, initcap(replace(r.source, '_', ' '))),
      'notes', r.notes,
      'updatedBy', u.full_name,
      'updatedAt', r.created_at,
      'timeSincePreviousSeconds', case when r.previous_recorded_at is null then null
        else extract(epoch from (r.created_at - r.previous_recorded_at))::bigint end
    ) order by r.valuation_date desc, r.created_at desc, r.id desc)
      from (select * from rows order by valuation_date desc, created_at desc, id desc limit v_limit offset v_offset) r
      join public.users u on u.id = r.user_id), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

comment on function public.preview_position_market_price(uuid,numeric) is
  'Read-only canonical live preview for a proposed position unit price.';
comment on function public.record_position_market_price(jsonb) is
  'Adds optional presentation metadata while delegating price/value accounting to update_position_market_price.';
comment on function public.position_valuation_history(uuid,integer,integer) is
  'Paginated position price history with chronological change and canonical trade-basis analytics.';

revoke all on function public.preview_position_market_price(uuid,numeric) from public, anon;
revoke all on function public.record_position_market_price(jsonb) from public, anon;
revoke all on function public.position_valuation_history(uuid,integer,integer) from public, anon;
grant execute on function public.preview_position_market_price(uuid,numeric) to authenticated, service_role;
grant execute on function public.record_position_market_price(jsonb) to authenticated, service_role;
grant execute on function public.position_valuation_history(uuid,integer,integer) to authenticated, service_role;

commit;
