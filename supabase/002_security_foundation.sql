begin;

-- ============================================================================
-- Phase 1: Security foundation
-- Scope: RLS, ownership policies, user isolation, integrity triggers
-- ============================================================================

-- Helper that resolves the current application user from auth.users -> public.users
create or replace function public.current_app_user_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select u.id
  from public.users u
  where u.auth_user_id = auth.uid()
  limit 1;
$$;

comment on function public.current_app_user_id() is
  'Returns the current authenticated application user id from public.users.';

revoke all on function public.current_app_user_id() from public;
grant execute on function public.current_app_user_id() to authenticated;

-- Validate cross-table ownership for transaction relationships.
create or replace function public.enforce_transaction_ownership()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  wallet_owner uuid;
  to_wallet_owner uuid;
  asset_owner uuid;
begin
  if new.user_id is null then
    raise exception 'transactions.user_id is required';
  end if;

  if new.transaction_type = 'transfer' and new.to_wallet_id is null then
    raise exception 'transfer transactions require to_wallet_id';
  end if;

  if new.transaction_type <> 'transfer' and new.to_wallet_id is not null then
    raise exception 'to_wallet_id is only allowed for transfer transactions';
  end if;

  if new.wallet_id is not null then
    select w.user_id into wallet_owner
    from public.wallets w
    where w.id = new.wallet_id;

    if wallet_owner is null then
      raise exception 'wallet_id % does not exist', new.wallet_id;
    end if;

    if wallet_owner <> new.user_id then
      raise exception 'wallet_id % does not belong to user %', new.wallet_id, new.user_id;
    end if;
  end if;

  if new.to_wallet_id is not null then
    select w.user_id into to_wallet_owner
    from public.wallets w
    where w.id = new.to_wallet_id;

    if to_wallet_owner is null then
      raise exception 'to_wallet_id % does not exist', new.to_wallet_id;
    end if;

    if to_wallet_owner <> new.user_id then
      raise exception 'to_wallet_id % does not belong to user %', new.to_wallet_id, new.user_id;
    end if;
  end if;

  if new.asset_id is not null then
    select a.user_id into asset_owner
    from public.assets a
    where a.id = new.asset_id;

    if asset_owner is null then
      raise exception 'asset_id % does not exist', new.asset_id;
    end if;

    if asset_owner <> new.user_id then
      raise exception 'asset_id % does not belong to user %', new.asset_id, new.user_id;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_transactions_enforce_ownership on public.transactions;
create trigger trg_transactions_enforce_ownership
before insert or update on public.transactions
for each row execute function public.enforce_transaction_ownership();

-- Enable RLS on every core table.
alter table public.users enable row level security;
alter table public.asset_categories enable row level security;
alter table public.wallets enable row level security;
alter table public.assets enable row level security;
alter table public.transactions enable row level security;
alter table public.goals enable row level security;

-- users
drop policy if exists users_select_own on public.users;
create policy users_select_own
on public.users
for select
to authenticated
using (auth.uid() = auth_user_id);

drop policy if exists users_insert_self on public.users;
create policy users_insert_self
on public.users
for insert
to authenticated
with check (
  auth.uid() = auth_user_id
  and status <> 'inactive'
);

drop policy if exists users_update_own on public.users;
create policy users_update_own
on public.users
for update
to authenticated
using (auth.uid() = auth_user_id)
with check (auth.uid() = auth_user_id);

-- asset_categories
drop policy if exists asset_categories_select_authenticated on public.asset_categories;
create policy asset_categories_select_authenticated
on public.asset_categories
for select
to authenticated
using (true);

-- wallets
drop policy if exists wallets_select_own on public.wallets;
create policy wallets_select_own
on public.wallets
for select
to authenticated
using (user_id = public.current_app_user_id());

drop policy if exists wallets_insert_own on public.wallets;
create policy wallets_insert_own
on public.wallets
for insert
to authenticated
with check (user_id = public.current_app_user_id());

drop policy if exists wallets_update_own on public.wallets;
create policy wallets_update_own
on public.wallets
for update
to authenticated
using (user_id = public.current_app_user_id())
with check (user_id = public.current_app_user_id());

drop policy if exists wallets_delete_own on public.wallets;
create policy wallets_delete_own
on public.wallets
for delete
to authenticated
using (user_id = public.current_app_user_id());

-- assets
drop policy if exists assets_select_own on public.assets;
create policy assets_select_own
on public.assets
for select
to authenticated
using (user_id = public.current_app_user_id());

drop policy if exists assets_insert_own on public.assets;
create policy assets_insert_own
on public.assets
for insert
to authenticated
with check (user_id = public.current_app_user_id());

drop policy if exists assets_update_own on public.assets;
create policy assets_update_own
on public.assets
for update
to authenticated
using (user_id = public.current_app_user_id())
with check (user_id = public.current_app_user_id());

drop policy if exists assets_delete_own on public.assets;
create policy assets_delete_own
on public.assets
for delete
to authenticated
using (user_id = public.current_app_user_id());

-- transactions
drop policy if exists transactions_select_own on public.transactions;
create policy transactions_select_own
on public.transactions
for select
to authenticated
using (user_id = public.current_app_user_id());

drop policy if exists transactions_insert_own on public.transactions;
create policy transactions_insert_own
on public.transactions
for insert
to authenticated
with check (user_id = public.current_app_user_id());

drop policy if exists transactions_update_own on public.transactions;
create policy transactions_update_own
on public.transactions
for update
to authenticated
using (user_id = public.current_app_user_id())
with check (user_id = public.current_app_user_id());

drop policy if exists transactions_delete_own on public.transactions;
create policy transactions_delete_own
on public.transactions
for delete
to authenticated
using (user_id = public.current_app_user_id());

-- goals
drop policy if exists goals_select_own on public.goals;
create policy goals_select_own
on public.goals
for select
to authenticated
using (user_id = public.current_app_user_id());

drop policy if exists goals_insert_own on public.goals;
create policy goals_insert_own
on public.goals
for insert
to authenticated
with check (user_id = public.current_app_user_id());

drop policy if exists goals_update_own on public.goals;
create policy goals_update_own
on public.goals
for update
to authenticated
using (user_id = public.current_app_user_id())
with check (user_id = public.current_app_user_id());

drop policy if exists goals_delete_own on public.goals;
create policy goals_delete_own
on public.goals
for delete
to authenticated
using (user_id = public.current_app_user_id());

commit;
