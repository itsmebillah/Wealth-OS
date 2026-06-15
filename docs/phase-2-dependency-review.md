# Phase 2 Dependency Review

## Failure cause

The live database raised:

- `ERROR: type "public.record_status" does not exist`

That means the original Phase 2 migration relied on a shared enum from the planned core schema, but that enum was not present in the live database.

## Objects the original migration assumed already existed

### Functions

- `public.set_updated_at()`
- `public.current_app_user_id()`

### Extensions / built-ins

- `pgcrypto` extension for `gen_random_uuid()`

### Shared enum/type dependencies

- `public.record_status`

### Core tables

- `public.users`
- `public.assets`
- `public.wallets`

### Required core columns

- `public.users.id`
- `public.users.auth_user_id` for `current_app_user_id()` if the function is recreated
- `public.assets.id`
- `public.assets.user_id`
- `public.wallets.id`
- `public.wallets.user_id`

### New objects created by Phase 2 itself

- enums:
  - `public.asset_classification_category`
  - `public.asset_income_profile`
  - `public.income_frequency`
  - `public.asset_income_event_type`
- tables:
  - `public.asset_types`
  - `public.asset_income_events`
- trigger function:
  - `public.enforce_asset_income_event_ownership()`
- triggers:
  - `trg_asset_types_updated_at`
  - `trg_asset_income_events_updated_at`
  - `trg_asset_income_events_enforce_ownership`
- RLS policies on:
  - `public.asset_types`
  - `public.asset_income_events`

## Corrective approach

The corrected migration now:

1. enables `pgcrypto` if needed
2. creates `public.set_updated_at()` safely
3. creates `public.record_status` if missing
4. verifies required core tables and columns before making schema changes
5. recreates `public.current_app_user_id()` only if missing and only when the required `users` columns exist

This keeps Phase 2 compatible with the current live schema while still failing early if a truly critical prerequisite is absent.
