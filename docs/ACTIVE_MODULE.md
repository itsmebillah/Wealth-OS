# Active Module

Last updated: 2026-06-18

Current focus:

- Search
- Documents
- Export
- Audit UX

## Operating Rules

- No schema assumption may enter these modules without verification.
- Do not rely on `public.transaction_type`; it does not exist in production.
- Do not query `transactions.reference_no`; it does not exist in production.
- Do not query `goals.updated_at`; it does not exist in production.
- Do not create missing enums.
- Use text-safe validation and verified columns.
- Treat missing optional tables/RPCs as feature gates, not runtime failures.

## Search

Frontend files:

- `frontend/js/search.js`
- `frontend/js/supabase.js`

Canonical RPC:

- `public.global_search(text, integer)`

Search targets:

- Assets
- Wallets
- Transactions
- Goals
- Recurring Rules
- Budgets
- Notifications
- Activity Log

Notes:

- Persisted search should use verified table columns only.
- Notification and activity search can be merged from frontend-generated objects.
- Asset tags may be `text[]`; convert arrays safely before `COALESCE`, concatenation, `CASE`, or `UNION`.
- Transactions must search verified fields only: production has `description` and `notes`, but not `reference_no`.

## Documents

Frontend files:

- `frontend/js/documents.js`
- `frontend/js/supabase.js`

Storage:

- Supabase Storage bucket `wealth-documents`

Document types:

- Asset Documents
- Wallet Documents
- Goal Documents
- General Documents

Notes:

- Verify `public.documents` columns before relying on canonical linked-entity fields.
- Preserve compatibility with legacy asset-linked document fields where present.
- No OCR or AI extraction is active.

## Export

Frontend files:

- `frontend/js/app.js`
- `frontend/js/supabase.js`

Export targets:

- Transactions CSV
- Assets CSV
- Wallets CSV
- Budgets CSV
- Recurring Rules CSV
- Full JSON Backup
- Net Worth Snapshot
- Budget Summary
- Profitability Summary

Notes:

- Export only verified fields.
- Omit or blank unavailable optional fields instead of throwing.
- Do not use `transactions.reference_no`.
- Full backup should be tolerant of optional modules that are gated or unavailable.

## Audit UX

Frontend files:

- `frontend/js/notifications.js`
- `frontend/js/search.js`
- `frontend/js/app.js`

Audit flows:

- Open source transaction from allocation.
- Open recurring rule from generated transaction.
- Open budget from budget notification.
- Open goal from forecast alert.
- Filter and search activity log.

Notes:

- Do not assume a persisted `activity_log` table.
- Activity entries should route using available generated metadata.
- Notification actions should degrade to the safest page-level route when entity-level routing data is missing.

## Current Production Guardrails

Verified absent:

- `public.transaction_type`
- `transactions.reference_no`
- `goals.updated_at`

Verified `transactions` production columns:

- `id`
- `transaction_date`
- `transaction_type`
- `category`
- `asset_id`
- `wallet_id`
- `amount`
- `notes`
- `created_at`
- `user_id`
- `to_wallet_id`
- `fee`
- `tax`
- `description`

Verified goal production columns:

- `id`
- `name`
- `target_amount`
- `current_amount`
- `target_date`
- `status`
- `created_at`
- `user_id`
- `priority`
- `notes`

## Before Editing These Modules

1. Check `docs/PRODUCTION_SCHEMA.md`.
2. Verify any table/column/RPC used by the change.
3. Prefer existing frontend module boundaries.
4. Keep behavior tolerant of missing optional data.
5. Add or update docs when a new production fact is verified.
