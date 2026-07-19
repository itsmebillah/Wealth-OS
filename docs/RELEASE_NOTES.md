# Wealth OS Release Notes

> **Current Version:** v1.2.10<br>
> **Release Date:** 2026-07-19<br>
> **Build:** 2026.07.19<br>
> **Source Baseline:** `0366979`<br>
> **Status:** Stable source; production database synchronized through migration `20260719155907`.

## What's New

- A minimal executive Dashboard centered on Net Worth, Portfolio Value, Cash Available, Portfolio Performance, and Passive Income.
- Upcoming Product Events summarizes DPS deposits, due/missed deposits, and DPS/FDR maturities and opens Financial Products when selected.

## Fixed

- No defect fix is included in this presentation-only release.

## Improved

- Product totals, allocation, ROI, distributions, health, deposit statistics, breakdowns, and history stay in their purpose-built Financial Products Analytics and Reports views instead of occupying Dashboard space.
- Recent Activity and Goals Progress share a compact responsive row, while Asset Allocation remains prominent.

## Database and Breaking Changes

No migration is required. Existing public signatures, canonical calculations, accounting amounts, ownership, holdings, Portfolio, Financial Products, and compatibility architecture are unchanged.

## Known Issues

- Authenticated browser E2E automation is not configured.
- Automated market-price feeds remain planned.
- Canonical ownership compatibility blockers remain intentionally unchanged.

## Upcoming Features

Canonical Ownership Refactor, market-data integration, and authenticated browser regression coverage.

## Older Releases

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
