# Wealth OS Release Notes

> **Current Version:** v1.2.0<br>
> **Release Date:** 2026-07-17<br>
> **Build:** 2026.07.17<br>
> **Source Baseline:** `bc7a216`<br>
> **Status:** Stable source; production database synchronized through migration 060

## What's New

- Brokerage-style investment positions with live backend trade previews.
- Canonical portfolio/position summaries and unified transaction/corporate-action history.
- Current value, weighted average cost, realized/unrealized return, ROI, day gain, and portfolio contribution.

## Fixed

- Removed manual investment cost basis, value, profit/loss, ROI, and gain inputs.
- Removed browser-side lot-disposal and portfolio aggregation calculations.
- Preserved backend oversell rejection.

## Improved

- Buy and sell forms request only real-world trade facts.
- Position History covers current and future brokerage event types.

## Database and Breaking Changes

Migration 060 adds optional trade notes and canonical read/preview RPCs. Existing investment accounting RPCs and stored accounting are unchanged; there are no breaking changes.

## Known Issues

- Automatic deposit execution and FDR renewal execution are not implemented.
- Financial Product PDF/Excel exports remain planned.
- Authenticated browser E2E automation is not configured.
- Corporate-action command workflows and automated market-price feeds remain planned.

## Upcoming Features

Corporate-action commands, market-data integration, deposit automation/reconciliation, FDR renewal, PDF/Excel statements, and authenticated browser regression coverage.

## Older Releases

- **v1.1:** Financial Products Engine, projection versus reality, premium CRUD, Dashboard, Analytics, banking UX, reports, and reminders.
- **v1.0:** Canonical accounts, contracts, investments, valuations, performance, portfolio, analytics, and release hardening.

See [Changelog](CHANGELOG.md), [Financial Products](FINANCIAL_PRODUCTS.md), and the canonical [Future Roadmap](FUTURE.md).
- **v1.1.1:** Simplified Financial Products creation and synchronized documentation.
