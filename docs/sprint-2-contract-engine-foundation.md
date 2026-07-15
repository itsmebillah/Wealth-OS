# Sprint 2: Contract Engine Foundation

Status: implemented locally. Migration 042 must be deployed and verified after migration 041 and before the Sprint 2 frontend is released.

## Scope

Sprint 2 introduces the generic Contract Engine and activates two product families:

- DPS
- Fixed Deposit

Savings Certificate, Loan, Pension, Insurance, and Recurring Investment Plan are registered as foundation-only contract types. They cannot be created through the Sprint 2 service.

## Canonical and Compatibility Boundary

`public.contracts` owns contract identity, lifecycle, ownership, maturity, closure, and data-quality state. Product-specific terms are stored in normalized subtype tables.

Every contract may link to one legacy asset through `contracts.legacy_asset_id`. The linked asset remains the sole value included by the existing dashboard, net worth, portfolio, reports, profitability, and ranking paths. Contract projections must never be added to those totals separately.

New funded DPS and Fixed Deposit contracts reuse `create_asset_with_funding(...)`. The selected Savings Account is debited once through the existing `asset_purchase` accounting path, and the linked asset projection is created in the same database transaction.

Existing DPS and Fixed Deposit assets are linked to contracts without changing their values. Missing contractual terms remain null and the contract is marked `needs_review`.

## Lifecycle

Supported states:

- Draft
- Active
- Matured
- Closed
- Closed Early
- Cancelled
- Archived

State changes are appended to `contract_state_history`. History has no authenticated write policy and is written only through Contract Engine RPCs.

Sprint 2 provides create, terms update, and close operations. Closing records lifecycle, cancels remaining planned schedule rows, records a closure valuation, and creates a pending closure cash-flow hook. It does not credit cash automatically. Until a future settlement workflow atomically credits cash, the linked asset remains active at the closure value so existing net-worth totals do not lose the unsettled receivable.

## Schedules

DPS creation produces one planned installment row per month and one maturity inflow row. Installments represented by the initial funded amount are marked `fulfilled_before_tracking`; they are not posted again.

Fixed Deposit creation produces a principal outflow reference and a planned maturity inflow.

There is no schedule runner, reminder, notification, recurring automation, or automatic transaction generation in Sprint 2.

## Projection Rules

The Contract Engine does not infer expected maturity from a rate.

- Expected profit rate is stored as contractual metadata.
- Expected maturity is supplied by the user or source document.
- DPS expected profit is expected maturity minus total scheduled contributions.
- Fixed Deposit expected maturity must equal principal plus expected profit.
- Current DPS deposited amount comes from the linked asset cost basis.
- Current Fixed Deposit carrying value comes from the linked asset valuation.

These are contract projections, not settled income.

## Hook Boundaries

Read models expose:

- Accounting linkage and pending closure-posting state
- Current and historical contract valuation linkage
- Existing asset profitability linkage
- Planned contract cash flows

Hooks do not post ledger entries or duplicate performance calculations.

## Backward Compatibility

Sprint 2 does not change existing formulas or consumers for:

- Net worth
- Portfolio
- Dashboard
- Reports
- Asset profitability
- Performance ranking

The migration records and compares legacy wallet, asset, and transaction counts and values. It rolls back if the legacy backfill changes any accounting input.

## Deployment Order

1. Apply and verify migration 041.
2. Apply `supabase/migrations/20260715000042_042_contract_engine_foundation.sql`.
3. Run `supabase/042_contract_engine_foundation_verification.sql`.
4. Verify RLS using authenticated owner and cross-owner test sessions.
5. Test DPS and Fixed Deposit creation against a funded Savings Account.
6. Deploy the Sprint 2 frontend only after reconciliation passes.

## Explicitly Deferred

- Reminder engine
- Notifications
- Automatic installments
- Recurring automation
- Forecasting
- AI
- Automatic maturity or closure settlement
- Legacy contract remediation workflow
