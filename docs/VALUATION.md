# Smart Valuation Engine

> **Version:** v1.2.2  
> **Last Updated:** 2026-07-17  
> **Status:** Production migration `20260717065001` applied

## Input boundary

Quantity assets accept only a real-world unit price. Stock and Dividend Stock use price per share; Mutual Fund uses NAV per unit; ETF, Gold ETF, Bond, and future Sukuk holdings use price per unit; Gold uses price per gram; Crypto uses coin price. Land, Rental Property, Business, Artwork, Collectibles, and Livestock use a direct estimated value because no governed measurable quantity exists.

The UI never accepts total market value, average cost, invested amount, profit, ROI, gain percentage, current position value, or portfolio contribution for a quantity holding.

## Canonical calculation

`asset_valuation_input_context(uuid)` resolves the governed label, mode, canonical position/asset quantity, average cost, and invested basis. `calculate_asset_type_aware_valuation(uuid,numeric,numeric)` calculates the live preview. `record_asset_type_aware_valuation(jsonb)` persists the real-world input through the existing append-only valuation engine.

For quantity assets:

`current value = canonical quantity × current unit price`

Unrealized profit, ROI/gain, current position value, and portfolio contribution are returned by the same backend boundary. The browser only formats these values.

## Historical evidence

Valuation history stores the submitted unit price and canonical quantity. The existing canonical valuation observation retains its required derived value for current-value selection and historical compatibility; the frontend does not submit that total.

## History Analytics

Asset valuation history now presents the existing immutable observations as both a professional timeline and table. Each observation shows previous valuation, current valuation, increase/decrease, percentage change, appreciation/depreciation status, and elapsed time since the prior update. These are presentation analytics derived from stored history; current selection, Net Worth, Portfolio, accounting, and valuation persistence remain unchanged.

Investment price observations use a separate paginated price-history view because Positions remain the source of their brokerage facts. The view derives previous price chronologically and displays market value, unrealized result, ROI, source, notes, updater, and update time. It does not create an Asset valuation or a second holding.

## Verification example

GP purchases of 10 × 100, 5 × 110, and 20 × 95 produce quantity 35, invested amount 3,450, and weighted average cost 98.571428…. At current price 103, the engine derives value 3,605, unrealized profit 155, and ROI 4.4928%.

Run `supabase/062_smart_valuation_engine_verification.sql` and `npm test`.
