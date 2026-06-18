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

## Known Drift Risks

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
