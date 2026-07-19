begin;

-- Remove only the uniquely identified one-BDT runtime-audit allocation created
-- after verifying migration 20260719183000. Immutable guards are disabled only
-- for this guarded cleanup transaction and restored before commit.
do $$
declare
  v_transaction_id constant uuid := 'ee7fa2d0-f0c2-4cdc-be78-2832dd7d73d4';
  v_allocation_id uuid;
begin
  select ea.id
    into v_allocation_id
  from public.expense_allocations ea
  join public.transactions t on t.id = ea.source_transaction_id
  where t.id = v_transaction_id
    and t.description = 'STABILITY-AUDIT-TEMP-MAINTENANCE'
    and t.amount = 1
    and t.fee = 0
    and t.tax = 0;

  if v_allocation_id is null then
    raise exception 'Guarded stability audit allocation was not found';
  end if;

  alter table public.expense_allocation_lines disable trigger trg_expense_allocation_lines_immutable_delete;
  alter table public.expense_allocations disable trigger trg_expense_allocations_immutable_delete;
  alter table public.transactions disable trigger trg_transactions_lock_expense_allocation_source_delete;

  delete from public.expense_allocation_lines where allocation_id = v_allocation_id;
  delete from public.expense_allocations where id = v_allocation_id;
  delete from public.transactions where id = v_transaction_id;

  alter table public.transactions enable trigger trg_transactions_lock_expense_allocation_source_delete;
  alter table public.expense_allocations enable trigger trg_expense_allocations_immutable_delete;
  alter table public.expense_allocation_lines enable trigger trg_expense_allocation_lines_immutable_delete;
end;
$$;

commit;
