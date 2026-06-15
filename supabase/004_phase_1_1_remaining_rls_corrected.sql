begin;

-- ============================================================================
-- Phase 1.1: Remaining user-owned table RLS
-- Verified live schema:
--   asset_notes(id, asset_id, note_text, created_at)
--   documents(id, asset_id, file_name, file_url, document_type, notes, created_at)
--   goal_contributions(id, goal_id, amount, contribution_date, created_at)
--   notifications(id, title, message, is_read, created_at)
--   recurring_rules(id, name, transaction_type, amount, frequency, next_run, is_active, created_at)
--
-- Ownership strategy:
--   asset_notes         -> via assets.user_id
--   documents           -> via assets.user_id
--   goal_contributions  -> via goals.user_id
--   notifications       -> add direct user_id
--   recurring_rules     -> add direct user_id
-- ============================================================================

-- --------------------------------------------------------------------------
-- Direct ownership columns required where no parent ownership exists.
-- These tables cannot enforce RLS safely without an explicit user link.
-- --------------------------------------------------------------------------
alter table if exists public.notifications
  add column if not exists user_id uuid references public.users(id) on delete cascade;

alter table if exists public.recurring_rules
  add column if not exists user_id uuid references public.users(id) on delete cascade;

create index if not exists idx_notifications_user_id
  on public.notifications(user_id);

create index if not exists idx_recurring_rules_user_id
  on public.recurring_rules(user_id);

-- Helpful parent-link indexes for policy evaluation.
create index if not exists idx_asset_notes_asset_id
  on public.asset_notes(asset_id);

create index if not exists idx_documents_asset_id
  on public.documents(asset_id);

create index if not exists idx_goal_contributions_goal_id
  on public.goal_contributions(goal_id);

-- --------------------------------------------------------------------------
-- Enable RLS
-- --------------------------------------------------------------------------
alter table if exists public.asset_notes enable row level security;
alter table if exists public.documents enable row level security;
alter table if exists public.goal_contributions enable row level security;
alter table if exists public.notifications enable row level security;
alter table if exists public.recurring_rules enable row level security;

-- --------------------------------------------------------------------------
-- asset_notes
-- Ownership enforced through asset_id -> assets.user_id
-- --------------------------------------------------------------------------
drop policy if exists asset_notes_select_own on public.asset_notes;
create policy asset_notes_select_own
on public.asset_notes
for select
to authenticated
using (
  exists (
    select 1
    from public.assets a
    where a.id = asset_notes.asset_id
      and a.user_id = public.current_app_user_id()
  )
);

drop policy if exists asset_notes_insert_own on public.asset_notes;
create policy asset_notes_insert_own
on public.asset_notes
for insert
to authenticated
with check (
  exists (
    select 1
    from public.assets a
    where a.id = asset_notes.asset_id
      and a.user_id = public.current_app_user_id()
  )
);

drop policy if exists asset_notes_update_own on public.asset_notes;
create policy asset_notes_update_own
on public.asset_notes
for update
to authenticated
using (
  exists (
    select 1
    from public.assets a
    where a.id = asset_notes.asset_id
      and a.user_id = public.current_app_user_id()
  )
)
with check (
  exists (
    select 1
    from public.assets a
    where a.id = asset_notes.asset_id
      and a.user_id = public.current_app_user_id()
  )
);

drop policy if exists asset_notes_delete_own on public.asset_notes;
create policy asset_notes_delete_own
on public.asset_notes
for delete
to authenticated
using (
  exists (
    select 1
    from public.assets a
    where a.id = asset_notes.asset_id
      and a.user_id = public.current_app_user_id()
  )
);

-- --------------------------------------------------------------------------
-- documents
-- Ownership enforced through asset_id -> assets.user_id
-- --------------------------------------------------------------------------
drop policy if exists documents_select_own on public.documents;
create policy documents_select_own
on public.documents
for select
to authenticated
using (
  exists (
    select 1
    from public.assets a
    where a.id = documents.asset_id
      and a.user_id = public.current_app_user_id()
  )
);

drop policy if exists documents_insert_own on public.documents;
create policy documents_insert_own
on public.documents
for insert
to authenticated
with check (
  exists (
    select 1
    from public.assets a
    where a.id = documents.asset_id
      and a.user_id = public.current_app_user_id()
  )
);

