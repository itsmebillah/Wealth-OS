# Public API Reference

> **Purpose:** Document externally callable application interfaces  
> **Last Updated:** 2026-07-17  
> **Status:** Current local implementation  
> **Related Documents:** [Services](SERVICES.md) · [Security](SECURITY.md) · [Database Schema](DATABASE_SCHEMA.md)

## Table of Contents

- [Conventions](#conventions)
- [Supabase Data API](#supabase-data-api)
- [RPC Catalog](#rpc-catalog)
- [Errors and Examples](#errors-and-examples)
- [Apps Script API](#apps-script-api)

## Conventions

The browser uses the Supabase JavaScript client. Table/view access is PostgREST JSON under the authenticated session. PostgreSQL names use snake_case; frontend services map to camelCase. RPC parameter names are exact and should be read from `pg_get_function_arguments` or the defining migration before a new caller is added. Unless explicitly granted otherwise, RPCs require `authenticated` and derive ownership from the session.

## Supabase Data API

Public client CRUD is used for owner-scoped profiles, wallets, assets, transactions, goals, document metadata, and suitable domain records under RLS. Reference catalogs are read-only to authenticated clients. Canonical views are read-only. Storage operations target `wealth-documents` under user-scoped paths/policies.

## RPC Catalog

| Domain | RPCs | Input / output contract |
|---|---|---|
| Account | `delete_current_user_account(text)` | Optional source; returns deleted app/auth IDs and timestamp; transactional hard delete. |
| Assets | `create_asset_with_funding(...)` | Typed asset/funding fields; returns created ID; rejects custody/funds violations. |
| Allocation | `create_allocated_expense(...)` | Asset type, wallet, date, amount/fee/tax, method/type; returns source transaction/allocation/count/total. |
| Profitability | `asset_expense_charge_lines()`, `asset_profitability_snapshot()` | No client owner input; return owner-scoped charge/performance rows. |
| Recurring | `preview_recurring_rule(jsonb)`, `create_recurring_rule(jsonb)`, `update_recurring_rule(uuid,jsonb)`, `toggle_recurring_rule(uuid,text)`, `archive_recurring_rule(uuid)`, `run_recurring_rule_once(uuid,date)`, `run_due_recurring_rules(date)` | Payload or rule ID; preview/mutation/run result rows. Scheduler invocation is backend-capable; UI automation remains unavailable. |
| Budget | `create_budget_period(jsonb)`, `upsert_budget_line(jsonb)`, `archive_budget_line(uuid)`, `budget_actuals(uuid)`, `budget_summary(uuid)`, `budget_tracking(uuid)`, `current_budget_tracking(text,date)`, `budget_tracking_summary(uuid)`, `current_budget_tracking_summary(text,date)` | Period/line payloads or IDs; owner-scoped actual/tracking summaries. |
| Forecast | `forecast_projection(integer)`, `goal_completion_forecast()`, `current_cash_balance()`, `cash_flow_forecast(integer)`, `cash_flow_forecast_windows()`, `current_net_worth()`, `net_worth_forecast(integer,text)`, scenario/window helpers | Window/scenario inputs; projection rows/JSON. |
| Search | `global_search(text,integer)` | Query (minimum enforced by caller) and bounded limit; ranked route metadata. |
| Accounts | `create_financial_account(jsonb)` | Account payload; returns canonical account result. |
| Contracts | `create_contract(jsonb)`, `update_contract(uuid,jsonb)`, `close_contract(uuid,date,numeric,text)` | Contract payload/lifecycle fields; returns governed contract result. |
| Financial Products | `create_financial_product(jsonb)`, `record_dps_deposit(uuid,uuid,date,numeric,text)`, `record_financial_product_event(jsonb)`, draft/duplicate/archive/attachment RPCs | Product-native commands; derived values use the shared projection engine and confirmed deposits reuse Transactions. |
| Financial Product reads | `financial_products_dashboard_metrics(date)`, `financial_products_analytics_phase_2b(date)`, `financial_products_banking_experience(date)`, `financial_products_reports(integer,integer)`, `financial_products_notifications(date)` | Owner-scoped Dashboard, Analytics, banking schedule, report, and reminder payloads. |
| Investments | `record_investment_buy(jsonb)`, `execute_investment_sell(jsonb)`, `update_position_market_price(uuid,numeric,date)`, `preview_investment_trade(jsonb)`, `investment_position_engine(uuid)` | Governed facts, backend previews, canonical brokerage summaries, and unified trade/corporate-action history. The buy wrapper derives a deterministic internal identifier only for tickerless Mutual Funds, then delegates posting to the original accounting RPC. |
| Valuations | `asset_valuation_input_context(uuid)`, `calculate_asset_type_aware_valuation(uuid,numeric,numeric)`, `record_asset_type_aware_valuation(jsonb)` | Governed label, quantity/cost basis, live value/profit/ROI/contribution preview, and type-aware persistence. Authenticated users cannot call the legacy generic-total RPC. |
| Investment valuation UX | `preview_position_market_price(uuid,numeric)`, `record_position_market_price(jsonb)`, `position_valuation_history(uuid,integer,integer)` | Canonical price preview, optional evidence metadata, and paginated chronological history. The record wrapper delegates accounting to the unchanged position price RPC. |
| Valuation | `record_asset_valuation(jsonb)` | Validated method/source/effective-date/value payload; returns valuation ID. |
| Performance | `canonical_performance_snapshot(date)`, `canonical_portfolio_performance(date)`, `canonical_income_ranking(date,date)` | As-of/range dates; canonical metric rows. |
| Portfolio | `canonical_portfolio_holdings(date)`, `canonical_portfolio_engine(date)`, `capture_daily_portfolio_snapshot(date)`, `canonical_net_worth_history(date,date)` | Dates; holdings, JSON engine result, snapshot ID/result, or history. |
| Dashboard drill-downs | `dashboard_kpi_drilldowns(date)`, `dashboard_financial_products_drilldown(date)` | Read-only composition of canonical Portfolio, Net Worth, Cash, and product-native DPS/FDR snapshots, projections, schedules, health, and ROI for four clickable KPIs. |
| Analytics | `canonical_transaction_analytics(date,date,text)`, `canonical_analytics_engine(date,date,text)` | Inclusive range and grain (`daily`…`yearly`); time series or unified JSON response. |

`*_for_user` functions and validation/normalization/synchronization functions are internal engine helpers, not browser API. Exact return columns are versioned by migration and covered by verification SQL/tests.

## Errors and Examples

Expected errors include unauthenticated session, profile/record not found, ownership violation, unsupported type/status/grain/scenario, invalid date/range, insufficient funds, custody mismatch, unbalanced allocation, duplicate run, protected mutation, and missing required data. Clients should display safe messages and never retry non-idempotent mutations blindly.

```js
const { data, error } = await supabase.rpc('canonical_portfolio_engine', {
  p_as_of_date: '2026-07-17'
});
if (error) throw error;
```

## Apps Script API

`Code.js` exposes `doGet(e)`/`doPost(e)` JSON dispatch over action parameters and spreadsheet-backed handlers. Because active deployment and consumers are not verifiable, inspect its dispatcher before use. It is not the canonical accounting API; new frontend work should use Supabase services/RPCs.
