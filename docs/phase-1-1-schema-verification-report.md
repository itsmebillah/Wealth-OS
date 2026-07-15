# Phase 1.1 Schema Verification Report

## What went wrong

The failed Phase 1.1 migration assumed the live Supabase schema matched the planned model for:

- `asset_notes`
- `goal_contributions`
- `notifications`
- `recurring_rules`
- `documents`

That assumption was incorrect.

## Incorrect assumptions in the failed migration

The failed migration assumed:

1. `public.recurring_rules` has a `wallet_id` column.
   - Actual runtime error proved this assumption was false.

2. Parent-link columns could be safely referenced without checking first.
   - Examples:
     - `asset_notes.asset_id`
     - `goal_contributions.goal_id`
     - `documents.asset_id`
     - `recurring_rules.asset_id`
     - `recurring_rules.wallet_id`

3. Repo context was enough to infer live-table ownership structure.
   - It was not. These tables are not part of the checked-in core schema in [migration 001](/d:/Masum/Projects/Wealth-OS/supabase/migrations/20260715000001_001_core_schema.sql:1).

## Verified local context

From the repo, I could verify:

- These tables are outside the checked-in core schema.
- The migration plan docs mention `notifications`, `documents`, and `recurring rules` as deferred.
- The live database therefore may contain an earlier or divergent structure.

I could **not** directly inspect the live Supabase schema from this workspace.

## Safe recovery approach

To avoid repeating that mistake, the corrected Phase 1.1 work now has two parts:

1. A schema inspection SQL file:
   - [supabase/003_phase_1_1_schema_verification.sql](/d:/Masum/Projects/Wealth-OS/supabase/003_phase_1_1_schema_verification.sql:1)

2. A corrected schema-adaptive migration:
   - [migration 004](/d:/Masum/Projects/Wealth-OS/supabase/migrations/20260715000004_004_phase_1_1_remaining_rls_corrected.sql:1)

## Why the corrected migration is safer

The corrected migration:

- checks whether each table actually exists
- adds `user_id` only if missing
- enables RLS only if the table exists
- backfills `user_id` only when the required parent column actually exists
- creates ownership policies based only on `user_id`, which is safe and explicit
- avoids direct references to non-existent columns like `recurring_rules.wallet_id`

## Tables that should remain unrestricted

For this Phase 1.1 scope: none.

These tables are all user-owned or user-scoped feature tables and should not remain unrestricted:

- `asset_notes`
- `goal_contributions`
- `notifications`
- `recurring_rules`
- `documents`

Only shared lookup/reference tables like `asset_categories` should be intentionally readable across users.
