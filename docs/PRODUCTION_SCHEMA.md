# Production Schema Reference

Last updated: 2026-06-18

This document records production-verified schema facts for Wealth OS. Treat this file as the first stop before writing SQL, RPCs, frontend queries, or migrations.

## Developer Guidance

- Never assume production schema from local migration intent.
- Never create missing enums to satisfy application code unless a phase explicitly approves a schema change.
- Always verify production columns before referencing them in SQL, RPCs, or frontend Supabase queries.
- Prefer `text` validation layers over PostgreSQL enum assumptions unless the enum is verified in production.
- Use adaptive migrations for existing production tables: `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`.
- Do not reference `updated_at`, `reference_no`, or custom types unless production verification confirms they exist on that table.

## Verified Production Assumptions

- `public.transaction_type` does not exist.
- `transactions.reference_no` does not exist.
- `goals.updated_at` does not exist.
- Transaction type validation must be text-based and compatible with the values in `transactions.transaction_type`.
- Search, recurring, export, forecast, budget, and audit queries must not depend on a PostgreSQL transaction enum.

## Verified Production Tables

### transactions

Verified production columns:

- `id`
- `transaction_date`
- `transaction_type`
- `category`
- `asset_id`
- `wallet_id`
- `amount`
- `notes`
- `created_at`
- `user_id`
- `to_wallet_id`
- `fee`
- `tax`
- `description`

Verified current production values observed in `transaction_type`:

- `asset_purchase`
- `bonus_share`
- `deposit`
- `expense`
- `profit`
- `rights_share`

Additional canonical values supported by local schema/migrations may include:

- `withdrawal`
- `transfer`
- `buy`
- `sell`
- `dividend`
- `interest`
- `income`
- `maintenance_fee`
- `adjustment`
- `valuation_update`
- `asset_sale`

Before relying on any value in production, verify it exists in either the table data or the active check constraint.

### goals

Verified production columns:

- `id`
- `name`
- `target_amount`
- `current_amount`
- `target_date`
- `status`
- `created_at`
- `user_id`
- `priority`
- `notes`

Known production absence:

- `updated_at`

Use `created_at` for goal recency sorting unless production verification shows another column.

## Local Canonical Tables From Migrations

These tables exist in the repository migrations and may or may not already be present in production. Verify before use.

### Sprint 1 Financial Accounts (migration 041; deployment must be verified)

- `financial_account_types`
- `financial_accounts`

Read model:

- `financial_account_balances`

Creation RPC:

- `create_financial_account(jsonb)`

Compatibility rule:

- `financial_accounts.legacy_wallet_id` links one canonical account to one existing wallet.
- Existing net worth, dashboard, reports, transactions, and custody continue to use wallets during Sprint 1.
- Credit Card is foundation-only and does not post or enter net worth.
- Existing Cash Savings assets remain unchanged until a separately approved value migration.

### Sprint 2 Contract Engine (migration 042; deployment must be verified)

Tables:

- `contract_types`
- `contracts`
- `dps_contract_terms`
- `fixed_deposit_contract_terms`
- `contract_schedule_entries`
- `contract_state_history`
- `contract_valuations`

Read models:

- `contract_projection_snapshot`
- `contract_accounting_hooks`
- `contract_valuation_hooks`
- `contract_performance_hooks`
- `contract_cash_flow_hooks`

RPCs:

- `create_contract(jsonb)`
- `update_contract(uuid, jsonb)`
- `close_contract(uuid, date, numeric, text)`

Compatibility rule:

- `contracts.legacy_asset_id` is a one-to-one link to the existing asset projection.
- Existing asset values remain the only values counted by net worth, portfolio, reports, profitability, and ranking.
- Existing DPS/FDR assets are linked without changing financial values and remain `needs_review` until contractual terms can be verified.
- Planned schedules are not automation instructions in Sprint 2.

### Core

- `users`
- `asset_categories`
- `wallets`
- `assets`
- `transactions`
- `goals`

### Income And Asset Accounting

- `asset_types`
- `asset_income_events`

### Allocations

- `expense_allocations`
- `expense_allocation_lines`

### Recurring

- `recurring_rules`
- `recurring_rule_runs`

Production verification already confirmed an existing `recurring_rules` table with these starting columns:

