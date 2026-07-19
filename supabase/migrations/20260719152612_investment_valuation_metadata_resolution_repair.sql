begin;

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
  v_existing_ids uuid[] := array[]::uuid[];
  v_valuation_id uuid;
begin
  if v_user_id is null then raise exception 'Authenticated application user is required'; end if;
  if length(v_source_label) > 80 then raise exception 'Price source cannot exceed 80 characters'; end if;
  if v_notes is not null and length(v_notes) > 500 then raise exception 'Price notes cannot exceed 500 characters'; end if;

  select coalesce(array_agg(v.id), array[]::uuid[]) into v_existing_ids
  from public.position_valuations v
  where v.user_id = v_user_id and v.position_id = v_position_id;

  perform public.update_position_market_price(v_position_id, v_market_price, v_valuation_date);

  select v.id into v_valuation_id
  from public.position_valuations v
  where v.user_id = v_user_id and v.position_id = v_position_id
    and not (v.id = any(v_existing_ids))
  limit 1;
  if v_valuation_id is null then raise exception 'Recorded position valuation could not be resolved'; end if;

  update public.position_valuations
  set source_label = v_source_label, notes = v_notes
  where id = v_valuation_id and user_id = v_user_id;

  return v_valuation_id;
end;
$$;

comment on function public.record_position_market_price(jsonb) is
  'Adds optional presentation metadata while delegating price/value accounting to update_position_market_price; resolves the inserted observation by exact row identity.';

revoke all on function public.record_position_market_price(jsonb) from public, anon;
grant execute on function public.record_position_market_price(jsonb) to authenticated, service_role;

commit;
