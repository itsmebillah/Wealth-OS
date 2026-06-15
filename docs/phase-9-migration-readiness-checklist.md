# Phase 9 Migration Readiness Checklist

## Purpose

This checklist defines what must be confirmed before implementing the Phase 9 custody wallet schema and workflow.

## Readiness Criteria

### 1. Schema readiness

- `wallets` table remains the single wallet/account-like entity
- `wallet_type` already includes `broker`
- `assets` already support `asset_type_id`
- `assets` already support `acquisition_mode`
- `transactions` already support `asset_purchase` and `asset_sale`
- `asset_income_events` already support optional `wallet_id`

Pass condition:

- All of the above are present in the live schema and verified

### 2. Asset type rule readiness

- All seeded asset types are present and active
- Each custody-relevant asset type is mapped to a custody requirement decision
- Asset types requiring custody are explicitly approved
- Preferred wallet type expectations are agreed

Pass condition:

- No unresolved asset type classification remains for Phase 9 scope

### 3. Legacy data readiness

- Count assets by `acquisition_mode`
- Count assets by `asset_type_id`
- Count wallet-funded assets with one purchase wallet
- Count wallet-funded assets with multiple purchase wallets
- Count imported assets for custody-relevant asset types
- Count assets with no safe inferred custody

Pass condition:

- Team understands how many assets can be backfilled automatically vs manually reviewed

### 4. Validation readiness

- Confirm custody-required asset types
- Confirm allowed custody wallet types per asset type
- Confirm same-user ownership rule for custody wallet
- Confirm whether `business_investment` remains optional

Pass condition:

- Validation rules are approved before SQL is written

### 5. Workflow readiness

- Add Asset flow design approved
- Edit Asset flow design approved
- Imported holding flow approved
- Wallet-funded flow approved
- Asset sale behavior approved for sold assets and partial sales

Pass condition:

- No unresolved product decision would block frontend implementation

### 6. Reporting readiness

- Broker-wise portfolio reporting is in scope
- Custody-based grouping is defined
- Net worth formulas are confirmed unchanged
- Portfolio formulas are confirmed unchanged
- Dividend workflow expectations are documented

Pass condition:

- Reporting team agrees custody is metadata, not value

### 7. Security readiness

- RLS ownership model for assets and wallets is already in place
- Future custody field can be validated using same-user ownership checks
- No cross-user custody assignment path exists

Pass condition:

- Security model for custody is clearly defined before migration

### 8. UX readiness

- Custody field visibility rules are approved
- Required vs optional display rules are approved
- Broker wallet empty-state behavior is approved
- Legacy assets with no custody have a review-state UX plan

Pass condition:

- Frontend requirements are clear enough to avoid rework

## Recommended Pre-Implementation Verification Pack

Before Phase 9 implementation, prepare verification queries for:

- custody-eligible assets by type
- wallet-funded assets with single funding wallet
- wallet-funded assets with multiple funding wallets
- imported assets requiring custody
- available broker wallets per user
- available bank wallets per user for fixed deposits

## Go / No-Go Decision

### Go

Proceed when:

- custody-required asset types are approved
- backfill strategy is approved
- no net worth formula change is planned
- no new account table is needed

### No-Go

Do not proceed when:

- funding and custody are still being treated as the same field
- legacy backfill ambiguity has not been reviewed
- frontend flows are not aligned on required custody fields
- reporting logic is expected to count custody as additional value
