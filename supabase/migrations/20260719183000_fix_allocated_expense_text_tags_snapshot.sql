begin;

-- Production public.assets.tags is text while the immutable allocation snapshot
-- remains text[]. Repair only the two tag snapshot expressions in the existing
-- canonical RPC; its signature, validation, allocation math, and ledger writes
-- remain unchanged.
do $$
declare
  v_signature regprocedure := 'public.create_allocated_expense(uuid,uuid,date,numeric,numeric,numeric,text,text,text)'::regprocedure;
  v_definition text;
  v_repaired text;
begin
  select pg_get_functiondef(v_signature::oid)
    into v_definition;

  v_repaired := replace(
    v_definition,
    'coalesce(a.tags, ''{}''::text[])',
    'case when nullif(btrim(coalesce(a.tags, ''''), ''{}''), '''') is null then ''{}''::text[] else string_to_array(btrim(a.tags, ''{}''), '','') end'
  );

  if v_repaired = v_definition then
    raise exception 'create_allocated_expense tag snapshot expression was not found';
  end if;

  execute v_repaired;
end;
$$;

revoke all on function public.create_allocated_expense(uuid, uuid, date, numeric, numeric, numeric, text, text, text) from public;
revoke all on function public.create_allocated_expense(uuid, uuid, date, numeric, numeric, numeric, text, text, text) from anon;
grant execute on function public.create_allocated_expense(uuid, uuid, date, numeric, numeric, numeric, text, text, text) to authenticated;
grant execute on function public.create_allocated_expense(uuid, uuid, date, numeric, numeric, numeric, text, text, text) to service_role;

commit;
