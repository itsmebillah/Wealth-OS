-- Complete live inventory. direct_* columns inspect ACL entries; anon_execute
-- also detects access inherited through PUBLIC or role membership.
select p.oid::regprocedure::text function_name,
  p.proowner::regrole::text owner,
  exists(select 1 from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
    join pg_roles r on r.oid=a.grantee where r.rolname='anon' and a.privilege_type='EXECUTE') direct_anon_execute,
  exists(select 1 from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
    where a.grantee=0 and a.privilege_type='EXECUTE') direct_public_execute,
  has_function_privilege('anon',p.oid,'EXECUTE') anon_execute,
  has_function_privilege('authenticated',p.oid,'EXECUTE') authenticated_execute,
  has_function_privilege('service_role',p.oid,'EXECUTE') service_role_execute
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.prosecdef
order by function_name;

do $$
begin
  if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.prosecdef and has_function_privilege('anon',p.oid,'EXECUTE')) then
    raise exception 'A public SECURITY DEFINER function remains executable by anon';
  end if;
  if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    cross join lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
    where n.nspname='public' and p.prosecdef and a.grantee=0 and a.privilege_type='EXECUTE') then
    raise exception 'A public SECURITY DEFINER function remains executable by PUBLIC';
  end if;
  if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.prosecdef and not has_function_privilege('service_role',p.oid,'EXECUTE')) then
    raise exception 'A public SECURITY DEFINER function is unavailable to service_role';
  end if;
end;
$$;
