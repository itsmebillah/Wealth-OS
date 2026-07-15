begin;

-- Release hardening: Supabase's default function privileges can grant EXECUTE
-- directly to anon/authenticated. Every SECURITY DEFINER function must fail at
-- the database privilege boundary for anonymous callers. Existing explicit
-- authenticated grants remain intact; service_role is the only non-owner
-- operational bypass role.
do $$
declare
  v_function record;
  v_grantee record;
  v_signature text;
begin
  for v_function in
    select procedure.oid, namespace.nspname schema_name, procedure.proname function_name,
      pg_get_function_identity_arguments(procedure.oid) identity_arguments
    from pg_proc procedure
    join pg_namespace namespace on namespace.oid = procedure.pronamespace
    where namespace.nspname = 'public'
      and procedure.prosecdef
    order by procedure.oid
  loop
    v_signature := format('%I.%I(%s)', v_function.schema_name,
      v_function.function_name, v_function.identity_arguments);
    execute format('revoke all on function %s from public', v_signature);
    execute format('revoke all on function %s from anon', v_signature);
    for v_grantee in
      select distinct role.rolname
      from pg_proc secured_function
      cross join lateral aclexplode(coalesce(secured_function.proacl,
        acldefault('f', secured_function.proowner))) privilege
      join pg_roles role on role.oid = privilege.grantee
      where secured_function.oid = v_function.oid
        and privilege.privilege_type = 'EXECUTE'
        and privilege.grantee <> secured_function.proowner
        and role.rolname not in ('authenticated', 'service_role')
    loop
      execute format('revoke all on function %s from %I', v_signature, v_grantee.rolname);
    end loop;
    execute format('grant execute on function %s to service_role', v_signature);
  end loop;
end;
$$;

commit;
