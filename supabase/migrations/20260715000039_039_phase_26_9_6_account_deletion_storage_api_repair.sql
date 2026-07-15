begin;

-- ============================================================================
-- Phase 26.9.6: Account Deletion Storage API Repair
-- Scope:
--   - recreates delete_current_user_account without direct storage table deletes
--   - storage files must be removed by the Supabase Storage API before this RPC
--   - no OTP, magic link, or email verification dependency
-- ============================================================================

drop function if exists public.delete_current_user_account(text);
create function public.delete_current_user_account(deletion_source text default 'settings_security_privacy')
returns table (
  deleted_user_id uuid,
  deleted_auth_user_id uuid,
  deleted_at timestamptz
)
language plpgsql
security definer
set search_path = public, auth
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

  if to_regclass('public.deleted_accounts_audit') is not null then
    insert into public.deleted_accounts_audit (
      email_hash,
      deletion_source
    )
    values (
      case
        when nullif(trim(coalesce(v_email, '')), '') is null then null
        else md5(lower(trim(v_email)))
      end,
      v_source
    );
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
  delete from public.users where id = v_user_id;
  delete from auth.users where id = v_auth_user_id;

  deleted_user_id := v_user_id;
  deleted_auth_user_id := v_auth_user_id;
  deleted_at := v_deleted_at;
  return next;
end;
$$;

comment on function public.delete_current_user_account(text) is
  'Hard-deletes the current authenticated Wealth OS account after storage files have been removed through the Supabase Storage API.';

revoke all on function public.delete_current_user_account(text) from public;
grant execute on function public.delete_current_user_account(text) to authenticated;

commit;
