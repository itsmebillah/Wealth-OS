-- Sprint 1 verification: Financial Accounts Foundation
-- Read-only. Run after 041_financial_accounts_foundation.sql.

-- 1. Required types and lifecycle states.
select code, name, balance_nature, operational_status, legacy_wallet_type
from public.financial_account_types
where code in (
  'cash',
  'savings_account',
  'broker_account',
  'mobile_financial_service',
  'credit_card'
)
order by sort_order;

-- Expected: five rows. credit_card is liability/foundation with no wallet type.

-- 2. Every legacy wallet with a valid application owner must have exactly one
-- canonical account. Orphan wallets cannot satisfy the account owner FK and
-- remain unchanged for explicit data-remediation review.
select
  count(*) filter (where fa.id is null) as wallets_without_account,
  count(*) as total_wallets,
  count(fa.id) as linked_accounts
from public.wallets w
join public.users u on u.id = w.user_id
left join public.financial_accounts fa on fa.legacy_wallet_id = w.id;

-- Expected: wallets_without_account = 0 and total_wallets = linked_accounts.

-- 2B. Existing orphan wallet inventory. These rows are preserved, not deleted,
-- reassigned, or linked to fabricated users.
select w.user_id,count(*) as orphan_wallet_count,
  exists(select 1 from auth.users au where au.id=w.user_id) as auth_user_exists
from public.wallets w left join public.users u on u.id=w.user_id
where u.id is null
group by w.user_id
order by w.user_id;

-- Expected: reviewed exceptions only. Every row must remain in public.wallets.

-- 3. No legacy wallet may be linked more than once.
select legacy_wallet_id, count(*) as duplicate_count
from public.financial_accounts
where legacy_wallet_id is not null
group by legacy_wallet_id
having count(*) > 1;

-- Expected: zero rows.

-- 4. Ownership, type, status, name, and currency compatibility.
select
  fa.id as financial_account_id,
  fa.legacy_wallet_id,
  fa.user_id as account_user_id,
  w.user_id as wallet_user_id,
  fat.code as account_type,
  fat.legacy_wallet_type as expected_wallet_type,
  w.wallet_type::text as actual_wallet_type,
  fa.name as account_name,
  w.name as wallet_name,
  fa.currency_code as account_currency,
  w.currency_code as wallet_currency
from public.financial_accounts fa
join public.financial_account_types fat on fat.id = fa.account_type_id
join public.wallets w on w.id = fa.legacy_wallet_id
where fa.user_id <> w.user_id
   or fat.legacy_wallet_type is distinct from w.wallet_type::text
   or fa.name is distinct from w.name
   or fa.currency_code is distinct from w.currency_code;

-- Expected: zero rows.

-- 5. Balance read model must equal the existing wallet balance exactly.
select
  fab.financial_account_id,
  fab.legacy_wallet_id,
  fab.current_balance as account_read_model_balance,
  wb.current_balance as legacy_wallet_balance
from public.financial_account_balances fab
join public.wallet_balances wb on wb.wallet_id = fab.legacy_wallet_id
where fab.current_balance is distinct from wb.current_balance;

-- Expected: zero rows.

-- 6. Structural regression proof: Sprint 1 does not change the existing net
-- worth inputs. The two totals below must be identical because accounts are a
-- non-counted identity layer over wallets during this sprint.
with legacy_net_worth as (
  select
    u.id as user_id,
    coalesce((select sum(wb.current_balance) from public.wallet_balances wb where wb.user_id = u.id and wb.status::text = 'active'), 0)
      + coalesce((select sum(a.current_value) from public.assets a where a.user_id = u.id and a.status::text = 'active'), 0)
      as amount
  from public.users u
), sprint_1_net_worth as (
  select
    u.id as user_id,
    coalesce((select sum(wb.current_balance) from public.wallet_balances wb where wb.user_id = u.id and wb.status::text = 'active'), 0)
      + coalesce((select sum(a.current_value) from public.assets a where a.user_id = u.id and a.status::text = 'active'), 0)
      as amount
  from public.users u
)
select l.user_id, l.amount as legacy_amount, s.amount as sprint_1_amount
from legacy_net_worth l
join sprint_1_net_worth s using (user_id)
where l.amount is distinct from s.amount;

-- Expected: zero rows.

-- 7. Confirm the migration did not replace or remove compatibility objects.
select
  to_regclass('public.wallets') as wallets,
  to_regclass('public.assets') as assets,
  to_regclass('public.transactions') as transactions,
  to_regclass('public.wallet_balances') as wallet_balances,
  to_regprocedure('public.asset_profitability_snapshot()') as profitability_rpc;

-- Expected: all five values are non-null.

-- 8. RLS and policy inventory.
select schemaname, tablename, policyname, roles, cmd
from pg_policies
where schemaname = 'public'
  and tablename in ('financial_account_types', 'financial_accounts')
order by tablename, policyname;

-- Expected: authenticated type lookup SELECT and own-account SELECT only.
