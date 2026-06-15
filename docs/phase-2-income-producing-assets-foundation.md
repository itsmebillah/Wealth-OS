# Phase 2: Income Producing Assets Foundation

## Schema Proposal

This phase adds the minimum durable database foundation for income-producing assets without changing the current UI, dashboard, KPI layer, or browser-side analytics.

### Design choice

We keep the existing `public.assets` table and extend it.

Why:

- existing Wealth OS features already depend on `assets`
- current CRUD and dashboard flows remain intact
- schema changes stay migration-safe
- later phases can build analytics and valuation history on top of this base

### Classification model

The system now has two classification layers:

1. `asset_categories`
- existing layer
- retained for compatibility with current UI and seed data

2. `asset_types`
- new fine-grained layer
- used for future income-producing asset modeling
- includes:
  - `classification_category`
  - `income_profile`
  - `default_income_frequency`

This lets Wealth OS support examples like:

- `Stock`
- `Dividend Stock`
- `Rental Property`
- `Dairy Farm`
- `Fish Farm`
- `Business Investment`
- `Profit Sharing Investment`
- `Fixed Deposit`

without breaking current category-based screens.

## New / Changed Objects

### New enums

- `asset_classification_category`
- `asset_income_profile`
- `income_frequency`
- `asset_income_event_type`

### New table: `asset_types`

Purpose:
- shared lookup table for detailed asset classification

Key fields:
- `code`
- `name`
- `classification_category`
- `income_profile`
- `default_income_frequency`
- `status`

### Changed table: `assets`

New fields:
- `asset_type_id`
- `is_income_producing`
- `income_profile`
- `income_frequency_hint`
- `inception_date`

These are intentionally backward-compatible:
- `asset_type_id` is nullable
- new booleans/defaulted fields do not invalidate existing rows

### New table: `asset_income_events`

Purpose:
- first-class storage for recurring or periodic asset income

Examples supported:
- rental income
- dairy farm profit
- fish farm profit
- dividend income
- interest income
- business profit distribution

Key fields:
- `user_id`
- `asset_id`
- `wallet_id`
- `income_date`
- `income_type`
- `gross_amount`
- `expense_amount`
- `net_amount`
- `frequency_hint`
- `period_start`
- `period_end`

## Relationships

- `assets.asset_type_id -> asset_types.id`
- `asset_income_events.user_id -> users.id`
- `asset_income_events.asset_id -> assets.id`
- `asset_income_events.wallet_id -> wallets.id`

## RLS Model

### `asset_types`

- authenticated users can read
- no client write policy

Reason:
- lookup table shared across the product

### `asset_income_events`

- full CRUD limited to rows where:
  - `user_id = current_app_user_id()`

Additional trigger enforcement:
- `asset_id` must belong to the same user
- `wallet_id`, if present, must belong to the same user

## Indexing

Added indexes focus on future event-driven analytics and detail pages:

- `asset_types(status)`
- `asset_types(classification_category)`
- `asset_types(income_profile)`
- `assets(asset_type_id)`
- `assets(user_id, is_income_producing)`
- `assets(user_id, income_profile)`
- `asset_income_events(user_id)`
- `asset_income_events(asset_id, income_date desc)`
- `asset_income_events(user_id, income_date desc)`
- `asset_income_events(wallet_id, income_date desc)`
- `asset_income_events(user_id, income_type, income_date desc)`

## Risk Assessment

### Low risk

- existing tables are preserved
- no destructive changes
- no UI contract changes in this phase
- no required backfill for current assets

### Medium risk

- `asset_types` introduces a second classification layer that later UI work must use consistently
- `income_profile` now exists both on `asset_types` and `assets`

Mitigation:
- `asset_types` provides the default semantic
- `assets.income_profile` acts as the asset-level override

### Future considerations

- Phase 3 should add valuation history rather than overloading `current_value`
- Phase 4 should move performance formulas into views/RPCs instead of browser aggregation
- future recurring automation can later generate `asset_income_events`, but that is not part of this phase

## Files

- Migration:
  - [supabase/005_income_producing_assets_foundation.sql](/d:/Masum/Projects/Wealth-OS/supabase/005_income_producing_assets_foundation.sql:1)

- Notes:
  - [docs/phase-2-income-producing-assets-foundation.md](/d:/Masum/Projects/Wealth-OS/docs/phase-2-income-producing-assets-foundation.md:1)
