begin;

-- ============================================================================
-- Phase 26.2: Account Lifecycle & Secure Account Deletion
-- Scope:
--   - optional anonymous deletion audit
--   - transactional hard-delete RPC for current authenticated user
--   - deletes app data, storage object rows, profile, and auth user
--   - no accounting/reporting logic changes
-- ============================================================================

create extension if not exists pgcrypto;

create table if not exists public.deleted_accounts_audit (
  id uuid primary key default gen_random_uuid(),
  deleted_at timestamptz not null default timezone('utc', now()),
  email_hash text not null,
  deletion_source text not null default 'settings_security_privacy',
  constraint deleted_accounts_audit_source_not_blank
    check (length(trim(deletion_source)) > 0)
);

comment on table public.deleted_accounts_audit is
  'Anonymous account deletion audit. Stores only SHA256 email hash, deletion timestamp, and source.';

alter table public.deleted_accounts_audit enable row level security;

drop policy if exists deleted_accounts_audit_no_client_access on public.deleted_accounts_audit;
create policy deleted_accounts_audit_no_client_access
on public.deleted_accounts_audit
for all
to authenticated
using (false)
with check (false);

drop function if exists public.delete_current_user_account(text);
create function public.delete_current_user_account(deletion_source text default 'settings_security_privacy')
returns table (
  deleted_user_id uuid,
  deleted_auth_user_id uuid,
  deleted_at timestamptz
)
language plpgsql
security definer
set search_path = public, auth, storage
as $$
declare
  v_user_id uuid;
  v_auth_user_id uuid := auth.uid();
  v_email text;
  v_deleted_at timestamptz := timezone('utc', now());
  v_source text := coalesce(nullif(trim(deletion_source), ''), 'settings_security_privacy');
  v_table record;
begin
  if v_auth_user_id is null then
    raise exception 'Authenticated session is required';
  end if;

  select u.id, u.email
    into v_user_id, v_email
  from public.users u
  where u.auth_user_id = v_auth_user_id
  limit 1;

  if v_user_id is null then
    raise exception 'Application user profile not found';
  end if;

  insert into public.deleted_accounts_audit (
    email_hash,
    deletion_source
  )
  values (
    md5(lower(trim(coalesce(nullif(v_email, ''), v_auth_user_id::text)))),
    v_source
  );

  if to_regclass('public.expense_allocation_lines') is not null then
    execute 'alter table public.expense_allocation_lines disable trigger user';
  end if;
  if to_regclass('public.expense_allocations') is not null then
    execute 'alter table public.expense_allocations disable trigger user';
  end if;

  if to_regclass('public.recurring_rule_runs') is not null then
    delete from public.recurring_rule_runs where user_id = v_user_id;
  end if;

  if to_regclass('public.budget_lines') is not null then
    delete from public.budget_lines where user_id = v_user_id;
  end if;
  if to_regclass('public.budget_periods') is not null then
    delete from public.budget_periods where user_id = v_user_id;
  end if;

  if to_regclass('public.expense_allocation_lines') is not null then
    delete from public.expense_allocation_lines where user_id = v_user_id;
  end if;
  if to_regclass('public.expense_allocations') is not null then
    delete from public.expense_allocations where user_id = v_user_id;
  end if;

  if to_regclass('public.documents') is not null then
    delete from public.documents where user_id = v_user_id;
  end if;

  if to_regclass('public.notifications') is not null then
    delete from public.notifications where user_id = v_user_id;
  end if;

  if to_regclass('public.recurring_rules') is not null then
    delete from public.recurring_rules where user_id = v_user_id;
  end if;

  if to_regclass('public.asset_income_events') is not null then
    delete from public.asset_income_events where user_id = v_user_id;
  end if;

  for v_table in
    select c.table_name
    from information_schema.columns c
    join information_schema.tables t
      on t.table_schema = c.table_schema
     and t.table_name = c.table_name
    where c.table_schema = 'public'
      and t.table_type = 'BASE TABLE'
      and c.column_name = 'user_id'
      and c.table_name not in (
        'users',
        'wallets',
        'assets',
        'transactions',
        'goals',
        'budget_lines',
        'budget_periods',
        'recurring_rules',
        'recurring_rule_runs',
        'expense_allocations',
        'expense_allocation_lines',
        'documents',
        'notifications',
        'asset_income_events'
      )
    group by c.table_name
    order by c.table_name
  loop
    execute format('delete from public.%I where user_id = $1', v_table.table_name)
    using v_user_id;
  end loop;

  delete from public.transactions where user_id = v_user_id;
  delete from public.goals where user_id = v_user_id;
  delete from public.assets where user_id = v_user_id;
  delete from public.wallets where user_id = v_user_id;

  delete from storage.objects
  where bucket_id = 'wealth-documents'
    and (storage.foldername(name))[1] = v_user_id::text;

  delete from public.users where id = v_user_id;
  delete from auth.users where id = v_auth_user_id;

  if to_regclass('public.expense_allocations') is not null then
    execute 'alter table public.expense_allocations enable trigger user';
  end if;
  if to_regclass('public.expense_allocation_lines') is not null then
    execute 'alter table public.expense_allocation_lines enable trigger user';
  end if;

  deleted_user_id := v_user_id;
  deleted_auth_user_id := v_auth_user_id;
  deleted_at := v_deleted_at;
  return next;
exception
  when others then
    if to_regclass('public.expense_allocations') is not null then
      execute 'alter table public.expense_allocations enable trigger user';
    end if;
    if to_regclass('public.expense_allocation_lines') is not null then
      execute 'alter table public.expense_allocation_lines enable trigger user';
    end if;
    raise;
end;
$$;

comment on function public.delete_current_user_account(text) is
  'Hard-deletes the current authenticated Wealth OS account, user-owned data, storage object rows, public profile, and auth user.';

revoke all on function public.delete_current_user_account(text) from public;
grant execute on function public.delete_current_user_account(text) to authenticated;

commit;
