begin;

-- ============================================================================
-- Phase 1.1: Remaining user-owned table RLS
-- Scope: asset_notes, goal_contributions, notifications, recurring_rules,
--        documents
-- Note: none of these user-owned tables should remain unrestricted.
-- ============================================================================

-- Add explicit ownership columns where missing.
alter table if exists public.asset_notes
  add column if not exists user_id uuid references public.users(id) on delete cascade;

alter table if exists public.goal_contributions
  add column if not exists user_id uuid references public.users(id) on delete cascade;

alter table if exists public.notifications
  add column if not exists user_id uuid references public.users(id) on delete cascade;

alter table if exists public.recurring_rules
  add column if not exists user_id uuid references public.users(id) on delete cascade;

alter table if exists public.documents
  add column if not exists user_id uuid references public.users(id) on delete cascade;

-- Backfill ownership from parent rows where possible.
update public.asset_notes an
set user_id = a.user_id
from public.assets a
where an.user_id is null
  and an.asset_id = a.id;

update public.goal_contributions gc
set user_id = g.user_id
from public.goals g
where gc.user_id is null
  and gc.goal_id = g.id;

update public.documents d
set user_id = a.user_id
from public.assets a
where d.user_id is null
  and d.asset_id is not null
  and d.asset_id = a.id;

update public.recurring_rules rr
set user_id = w.user_id
from public.wallets w
where rr.user_id is null
  and rr.wallet_id is not null
  and rr.wallet_id = w.id;

update public.recurring_rules rr
set user_id = a.user_id
from public.assets a
where rr.user_id is null
  and rr.asset_id is not null
  and rr.asset_id = a.id;

-- Enable RLS.
alter table if exists public.asset_notes enable row level security;
alter table if exists public.goal_contributions enable row level security;
alter table if exists public.notifications enable row level security;
alter table if exists public.recurring_rules enable row level security;
alter table if exists public.documents enable row level security;

-- asset_notes
do $$
begin
  if to_regclass('public.asset_notes') is not null then
    execute 'drop policy if exists asset_notes_select_own on public.asset_notes';
    execute 'create policy asset_notes_select_own
      on public.asset_notes
      for select
      to authenticated
      using (
        user_id = public.current_app_user_id()
        and exists (
          select 1
          from public.assets a
          where a.id = asset_id
            and a.user_id = user_id
        )
      )';

    execute 'drop policy if exists asset_notes_insert_own on public.asset_notes';
    execute 'create policy asset_notes_insert_own
      on public.asset_notes
      for insert
      to authenticated
      with check (
        user_id = public.current_app_user_id()
        and exists (
          select 1
          from public.assets a
          where a.id = asset_id
            and a.user_id = user_id
        )
      )';

    execute 'drop policy if exists asset_notes_update_own on public.asset_notes';
    execute 'create policy asset_notes_update_own
      on public.asset_notes
      for update
      to authenticated
      using (
        user_id = public.current_app_user_id()
        and exists (
          select 1
          from public.assets a
          where a.id = asset_id
            and a.user_id = user_id
        )
      )
      with check (
        user_id = public.current_app_user_id()
        and exists (
          select 1
          from public.assets a
          where a.id = asset_id
            and a.user_id = user_id
        )
      )';

    execute 'drop policy if exists asset_notes_delete_own on public.asset_notes';
    execute 'create policy asset_notes_delete_own
      on public.asset_notes
      for delete
      to authenticated
      using (
        user_id = public.current_app_user_id()
        and exists (
          select 1
          from public.assets a
          where a.id = asset_id
            and a.user_id = user_id
        )
      )';
  end if;
end $$;

-- goal_contributions
do $$
begin
  if to_regclass('public.goal_contributions') is not null then
    execute 'drop policy if exists goal_contributions_select_own on public.goal_contributions';
    execute 'create policy goal_contributions_select_own
      on public.goal_contributions
      for select
      to authenticated
      using (
        user_id = public.current_app_user_id()
        and exists (
          select 1
          from public.goals g
          where g.id = goal_id
            and g.user_id = user_id
        )
      )';

    execute 'drop policy if exists goal_contributions_insert_own on public.goal_contributions';
    execute 'create policy goal_contributions_insert_own
      on public.goal_contributions
      for insert
      to authenticated
      with check (
        user_id = public.current_app_user_id()
        and exists (
          select 1
          from public.goals g
          where g.id = goal_id
            and g.user_id = user_id
        )
      )';

    execute 'drop policy if exists goal_contributions_update_own on public.goal_contributions';
    execute 'create policy goal_contributions_update_own
      on public.goal_contributions
      for update
      to authenticated
      using (
        user_id = public.current_app_user_id()
        and exists (
          select 1
          from public.goals g
          where g.id = goal_id
            and g.user_id = user_id
        )
      )
      with check (
        user_id = public.current_app_user_id()
        and exists (
          select 1
          from public.goals g
          where g.id = goal_id
            and g.user_id = user_id
        )
      )';

    execute 'drop policy if exists goal_contributions_delete_own on public.goal_contributions';
    execute 'create policy goal_contributions_delete_own
      on public.goal_contributions
      for delete
      to authenticated
      using (
        user_id = public.current_app_user_id()
        and exists (
          select 1
          from public.goals g
          where g.id = goal_id
            and g.user_id = user_id
        )
      )';
  end if;
