-- Sprint 2 verification: Contract Engine Foundation
-- Read-only. Run after migrations 041 and 042.

-- 1. Required objects.
select
  to_regclass('public.contract_types') as contract_types,
  to_regclass('public.contracts') as contracts,
  to_regclass('public.dps_contract_terms') as dps_terms,
  to_regclass('public.fixed_deposit_contract_terms') as fixed_deposit_terms,
  to_regclass('public.contract_schedule_entries') as schedules,
  to_regclass('public.contract_state_history') as state_history,
  to_regclass('public.contract_valuations') as valuations,
  to_regclass('public.contract_projection_snapshot') as projection_view,
  to_regprocedure('public.create_contract(jsonb)') as create_rpc,
  to_regprocedure('public.update_contract(uuid,jsonb)') as update_rpc,
  to_regprocedure('public.close_contract(uuid,date,numeric,text)') as close_rpc;

-- Expected: every value is non-null.

-- 2. Product lifecycle configuration.
select code, operational_status, supports_recurring_schedule,
       supports_maturity, supports_early_closure, asset_type_code
from public.contract_types
order by sort_order;

-- Expected: DPS and Fixed Deposit active; all future products foundation-only.

-- 3. Every legacy DPS/FDR asset must have exactly one contract identity.
with candidates as (
  select a.id
  from public.assets a
  left join public.asset_types at on at.id = a.asset_type_id
  left join public.asset_categories ac on ac.id = a.category_id
  where at.code in ('dps', 'fixed_deposit')
     or lower(coalesce(ac.name, '')) in ('dps', 'fdr', 'fixed deposit', 'fixed deposit receipt')
)
select
  count(*) filter (where c.id is null) as assets_without_contract,
  count(*) as candidate_assets,
  count(c.id) as linked_contracts
from candidates x
left join public.contracts c on c.legacy_asset_id = x.id;

-- Expected: assets_without_contract = 0; candidate_assets = linked_contracts.

-- 4. No asset projection may be linked to multiple contracts.
select legacy_asset_id, count(*) as duplicate_count
from public.contracts
where legacy_asset_id is not null
group by legacy_asset_id
having count(*) > 1;

-- Expected: zero rows.

-- 5. Contract and asset ownership must agree.
select c.id as contract_id, c.user_id as contract_user_id, a.user_id as asset_user_id
from public.contracts c
join public.assets a on a.id = c.legacy_asset_id
where c.user_id <> a.user_id;

-- Expected: zero rows.

-- 6. Complete contracts must have exactly one matching subtype row.
select c.id, ct.code,
       (d.contract_id is not null) as has_dps_terms,
       (f.contract_id is not null) as has_fdr_terms
from public.contracts c
join public.contract_types ct on ct.id = c.contract_type_id
left join public.dps_contract_terms d on d.contract_id = c.id
left join public.fixed_deposit_contract_terms f on f.contract_id = c.id
where c.data_quality_status = 'complete'
  and (
    (ct.code = 'dps' and (d.contract_id is null or f.contract_id is not null))
    or (ct.code = 'fixed_deposit' and (f.contract_id is null or d.contract_id is not null))
  );

-- Expected: zero rows.

-- 7. DPS schedule cardinality and remaining-installment calculation.
select p.contract_id, p.tenure_months,
       count(s.id) filter (where s.cash_flow_type = 'installment') as installment_rows,
       p.remaining_installments,
       count(s.id) filter (where s.cash_flow_type = 'installment' and s.status = 'planned') as planned_rows
from public.contract_projection_snapshot p
left join public.contract_schedule_entries s on s.contract_id = p.contract_id
where p.contract_type = 'dps' and p.data_quality_status = 'complete'
group by p.contract_id, p.tenure_months, p.remaining_installments
having count(s.id) filter (where s.cash_flow_type = 'installment') <> p.tenure_months
    or p.remaining_installments <> count(s.id) filter (where s.cash_flow_type = 'installment' and s.status = 'planned');

-- Expected: zero rows.

-- 8. FDR contractual equality.
select contract_id, principal, expected_profit_amount, expected_maturity_amount
from public.contract_projection_snapshot
where contract_type = 'fixed_deposit'
  and data_quality_status = 'complete'
  and expected_maturity_amount is distinct from principal + expected_profit_amount;

-- Expected: zero rows.

-- 9. Financial values are still sourced from the linked asset projection.
select p.contract_id, p.legacy_asset_id,
       p.current_carrying_value as contract_value,
       a.current_value as asset_value
from public.contract_projection_snapshot p
join public.assets a on a.id = p.legacy_asset_id
where p.current_carrying_value is distinct from a.current_value;

-- Expected: zero rows.

-- Closed contracts retain an active linked asset until closure cash is posted.
-- Sprint 2 exposes the posting hook but intentionally has no settlement engine.
select c.id as contract_id, c.status as contract_status, a.status as asset_status
from public.contracts c
join public.assets a on a.id = c.legacy_asset_id
where c.status in ('closed', 'closed_early')
  and a.status::text <> 'active';

-- Expected: zero rows.

-- 10. Accounting/performance hooks must reference the existing canonical paths.
select c.id
from public.contracts c
left join public.contract_accounting_hooks ah on ah.contract_id = c.id
left join public.contract_performance_hooks ph on ph.contract_id = c.id
where ah.contract_id is null
   or ph.contract_id is null
   or ph.performance_source <> 'asset_profitability_snapshot';

-- Expected: zero rows.

-- 11. No schedule automation trigger is installed in Sprint 2.
select event_object_table, trigger_name
from information_schema.triggers
where event_object_schema = 'public'
  and event_object_table = 'contract_schedule_entries';

-- Expected: zero rows.

-- 12. RLS policy inventory.
select tablename, policyname, roles, cmd
from pg_policies
where schemaname = 'public'
  and tablename in (
    'contract_types', 'contracts', 'dps_contract_terms',
    'fixed_deposit_contract_terms', 'contract_schedule_entries',
    'contract_state_history', 'contract_valuations'
  )
order by tablename, policyname;

-- Expected: authenticated lookup/owner SELECT policies only. Writes use RPCs.

-- 13. Compatibility objects remain present.
select
  to_regclass('public.assets') as assets,
  to_regclass('public.wallets') as wallets,
  to_regclass('public.transactions') as transactions,
  to_regclass('public.wallet_balances') as wallet_balances,
  to_regprocedure('public.asset_profitability_snapshot()') as profitability_rpc;

-- Expected: every value is non-null.
