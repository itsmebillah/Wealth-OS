# Phase 1 Security Foundation

## Scope

This phase secures the existing core Supabase model without changing product scope:

- `public.users`
- `public.asset_categories`
- `public.wallets`
- `public.assets`
- `public.transactions`
- `public.goals`

Migration file:

- [migration 002](/d:/Masum/Projects/Wealth-OS/supabase/migrations/20260715000002_002_security_foundation.sql)

## Table Audit

### `public.users`

- Risk before change:
  - no RLS
  - browser client can query/update directly if PostgREST exposure is open
- Protection added:
  - authenticated users can only `select` and `update` their own profile where `auth.uid() = auth_user_id`
  - authenticated users can only `insert` their own profile row

### `public.asset_categories`

- Risk before change:
  - no RLS
  - lookup table was writable if exposed
- Protection added:
  - authenticated users get read-only access
  - no client write policies are granted

### `public.wallets`

- Risk before change:
  - no RLS
  - wallet rows only relied on app-side filtering
- Protection added:
  - full CRUD only for rows whose `user_id` matches the authenticated app user

### `public.assets`

- Risk before change:
  - no RLS
  - direct row access possible if API exposed
- Protection added:
  - full CRUD only for rows whose `user_id` matches the authenticated app user

### `public.transactions`

- Risk before change:
  - no RLS
  - no database-level ownership validation for linked `wallet_id`, `to_wallet_id`, `asset_id`
- Protection added:
  - full CRUD only for rows whose `user_id` matches the authenticated app user
  - trigger validates that linked wallets/assets belong to the same user
  - transfer rows must include `to_wallet_id`
  - non-transfer rows cannot include `to_wallet_id`

### `public.goals`

- Risk before change:
  - no RLS
  - relied on client-side filtering
- Protection added:
  - full CRUD only for rows whose `user_id` matches the authenticated app user

## Policy Design

### Helper Function

`public.current_app_user_id()`

- resolves `public.users.id` from the active `auth.uid()`
- used by wallet/asset/transaction/goal policies
- keeps policies readable and consistent

### Why `users` uses `auth.uid() = auth_user_id`

`users` is the bridge table between Supabase Auth and the app's internal user id.
That means the safest ownership check is the direct auth link, not the app user id.

### Why the signup flow changed

The frontend previously attempted to create `public.users` immediately after sign-up, even if Supabase returned no session because email confirmation was required.

With RLS in place, profile creation must come from an authenticated session.

The small frontend change in [frontend/js/supabase.js](/d:/Masum/Projects/Wealth-OS/frontend/js/supabase.js) defers profile creation until first authenticated sign-in when no session exists at sign-up time.

## Risk Assessment

### Reduced Risks

- cross-user reads on core wealth data
- cross-user updates/deletes on wallets, assets, transactions, goals
- transaction rows pointing at another user's wallet or asset
- category lookup mutation from the browser

### Remaining Risks

- RLS is only defined for the current core schema. Future tables must opt in explicitly.
- The frontend still performs some row updates by `id` only. RLS now protects those calls, but the app code should still be cleaned up later.
- Views and future RPCs must be reviewed individually as they are added.

### Compatibility Notes

- Existing core product behavior should remain intact for authenticated users.
- Sign-up flows that require email confirmation now defer profile creation until first sign-in.
- Legacy Apps Script files are unchanged in this phase.
