# Changelog

> **Purpose:** Summarize chronological project milestones  
> **Last Updated:** 2026-07-17  
> **Status:** Repository-derived  
> **Related Documents:** [Roadmap](ROADMAP.md) · [Release Notes](RELEASE_NOTES.md)

## Table of Contents

- [2026-07-15](#2026-07-15)
- [Earlier Phases](#earlier-phases)
- [Breaking and Compatibility Notes](#breaking-and-compatibility-notes)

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

No intentional public breaking release is documented. Canonical engines retain legacy wallet/asset projections while changing read ownership. Known production absences (`transaction_type` enum, `reference_no`, goal `updated_at`) required text-safe compatibility fixes. Exact deployment dates and semantic version tags are **Not Yet Implemented**.
