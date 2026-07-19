# Wealth OS Release Notes

> **Current Version:** v1.2.4<br>
> **Release Date:** 2026-07-19<br>
> **Build:** 2026.07.19<br>
> **Source Baseline:** `718fa67`<br>
> **Status:** Stable source; production database synchronized through migration `20260719142121`

## What's New

- Tickerless Mutual Funds can be created through the canonical Investment flow.
- A user-provided fund code remains supported when one exists.

## Fixed

- Mutual Fund creation no longer fails generic symbol validation when a fund has no exchange ticker.

## Improved

- The Mutual Fund form uses “Fund Code (optional)” and explains that an internal identifier is generated when unavailable.

## Database and Breaking Changes

Migration `20260719142121` updates the existing buy wrapper without changing its public signature, tables, or accounting. It delegates posting to the original canonical RPC.

## Known Issues

- Automatic deposit execution and FDR renewal execution are not implemented.
- Financial Product PDF/Excel exports remain planned.
- Authenticated browser E2E automation is not configured.
- Corporate-action command workflows and automated market-price feeds remain planned.

## Upcoming Features

Corporate-action commands, market-data integration, deposit automation/reconciliation, FDR renewal, PDF/Excel statements, and authenticated browser regression coverage.

## Older Releases

- **v1.2.3:** Dashboard KPI Drill-downs.
- **v1.2.2:** Smart Valuation Engine.
- **v1.2.1:** Asset-aware Valuation UX and governed unit-price persistence.
- **v1.2.0:** Brokerage-style Investment Position Engine Upgrade.
- **v1.1:** Financial Products Engine, projection versus reality, premium CRUD, Dashboard, Analytics, banking UX, reports, and reminders.
- **v1.0:** Canonical accounts, contracts, investments, valuations, performance, portfolio, analytics, and release hardening.

See [Changelog](CHANGELOG.md), [Financial Products](FINANCIAL_PRODUCTS.md), and the canonical [Future Roadmap](FUTURE.md).
- **v1.1.1:** Simplified Financial Products creation and synchronized documentation.