drop policy if exists documents_update_own on public.documents;
create policy documents_update_own
on public.documents
for update
to authenticated
using (
  exists (
    select 1
    from public.assets a
    where a.id = documents.asset_id
      and a.user_id = public.current_app_user_id()
  )
)
with check (
  exists (
    select 1
    from public.assets a
    where a.id = documents.asset_id
      and a.user_id = public.current_app_user_id()
  )
);

drop policy if exists documents_delete_own on public.documents;
create policy documents_delete_own
on public.documents
for delete
to authenticated
using (
  exists (
    select 1
    from public.assets a
    where a.id = documents.asset_id
      and a.user_id = public.current_app_user_id()
  )
);

-- --------------------------------------------------------------------------
-- goal_contributions
-- Ownership enforced through goal_id -> goals.user_id
-- --------------------------------------------------------------------------
drop policy if exists goal_contributions_select_own on public.goal_contributions;
create policy goal_contributions_select_own
on public.goal_contributions
for select
to authenticated
using (
  exists (
    select 1
    from public.goals g
    where g.id = goal_contributions.goal_id
      and g.user_id = public.current_app_user_id()
  )
);

drop policy if exists goal_contributions_insert_own on public.goal_contributions;
create policy goal_contributions_insert_own
on public.goal_contributions
for insert
to authenticated
with check (
  exists (
    select 1
    from public.goals g
    where g.id = goal_contributions.goal_id
      and g.user_id = public.current_app_user_id()
  )
);

drop policy if exists goal_contributions_update_own on public.goal_contributions;
create policy goal_contributions_update_own
on public.goal_contributions
for update
to authenticated
using (
  exists (
    select 1
    from public.goals g
    where g.id = goal_contributions.goal_id
      and g.user_id = public.current_app_user_id()
  )
)
with check (
  exists (
    select 1
    from public.goals g
    where g.id = goal_contributions.goal_id
      and g.user_id = public.current_app_user_id()
  )
);

drop policy if exists goal_contributions_delete_own on public.goal_contributions;
create policy goal_contributions_delete_own
on public.goal_contributions
for delete
to authenticated
using (
  exists (
    select 1
    from public.goals g
    where g.id = goal_contributions.goal_id
      and g.user_id = public.current_app_user_id()
  )
);

-- --------------------------------------------------------------------------
-- notifications
-- Requires direct user ownership because the live schema has no parent link.
-- Existing rows with null user_id will be inaccessible until backfilled.
-- --------------------------------------------------------------------------
drop policy if exists notifications_select_own on public.notifications;
create policy notifications_select_own
on public.notifications
for select
to authenticated
using (user_id = public.current_app_user_id());

drop policy if exists notifications_insert_own on public.notifications;
create policy notifications_insert_own
on public.notifications
for insert
to authenticated
with check (user_id = public.current_app_user_id());

drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own
on public.notifications
for update
to authenticated
using (user_id = public.current_app_user_id())
with check (user_id = public.current_app_user_id());

drop policy if exists notifications_delete_own on public.notifications;
create policy notifications_delete_own
on public.notifications
for delete
to authenticated
using (user_id = public.current_app_user_id());

-- --------------------------------------------------------------------------
-- recurring_rules
-- Requires direct user ownership because the live schema has no parent link.
-- Existing rows with null user_id will be inaccessible until backfilled.
-- --------------------------------------------------------------------------
drop policy if exists recurring_rules_select_own on public.recurring_rules;
create policy recurring_rules_select_own
on public.recurring_rules
for select
to authenticated
using (user_id = public.current_app_user_id());

drop policy if exists recurring_rules_insert_own on public.recurring_rules;
create policy recurring_rules_insert_own
on public.recurring_rules
for insert
to authenticated
with check (user_id = public.current_app_user_id());

drop policy if exists recurring_rules_update_own on public.recurring_rules;
create policy recurring_rules_update_own
on public.recurring_rules
for update
to authenticated
using (user_id = public.current_app_user_id())
with check (user_id = public.current_app_user_id());

drop policy if exists recurring_rules_delete_own on public.recurring_rules;
create policy recurring_rules_delete_own
on public.recurring_rules
for delete
to authenticated
using (user_id = public.current_app_user_id());

commit;
