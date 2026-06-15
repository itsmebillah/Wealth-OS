-- ============================================================================
-- Pre-Migration Audit Pack for 008_accounting_hardening.sql
-- Purpose:
--   Identify data that would violate upcoming accounting hardening rules.
-- ============================================================================

-- --------------------------------------------------------------------------
-- 1A. Transfers with wallet_id is null
-- --------------------------------------------------------------------------
select
  id,
  user_id,
  wallet_id,
  to_wallet_id,
  asset_id,
  transaction_date,
  amount,
  fee,
  tax,
  description,
  created_at
from public.transactions
where transaction_type = 'transfer'
  and wallet_id is null
order by transaction_date desc, created_at desc;

-- --------------------------------------------------------------------------
-- 1B. Transfers with to_wallet_id is null
-- --------------------------------------------------------------------------
select
  id,
  user_id,
  wallet_id,
  to_wallet_id,
  asset_id,
  transaction_date,
  amount,
  fee,
  tax,
  description,
  created_at
from public.transactions
where transaction_type = 'transfer'
  and to_wallet_id is null
order by transaction_date desc, created_at desc;

-- --------------------------------------------------------------------------
-- 1C. Transfers with wallet_id = to_wallet_id
-- --------------------------------------------------------------------------
select
  id,
  user_id,
  wallet_id,
  to_wallet_id,
  asset_id,
  transaction_date,
  amount,
  fee,
  tax,
  description,
  created_at
from public.transactions
where transaction_type = 'transfer'
  and wallet_id is not null
  and to_wallet_id is not null
  and wallet_id = to_wallet_id
order by transaction_date desc, created_at desc;

-- --------------------------------------------------------------------------
-- 2A. asset_purchase transactions with missing wallet_id
-- --------------------------------------------------------------------------
select
  id,
  user_id,
  wallet_id,
  to_wallet_id,
  asset_id,
  transaction_date,
  amount,
  fee,
  tax,
  description,
  created_at
from public.transactions
where transaction_type = 'asset_purchase'
  and wallet_id is null
order by transaction_date desc, created_at desc;

-- --------------------------------------------------------------------------
-- 2B. asset_purchase transactions with missing asset_id
-- --------------------------------------------------------------------------
select
  id,
  user_id,
  wallet_id,
  to_wallet_id,
  asset_id,
  transaction_date,
  amount,
  fee,
  tax,
  description,
  created_at
from public.transactions
where transaction_type = 'asset_purchase'
  and asset_id is null
order by transaction_date desc, created_at desc;

-- --------------------------------------------------------------------------
-- 3A. asset_sale transactions with missing wallet_id
-- --------------------------------------------------------------------------
select
  id,
  user_id,
  wallet_id,
  to_wallet_id,
  asset_id,
  transaction_date,
  amount,
  fee,
  tax,
  description,
  created_at
from public.transactions
where transaction_type = 'asset_sale'
  and wallet_id is null
order by transaction_date desc, created_at desc;

-- --------------------------------------------------------------------------
-- 3B. asset_sale transactions with missing asset_id
-- --------------------------------------------------------------------------
select
  id,
  user_id,
  wallet_id,
  to_wallet_id,
  asset_id,
  transaction_date,
  amount,
  fee,
  tax,
  description,
  created_at
from public.transactions
where transaction_type = 'asset_sale'
  and asset_id is null
order by transaction_date desc, created_at desc;

-- --------------------------------------------------------------------------
-- 4. Existing assets that would need acquisition_mode backfill
-- Assumption:
--   Existing assets currently do not have acquisition_mode yet.
--   This query classifies each asset for likely backfill strategy.
-- --------------------------------------------------------------------------
with asset_purchase_links as (
  select
    t.asset_id,
    count(*) as purchase_txn_count,
    count(*) filter (where t.wallet_id is not null) as purchase_txn_with_wallet_count
  from public.transactions t
  where t.transaction_type = 'asset_purchase'
    and t.asset_id is not null
  group by t.asset_id
)
select
  a.id as asset_id,
  a.user_id,
  a.name,
  a.purchase_date,
  a.purchase_value,
  a.current_value,
  a.asset_type_id,
  apl.purchase_txn_count,
  apl.purchase_txn_with_wallet_count,
  case
    when coalesce(apl.purchase_txn_with_wallet_count, 0) > 0 then 'candidate_wallet_funded'
    when coalesce(apl.purchase_txn_count, 0) > 0 then 'needs_review_purchase_txn_without_wallet'
    else 'candidate_imported_holding'
  end as recommended_backfill_mode
from public.assets a
left join asset_purchase_links apl
  on apl.asset_id = a.id
order by a.created_at desc, a.name;

-- --------------------------------------------------------------------------
-- 5A. Summary counts for each issue category
-- --------------------------------------------------------------------------
select 'transfer_missing_wallet_id' as issue_category, count(*) as issue_count
from public.transactions
where transaction_type = 'transfer'
  and wallet_id is null

union all

select 'transfer_missing_to_wallet_id' as issue_category, count(*) as issue_count
from public.transactions
where transaction_type = 'transfer'
  and to_wallet_id is null

union all

select 'transfer_same_source_and_destination' as issue_category, count(*) as issue_count
from public.transactions
where transaction_type = 'transfer'
  and wallet_id is not null
  and to_wallet_id is not null
  and wallet_id = to_wallet_id

union all

select 'asset_purchase_missing_wallet_id' as issue_category, count(*) as issue_count
from public.transactions
where transaction_type = 'asset_purchase'
  and wallet_id is null

union all

select 'asset_purchase_missing_asset_id' as issue_category, count(*) as issue_count
from public.transactions
where transaction_type = 'asset_purchase'
  and asset_id is null

union all

select 'asset_sale_missing_wallet_id' as issue_category, count(*) as issue_count
from public.transactions
where transaction_type = 'asset_sale'
  and wallet_id is null

union all

select 'asset_sale_missing_asset_id' as issue_category, count(*) as issue_count
from public.transactions
where transaction_type = 'asset_sale'
  and asset_id is null;

-- --------------------------------------------------------------------------
-- 5B. Summary counts for acquisition_mode backfill candidates
-- --------------------------------------------------------------------------
with asset_purchase_links as (
  select
    t.asset_id,
    count(*) as purchase_txn_count,
    count(*) filter (where t.wallet_id is not null) as purchase_txn_with_wallet_count
  from public.transactions t
  where t.transaction_type = 'asset_purchase'
    and t.asset_id is not null
  group by t.asset_id
)
select
  case
    when coalesce(apl.purchase_txn_with_wallet_count, 0) > 0 then 'candidate_wallet_funded'
    when coalesce(apl.purchase_txn_count, 0) > 0 then 'needs_review_purchase_txn_without_wallet'
    else 'candidate_imported_holding'
  end as recommended_backfill_mode,
  count(*) as asset_count
from public.assets a
left join asset_purchase_links apl
  on apl.asset_id = a.id
group by 1
order by 1;
