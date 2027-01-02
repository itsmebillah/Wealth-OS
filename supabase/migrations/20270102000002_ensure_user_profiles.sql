-- Every auth user gets a public.users row, which goals RLS depends on.
begin;
create or replace function public.ensure_app_user_profile()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.users (auth_user_id, full_name, email, theme, status)
  values (new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), nullif(split_part(new.email, '@', 1), ''), 'User'),
    new.email, 'dark', 'active')
  on conflict do nothing;
  return new;
exception when others then
  raise warning 'profile creation failed: %', sqlerrm;
  return new;
end $$;
revoke all on function public.ensure_app_user_profile() from public;
drop trigger if exists trg_auth_user_profile on auth.users;
create trigger trg_auth_user_profile after insert on auth.users
for each row execute function public.ensure_app_user_profile();

insert into public.users (auth_user_id, full_name, email, theme, status)
select a.id,
  coalesce(nullif(trim(a.raw_user_meta_data->>'full_name'), ''), nullif(split_part(a.email, '@', 1), ''), 'User'),
  a.email, 'dark', 'active'
from auth.users a
where not exists (select 1 from public.users u where u.auth_user_id = a.id)
on conflict do nothing;
commit;
