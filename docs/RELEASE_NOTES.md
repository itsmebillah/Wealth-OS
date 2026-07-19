# Wealth OS Release Notes

> **Current Version:** v1.2.11<br>
> **Release Date:** 2026-07-19<br>
> **Build:** 2026.07.19<br>
> **Source Baseline:** `b0ab4cf`<br>
> **Status:** Stable source; production database synchronized through migration `20260719155907`.

## What's New

- Number Display settings for Full Numbers, Compact, and Auto presentation.
- One canonical formatter across Dashboard, tables, reports, Analytics, charts, drill-downs, Portfolio, Investments, Financial Products, Assets, liabilities, and goals.

## Fixed

- Amounts below BDT 100,000 no longer use K abbreviations.
- Decimal prices and NAVs retain up to two visible decimal places.

## Improved

- Full Numbers always expands values, Compact abbreviates values from one lakh, and Auto abbreviates only from one crore.

## Database and Breaking Changes

No migration is required. Existing public signatures, canonical calculations, accounting amounts, ownership, and compatibility architecture are unchanged.

## Known Issues

- Authenticated browser E2E automation is not configured.
- Automated market-price feeds remain planned.
- Canonical ownership compatibility blockers remain intentionally unchanged.

## Upcoming Features

Canonical Ownership Refactor, market-data integration, and authenticated browser regression coverage.

## Older Releases

- **v1.2.10:** Executive Dashboard Simplification.
- **v1.2.9:** Wallet-funded Asset Purchase Recovery.
- **v1.2.8:** Investment Buy Recovery.
- **v1.2.7:** Investment & Asset Valuation UX.
- **v1.2.6:** Native Browser/PWA Notifications.
- **v1.2.5:** Dashboard Financial Products Integration.
- **v1.2.4:** Mutual Fund Creation Recovery.
- **v1.2.3:** Dashboard KPI Drill-downs.
- **v1.2.2:** Smart Valuation Engine.
- **v1.2.1:** Asset-aware Valuation UX and governed unit-price persistence.
- **v1.2.0:** Brokerage-style Investment Position Engine Upgrade.
- **v1.1:** Financial Products Engine, projection versus reality, premium CRUD, Dashboard, Analytics, banking UX, reports, and reminders.
- **v1.0:** Canonical accounts, contracts, investments, valuations, performance, portfolio, analytics, and release hardening.

See [Changelog](CHANGELOG.md), [Financial Products](FINANCIAL_PRODUCTS.md), and the canonical [Future Roadmap](FUTURE.md).
- **v1.1.1:** Simplified Financial Products creation and synchronized documentation.
