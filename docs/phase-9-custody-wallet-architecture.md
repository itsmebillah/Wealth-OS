# Phase 9 Custody Wallet Architecture

## Purpose

Define how Wealth OS should track where an investment asset is actually held without introducing a new account table.

This document is architecture-only. It does not authorize schema changes, UI changes, or SQL execution.

## Current State

Wealth OS already supports:

- `wallets` with `wallet_type`, including `broker`
- `assets` with `asset_type_id` and `acquisition_mode`
- `transactions` with `asset_purchase` and `asset_sale`
- `asset_income_events` with optional `wallet_id`

Current accounting behavior:

- Funding for wallet-funded assets is represented by `transactions.wallet_id` on `asset_purchase`
- Sale proceeds are represented by `transactions.wallet_id` on `asset_sale`
- Asset value is represented directly on the `assets` record
- Income receipts can optionally reference a wallet through `asset_income_events.wallet_id`

Current gap:

- The platform can determine how a wallet-funded asset was purchased
- The platform cannot reliably determine where the holding is currently custodied

## Architecture Options Evaluated

### Option A: `custody_wallet_id` only

Add `custody_wallet_id` to `assets`.

Pros:

- Solves the actual missing problem: current holding location
- Works for both `wallet_funded` and `imported` assets
- Supports broker-wise reporting and future dividend workflows
- Avoids duplicating funding source state already stored in transactions

Cons:

- Requires backfill strategy for existing assets
- Requires UI validation for specific asset types

### Option B: `funding_wallet_id` only

Add `funding_wallet_id` to `assets`.

Pros:

- Makes funding visible directly on the asset

Cons:

- Duplicates data already stored in `asset_purchase.wallet_id`
- Creates drift risk between `assets` and `transactions`
- Does not solve current custody reporting
- Does not help imported holdings

### Option C: both `custody_wallet_id` and `funding_wallet_id`

Pros:

- Makes both concepts explicit on the asset record

Cons:

- Introduces duplicated funding truth
- Increases migration complexity and maintenance risk
- Creates reconciliation burden between asset-level and transaction-level state

### Option D: derive custody entirely from transactions

Pros:

- Avoids schema changes

Cons:

- Current transaction model does not express custody changes reliably
- Imported holdings have no funding transaction
- Existing `asset_purchase` and `asset_sale` describe money movement, not necessarily current custody
- Future broker transfers would become hard to model without overloading transaction meaning

## Recommended Architecture

Use:

- `custody_wallet_id` on `assets`
- Do not add `funding_wallet_id` on `assets`
- Continue deriving funding source from `asset_purchase` and `asset_sale` transactions

Recommended meaning of fields:

- `transactions.wallet_id` on `asset_purchase` = source of funds used to acquire the asset
- `transactions.wallet_id` on `asset_sale` = wallet that receives sale proceeds
- `assets.custody_wallet_id` = current wallet or account-like location where the asset is held
- `asset_income_events.wallet_id` = wallet where dividend, interest, or profit was received

## Why This Is the Cleanest Long-Term Model

This model separates three different concepts:

1. Funding source
2. Current custody location
3. Income settlement destination

Those concepts may match in some cases, but they should not be forced to be identical.

Example:

- Cash wallet funds a broker purchase
- Asset is held in a broker wallet
- Dividends are swept into a bank wallet

That is a valid flow and should be supported without duplicating funding state.

## Asset Type Custody Rules

### Custody required

- `stock`
- `dividend_stock`
- `mutual_fund`
- `crypto`
- `bond`
- `fixed_deposit`

Reason:

These are institution-held, broker-held, exchange-held, or bank-held instruments. Custody matters for portfolio and income reporting.

### Custody optional

- `business_investment`

Reason:

Some business investments are externally custodied, but many are direct ownership positions.

### Custody not required

- `land`
- `dairy_farm`
- `fish_farm`
- `rental_property`

Reason:

These are directly owned real or operating assets, not normally held inside a broker-style wallet.

## Recommended Metadata Extension

Future schema should likely support asset-type-level custody rules:

- `asset_types.requires_custody_wallet boolean`
- `asset_types.preferred_custody_wallet_type wallet_type`

This is preferred over hardcoding custody rules in frontend logic.

## Validation Rules

### Asset ownership and wallet ownership

- `custody_wallet_id` must belong to the same user as the asset

### Asset type requirement

- If the selected `asset_type` requires custody, `custody_wallet_id` must be present

### Wallet type compatibility

- If `preferred_custody_wallet_type` is defined, selected custody wallet must match it

Suggested examples:

- `stock`, `dividend_stock`, `mutual_fund`, `bond` -> prefer `broker`
- `crypto` -> initially allow `broker`; future expansion may support dedicated custody semantics
- `fixed_deposit` -> likely prefer `bank`

### Acquisition mode compatibility

- `wallet_funded` assets may have both a funding transaction and a custody wallet
- `imported` assets may omit funding history but still require custody when the asset type requires it

## Reporting Impact

### Portfolio reporting

New capabilities:

- Holdings by broker wallet
- Holdings by custody location
- Cross-check between uncustodied and custodied assets

No formula change:

- Portfolio value should remain the sum of `assets.current_value`

### Broker-wise reporting

This is the main reporting unlock.

Examples:

- total holdings by broker
- number of assets held per broker
- custody allocation across brokers

### Dividend and passive income tracking

Custody tracking improves future dividend workflows by separating:

- where the asset is held
- where the income was received

This supports:

- custody-to-income reconciliation
- dividend source reporting by broker
- sweep workflows where income lands outside custody

### Asset sale workflow

Asset sale should continue to post cash proceeds to a wallet through `asset_sale`.

Future workflow should also define:

- whether custody is cleared automatically on full sale
- whether partial sales leave custody unchanged

### Net worth calculations

No change should be made to net worth formulas.

Current rule should remain:

- wallet balances come from wallet opening balances plus transaction flows
- portfolio value comes from asset current values

Custody is classification metadata, not a value source. It must not create additional counted wealth.

## Rollout Strategy

### Phase 9A

- schema planning
- backfill planning
- no enforcement yet

### Phase 9B

- add custody capture to asset create/edit flows
- show custody only for relevant asset types

### Phase 9C

- broker-wise portfolio reporting
- custody-aware asset detail views

### Phase 9D

- enforce custody requirement for specified asset types
- add manual review support for legacy ambiguous assets

## Backfill Strategy

Safe inference:

- for `wallet_funded` assets with exactly one purchase wallet, use that wallet as initial custody candidate

Do not auto-infer when:

- multiple purchase wallets exist
- no purchase transaction exists
- imported holdings lack reliable provenance

Those assets should remain null until reviewed.

## Risks

### High

- Enforcing custody too early may break imported or ambiguous legacy holdings

### Medium

- Adding `funding_wallet_id` would duplicate accounting truth and create drift

### Medium

- UI duplication in transaction and asset flows increases rollout risk if custody rules are not applied consistently

### Low

- Custody metadata itself is low-risk if reporting logic keeps it non-financial

## Final Recommendation

Phase 9 should introduce current custody tracking through `assets.custody_wallet_id`, while keeping acquisition funding derived from transactions.

This is the smallest migration-safe architecture that:

- preserves current accounting hardening
- supports wallet-funded and imported holdings
- enables broker-wise reporting
- prepares the platform for dividend and custody-aware analytics
- avoids creating a new account table
