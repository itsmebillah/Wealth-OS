begin;

alter table public.valuations
  add column if not exists input_mode text,
  add column if not exists input_unit_price numeric(28,12),
  add column if not exists input_quantity numeric(28,12);

alter table public.valuations drop constraint if exists valuations_input_mode_valid;
alter table public.valuations add constraint valuations_input_mode_valid
  check (input_mode is null or input_mode in ('unit_price', 'direct_value'));
alter table public.valuations drop constraint if exists valuations_input_unit_price_non_negative;
alter table public.valuations add constraint valuations_input_unit_price_non_negative
  check (input_unit_price is null or input_unit_price >= 0);
alter table public.valuations drop constraint if exists valuations_input_quantity_positive;
alter table public.valuations add constraint valuations_input_quantity_positive
  check (input_quantity is null or input_quantity > 0);

comment on column public.valuations.input_mode is
  'Real-world input used for the valuation. Quantity-based assets use unit_price; non-quantity assets use direct_value.';
comment on column public.valuations.input_unit_price is
  'User-supplied price per canonical unit. Total valuation is calculated by the backend.';
comment on column public.valuations.input_quantity is
  'Canonical position/holding quantity used to derive the immutable valuation total.';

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
    'inputMode', case
      when at.code in ('stock','dividend_stock','mutual_fund','etf','gold','crypto') then 'unit_price'
      when coalesce(p.quantity, a.quantity, 0) > 0
        and at.code not in ('land','rental_property','real_estate','business_investment') then 'unit_price'
      else 'direct_value' end,
    'inputLabel', case
      when at.code in ('stock','dividend_stock') then 'Current Price Per Share'
      when at.code in ('etf','mutual_fund') then 'Current Price Per Unit'
      when at.code = 'gold' then 'Current Price Per Gram'
      when at.code = 'crypto' then 'Current Coin Price'
      when at.code = 'land' then 'Current Estimated Market Value'
      when at.code in ('rental_property','real_estate') then 'Current Estimated Property Value'
      when at.code = 'business_investment' then 'Current Estimated Business Value'
      when coalesce(p.quantity, a.quantity, 0) > 0 then 'Current Price Per Unit'
      else 'Current Estimated Value' end,
    'quantity', case
      when at.code in ('land','rental_property','real_estate','business_investment') then null
      else coalesce(p.quantity, a.quantity) end,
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
declare v_context jsonb; v_mode text; v_input numeric; v_quantity numeric; v_total numeric(20,2);
begin
  v_context := public.asset_valuation_input_context(p_asset_id);
  if v_context is null then raise exception 'Asset not found'; end if;
  v_mode := v_context->>'inputMode';
  if v_mode = 'unit_price' then
    v_input := p_unit_price;
    v_quantity := nullif(v_context->>'quantity','')::numeric;
    if v_input is null or v_input < 0 then raise exception '% must be zero or greater', v_context->>'inputLabel'; end if;
    if v_quantity is null or v_quantity <= 0 then raise exception 'Canonical holding quantity is required for unit-price valuation'; end if;
    v_total := round(v_quantity * v_input, 2);
  else
    v_input := p_direct_value;
    if v_input is null or v_input < 0 then raise exception '% must be zero or greater', v_context->>'inputLabel'; end if;
    v_total := round(v_input, 2);
    v_quantity := null;
  end if;
  return v_context || jsonb_build_object('input', v_input, 'totalValue', v_total, 'quantity', v_quantity);
end;
$$;

create or replace function public.record_asset_type_aware_valuation(p_payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_calculation jsonb;
  v_mode text;
  v_input numeric;
  v_quantity numeric;
  v_total numeric(20,2);
  v_id uuid;
  v_legacy_payload jsonb;
begin
  if public.current_app_user_id() is null then
    raise exception 'Authenticated application user is required';
  end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'Valuation payload must be a JSON object';
  end if;

  v_calculation := public.calculate_asset_type_aware_valuation(
    nullif(p_payload->>'assetId','')::uuid,
    nullif(p_payload->>'unitPrice','')::numeric,
    nullif(p_payload->>'directValue','')::numeric
  );
  v_mode := v_calculation->>'inputMode';
  v_input := (v_calculation->>'input')::numeric;
  v_quantity := nullif(v_calculation->>'quantity','')::numeric;
  v_total := (v_calculation->>'totalValue')::numeric;

  v_legacy_payload := (p_payload - 'unitPrice' - 'directValue') || jsonb_build_object('value', v_total);
  v_id := public.record_asset_valuation(v_legacy_payload);

  update public.valuations
  set input_mode = v_mode,
      input_unit_price = case when v_mode = 'unit_price' then v_input else null end,
      input_quantity = case when v_mode = 'unit_price' then v_quantity else null end
  where id = v_id;

  return v_id;
end;
$$;

comment on function public.asset_valuation_input_context(uuid) is
  'Returns the governed input label/mode and canonical quantity for one user-owned asset.';
comment on function public.calculate_asset_type_aware_valuation(uuid,numeric,numeric) is
  'Canonical asset-aware valuation calculation used by previews and persistence.';
comment on function public.record_asset_type_aware_valuation(jsonb) is
  'Records unit price for quantity assets or a direct value for non-quantity assets, deriving totals in the backend.';

revoke execute on function public.record_asset_valuation(jsonb) from authenticated;
grant execute on function public.record_asset_valuation(jsonb) to service_role;

revoke all on function public.asset_valuation_input_context(uuid) from public, anon;
grant execute on function public.asset_valuation_input_context(uuid) to authenticated, service_role;
revoke all on function public.calculate_asset_type_aware_valuation(uuid,numeric,numeric) from public, anon;
grant execute on function public.calculate_asset_type_aware_valuation(uuid,numeric,numeric) to authenticated, service_role;
revoke all on function public.record_asset_type_aware_valuation(jsonb) from public, anon;
grant execute on function public.record_asset_type_aware_valuation(jsonb) to authenticated, service_role;

commit;
