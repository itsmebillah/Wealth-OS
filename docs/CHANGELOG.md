# Changelog

> **Purpose:** Summarize chronological project milestones  
> **Last Updated:** 2026-07-17  
> **Status:** Repository-derived  
> **Related Documents:** [Canonical Future Roadmap](FUTURE.md) · [Release Notes](RELEASE_NOTES.md)

## Table of Contents

- [v1.2.0 — 2026-07-17](#v120--2026-07-17)
- [v1.1.1 — 2026-07-17](#v111--2026-07-17)
- [2026-07-15](#2026-07-15)
- [Earlier Phases](#earlier-phases)
- [Breaking and Compatibility Notes](#breaking-and-compatibility-notes)

## v1.2.0 — 2026-07-17

**Summary:** Upgraded Investments to a backend-calculated brokerage position experience.

### Features

- Simplified buy, sell, and price-update forms with live backend previews.
- Canonical position and portfolio summaries, unlimited-buy history, day gain, and contribution.
- Unified buy, sell, dividend, bonus, split, rights, and adjustment history model.

### Bug Fixes

- Removed manual and browser-derived cost basis, value, profit/loss, ROI, and gain fields.
- Preserved backend oversell enforcement and exposed validation before submission.

### Database Changes

Migration 060 adds optional trade notes and the `record_investment_buy`, `preview_investment_trade`, and `investment_position_engine` RPCs. Existing posting functions, Transactions, lots, and accounting rules are unchanged.

### Breaking Changes

None. Existing investment posting RPCs and persisted positions remain compatible.

### Migration Notes

Apply migration 060 through the linked Supabase CLI and run `supabase/060_investment_position_engine_upgrade_verification.sql`.

### Known Limitations

Corporate-action persistence exists, but applying split, bonus, rights, and dividend events is future work. Authenticated browser E2E automation is not configured.

### Future Work

Add governed corporate-action command workflows and automated market-data providers without bypassing the canonical position engine.

## v1.1.1 — 2026-07-17

**Summary:** Simplified Financial Products creation and synchronized repository/in-app documentation.

### Features

- Basic Information with collapsible Advanced Settings for DPS/FDR.
- Live total deposit, expected profit/maturity, maturity date, remaining deposits/days, and monthly schedules.
- In-app v1.1.1 About metadata, searchable User Manual, and Release Notes.

### Bug Fixes

- Removed manual derived-value inputs and aligned FDR preview/submission settings.
- DPS progress now uses confirmed deposited value.

### Database Changes

None. Production history remains synchronized through 059.

### Breaking Changes

The five-step creation wizard is replaced by Basic/Advanced. RPC and database contracts are unchanged.

### Migration Notes

No migration is required; deploy the static frontend after verification.

### Known Limitations

Automatic deposits, FDR renewal execution, PDF/Excel product exports, and authenticated browser E2E are not implemented.

### Future Work

Implement those limitations without bypassing canonical Transactions or projection history.

## 2026-07-15

- Consolidated ordered migrations 001–048 and verification assets.
- Sprints 1–7 introduced accounts, contracts, investments, valuations, performance, portfolio/net worth, and analytics/reporting.
- Release hardening added cross-engine protection and regression tests.
- Account deletion was repaired for backend dependencies and Storage API behavior.
- Search/recurring hotfixes removed unsafe enum/column assumptions.

## Earlier Phases

- Core schema/RLS; income assets; cost-basis, funding, custody, and accounting hardening.
- Global expense allocation and transaction locking.
- Recurring rule CRUD/run-once/due-run foundation.
- Budget tracking and forecasts for goals, cash flow, and net worth.
- Global search, document storage metadata, export/audit experiences, notification/activity integration.

## Breaking and Compatibility Notes

No public database or RPC break is introduced by v1.1.1. Canonical engines retain legacy wallet/asset projections while changing read ownership. Known production absences (`transaction_type` enum, `reference_no`, goal `updated_at`) required text-safe compatibility fixes. Semantic releases are tracked from v1.1 onward.