end $$;

-- notifications
do $$
begin
  if to_regclass('public.notifications') is not null then
    execute 'drop policy if exists notifications_select_own on public.notifications';
    execute 'create policy notifications_select_own
      on public.notifications
      for select
      to authenticated
      using (user_id = public.current_app_user_id())';

    execute 'drop policy if exists notifications_insert_own on public.notifications';
    execute 'create policy notifications_insert_own
      on public.notifications
      for insert
      to authenticated
      with check (user_id = public.current_app_user_id())';

    execute 'drop policy if exists notifications_update_own on public.notifications';
    execute 'create policy notifications_update_own
      on public.notifications
      for update
      to authenticated
      using (user_id = public.current_app_user_id())
      with check (user_id = public.current_app_user_id())';

    execute 'drop policy if exists notifications_delete_own on public.notifications';
    execute 'create policy notifications_delete_own
      on public.notifications
      for delete
      to authenticated
      using (user_id = public.current_app_user_id())';
  end if;
end $$;

-- recurring_rules
do $$
begin
  if to_regclass('public.recurring_rules') is not null then
    execute 'drop policy if exists recurring_rules_select_own on public.recurring_rules';
    execute 'create policy recurring_rules_select_own
      on public.recurring_rules
      for select
      to authenticated
      using (
        user_id = public.current_app_user_id()
        and (wallet_id is null or exists (
          select 1
          from public.wallets w
          where w.id = wallet_id
            and w.user_id = user_id
        ))
        and (asset_id is null or exists (
          select 1
          from public.assets a
          where a.id = asset_id
            and a.user_id = user_id
        ))
      )';

    execute 'drop policy if exists recurring_rules_insert_own on public.recurring_rules';
    execute 'create policy recurring_rules_insert_own
      on public.recurring_rules
      for insert
      to authenticated
      with check (
        user_id = public.current_app_user_id()
        and (wallet_id is null or exists (
          select 1
          from public.wallets w
          where w.id = wallet_id
            and w.user_id = user_id
        ))
        and (asset_id is null or exists (
          select 1
          from public.assets a
          where a.id = asset_id
            and a.user_id = user_id
        ))
      )';

    execute 'drop policy if exists recurring_rules_update_own on public.recurring_rules';
    execute 'create policy recurring_rules_update_own
      on public.recurring_rules
      for update
      to authenticated
      using (
        user_id = public.current_app_user_id()
        and (wallet_id is null or exists (
          select 1
          from public.wallets w
          where w.id = wallet_id
            and w.user_id = user_id
        ))
        and (asset_id is null or exists (
          select 1
          from public.assets a
          where a.id = asset_id
            and a.user_id = user_id
        ))
      )
      with check (
        user_id = public.current_app_user_id()
        and (wallet_id is null or exists (
          select 1
          from public.wallets w
          where w.id = wallet_id
            and w.user_id = user_id
        ))
        and (asset_id is null or exists (
          select 1
          from public.assets a
          where a.id = asset_id
            and a.user_id = user_id
        ))
      )';

    execute 'drop policy if exists recurring_rules_delete_own on public.recurring_rules';
    execute 'create policy recurring_rules_delete_own
      on public.recurring_rules
      for delete
      to authenticated
      using (
        user_id = public.current_app_user_id()
        and (wallet_id is null or exists (
          select 1
          from public.wallets w
          where w.id = wallet_id
            and w.user_id = user_id
        ))
        and (asset_id is null or exists (
          select 1
          from public.assets a
          where a.id = asset_id
            and a.user_id = user_id
        ))
      )';
  end if;
end $$;

-- documents
do $$
begin
  if to_regclass('public.documents') is not null then
    execute 'drop policy if exists documents_select_own on public.documents';
    execute 'create policy documents_select_own
      on public.documents
      for select
      to authenticated
      using (
        user_id = public.current_app_user_id()
        and (asset_id is null or exists (
          select 1
          from public.assets a
          where a.id = asset_id
            and a.user_id = user_id
        ))
      )';

    execute 'drop policy if exists documents_insert_own on public.documents';
    execute 'create policy documents_insert_own
      on public.documents
      for insert
      to authenticated
      with check (
        user_id = public.current_app_user_id()
        and (asset_id is null or exists (
          select 1
          from public.assets a
          where a.id = asset_id
            and a.user_id = user_id
        ))
      )';

    execute 'drop policy if exists documents_update_own on public.documents';
    execute 'create policy documents_update_own
      on public.documents
      for update
      to authenticated
      using (
        user_id = public.current_app_user_id()
        and (asset_id is null or exists (
          select 1
          from public.assets a
          where a.id = asset_id
            and a.user_id = user_id
        ))
      )
      with check (
        user_id = public.current_app_user_id()
        and (asset_id is null or exists (
          select 1
          from public.assets a
          where a.id = asset_id
            and a.user_id = user_id
        ))
      )';

    execute 'drop policy if exists documents_delete_own on public.documents';
    execute 'create policy documents_delete_own
      on public.documents
      for delete
      to authenticated
      using (
        user_id = public.current_app_user_id()
        and (asset_id is null or exists (
          select 1
          from public.assets a
          where a.id = asset_id
            and a.user_id = user_id
        ))
      )';
  end if;
end $$;

commit;
