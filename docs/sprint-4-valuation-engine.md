# Sprint 4 — Valuation Engine

## Scope

Sprint 4 introduces one append-only valuation history and one deterministic current valuation selection for Assets and Financial Accounts. It does not add market feeds, schedules, AI valuation, or forecasting logic.

## Architecture impact

- `valuations` is the immutable history source for effective value, recorded time, method, source, confidence, verification, and reason.
- `current_valuation_selections` identifies exactly one non-rejected current entry per subject. Selection is deterministic by effective date, recorded time, then valuation ID.
- Expected maturity values remain projections and are retained in history without replacing current carrying or market value.
- Canonical views expose asset, financial-account, and combined wealth values with freshness and missing-data fields.
- Legacy `assets.current_value` remains a compatibility projection. Existing consumers continue to work, while `asset_profitability_snapshot()` and `current_net_worth()` now resolve canonical values.
- Financial-account values mirror transaction-led wallet balances. They are read-only in the UI and do not create a second balance.

## Database impact

Migration `044_valuation_engine.sql` is additive. It creates lookup tables, history, current selections, canonical views, an authenticated manual-valuation RPC, compatibility triggers, RLS policies, and indexes. Existing values are backfilled without changing Assets, Wallets, Transactions, balances, cost basis, profit, or ROI formulas.

Supported method profiles cover market holdings (Stock, Mutual Fund, ETF, Gold, Crypto), carrying-value products (DPS, FDR, Savings Certificate, Bonds and Loans), estimated-value products (Business Investment and Real Estate), and a book-value fallback for future products.

## API impact

The frontend valuation service reads `canonical_wealth_valuations` and append-only history. Manual asset valuation uses `record_asset_valuation(jsonb)`. Automated sources are registered but cannot be impersonated through the interactive API.

## Accounting impact

No accounting formula changes. Purchase value and cost basis retain their existing sources. Profit and ROI retain the approved profitability formula. Realized gains remain transaction/position driven; unrealized gain uses canonical current value. Financial-account and liability values are signed once in the combined net-worth projection.

## Migration and compatibility

The migration snapshots legacy accounting inputs and wallet balances, performs a value-neutral backfill, then rejects and rolls back if those baselines change. Dashboard, Analytics, Reports, Portfolio, Ranking, Contracts, Investments, and forecast compatibility paths retain existing shapes.

## Testing impact

`tests/valuations.test.js` covers deterministic selection, historical entries, rejected entries, validation, raw numeric values, supported products, portfolio/net-worth inclusion, additive migration guards, and frontend load ordering. The full regression command also runs ranking, profitability, accounts, contracts, and investment suites.

## Known risks

- Migration SQL requires execution against PostgreSQL/Supabase staging before production; the local environment has no PostgreSQL or Supabase CLI.
- Existing legacy writes are captured as Manual unless they originate from the Investment Engine or a Contract-linked asset. New automated integrations must use a governed service hook rather than direct table writes.
- Currency conversion is outside Sprint 4. Values retain their subject currency, while existing asset compatibility remains BDT.
