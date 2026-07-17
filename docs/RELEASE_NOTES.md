# Wealth OS Release Notes

> **Current Version:** v1.2.1<br>
> **Release Date:** 2026-07-17<br>
> **Build:** 2026.07.17<br>
> **Source Baseline:** `8246b38`<br>
> **Status:** Stable source; production database synchronized through migration 061

## What's New

- Asset-type-aware valuation labels and inputs.
- Backend-derived totals for securities, Gold, Crypto, and other quantity holdings.
- Direct estimates for Land, Rental Property, Real Estate, and Business assets only.

## Fixed

- Removed the generic editable valuation total.
- Closed the authenticated legacy RPC path that accepted quantity-asset totals.
- Preserved canonical valuation history and position synchronization.

## Improved

- Valuation history explains unit price × canonical quantity.
- Live totals come from the same backend calculator used for persistence.

## Database and Breaking Changes

Migration 061 adds input evidence and asset-aware context/calculation/persistence RPCs. Authenticated callers must use the new persistence RPC; service-role compatibility is preserved.

## Known Issues

- Automatic deposit execution and FDR renewal execution are not implemented.
- Financial Product PDF/Excel exports remain planned.
- Authenticated browser E2E automation is not configured.
- Corporate-action command workflows and automated market-price feeds remain planned.

## Upcoming Features

Corporate-action commands, market-data integration, deposit automation/reconciliation, FDR renewal, PDF/Excel statements, and authenticated browser regression coverage.

## Older Releases

- **v1.2.0:** Brokerage-style Investment Position Engine Upgrade.
- **v1.1:** Financial Products Engine, projection versus reality, premium CRUD, Dashboard, Analytics, banking UX, reports, and reminders.
- **v1.0:** Canonical accounts, contracts, investments, valuations, performance, portfolio, analytics, and release hardening.

See [Changelog](CHANGELOG.md), [Financial Products](FINANCIAL_PRODUCTS.md), and the canonical [Future Roadmap](FUTURE.md).
- **v1.1.1:** Simplified Financial Products creation and synchronized documentation.
