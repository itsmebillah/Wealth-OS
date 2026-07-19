# Wealth OS Release Notes

> **Current Version:** v1.2.5<br>
> **Release Date:** 2026-07-19<br>
> **Build:** 2026.07.19<br>
> **Source Baseline:** `c25eccd`<br>
> **Status:** Stable source; production database synchronized through migration `20260719143546`

## What's New

- Financial Products now appear in canonical Portfolio Value, Net Worth, wealth allocation, Analytics, and Reports.
- A dedicated Financial Products KPI opens DPS/FDR banking details.

## Fixed

- Product-native contracts are no longer omitted because they lack a legacy Asset projection.
- Legacy contract projections are guarded against duplicate counting.

## Improved

- Cash Available remains liquid-only and excludes locked DPS/FDR balances.
- Dashboard product details reuse canonical snapshots, projections, schedules, and health metrics.

## Database and Breaking Changes

Migration `20260719143546` extends canonical wealth reads and adds a read-only Dashboard product drill-down. Accounting and transaction posting are unchanged.

## Known Issues

- Automatic deposit execution and FDR renewal execution are not implemented.
- Financial Product PDF/Excel exports remain planned.
- Authenticated browser E2E automation is not configured.
- Corporate-action command workflows and automated market-price feeds remain planned.

## Upcoming Features

Corporate-action commands, market-data integration, deposit automation/reconciliation, FDR renewal, PDF/Excel statements, and authenticated browser regression coverage.

## Older Releases

- **v1.2.4:** Mutual Fund Creation Recovery.
- **v1.2.3:** Dashboard KPI Drill-downs.
- **v1.2.2:** Smart Valuation Engine.
- **v1.2.1:** Asset-aware Valuation UX and governed unit-price persistence.
- **v1.2.0:** Brokerage-style Investment Position Engine Upgrade.
- **v1.1:** Financial Products Engine, projection versus reality, premium CRUD, Dashboard, Analytics, banking UX, reports, and reminders.
- **v1.0:** Canonical accounts, contracts, investments, valuations, performance, portfolio, analytics, and release hardening.

See [Changelog](CHANGELOG.md), [Financial Products](FINANCIAL_PRODUCTS.md), and the canonical [Future Roadmap](FUTURE.md).
- **v1.1.1:** Simplified Financial Products creation and synchronized documentation.
