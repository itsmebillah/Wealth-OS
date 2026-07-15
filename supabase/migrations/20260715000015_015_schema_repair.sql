begin;

-- ============================================================================
-- Phase 11 schema repair
-- Scope:
--   - restore missing position columns required by frontend and Phase 11 SQL
--   - safe for environments where Phase 10.3 partially failed and Phase 11
--     objects already exist
-- ============================================================================

alter table public.assets
  add column if not exists quantity numeric,
  add column if not exists unit_cost numeric,
  add column if not exists market_price numeric;

comment on column public.assets.quantity is
  'Optional position quantity foundation for future unit-based holdings such as shares, units, grams, or crypto.';
comment on column public.assets.unit_cost is
  'Optional per-unit acquisition cost foundation for future position-aware asset tracking.';
comment on column public.assets.market_price is
  'Optional per-unit market price foundation for future position-aware valuation tracking.';

commit;