- `id`
- `name`
- `transaction_type`
- `amount`
- `frequency`
- `next_run`
- `is_active`
- `created_at`
- `user_id`

Phase 14 migrations add canonical recurring columns adaptively.

### Budget

- `budget_periods`
- `budget_lines`

### Documents

- `documents`

Document storage bucket:

- `wealth-documents`

### Notifications And Activity

Current frontend notification and activity behavior is generated/reused through the notification engine and client-side activity layer. Do not assume a persisted `activity_log` table exists unless production verification confirms it.

## Canonical RPCs In Current Migration Set

Verify existence in production before calling from new code.

### Security And Helpers

- `current_app_user_id()`
- `set_updated_at()`
- `is_supported_recurring_transaction_type(text)`

### Asset And Accounting

- `validate_asset_custody(...)`
- `ensure_wallet_funded_asset_purchase(...)`
- `create_asset_with_funding(...)`
- `asset_accounting_drift_audit()`
- `asset_expense_charge_lines()`
- `asset_profitability_snapshot()`

### Allocation

- `create_allocated_expense(...)`

### Recurring

- `calculate_recurring_next_run_date(date, text, integer, date)`
- `preview_recurring_rule(jsonb)`
- `create_recurring_rule(jsonb)`
- `update_recurring_rule(uuid, jsonb)`
- `toggle_recurring_rule(uuid, text)`
- `archive_recurring_rule(uuid)`
- `run_recurring_rule_once(uuid, date)`
- `run_due_recurring_rules(date)`

### Budget

- `calculate_budget_line_actual(...)`
- `create_budget_period(jsonb)`
- `upsert_budget_line(jsonb)`
- `archive_budget_line(uuid)`
- `budget_actuals(uuid)`
- `budget_summary(uuid)`
- `budget_status_for_values(...)`
- `budget_tracking(uuid)`
- `current_budget_tracking(text, date)`
- `budget_tracking_summary(uuid)`
- `current_budget_tracking_summary(text, date)`

### Forecast

- `normalize_forecast_window_days(integer)`
- `forecast_projection(integer)`
- `goal_completion_forecast()`
- `current_cash_balance()`
- `cash_flow_forecast(integer)`
- `cash_flow_forecast_windows()`
- `normalize_net_worth_forecast_scenario(text)`
- `current_net_worth()`
- `net_worth_forecast(integer, text)`
- `net_worth_forecast_scenarios(integer)`
- `net_worth_forecast_windows(text)`

### Search

- `global_search(text, integer)`

### Valuation (local migration 044)

- `valuation_methods`
- `valuation_sources`
- `valuations`
- `current_valuation_selections`
- `canonical_asset_valuations`
- `canonical_financial_account_valuations`
- `canonical_wealth_valuations`
- `canonical_asset_performance_inputs`
- `record_asset_valuation(jsonb)`

Valuation history is append-only to authenticated clients. Current selection is deterministic by effective date, recorded time, and valuation ID. Legacy asset values remain synchronized compatibility projections.

### Performance (local migration 045)

- `performance_metric_definitions`
- `canonical_performance_snapshot(date)`
- `canonical_portfolio_performance(date)`
- `canonical_income_ranking(date,date)`

`asset_profitability_snapshot()` and `position_snapshot` are compatibility projections over the canonical Performance Engine. Advanced metrics remain explicitly unavailable until their required historical series are approved and implemented.

## Known Drift Risks

### Sprint 5 Canonical Performance Engine (local migration 045)

Migration 045 must follow migrations 041–044. Production rollout must run `045_canonical_performance_engine_verification.sql` and compare current profitability and ranking output before enabling the updated frontend.

### Sprint 6 Portfolio and Net Worth Engine (local migration 046)

Migration 046 introduces the canonical holdings and aggregation boundary:

- `portfolio_classification_rules`
- `canonical_portfolio_holdings(date)`
- `canonical_portfolio_engine(date)`
- `portfolio_daily_snapshots`
- `capture_daily_portfolio_snapshot(date)`
- `canonical_net_worth_history(date,date)`

`current_net_worth()` remains backward compatible and delegates to canonical holdings. `position_snapshot.allocation_percent` uses the complete portfolio denominator. Dashboard, Wallet exposure, Reports, Analytics, Valuation summaries, and exports consume the Portfolio Engine. Contracts and Positions remain enrichment links and are never counted separately from their Asset projection.

