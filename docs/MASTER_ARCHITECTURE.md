# Wealth OS Master Architecture

## Immutable Canonical Ownership

One financial entity belongs to one owner module for its full lifecycle:

| Owner module | Canonical entities |
|---|---|
| Investments | Stocks, Mutual Funds, ETFs, Bonds, tradeable Sukuk, Crypto |
| Financial Products | DPS, FDR, Sanchayapatra, Pension, Treasury Products |
| Financial Accounts | Cash, Bank Accounts, MFS, Broker Cash |
| Assets | Land, Property, physical Gold, Business, Dairy Farm, Fish Farm, Vehicles, Machinery, Collectibles |

Dashboard, Analytics, Reports, Net Worth, Portfolio, Wealth Allocation, and KPI calculations consume owner services only. They never own entities or duplicated calculations. Compatibility projections that create a second financial record are transitional non-compliance, not canonical ownership. Investment Asset projections, Financial Account Wallet projections, historical Financial Product Asset projections, and ambiguous Gold ownership must be redesigned before related feature expansion.

Last updated: 2026-06-18

Wealth OS is a personal wealth management system that combines assets, wallets, transactions, allocations, recurring rules, budgets, forecasts, notifications, search, documents, and exports.

## Completed Phases

- Phase 1: Core schema and security foundation
- Phase 2: Supabase migration readiness and income-producing asset foundation
- Phase 9: Custody wallet architecture and funding model
- Phase 10: Market asset position planning and accounting consistency
- Phase 12: Expense allocation engine and profitability foundation
- Phase 13: Notification engine, activity log, coming-soon hardening, and dashboard header refinements
- Phase 14: Recurring transactions schema, CRUD RPCs, run-once engine, UI, allocation compatibility, notifications, and automation runner
- Phase 15: Budget foundation, tracking engine, UI, and notification integration design
- Phase 16: Forecast foundation, goal forecast, cash flow forecast, and net worth forecast
- Phase 17: Global search
- Phase 18: Export center
- Phase 19: Documents foundation
- Phase 20: Audit/investigation UX and production drift hotfixes
- Phase 21: Schema hardening and documentation

## Active Modules

- Dashboard
- Assets
- Wallets
- Transactions
- Goals
- Allocations
- Profitability
- Notifications
- Activity Log
- Recurring Rules
- Budget
- Forecast
- Global Search
- Documents
- Export Center
- Reports
- Analytics
- Settings

## Frontend Structure

Primary frontend entry:

- `frontend/index.html`

Core JavaScript:

- `frontend/js/app.js`
- `frontend/js/supabase.js`
- `frontend/js/search.js`
- `frontend/js/notifications.js`
- `frontend/js/documents.js`

Recent maintainability boundary:

- Search behavior lives in `search.js`.
- Notification and activity behavior lives in `notifications.js`.
- Document page behavior lives in `documents.js`.
- Shared app routing and remaining modules still live in `app.js`.

## Canonical Data Sources

- Transactions remain the accounting ledger for cash, income, expenses, and asset actions.
- Wallet balances should be derived from wallet opening balances plus transaction deltas.
- Asset profitability should reuse allocation and transaction-backed RPCs where available.
- Budget actuals should be derived from transactions and allocation charge lines, not duplicated.
- Forecasting should consume existing transactions, recurring rules, budgets, goals, wallets, and assets.
- Notifications and activity should reuse generated notification/activity objects unless a persisted table is verified.

## Canonical RPC Layer

### Recurring

- `is_supported_recurring_transaction_type(text)`
- `calculate_recurring_next_run_date(date, text, integer, date)`
- `preview_recurring_rule(jsonb)`
- `create_recurring_rule(jsonb)`
- `update_recurring_rule(uuid, jsonb)`
- `toggle_recurring_rule(uuid, text)`
- `archive_recurring_rule(uuid)`
- `run_recurring_rule_once(uuid, date)`
- `run_due_recurring_rules(date)`

### Allocation And Profitability

- `create_allocated_expense(...)`
- `asset_expense_charge_lines()`
- `asset_profitability_snapshot()`

### Budget

- `create_budget_period(jsonb)`
- `upsert_budget_line(jsonb)`
- `archive_budget_line(uuid)`
- `budget_actuals(uuid)`
- `budget_summary(uuid)`
- `budget_tracking(uuid)`
- `current_budget_tracking(text, date)`
- `budget_tracking_summary(uuid)`
- `current_budget_tracking_summary(text, date)`

### Forecast

- `forecast_projection(integer)`
- `goal_completion_forecast()`
- `current_cash_balance()`
- `cash_flow_forecast(integer)`
- `current_net_worth()`
- `net_worth_forecast(integer, text)`

### Search

- `global_search(text, integer)`

## Known Limitations

- Production does not have `public.transaction_type`; transaction validation must be text-based.
- Production does not have `transactions.reference_no`; search and export must use verified fields such as `description`, `notes`, and available transaction metadata.
- Production does not have `goals.updated_at`; use `created_at` unless a newer production column is verified.
- Document metadata has legacy and canonical shapes; verify production columns before shipping code that assumes linked entities beyond assets.
- Activity log is currently generated/reused by frontend integration; do not assume a persisted `activity_log` table.
- Export center should only export verified fields or gracefully omit unavailable fields.
- Search should remain tolerant of missing optional fields.

## Developer Rules

- Never assume schema.
- Never create missing enums as a compatibility shortcut.
- Always verify production columns first.
- Separate production-verified facts from proposed schema.
- Keep migrations adaptive and rollback-safe.
- Add verification SQL for every schema/RPC phase.
- Prefer canonical RPCs for accounting, budget, allocation, and forecast calculations.
- Avoid duplicate frontend calculations when an RPC is the canonical source.

## Architecture Direction

The next architecture priority is hardening around discoverability and traceability:

- Search should find records without relying on fragile optional columns.
- Documents should work through verified metadata and Supabase Storage.
- Export should provide user-controlled backup using verified schema fields.
- Audit UX should connect generated activity, notifications, allocations, recurring rules, budgets, forecasts, and source transactions.
