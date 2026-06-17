begin;

-- ============================================================================
-- Phase 12.0.1: Allocation source transaction locking
-- Scope:
--   - prevents accounting drift on transactions referenced by
--     expense_allocations.source_transaction_id
--   - blocks deletion of allocated source transactions
--   - allows only note-like metadata edits on referenced source transactions
--     using the columns that actually exist today: description, reference_no
-- ============================================================================

create or replace function public.prevent_expense_allocation_source_transaction_drift()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    if exists (
      select 1
      from public.expense_allocations ea
      where ea.source_transaction_id = old.id
    ) then
      raise exception 'transaction % is locked because it is referenced by an expense allocation and cannot be deleted', old.id;
    end if;

    return old;
  end if;

  if exists (
    select 1
    from public.expense_allocations ea
    where ea.source_transaction_id = old.id
  ) then
    if new.user_id is distinct from old.user_id
       or new.legacy_transaction_id is distinct from old.legacy_transaction_id
       or new.wallet_id is distinct from old.wallet_id
       or new.to_wallet_id is distinct from old.to_wallet_id
       or new.asset_id is distinct from old.asset_id
       or new.transaction_date is distinct from old.transaction_date
       or new.transaction_type is distinct from old.transaction_type
       or new.amount is distinct from old.amount
       or new.quantity is distinct from old.quantity
       or new.unit_price is distinct from old.unit_price
       or new.fee is distinct from old.fee
       or new.tax is distinct from old.tax
       or new.created_at is distinct from old.created_at then
      raise exception 'transaction % is locked by expense allocation; only description and reference_no may be edited', old.id;
    end if;
  end if;

  return new;
end;
$$;

comment on function public.prevent_expense_allocation_source_transaction_drift() is
  'Locks transactions referenced by expense_allocations against accounting-field updates and deletion. Only description and reference_no remain editable.';

drop trigger if exists trg_transactions_lock_expense_allocation_source_update on public.transactions;
create trigger trg_transactions_lock_expense_allocation_source_update
before update on public.transactions
for each row execute function public.prevent_expense_allocation_source_transaction_drift();

drop trigger if exists trg_transactions_lock_expense_allocation_source_delete on public.transactions;
create trigger trg_transactions_lock_expense_allocation_source_delete
before delete on public.transactions
for each row execute function public.prevent_expense_allocation_source_transaction_drift();

commit;

-- Verification SQL
-- 1. Confirm function + triggers exist
-- select routine_name
-- from information_schema.routines
-- where routine_schema = 'public'
--   and routine_name = 'prevent_expense_allocation_source_transaction_drift';
--
-- select tgname
-- from pg_trigger
-- where tgrelid = 'public.transactions'::regclass
--   and not tgisinternal
--   and tgname in (
--     'trg_transactions_lock_expense_allocation_source_update',
--     'trg_transactions_lock_expense_allocation_source_delete'
--   )
-- order by tgname;
--
-- 2. Confirm referenced source transactions are visible
-- select
--   ea.id as allocation_id,
--   ea.source_transaction_id,
--   t.transaction_type,
--   t.transaction_date,
--   t.amount,
--   t.fee,
--   t.tax
-- from public.expense_allocations ea
-- join public.transactions t
--   on t.id = ea.source_transaction_id
-- order by ea.created_at desc
-- limit 20;
--
-- 3. Manual enforcement checks
-- begin;
--   update public.transactions
--   set amount = amount + 1
--   where id = (
--     select source_transaction_id
--     from public.expense_allocations
--     limit 1
--   );
-- rollback;
--
-- begin;
--   update public.transactions
--   set description = coalesce(description, '') || ' note'
--   where id = (
--     select source_transaction_id
--     from public.expense_allocations
--     limit 1
--   );
-- rollback;
--
-- begin;
--   delete from public.transactions
--   where id = (
--     select source_transaction_id
--     from public.expense_allocations
--     limit 1
--   );
-- rollback;
--
-- Rollback plan
-- drop trigger if exists trg_transactions_lock_expense_allocation_source_update on public.transactions;
-- drop trigger if exists trg_transactions_lock_expense_allocation_source_delete on public.transactions;
-- drop function if exists public.prevent_expense_allocation_source_transaction_drift();