Migration `20260719143546` adds the necessary exception for product-native DPS/FDR created by migration 049: contracts with no `legacy_asset_id` become canonical `financial_product` holdings sourced from `financial_product_snapshot` and current immutable projections. Asset-backed legacy contracts stay on their original projection, preventing duplicates. These rows are illiquid assets, never Cash Available.

Migration 046 must follow migration 045. Execute `046_portfolio_net_worth_engine_verification.sql` through an authenticated application session before enabling the Sprint 6 frontend.

### Sprint 4 Valuation Engine (local migration 044)

Migration 044 must be applied only after migrations 041–043. Its backfill is guarded by Asset, Wallet, Transaction, and wallet-balance baselines. Production deployment must run `044_valuation_engine_verification.sql` before application rollout.

### Sprint 3 Investment Engine (local migration 043)

Migration 043 adds canonical `instrument_types`, `instruments`, `positions`, `position_lots`, `investment_trades`, `lot_disposals`, `position_valuations`, and `corporate_actions` objects. Operational products are Stock, Mutual Fund, ETF, and Gold; Crypto and Business Investments remain foundation-only.

Migration 060 adds optional `investment_trades.notes` plus `record_investment_buy(jsonb)`, `preview_investment_trade(jsonb)`, and `investment_position_engine(uuid)`. The wrapper delegates posting to migration 043; the preview and summary read canonical positions, lots, valuations, trades, and corporate actions without replacing accounting logic.

Migration `20260719142121` replaces only `record_investment_buy(jsonb)` so a new Mutual Fund without a ticker receives a deterministic internal `MF-…` identifier before the wrapper delegates to migration 043 accounting. No tables, constraints, trade formulas, or public signatures change.

Migration 061 adds `valuations.input_mode`, `input_unit_price`, and `input_quantity`, plus asset-aware context, calculation, and persistence RPCs. Authenticated execution of legacy `record_asset_valuation(jsonb)` is revoked; service-role access remains for governed compatibility.

Migration `20260717065001` preserves those signatures and extends the context/calculator payload with canonical position cost basis and performance preview fields. It changes no tables, transactions, lots, or accounting rules.

Governed RPCs are `execute_investment_buy(jsonb)`, `execute_investment_sell(jsonb)`, and `update_position_market_price(uuid,numeric,date)`. `position_snapshot` and `position_lot_snapshot` are owner-scoped read models. The linked asset remains the only existing net-worth projection, while the profitability RPC consumes Position values for linked holdings and preserves the legacy formula for every other asset.

- Local `001_core_schema.sql` contains a broader transaction check constraint than currently observed production values.
- Some migrations previously assumed `public.transaction_type`; production does not have that enum.
- Some search/export code historically referenced `transactions.reference_no`; production does not have that column.
- Some notification/goal code historically referenced `goals.updated_at`; production does not have that column.
- Documents evolved from legacy asset-linked metadata to general linked-entity metadata; production must be verified before using newer columns.

## Verification Checklist Before New SQL

1. Verify table exists with `to_regclass('public.table_name')`.
2. Verify every referenced column with `information_schema.columns`.
3. Verify every RPC with `pg_proc` and `pg_get_function_arguments`.
4. Verify every enum/type with `pg_type`; do not assume custom enums.
5. Verify RLS and policies for new persisted tables.
6. Prefer a verification SQL file next to every migration.
# Sprint 7 canonical Analytics and Reporting

Migration `047_analytics_reporting_engine.sql` adds the `analytics-v1` read model:

- `canonical_transaction_analytics(date,date,text)` provides zero-filled Daily, Weekly, Monthly, Quarterly, and Yearly Income, Expense, and Cash Flow series.
- `canonical_analytics_engine(date,date,text)` is the only approved KPI, analytics, reporting, ranking, time-series, and visualization response.
- Dashboard, Analytics, Monthly/Yearly Reports, and analytical exports consume `frontend/js/analytics.service.js`.
- The engine delegates balances, valuations, performance, allocations, and ranking inputs to migrations 044 through 046; it does not modify accounting formulas or stored financial data.
