# 008 Pre-Migration Accounting Audit

## Purpose

This audit pack must be run before `008_accounting_hardening.sql`.

Its purpose is to identify existing data that would fail once accounting validation is tightened, especially around:

- transfer integrity
- asset purchase integrity
- asset sale integrity
- acquisition mode backfill readiness

Audit SQL:

- [supabase/008_pre_migration_accounting_audit.sql](/d:/Masum/Projects/Wealth-OS/supabase/008_pre_migration_accounting_audit.sql:1)

## Audit Sections

### 1A. Transfers with `wallet_id is null`

Purpose:
- Find transfers that credit a destination wallet without a valid source wallet.

Why it matters:
- These can create money in the system.

### 1B. Transfers with `to_wallet_id is null`

Purpose:
- Find incomplete transfer records missing the destination wallet.

Why it matters:
- These behave like malformed outflows and should not survive hardening.

### 1C. Transfers with `wallet_id = to_wallet_id`

Purpose:
- Find self-transfers.

Why it matters:
- These are invalid transaction shapes and should be blocked.

### 2A. `asset_purchase` with missing `wallet_id`

Purpose:
- Find purchase transactions that have no funding wallet.

Why it matters:
- Funding source cannot be traced.

### 2B. `asset_purchase` with missing `asset_id`

Purpose:
- Find purchase transactions not linked to an asset.

Why it matters:
- Cash leaves a wallet without a valid holding relationship.

### 3A. `asset_sale` with missing `wallet_id`

Purpose:
- Find sale transactions that do not land in a wallet.

Why it matters:
- Sale proceeds cannot be reconciled to cash.

### 3B. `asset_sale` with missing `asset_id`

Purpose:
- Find sale transactions not linked to an asset.

Why it matters:
- Cash inflow exists without a valid disposal event.

### 4. Assets needing `acquisition_mode` backfill

Purpose:
- Classify existing assets into likely acquisition modes before hardening.

Expected classifications:
- `candidate_wallet_funded`
- `needs_review_purchase_txn_without_wallet`
- `candidate_imported_holding`

Why it matters:
- Existing assets need a safe backfill path before hardening rules can rely on acquisition semantics.

### 5A. Summary issue counts

Purpose:
- Provide a quick pass/fail dashboard for transaction-shape problems.

### 5B. Summary acquisition-mode counts

Purpose:
- Show how many assets are straightforward backfills versus manual review cases.

## Interpretation Guide

### Transfer issues

- `transfer_missing_wallet_id`
  - Critical failure. These can create money because the destination can be credited with no source debit.

- `transfer_missing_to_wallet_id`
  - Failure. These are malformed transfers.

- `transfer_same_source_and_destination`
  - Failure. These are invalid self-transfers.

### Asset purchase issues

- `asset_purchase_missing_wallet_id`
  - Failure. Funding source is missing.

- `asset_purchase_missing_asset_id`
  - Failure. Purchase is not tied to a holding.

### Asset sale issues

- `asset_sale_missing_wallet_id`
  - Failure. Proceeds destination is missing.

- `asset_sale_missing_asset_id`
  - Failure. Sale is not tied to a holding.

### Acquisition-mode backfill interpretation

- `candidate_wallet_funded`
  - Asset has at least one linked `asset_purchase` with a wallet.
  - Safest default candidate for `wallet_funded`.

- `needs_review_purchase_txn_without_wallet`
  - Asset has purchase history, but no valid wallet trace.
  - Must be reviewed before hardening.

- `candidate_imported_holding`
  - No linked `asset_purchase` transaction found.
  - Safest default candidate for `imported_holding`.

## Pass/Fail Criteria Before `008_accounting_hardening.sql`

### Pass

Hardening is ready to proceed if:

- all issue counts in Section `5A` are `0`
- no transfer rows are returned in `1A`, `1B`, or `1C`
- no invalid `asset_purchase` rows are returned in `2A` or `2B`
- no invalid `asset_sale` rows are returned in `3A` or `3B`
- assets in Section `4` are either:
  - `candidate_wallet_funded`
  - `candidate_imported_holding`
- `needs_review_purchase_txn_without_wallet` is `0`, or every row is explicitly resolved before migration

### Fail

Hardening should not proceed unchanged if:

- any Section `5A` count is greater than `0`
- any transfer with null source exists
- any asset purchase/sale is missing required relationships
- any assets remain in `needs_review_purchase_txn_without_wallet` without a remediation decision

## Recommended Execution Order

1. Run [supabase/008_pre_migration_accounting_audit.sql](/d:/Masum/Projects/Wealth-OS/supabase/008_pre_migration_accounting_audit.sql:1)
2. Review detailed outputs from Sections `1A` through `4`
3. Review summary outputs from Sections `5A` and `5B`
4. Resolve or classify all failing rows
5. Only then prepare `008_accounting_hardening.sql`
