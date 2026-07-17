begin;

do $$
begin
  if exists (
    select 1
    from pg_proc procedure
    join pg_namespace namespace on namespace.oid = procedure.pronamespace
    where namespace.nspname = 'public'
      and procedure.prosecdef
      and has_function_privilege('anon', procedure.oid, 'EXECUTE')
  ) then
    raise exception 'A public SECURITY DEFINER function remains executable by anon';
  end if;

  if exists (
    select 1
    from pg_proc procedure
    join pg_namespace namespace on namespace.oid = procedure.pronamespace
    where namespace.nspname = 'public'
      and procedure.prosecdef
      and not has_function_privilege('service_role', procedure.oid, 'EXECUTE')
  ) then
    raise exception 'A public SECURITY DEFINER function is unavailable to service_role';
  end if;

  if exists (
    select 1
    from pg_proc procedure
    join pg_namespace namespace on namespace.oid = procedure.pronamespace
    cross join lateral aclexplode(coalesce(procedure.proacl, acldefault('f', procedure.proowner))) privilege
    left join pg_roles grantee on grantee.oid = privilege.grantee
    where namespace.nspname = 'public'
      and procedure.prosecdef
      and privilege.privilege_type = 'EXECUTE'
      and privilege.grantee <> procedure.proowner
      and coalesce(grantee.rolname, 'PUBLIC') not in ('authenticated', 'service_role')
  ) then
    raise exception 'A public SECURITY DEFINER function grants EXECUTE to a role outside authenticated/service_role';
  end if;

  if exists (
    select 1
    from pg_proc procedure
    join pg_namespace namespace on namespace.oid = procedure.pronamespace
    where namespace.nspname = 'public'
      and procedure.prosecdef
      and not exists (
        select 1
        from unnest(coalesce(procedure.proconfig, array[]::text[])) setting
        where setting like 'search_path=%'
      )
  ) then
    raise exception 'A public SECURITY DEFINER function has no fixed search_path';
  end if;
end;
$$;

select procedure.oid::regprocedure::text function_name,
  exists(select 1 from aclexplode(coalesce(procedure.proacl, acldefault('f', procedure.proowner))) privilege
    join pg_roles role on role.oid=privilege.grantee
    where role.rolname='anon' and privilege.privilege_type='EXECUTE') direct_anon_execute,
  exists(select 1 from aclexplode(coalesce(procedure.proacl, acldefault('f', procedure.proowner))) privilege
    where privilege.grantee=0 and privilege.privilege_type='EXECUTE') direct_public_execute,
  has_function_privilege('anon', procedure.oid, 'EXECUTE') anon_execute,
  has_function_privilege('authenticated', procedure.oid, 'EXECUTE') authenticated_execute,
  has_function_privilege('service_role', procedure.oid, 'EXECUTE') service_role_execute,
  procedure.proconfig settings
from pg_proc procedure
join pg_namespace namespace on namespace.oid = procedure.pronamespace
where namespace.nspname = 'public'
  and procedure.prosecdef
order by function_name;

rollback;
