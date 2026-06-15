# Phase 10 Market Asset Position Planning

## Purpose

This document captures the next-step design review for market-tracked asset types without implementing schema changes yet.

In scope for the future phase:

- `stock`
- `dividend_stock`
- `mutual_fund`
- `crypto`
- `bond`

Out of scope for this document:

- dividend workflow implementation
- lot accounting
- tax logic
- new asset types

## Current Architecture Summary

Current Wealth OS tracks market assets as one asset row per holding and stores:

- asset-level cost basis fields on `assets`
- funding history through `transactions`
- custody location through `assets.custody_wallet_id`
- current market value through `assets.current_value`

This is enough for:

- net worth
- custody assignment
- high-level wallet exposure
- transaction-led invested capital

It is not enough for professional position tracking.

## Current Gaps

### Missing position primitives

The schema does not currently track:

- quantity or units held
- unit of measure
- average buy price
- average cost per unit
- realized quantity sold
- remaining quantity after partial sales
- instrument identifier such as ticker, ISIN, or symbol

### Impact of missing quantity

Without quantity support, the system cannot reliably answer:

- how many GP shares are currently held
- average entry price per share
- cost basis remaining after partial sales
- whether a sale exceeds units held
- broker position reconciliation

### Partial sale limitations

`asset_sale` can move cash back to a wallet, but the model cannot determine:

- which portion of the position was sold
- how much cost basis should remain on the asset
- realized vs unrealized profit split

### Reporting limitations

Current reporting can show:

- current total asset value
- custody wallet grouping
- total exposure

Current reporting cannot accurately show:

- broker position summaries by instrument
- open units by instrument
- average cost by instrument
- realized gains after partial exits
- quantity-based dividend expectations

## Affected Files

Likely frontend files:

- `frontend/index.html`
- `frontend/css/styles.css`
- `frontend/js/app.js`
- `frontend/js/supabase.js`

Likely database files:

- future migration after `011_*`
- possible verification SQL companion
- optional audit SQL for backfill safety

Likely reporting surfaces:

- dashboard wallet exposure
- asset detail modal
- wallet detail modal
- analytics rankings
- monthly report output

## Schema Impact

Recommended future additions on `public.assets`:

- `quantity numeric`
- `unit_label text`
- `average_unit_cost numeric`
- `symbol text` or `instrument_code text`

Recommended future transaction enhancements:

- optional `quantity numeric` on `public.transactions` for `buy`, `sell`, `asset_purchase`, `asset_sale`, and later dividend per-unit workflows

Why this is preferable:

- preserves current asset-centric UX
- avoids introducing a new account table
- supports gradual migration from value-only tracking to quantity-aware tracking

## Migration Impact

Expected migration tasks in a future phase:

1. Add nullable quantity fields first.
2. Backfill legacy assets with `quantity = null`.
3. Keep legacy value-only assets functional.
4. Add validation only for newly created quantity-aware market assets.
5. Introduce reporting fallbacks for assets without quantity.

This should be done as a non-breaking migration so existing imported and wallet-funded holdings continue to work.

## Reporting Impact

Once quantity exists, future reports can support:

- broker-wise positions
- holdings by symbol
- units held by broker wallet
- average buy price by instrument
- realized vs unrealized P/L
- dividend planning tied to units held

Without quantity, those reports remain approximate or impossible.

## Recommended Implementation Order

1. Add quantity and instrument identity fields to market assets.
2. Add quantity-aware transaction support for buy and sell flows.
3. Add validation preventing sale quantity greater than held quantity.
4. Update asset detail and wallet detail views to show units and average cost.
5. Add broker position reporting.
6. Add dividend workflow on top of quantity-aware holdings.

## Risk Assessment

### High

- Backfilling legacy holdings with guessed quantities would be unsafe.
- Partial sale logic implemented before quantity support would produce incorrect accounting.

### Medium

- Mixed value-only and quantity-aware assets will require careful UI labeling.
- ROI and profit displays may confuse users if some holdings have precise quantity data and others do not.

### Low

- Adding nullable fields alone is low-risk if validations are staged.

## Recommendation

Do not redesign the current custody/funding foundation.

Build the next market-asset phase on top of the existing model:

- keep `transactions` as funding/accounting source of truth
- keep `assets.custody_wallet_id` as holding location
- add quantity-aware position fields incrementally

This gives Wealth OS a clean path from value tracking to true portfolio position tracking without disrupting current accounting or custody workflows.
