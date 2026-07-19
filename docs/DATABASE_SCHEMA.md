# Database Schema

> **Purpose:** Canonical repository-level catalog of database objects  
> **Last Updated:** 2026-07-17  
> **Status:** Implemented in local migrations; production deployment must be verified  
> **Related Documents:** [Accounting](ACCOUNTING.md) · [API](API.md) · [Production Schema](PRODUCTION_SCHEMA.md)

## Table of Contents

- [Conventions](#conventions)
- [Table Catalog](#table-catalog)
- [Relationships](#relationships)
- [Views and Read Models](#views-and-read-models)
- [Functions, RPCs, Triggers, and Indexes](#functions-rpcs-triggers-and-indexes)
- [RLS](#rls)

## Conventions

Application primary keys are UUIDs. Owner records use `user_id → users.id`; `users.auth_user_id → auth.users.id`. Foreign keys connect domain children to their parent. Migrations use ordered timestamp filenames and mostly idempotent DDL. Exact columns, constraints, and index definitions remain canonical in `supabase/migrations/`; do not infer production deployment from this catalog.

## Table Catalog

| Table | Purpose and principal relationships |
|---|---|
| `users` | Application profile; unique auth identity; parent of owner data. |
| `asset_categories`, `asset_types` | Reference classification and accounting metadata for assets. |
| `wallets` | Legacy/compatibility cash container; owned by user. |
| `assets` | Owned wealth projection; classified by category/type and optionally linked to funding/custody wallets. |
| `transactions` | Canonical cash/activity ledger; optional source/destination wallet and asset FKs. |
| `goals` | Owned savings targets. |
| `asset_income_events` | Asset income event history; links asset and optional wallet/transaction. |
| `expense_allocations` | Immutable allocation master linked to a source expense transaction. |
| `expense_allocation_lines` | Balanced per-asset children of an allocation. |
| `recurring_rules` | Owned templates and schedules for recurring transactions/allocations. |
| `recurring_rule_runs` | Idempotent execution history linked to rule and generated records. |
| `budget_periods` | User/currency/time-period budget container. |
| `budget_lines` | Category or scope limits within a budget period. |
| `documents` | Owner-scoped storage metadata and linked-entity metadata; schema evolved adaptively. |
| `deleted_accounts_audit` | Anonymous deletion timestamp/source and one-way email digest; inaccessible to clients. |
| `financial_account_types` | Reference types and accounting behavior for canonical accounts. |
| `financial_accounts` | Owned canonical accounts; optional one-to-one `legacy_wallet_id`. |
| `contract_types` | Reference definitions for contract products. |
| `contracts` | Owned contract root; optional account and one-to-one legacy asset projection. |
| `dps_contract_terms`, `fixed_deposit_contract_terms` | One-to-one subtype terms. |
| `contract_schedule_entries` | Planned/actual contract cash-flow schedule. |
| `contract_state_history` | Append-style contract lifecycle history. |
| `contract_valuations` | Contract valuation history/projections. |
| `instrument_types`, `instruments` | Investment product reference/catalog records. |
| `positions` | Owned holding root linking instrument, custody/funding accounts, and legacy asset. |
| `position_lots` | Acquisition lots and remaining quantities. |
| `investment_trades` | Governed buy/sell records tied to position and ledger effects. |
| `lot_disposals` | Sell-to-lot realization links. |
| `position_valuations` | Position market-value history. |
| `corporate_actions` | Position-level corporate events. |
| `valuation_methods`, `valuation_sources` | Reference catalogs for valuation provenance. |
| `valuations` | Append-only asset/account valuation observations. |
| `current_valuation_selections` | Deterministic selected valuation per subject. |
| `performance_metric_definitions` | Metric contract and availability metadata. |
| `portfolio_classification_rules` | Mapping rules used by the portfolio engine. |
| `portfolio_daily_snapshots` | Protected daily aggregate history. |

Legacy tables referenced defensively by security migrations—`asset_notes`, `goal_contributions`, and `notifications`—are not created by the canonical local chain shown here; production existence must be verified.

Migration `20260719151742` adds optional `source_label` and `notes` evidence fields to `position_valuations` plus read/command RPCs for canonical preview and paginated history analytics. Migration `20260719152612` repairs exact inserted-row resolution. Neither migration changes Position ownership, `legacy_asset_id`, holdings, accounting, public signatures, or compatibility projections.

Migration `20260719153941` repairs Investment posting so it never assigns `assets.total_cost_basis`, a stored generated column since migration 007. Its expression remains `purchase_price + acquisition_costs`; no table, constraint, accounting formula, or RPC signature changes.

Migration `20260719155907` classifies the single transaction for a newly opened Investment Position as `asset_purchase`, while additional lots remain `buy`. The Financial Account ID is still resolved to its compatibility Wallet ID, `investment_trade_id` remains linked, and no second ledger row is created.

## Relationships

All owner data converges on `users`. Transactions connect cash (`wallets`) and wealth (`assets`). Canonical accounts may project to wallets; contracts and investment positions may project to assets. Those links are enrichment/compatibility links and must not cause double counting. Allocation lines, lots, schedules, histories, and valuations are children of their master records.

## Views and Read Models

Views include `wallet_balances`, `financial_account_balances`, contract projection/accounting/valuation/performance/cash-flow hooks, `position_snapshot`, `position_lot_snapshot`, canonical asset/account/wealth valuations, and `canonical_asset_performance_inputs`. Parameterized set/JSON functions provide performance, portfolio, net-worth history, transaction analytics, and the unified analytics engine.

## Functions, RPCs, Triggers, and Indexes

Public callable RPCs are cataloged in [API](API.md). Internal helpers validate ownership, custody, allocations, contracts, investments, valuations, and supported types; synchronize compatibility projections; protect immutable ledger/snapshot records; and update timestamps. Indexes cover owner FKs, parent FKs, dates, statuses, lookup codes, current selections, and uniqueness (including user/name and one-to-one compatibility links). Consult the defining migration for exact order/predicate.

## RLS

RLS is enabled for user-owned and reference tables. Owner policies use `current_app_user_id()` or equivalent auth mapping; reference catalogs permit authenticated reads and deny arbitrary writes. Sensitive audit data has a deny-all authenticated policy. Views/functions must still preserve caller ownership filters; security-definer routines explicitly derive the current user. Run the paired verification SQL after every deployment.
