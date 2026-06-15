begin;

-- ============================================================================
-- Phase 2.1: Asset Cost Basis Foundation
-- Scope:
--   - purchase_price
--   - acquisition_costs
--   - total_cost_basis
--
-- Compatibility notes:
--   - preserves legacy assets.purchase_value for current app calculations
--   - mirrors purchase_value to total_cost_basis via trigger
--   - does not introduce operational expense tracking or accounting flows
-- ============================================================================

alter table public.assets
  add column if not exists purchase_price numeric(18,2),
  add column if not exists acquisition_costs numeric(18,2) default 0;

update public.assets
set
  purchase_price = coalesce(purchase_price, purchase_value, 0),
  acquisition_costs = coalesce(acquisition_costs, 0)
where purchase_price is null
   or acquisition_costs is null;

alter table public.assets
  alter column purchase_price set default 0,
  alter column purchase_price set not null,
  alter column acquisition_costs set default 0,
  alter column acquisition_costs set not null;

alter table public.assets
  add column if not exists total_cost_basis numeric(18,2)
  generated always as ((purchase_price + acquisition_costs)) stored;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'assets_non_negative_purchase_price'
      and conrelid = 'public.assets'::regclass
  ) then
    alter table public.assets
      add constraint assets_non_negative_purchase_price
      check (purchase_price >= 0);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'assets_non_negative_acquisition_costs'
      and conrelid = 'public.assets'::regclass
  ) then
    alter table public.assets
      add constraint assets_non_negative_acquisition_costs
      check (acquisition_costs >= 0);
  end if;
end $$;

create or replace function public.sync_asset_cost_basis_legacy()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.purchase_price is null then
    new.purchase_price = coalesce(new.purchase_value, 0);
  end if;

  if new.acquisition_costs is null then
    new.acquisition_costs = 0;
  end if;

  if coalesce(new.purchase_price, 0) = 0
     and coalesce(new.purchase_value, 0) > 0
     and coalesce(new.acquisition_costs, 0) = 0 then
    new.purchase_price = new.purchase_value;
  end if;

  new.purchase_value = coalesce(new.purchase_price, 0) + coalesce(new.acquisition_costs, 0);
  return new;
end;
$$;

drop trigger if exists trg_assets_sync_cost_basis_legacy on public.assets;
create trigger trg_assets_sync_cost_basis_legacy
before insert or update of purchase_price, acquisition_costs, purchase_value
on public.assets
for each row execute function public.sync_asset_cost_basis_legacy();

update public.assets
set purchase_value = purchase_price + acquisition_costs
where purchase_value is distinct from (purchase_price + acquisition_costs);

comment on column public.assets.purchase_price is
  'Base acquisition price before one-time acquisition costs.';
comment on column public.assets.acquisition_costs is
  'One-time acquisition costs such as fees, duty, or closing costs.';
comment on column public.assets.total_cost_basis is
  'Computed total cost basis equal to purchase_price plus acquisition_costs.';
comment on function public.sync_asset_cost_basis_legacy() is
  'Keeps legacy assets.purchase_value aligned with total cost basis during the transition period.';

commit;
