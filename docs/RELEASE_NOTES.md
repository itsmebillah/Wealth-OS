# Wealth OS Release Notes

> **Current Version:** v1.2.3<br>
> **Release Date:** 2026-07-19<br>
> **Build:** 2026.07.19<br>
> **Source Baseline:** `5aa2a47`<br>
> **Status:** Stable source; production database synchronized through migration `20260719134905`

## What's New

- Clickable Portfolio Value, Net Worth, and Cash Available KPIs.
- Canonical breakdown tables, allocation charts, smart summaries, Net Worth reconciliation, and cash account details.
- Responsive bottom-sheet behavior and keyboard-accessible KPI cards.

## Fixed

- Replaced visible “Worst” performance labels with “Lowest Performer.”
- Petty Cash no longer falls into generic Cash.

## Improved

- Meaningful empty states direct users to Assets or Financial Accounts.
- Holding rows open the canonical asset detail experience.

## Database and Breaking Changes

Migrations `20260719133955` and `20260719134905` add and correct a read-only canonical Dashboard composition RPC. Accounting is unchanged.

## Known Issues

- Automatic deposit execution and FDR renewal execution are not implemented.
- Financial Product PDF/Excel exports remain planned.
- Authenticated browser E2E automation is not configured.
- Corporate-action command workflows and automated market-price feeds remain planned.

## Upcoming Features

Corporate-action commands, market-data integration, deposit automation/reconciliation, FDR renewal, PDF/Excel statements, and authenticated browser regression coverage.

## Older Releases

- **v1.2.2:** Smart Valuation Engine.
- **v1.2.1:** Asset-aware Valuation UX and governed unit-price persistence.
- **v1.2.0:** Brokerage-style Investment Position Engine Upgrade.
- **v1.1:** Financial Products Engine, projection versus reality, premium CRUD, Dashboard, Analytics, banking UX, reports, and reminders.
- **v1.0:** Canonical accounts, contracts, investments, valuations, performance, portfolio, analytics, and release hardening.

See [Changelog](CHANGELOG.md), [Financial Products](FINANCIAL_PRODUCTS.md), and the canonical [Future Roadmap](FUTURE.md).
- **v1.1.1:** Simplified Financial Products creation and synchronized documentation.
