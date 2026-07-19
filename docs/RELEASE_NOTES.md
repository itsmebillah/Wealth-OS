# Wealth OS Release Notes

> **Current Version:** v1.2.8<br>
> **Release Date:** 2026-07-19<br>
> **Build:** 2026.07.19<br>
> **Source Baseline:** `8d183e9`<br>
> **Status:** Stable source; production database synchronized through migration `20260719153941`.

## What's New

- Canonical Investment creation now honors the generated Asset cost-basis contract.

## Fixed

- Fixed initial Investment buys failing with `cannot insert a non-DEFAULT value into column "total_cost_basis"`.
- Fixed the same invalid assignment in compatibility projection synchronization used after additional buys, sells, and price updates.

## Improved

- Verification now guards the generated expression and both canonical posting functions against regression.

## Database and Breaking Changes

Migration `20260719153941` removes explicit writes to generated `assets.total_cost_basis`. Existing public signatures, canonical calculations, accounting, ownership, holdings, Portfolio, and compatibility architecture are unchanged.

## Known Issues

- Authenticated browser E2E automation is not configured.
- Automated market-price feeds remain planned.
- Canonical ownership compatibility blockers remain intentionally unchanged.

## Upcoming Features

Canonical Ownership Refactor, market-data integration, and authenticated browser regression coverage.

## Older Releases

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
