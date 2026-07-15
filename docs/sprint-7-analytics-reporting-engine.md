# Sprint 7 - Analytics and Reporting Engine

## Canonical contract

`canonical_analytics_engine(date,date,text)` is the only approved analytics response. It composes the canonical Portfolio, Net Worth, Performance, Income Ranking, valuation history, and transaction ledger sources without changing their formulas.

The versioned `analytics-v1` response contains KPIs, portfolio and performance summaries, deterministic rankings, allocations, time series, report models, breakdowns, and normalized Pie, Line, Bar, Area, and Treemap datasets.

Supported time grains are Daily, Weekly, Monthly, Quarterly, and Yearly. Period series are zero-filled, inclusive, ordered, and deterministic.

## Transaction classification

Income Statement and Cash Flow are intentionally distinct:

- Income: Income, Dividend, Interest, and Profit.
- Expense: Expense and Maintenance Fee, including their fees and taxes.
- Cash inflow: Deposit, Income, Dividend, Interest, Profit, Asset Sale, and Sell, net of fees and taxes.
- Cash outflow: Withdrawal, Expense, Buy, Asset Purchase, and Maintenance Fee, including fees and taxes.
- Internal Transfer principal is excluded from external cash flow; transfer fees and taxes are outflow.
- Bonus Share, Rights Share, Adjustment, and Valuation Update are non-cash analytics events.

This prevents deposits and asset-sale proceeds from being reported as earned income, and prevents investment purchases and withdrawals from being reported as operating expenses.

## KPI rules

- Current Net Worth and Liquidity Ratio delegate to the Portfolio Engine.
- Best Performer and Lowest Return use canonical Performance outputs, valid ROI first, Profit fallback, and Asset ID fallback.
- Lowest Return is unavailable when fewer than two assets are eligible.
- Top and Bottom lists are generated from one ranked list and cannot overlap.
- Monthly Growth compares current Net Worth with the latest immutable snapshot before the current month.
- YTD Return is available only when prior-year canonical valuation history exists. It uses the change in canonical Net Return divided by current canonical purchase value; unavailable history remains `null`.
- Expense Ratio is period expense divided by period income and remains `null` when income is zero.
- Allocation percentages, Largest Holding, Liquidity, Diversification, Institution, Currency, and Risk distributions delegate to the Portfolio Engine.

## Reports and compatibility

Dashboard, Analytics, Monthly Report, profitability export, and net-worth export consume the shared `wealthAnalytics` service. The service maps canonical raw values into the existing UI contracts; pages do not aggregate transactions or rank assets independently.

Monthly and yearly reports share the same date-range engine. Historical balance-sheet accuracy remains limited to available canonical valuations and immutable Net Worth snapshots; missing history is exposed rather than fabricated.

Risk Analytics is foundation-only in Sprint 7. It exposes governed risk allocation and an explicit `foundation` status; it does not invent volatility, market risk, or recommendations.

## Deployment

Apply migration 047 after migrations 041 through 046. Run `047_analytics_reporting_engine_verification.sql` using an authenticated application session. Verify response structure, source equality, transaction classifications, time grains, ranking distinctness, report equations, visualizations, privileges, and the analytics transaction index.
