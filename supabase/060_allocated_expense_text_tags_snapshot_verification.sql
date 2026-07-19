begin;

do $$
declare
  v_function oid := 'public.create_allocated_expense(uuid,uuid,date,numeric,numeric,numeric,text,text,text)'::regprocedure::oid;
  v_definition text;
begin
  select pg_get_functiondef(v_function) into v_definition;

  if lower(v_definition) like '%coalesce(a.tags, ''{}''::text[])%' then
    raise exception 'create_allocated_expense still coalesces text tags with text[]';
  end if;

  if (select data_type from information_schema.columns where table_schema='public' and table_name='assets' and column_name='tags') <> 'text' then
    raise exception 'Unexpected public.assets.tags type';
  end if;

  if (select data_type from information_schema.columns where table_schema='public' and table_name='expense_allocation_lines' and column_name='asset_tags_snapshot') <> 'ARRAY' then
    raise exception 'Unexpected expense_allocation_lines.asset_tags_snapshot type';
  end if;

  if has_function_privilege('anon', v_function, 'EXECUTE') then
    raise exception 'create_allocated_expense remains executable by anon';
  end if;

  if not has_function_privilege('authenticated', v_function, 'EXECUTE')
     or not has_function_privilege('service_role', v_function, 'EXECUTE') then
    raise exception 'Required create_allocated_expense execute grants are missing';
  end if;
end;
$$;

select
  p.oid::regprocedure::text as function_name,
  c.data_type as assets_tags_type,
  s.data_type as allocation_snapshot_type,
  has_function_privilege('anon', p.oid, 'EXECUTE') as anon_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_execute,
  has_function_privilege('service_role', p.oid, 'EXECUTE') as service_role_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
cross join information_schema.columns c
cross join information_schema.columns s
where n.nspname='public'
  and p.oid='public.create_allocated_expense(uuid,uuid,date,numeric,numeric,numeric,text,text,text)'::regprocedure
  and c.table_schema='public' and c.table_name='assets' and c.column_name='tags'
  and s.table_schema='public' and s.table_name='expense_allocation_lines' and s.column_name='asset_tags_snapshot';

rollback;
