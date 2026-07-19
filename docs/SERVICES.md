# Frontend Services

> **Purpose:** Define frontend data-service responsibilities and public namespaces  
> **Last Updated:** 2026-07-19
> **Status:** Current  
> **Related Documents:** [Frontend](FRONTEND.md) · [API](API.md) · [Coding Standards](CODING_STANDARDS.md)

## Table of Contents

- [Service Model](#service-model)
- [Service Catalog](#service-catalog)
- [Rules](#rules)

## Service Model

`supabase.js` creates shared `wealthServiceContext` helpers and the `wealthData` facade. Domain modules either extend that facade or publish a dedicated testable namespace. Services validate/normalize payloads, call Supabase, map rows, and return UI models; rendering belongs in `app.js` or feature UI files.

## Service Catalog

| File | Namespace and responsibility |
|---|---|
| `supabase.js` | Client/session context, shared row loaders, mappings, dashboard/report/export support, wallets/goals/profile/auth/document primitives. |
| `assets.service.js` | `wealthData`: list/detail/create/update/favorite; funding/custody and canonical performance integration. |
| `transactions.service.js` | `wealthData`: transaction types/list/create/delete and allocated-expense workflow/history. |
| `budget.service.js` | `wealthData`: periods, tracking, line create/update/archive through budget RPCs. |
| `recurring.service.js` | `wealthData`: list, preview, CRUD/status/archive, run-once; automated UI scheduler returns “not implemented.” |
| `search.service.js` | `wealthData.globalSearch`: ranked RPC results and route metadata. |
| `financial-accounts.service.js` | `wealthFinancialAccounts`: map/validate/create/list canonical accounts and balances. |
| `contracts.service.js` | `wealthContracts`: contract types, list/detail, payload validation, create/update/close. |
| `investments.service.js` | `wealthInvestments`: real-world trade/price inputs and canonical backend position summaries, previews, lots, and history. Mutual Fund code is optional; other instrument symbols remain required. No browser cost-basis or performance formulas. |
| `valuations.service.js` | `wealthValuations`: type-aware input context, backend total previews, governed persistence, and immutable valuation history. |
| `valuations.service.js` | `wealthValuations`: catalogs, selection/mapping, wealth/history reads, asset valuation recording. |
| `performance.service.js` | `wealthPerformance`: canonical snapshots, portfolio performance, income ranking, asset performance mapping. |
| `portfolio.service.js` | `wealthPortfolio`: portfolio engine mapping, history, daily snapshot capture, and Dashboard KPI drill-down reads. |
| `analytics.service.js` | `wealthAnalytics`: range/grain normalization, unified analytics engine mapping and exports. |
| `asset-ranking.js` | Deterministic ranking helpers used by UI/tests. |
| `native-notifications.js` | `wealthNativeNotifications`: permission flow, per-user canonical-ID deduplication, service-worker delivery payload, and native-click message handling. |
| `documents.js`, `notifications.js`, `search.js` | Feature controllers: rendering and interaction, not canonical accounting services. |

No standalone `wallet.service.js` exists; wallet APIs remain in `supabase.js`. No separate `goals.service.js` exists.

## Rules

Use canonical service methods instead of direct queries when one exists. Preserve unavailable/null financial states. Do not duplicate accounting formulas in UI code. Map database names at the service boundary, validate before mutations, propagate Supabase errors, and keep modules loadable by Node tests where their UMD wrapper supports it.
