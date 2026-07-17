# Roadmap and Sprint History

> **Purpose:** Separate completed repository work from planned direction  
> **Last Updated:** 2026-07-17  
> **Status:** Current  
> **Related Documents:** [Changelog](CHANGELOG.md) · [Future Features](FUTURE_FEATURES.md) · [Release Notes](RELEASE_NOTES.md)

## Table of Contents

- [Previous Work](#previous-work)
- [Current Phase](#current-phase)
- [Sprint History](#sprint-history)
- [Future Roadmap](#future-roadmap)

## Previous Work

Phases 1–2 established core schema, security, and income-producing assets. Phases 9–12 added funding/custody, cost-basis consistency, market positions, and allocation/profitability. Phases 14–20 added recurring, budgets, forecasts, search, documents, export/audit UX, drift hotfixes, and account lifecycle work.

## Current Phase

The current release is v1.2.0. Production migration history is synchronized through 060. Investments derive brokerage position values, weighted average cost, realized/unrealized results, ROI, day gain, and allocation from canonical backend services.

## Sprint History

| Sprint | Repository result |
|---|---|
| 1 | Financial accounts foundation and wallet compatibility. |
| 2 | DPS/FDR contract foundation and hooks. |
| 3 | Instruments, positions, lots, trades, disposals, corporate actions. |
| 4 | Append-only valuation-v1 and canonical selection. |
| 5 | Performance-v1 and compatibility profitability/ranking. |
| 6 | Portfolio-v1, canonical net worth, allocations, daily snapshots/history. |
| 7 | Analytics-v1 unified reporting/time-series engine. |
| Release hardening | Cross-engine contracts, security/invariant/orphan checks, regression coverage. |

## Future Roadmap

Next Financial Products priorities are automatic deposit execution/reconciliation, FDR renewal execution, PDF/Excel statements, and authenticated browser E2E coverage. Other candidates remain in [Future Features](FUTURE_FEATURES.md).
