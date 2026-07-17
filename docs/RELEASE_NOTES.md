# Wealth OS Release Notes

> **Current Version:** v1.2.2<br>
> **Release Date:** 2026-07-17<br>
> **Build:** 2026.07.17<br>
> **Source Baseline:** `2c645f0`<br>
> **Status:** Stable source; production database synchronized through migration `20260717065001`

## What's New

- Brokerage-grade live valuation previews from canonical holding quantity and cost basis.
- Mutual Fund NAV, share, unit, gram, and coin-specific inputs.
- Direct estimates for non-quantity Land, Property, Business, Artwork, Collectibles, and Livestock.

## Fixed

- Quantity assets cannot submit total market value.
- Mutual Funds no longer show a generic unit-price label.

## Improved

- Preview shows value, average cost, invested amount, unrealized profit, ROI/gain, and portfolio contribution.
- The GP 35-share example is covered in database and frontend regression checks.

## Database and Breaking Changes

Migration `20260717065001` extends the compatible asset-aware context/calculator RPCs without changing accounting or persistence rules.

## Known Issues

- Automatic deposit execution and FDR renewal execution are not implemented.
- Financial Product PDF/Excel exports remain planned.
- Authenticated browser E2E automation is not configured.
- Corporate-action command workflows and automated market-price feeds remain planned.

## Upcoming Features

Corporate-action commands, market-data integration, deposit automation/reconciliation, FDR renewal, PDF/Excel statements, and authenticated browser regression coverage.

## Older Releases

- **v1.2.1:** Asset-aware Valuation UX and governed unit-price persistence.
- **v1.2.0:** Brokerage-style Investment Position Engine Upgrade.
- **v1.1:** Financial Products Engine, projection versus reality, premium CRUD, Dashboard, Analytics, banking UX, reports, and reminders.
- **v1.0:** Canonical accounts, contracts, investments, valuations, performance, portfolio, analytics, and release hardening.

See [Changelog](CHANGELOG.md), [Financial Products](FINANCIAL_PRODUCTS.md), and the canonical [Future Roadmap](FUTURE.md).
- **v1.1.1:** Simplified Financial Products creation and synchronized documentation.
