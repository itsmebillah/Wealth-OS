# Sprint 5 — Canonical Performance Engine

## Scope

Sprint 5 establishes `canonical_performance_snapshot(date)` as the only approved financial-performance calculation source. It operates over governed transactions, Investment Engine trades and cost basis, immutable expense allocations, and the Sprint 4 canonical valuation history.

The engine supports Financial Accounts, Stocks, Mutual Funds, ETF, Gold, Crypto, Business Investments, Real Estate, Loans, DPS, FDR, Savings Certificates, legacy Cash Savings assets, and future asset types through a generic fallback.

## Canonical metrics

- Profit and Loss
- Simple ROI
- Annualized ROI
- Income Yield
- Realized Gain
- Unrealized Gain
- Total Return
- Dividend Return
- Capital Gain
- Net Return

Raw values remain numeric. `performance.service.js` owns display formatting and exposes the backward-compatible `profit`, `rawROI`, and `roi` fields without recalculating them.

Money Weighted Return, Time Weighted Return, Risk Adjusted Return, Benchmark Comparison, Volatility, and Sharpe Ratio are registered in `performance_metric_definitions`. Their numeric outputs remain `NULL` and their status is `not_yet_available`; Sprint 5 does not invent missing financial history.

## Calculation contract

For governed Positions, invested cost, remaining cost basis, and realized gains are reconstructed from Investment Engine trades up to the requested as-of date. Migrated Positions without governed trades retain their approved Position cost-basis projection.

For legacy assets, the approved profitability equation is preserved:

`Net Return = Current Value + Returned Capital + Passive Income - Purchase Value - Direct Expense - Allocated Expense`

For governed Positions:

`Net Return = Realized Gain + Current Value - Remaining Cost Basis + Passive Income - Direct Expense - Allocated Expense`

Simple ROI uses Net Return divided by Purchase Value. Annualized ROI is available only with a positive basis, a positive compounding factor, and more than zero holding days. Unavailable metrics remain `NULL`.

## Service and consumer impact

- `asset_profitability_snapshot()` is retained as a compatibility RPC and delegates to the canonical engine.
- `position_snapshot` delegates profit, ROI, and gain fields to the canonical engine.
- Dashboard and Analytics use `canonical_portfolio_performance(date)` rather than browser reducers.
- Reports use `canonical_income_ranking(date,date)` for period income performance.
- Asset Details expose canonical annualized return, yield, realized gain, unrealized gain, and calculation version.
- Best, Lowest, Top, Bottom, Portfolio, and Analytics rankings sort only canonical raw outputs through the existing deterministic ranking module.

## Database and migration impact

Migration 045 adds only the metric-definition registry and functions/views. It does not modify accounting data. A transaction-scoped baseline aborts the migration if Asset, Transaction, or Valuation counts or values change.

Performance values are calculated at query time, so transaction, expense, trade, and valuation writes require no cache invalidation trigger. The metric registry documents that refresh contract explicitly.

## Backward compatibility

Existing Assets, Dashboard, Analytics, Reports, Ranking, Portfolio, Contract hooks, and profitability API shapes remain available. Sold, matured, and closed asset ranking behavior remains unchanged. Missing canonical performance makes an asset ineligible rather than coercing ROI or profit to zero.

## Testing and deployment

The automated suite covers positive, negative, zero, unavailable, mixed-output mapping, historical as-of support, supported product families, advanced metric placeholders, ranking eligibility, and removal of browser-side Position calculators.

The local environment does not include PostgreSQL or Supabase CLI. Migration 045 and its verification SQL must pass in staging before production deployment.
