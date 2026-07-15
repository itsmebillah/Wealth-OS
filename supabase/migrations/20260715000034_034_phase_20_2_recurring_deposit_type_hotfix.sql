begin;

-- ============================================================================
-- Phase 20.2: Recurring Transaction Type Text Validation Hotfix
-- Scope:
--   - aligns recurring rule validation with production transaction_type storage
--   - does not depend on a transaction enum
--   - does not create or alter PostgreSQL enums
-- ============================================================================

do $$
begin
  if to_regclass('public.recurring_rules') is null then
    raise exception 'Phase 20.2 requires public.recurring_rules';
  end if;

  if to_regclass('public.transactions') is null then
    raise exception 'Phase 20.2 requires public.transactions';
  end if;
end $$;

create or replace function public.is_supported_recurring_transaction_type(p_transaction_type text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select lower(trim(coalesce(p_transaction_type, ''))) in (
    'asset_purchase',
    'bonus_share',
    'deposit',
    'expense',
    'profit',
    'rights_share',
    'withdrawal',
    'transfer',
    'buy',
    'sell',
    'dividend',
    'interest',
    'income',
    'maintenance_fee',
    'adjustment',
    'valuation_update',
    'asset_sale'
  );
$$;

comment on function public.is_supported_recurring_transaction_type(text) is
  'Production-safe recurring rule transaction type allow-list. Uses text validation and does not depend on a PostgreSQL enum.';

revoke all on function public.is_supported_recurring_transaction_type(text) from public;
grant execute on function public.is_supported_recurring_transaction_type(text) to authenticated;

commit;
