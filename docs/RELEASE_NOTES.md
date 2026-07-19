# Wealth OS Release Notes

> **Current Version:** v1.2.13<br>
> **Release Date:** 2026-07-19<br>
> **Build:** 2026.07.19<br>
> **Source Baseline:** `9a28d09`<br>
> **Status:** Stable source; production database synchronized through migration `20260719184500`.

## What's New

- Authenticated runtime coverage for all primary pages and canonical read services.

## Fixed

- Maintenance Fee and Expense allocation no longer fails with PostgreSQL `42804` when Asset tags are text and allocation snapshots are text arrays.
- Scheduled recurring failure logging, budget-period upsert, and Financial Account compatibility promotion no longer contain ambiguous PL/pgSQL columns.

## Improved

- Allocation validation, accounting math, RPC signature, immutable history, RLS, and role grants remain unchanged.

## Database and Breaking Changes

Migration `20260719183000` repairs the existing RPC tag conversion without changing its public signature. Migration `20260719183500` removes only the uniquely guarded one-BDT runtime-audit record and restores all immutable triggers. Migration `20260719184500` qualifies three confirmed runtime-ambiguous columns. No breaking changes.

## Known Issues

- Comprehensive destructive CRUD automation remains unsuitable for a real production account; isolated test-user coverage remains future work.
- Automated market-price feeds remain planned.
- Canonical ownership compatibility blockers remain intentionally unchanged.

## Upcoming Features

Canonical Ownership Refactor, market-data integration, and authenticated browser regression coverage.

## Older Releases

- **v1.2.12:** Native Notification Completion.
- **v1.2.11:** Canonical Number Display.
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
