# Wealth OS Release Notes

> **Current Version:** v1.2.7<br>
> **Release Date:** 2026-07-19<br>
> **Build:** 2026.07.19<br>
> **Source Baseline:** `02ba9bf`<br>
> **Status:** Stable source; production database synchronized through migration `20260719152612`.

## What's New

- Instrument-aware Investment price update dialog with canonical live preview.
- Paginated Investment price Timeline/Table and enhanced Asset valuation history.

## Fixed

- Removed the ambiguous generic market-price prompt.
- Position valuation observations fetched by the service are now visible to users.

## Improved

- Optional source and notes provide valuation evidence without changing accounting.
- Asset history shows appreciation/depreciation, value change, percentage, and elapsed time.

## Database and Breaking Changes

Migrations `20260719151742` and `20260719152612` add optional position-valuation metadata and new preview/history wrapper RPCs. Existing public signatures, canonical calculations, accounting, ownership, holdings, Portfolio, and compatibility architecture are unchanged.

## Known Issues

- Authenticated browser E2E automation is not configured.
- Automated market-price feeds remain planned.
- Canonical ownership compatibility blockers remain intentionally unchanged.

## Upcoming Features

Canonical Ownership Refactor, market-data integration, and authenticated browser regression coverage.

## Older Releases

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
