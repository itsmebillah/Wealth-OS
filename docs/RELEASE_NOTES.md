# Wealth OS Release Notes

> **Current Version:** v1.1.1<br>
> **Release Date:** 2026-07-17<br>
> **Build:** 2026.07.17<br>
> **Source Baseline:** `cae7c01`<br>
> **Status:** Stable source; production database synchronized through migration 059

## What's New

- Simplified DPS/FDR creation with Basic Information and collapsible Advanced Settings.
- Live canonical total deposit, expected profit/maturity, maturity date, remaining deposits/days, and monthly schedules.
- Current in-app About metadata, searchable User Manual, and Release Notes page.

## Fixed

- Removed manual inputs for derived maturity and profit values.
- Aligned FDR preview and final submission projection settings.
- DPS progress now follows confirmed deposits instead of optimistic automatic-payment state.

## Improved

- FDR projections expose monthly schedules.
- Documentation and application metadata now share v1.1.1 terminology and limitations.

## Database and Breaking Changes

No database change or migration is required. The five-step creation wizard is replaced by Basic/Advanced; RPC and database contracts are unchanged.

## Known Issues

- Automatic deposit execution and FDR renewal execution are not implemented.
- Financial Product PDF/Excel exports remain planned.
- Authenticated browser E2E automation is not configured.

## Upcoming Features

Deposit automation/reconciliation, FDR renewal, PDF/Excel statements, and authenticated browser regression coverage.

## Older Releases

- **v1.1:** Financial Products Engine, projection versus reality, premium CRUD, Dashboard, Analytics, banking UX, reports, and reminders.
- **v1.0:** Canonical accounts, contracts, investments, valuations, performance, portfolio, analytics, and release hardening.

See [Changelog](CHANGELOG.md), [Financial Products](FINANCIAL_PRODUCTS.md), and [Roadmap](ROADMAP.md).
