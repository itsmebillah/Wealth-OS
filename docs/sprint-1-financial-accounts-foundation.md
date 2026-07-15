# Sprint 1: Financial Accounts Foundation

Status: implemented locally; migration 041 must be deployed before canonical account creation is enabled in an environment.

## Scope

Sprint 1 introduces the Financial Account domain without replacing or mutating the existing wallet accounting projection.

Supported account types:

- Cash
- Savings Account
- Broker Account
- Mobile Financial Service
- Credit Card (foundation only; no posting or balance behavior)

## Compatibility Boundary

`public.financial_accounts` is the canonical account identity. `public.wallets` remains the operational compatibility projection used by existing transactions, balance calculations, dashboard, net worth, portfolio custody, analytics, reports, exports, recurring rules, and documents during Sprint 1.

Each existing wallet is backfilled to exactly one Financial Account. The Financial Account record does not add another value to net worth. Its balance read model reuses `public.wallet_balances` through `legacy_wallet_id`.

New Cash, Savings, Broker, and Mobile Financial Service accounts are created through `create_financial_account(jsonb)`. The RPC creates the canonical account and legacy wallet projection in one database transaction.

Older clients that still create or update wallets remain compatible. A database synchronization trigger creates or updates the linked Financial Account identity without changing the wallet balance or any financial calculation.

## Cash Savings Compatibility

Existing `cash_savings` assets are not changed, copied, deleted, revalued, or excluded from existing calculations. The asset form marks Cash Savings as a legacy choice and prevents selecting it for a new asset. Existing records remain visible and editable.

Moving the value of an existing Cash Savings asset into a Financial Account is intentionally deferred to a later approved migration cohort because counting both records would inflate net worth.

## Accounting and Reporting Impact

Sprint 1 does not change:

- Wallet balance formulas
- Asset values
- Transaction posting
- Portfolio calculations
- Net worth formulas
- Profit or ROI calculations
- Performance eligibility or ranking
- Dashboard data construction
- Analytics and report calculations

Credit Card remains non-operational until its approved liability-ledger behavior is implemented. It cannot be created through the Sprint 1 RPC or UI.

## Deployment Order

1. Apply `supabase/migrations/20260715000041_041_financial_accounts_foundation.sql`.
2. Run `supabase/041_financial_accounts_foundation_verification.sql`.
3. Confirm every verification query returns its documented expected result.
4. Deploy the frontend only after the migration verification passes.

The frontend can still read legacy wallets if the new read model is unavailable, but it will not silently create legacy-only wallets when migration 041 is missing.

## Rollback and Recovery

Before frontend cutover, rollback can disable the new UI and RPC while leaving the additive account records in place. Existing calculations continue to use wallets.

Do not delete backfilled Financial Accounts during an incident. Prefer disabling canonical account creation and returning the frontend to the legacy read path. Destructive cleanup requires a separately reviewed migration after ownership and count reconciliation.
