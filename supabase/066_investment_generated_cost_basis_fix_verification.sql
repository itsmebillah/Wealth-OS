begin;

do $$
declare
  v_buy_definition text := pg_get_functiondef('public.execute_investment_buy(jsonb)'::regprocedure);
  v_sync_definition text := pg_get_functiondef('public.sync_position_asset_projection(uuid)'::regprocedure);
begin
  if not exists (
    select 1
    from pg_attribute attribute
    join pg_class relation on relation.oid = attribute.attrelid
    join pg_namespace namespace on namespace.oid = relation.relnamespace
    where namespace.nspname = 'public'
      and relation.relname = 'assets'
      and attribute.attname = 'total_cost_basis'
      and attribute.attgenerated = 's'
  ) then
    raise exception 'assets.total_cost_basis must remain a stored generated column';
  end if;

  if v_buy_definition ~ 'insert into public\.assets[\s\S]*total_cost_basis' then
    raise exception 'execute_investment_buy still inserts assets.total_cost_basis';
  end if;

  if v_sync_definition ~ 'total_cost_basis\s*=' then
    raise exception 'sync_position_asset_projection still updates assets.total_cost_basis';
  end if;

  if position('purchase_price = v_position.total_invested_cost' in v_sync_definition) = 0
     or position('acquisition_costs = 0' in v_sync_definition) = 0 then
    raise exception 'Position projection no longer maintains generated cost-basis inputs';
  end if;
end;
$$;

select
  attribute.attname as column_name,
  attribute.attgenerated as generated_kind,
  pg_get_expr(default_value.adbin, default_value.adrelid) as generation_expression
from pg_attribute attribute
join pg_class relation on relation.oid = attribute.attrelid
join pg_namespace namespace on namespace.oid = relation.relnamespace
left join pg_attrdef default_value
  on default_value.adrelid = attribute.attrelid
 and default_value.adnum = attribute.attnum
where namespace.nspname = 'public'
  and relation.relname = 'assets'
  and attribute.attname = 'total_cost_basis';

rollback;
