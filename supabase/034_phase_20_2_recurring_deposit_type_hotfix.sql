begin;

-- ============================================================================
-- Phase 20.2: Recurring Deposit Transaction Type Hotfix
-- Scope:
--   - aligns recurring rule validation with canonical Wealth OS transaction types
--   - ensures deposit/income/expense/transfer workflows are accepted
--   - does not recreate recurring_rules or transactions
-- ============================================================================

do $$
begin
  if to_regclass('public.recurring_rules') is null then
    raise exception 'Phase 20.2 requires public.recurring_rules';
  end if;

  if not exists (
    select 1
    from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public'
      and t.typname = 'transaction_type'
  ) then
    raise exception 'Phase 20.2 requires public.transaction_type';
  end if;

  alter type public.transaction_type add value if not exists 'deposit';
  alter type public.transaction_type add value if not exists 'withdrawal';
  alter type public.transaction_type add value if not exists 'transfer';
  alter type public.transaction_type add value if not exists 'buy';
  alter type public.transaction_type add value if not exists 'sell';
  alter type public.transaction_type add value if not exists 'dividend';
  alter type public.transaction_type add value if not exists 'interest';
  alter type public.transaction_type add value if not exists 'expense';
  alter type public.transaction_type add value if not exists 'income';
  alter type public.transaction_type add value if not exists 'maintenance_fee';
  alter type public.transaction_type add value if not exists 'profit';
  alter type public.transaction_type add value if not exists 'adjustment';
  alter type public.transaction_type add value if not exists 'valuation_update';
  alter type public.transaction_type add value if not exists 'bonus_share';
  alter type public.transaction_type add value if not exists 'rights_share';
  alter type public.transaction_type add value if not exists 'asset_purchase';
  alter type public.transaction_type add value if not exists 'asset_sale';
end $$;

create or replace function public.is_supported_recurring_transaction_type(p_transaction_type text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select lower(trim(coalesce(p_transaction_type, ''))) in (
    'deposit',
    'withdrawal',
    'transfer',
    'buy',
    'sell',
    'dividend',
    'interest',
    'expense',
    'income',
    'maintenance_fee',
    'profit',
    'adjustment',
    'valuation_update',
    'bonus_share',
    'rights_share',
    'asset_purchase',
    'asset_sale'
  );
$$;

comment on function public.is_supported_recurring_transaction_type(text) is
  'Canonical recurring rule transaction type allow-list aligned with Wealth OS transaction workflows.';

revoke all on function public.is_supported_recurring_transaction_type(text) from public;
grant execute on function public.is_supported_recurring_transaction_type(text) to authenticated;

commit;
