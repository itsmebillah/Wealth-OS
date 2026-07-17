begin;

-- Migration 048 ran before the v1.1 Financial Products migrations. Supabase
-- may grant EXECUTE directly to anon through default function privileges, so
-- revoking PUBLIC in later migrations was not sufficient for those functions.
-- This is an ACL-only live-catalog sweep; no function body is replaced.
do $$
declare
  v_function record;
  v_signature text;
begin
  for v_function in
    select p.oid,n.nspname,p.proname,pg_get_function_identity_arguments(p.oid) identity_arguments
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.prosecdef
    order by p.oid
  loop
    v_signature:=format('%I.%I(%s)',v_function.nspname,v_function.proname,v_function.identity_arguments);
    execute format('revoke execute on function %s from anon',v_signature);
    execute format('revoke execute on function %s from public',v_signature);
    -- Existing explicit authenticated ACL entries are intentionally untouched.
    execute format('grant execute on function %s to service_role',v_signature);
  end loop;
end;
$$;

commit;
