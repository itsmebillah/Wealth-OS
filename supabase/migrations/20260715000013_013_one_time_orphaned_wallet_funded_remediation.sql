begin;

-- ============================================================================
-- One-time remediation: convert orphaned wallet_funded assets to imported
-- Scope:
--   - targets assets marked wallet_funded with no linked asset_purchase
--   - temporarily bypasses wallet-funded edit drift protection
--   - restores protections after remediation
-- ============================================================================

create temporary table tmp_orphaned_wallet_funded_assets on commit drop as
with purchase_links as (
  select
    a.id as asset_id,
    count(*) filter (
      where t.transaction_type = 'asset_purchase'
        and t.wallet_id is not null
    ) as linked_purchase_transaction_count
  from public.assets a
  left join public.transactions t
    on t.asset_id = a.id
   and t.user_id = a.user_id
  where a.acquisition_mode = 'wallet_funded'
  group by a.id
)
select
  a.id,
  a.user_id,
  a.name,
  a.acquisition_mode,
  coalesce(a.purchase_value, 0)::numeric(18,2) as purchase_value,
  coalesce(pl.linked_purchase_transaction_count, 0) as linked_purchase_transaction_count
from public.assets a
left join purchase_links pl
  on pl.asset_id = a.id
where a.acquisition_mode = 'wallet_funded'
  and coalesce(pl.linked_purchase_transaction_count, 0) = 0;

drop trigger if exists trg_assets_prevent_wallet_funded_edit_drift on public.assets;

update public.assets a
set acquisition_mode = 'imported'::public.asset_acquisition_mode
from tmp_orphaned_wallet_funded_assets o
where a.id = o.id;

create trigger trg_assets_prevent_wallet_funded_edit_drift
before update on public.assets
for each row execute function public.prevent_wallet_funded_asset_edit_drift();

select
  id as asset_id,
  name as asset_name,
  acquisition_mode::text as original_acquisition_mode,
  purchase_value,
  linked_purchase_transaction_count,
  'converted_to_imported' as remediation_action
from tmp_orphaned_wallet_funded_assets
order by asset_name;

commit;
