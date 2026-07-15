# Wealth OS Supabase Migration Plan

This plan covers only the current core domains:

- `users`
- `wallets`
- `assets`
- `transactions`
- `goals`

Deferred from this phase:

- notifications
- documents
- recurring rules

## 1. Target data model

Created in [migration 001](/d:/Masum/Projects/Wealth-OS/supabase/migrations/20260715000001_001_core_schema.sql).

### Tables

- `public.users`
- `public.asset_categories`
- `public.wallets`
- `public.assets`
- `public.transactions`
- `public.goals`

### Relationships

- `wallets.user_id -> users.id`
- `assets.user_id -> users.id`
- `assets.category_id -> asset_categories.id`
- `transactions.user_id -> users.id`
- `transactions.wallet_id -> wallets.id`
- `transactions.to_wallet_id -> wallets.id`
- `transactions.asset_id -> assets.id`
- `goals.user_id -> users.id`

### Derived objects

- `public.wallet_balances` view
  - mirrors the current Apps Script balance calculation from transaction history

## 2. Current Google Sheets to Supabase mapping

### Users sheet

Current columns:

- `user_id`
- `name`
- `password_hash`
- `pin_hash`
- `email`
- `theme`
- `created_at`
- `last_login`
- `status`

Target:

- `users.legacy_user_id`
- `users.full_name`
- `users.password_hash`
- `users.pin_hash`
- `users.email`
- `users.theme`
- `users.created_at`
- `users.last_login_at`
- `users.status`

### Wallets sheet

Current columns:

- `wallet_id`
- `wallet_name`
- `wallet_type`
- `current_balance`
- `currency`
- `notes`
- `created_at`
- `status`

Target:

- `wallets.legacy_wallet_id`
- `wallets.name`
- `wallets.wallet_type`
- `wallets.opening_balance`
- `wallets.currency_code`
- `wallets.notes`
- `wallets.created_at`
- `wallets.status`

Note:

- Current Apps Script recalculates balances from transactions in many places.
- For migration, treat sheet `current_balance` as the imported `opening_balance` only if transaction history is incomplete.
- If history is complete, set `opening_balance = 0` and let `wallet_balances` calculate the live balance.

### AssetCategories sheet

Current columns:

- `category_id`
- `category_name`
- `icon`
- `description`
- `created_at`
- `status`

Target:

- `asset_categories.legacy_category_id`
- `asset_categories.name`
- `asset_categories.icon`
- `asset_categories.description`
- `asset_categories.status`

### Assets sheet

Current columns:

- `asset_id`
- `asset_name`
- `category_id`
- `purchase_date`
- `purchase_value`
- `current_value`
- `status`
- `risk_level`
- `notes`
- `tags`
- `favorite`
- `created_at`

Target:

- `assets.legacy_asset_id`
- `assets.name`
- `assets.category_id`
- `assets.purchase_date`
- `assets.purchase_value`
- `assets.current_value`
- `assets.status`
- `assets.risk_level`
- `assets.notes`
- `assets.tags`
- `assets.is_favorite`
- `assets.created_at`

Tag handling:

- Current sheet stores `tags` as a comma-separated string.
- Transform into a Postgres `text[]`.

### Transactions sheet

Current columns:

- `transaction_id`
- `transaction_date`
- `asset_id`
- `wallet_id`
- `transaction_type`
- `amount`
- `quantity`
- `unit_price`
- `fee`
- `tax`
- `description`
- `reference_no`
- `created_at`

Target:

- `transactions.legacy_transaction_id`
- `transactions.transaction_date`
- `transactions.asset_id`
- `transactions.wallet_id`
- `transactions.transaction_type`
- `transactions.amount`
- `transactions.quantity`
- `transactions.unit_price`
- `transactions.fee`
- `transactions.tax`
- `transactions.description`
- `transactions.reference_no`
- `transactions.created_at`

Transfer handling:

- The current Apps Script inserts a second synthetic `Deposit` row for transfer destinations.
- In Supabase, use `to_wallet_id` for first-class transfer modeling going forward.
- During migration:
  - either preserve the exact legacy rows as imported
  - or normalize matching transfer pairs into one row with `wallet_id` + `to_wallet_id`
- Safest first migration: preserve legacy rows exactly, then normalize later.

### Goals sheet

Current columns:

- `goal_id`
- `goal_name`
- `target_amount`
- `current_amount`
- `target_date`
- `priority`
- `notes`
- `status`

Target:

- `goals.legacy_goal_id`
- `goals.name`
- `goals.target_amount`
- `goals.current_amount`
- `goals.target_date`
- `goals.priority`
- `goals.notes`
- `goals.status`

## 3. Recommended migration sequence

1. Create Supabase project.
2. Run [migration 001](/d:/Masum/Projects/Wealth-OS/supabase/migrations/20260715000001_001_core_schema.sql).
3. Export each Google Sheet tab to CSV:
   - Users
   - AssetCategories
   - Wallets
   - Assets
   - Transactions
   - Goals
4. Load `users` first.
5. Load `asset_categories`.
6. Load `wallets`.
7. Load `assets`.
8. Load `transactions`.
9. Load `goals`.
10. Validate row counts and referential integrity.
11. Validate financial outputs:
   - wallet balances
   - portfolio totals
   - goal progress

## 4. Migration implementation details

### Users

- Preserve `legacy_user_id`.
- Keep `password_hash` and `pin_hash` for compatibility in phase 1.
- If moving to Supabase Auth later:
  - create `auth.users`
  - backfill `users.auth_user_id`
  - retire `password_hash`

### Wallets

- Convert wallet types:
  - `Bank` -> `bank`
  - `MFS` -> `mfs`
  - `Cash` -> `cash`
  - `Broker` -> `broker`
- Convert statuses:
  - `Active` -> `active`
  - `Archived` -> `archived`

### Assets

- Convert statuses:
  - `Active` -> `active`
  - `Matured` -> `matured`
  - `Sold` -> `sold`
  - `Closed` -> `closed`
  - `Archived` -> `archived`
- Convert risk:
  - `Low` -> `low`
  - `Medium` -> `medium`
  - `High` -> `high`

### Transactions

- Convert types:
  - `Deposit` -> `deposit`
  - `Withdrawal` -> `withdrawal`
  - `Transfer` -> `transfer`
  - `Buy` -> `buy`
  - `Sell` -> `sell`
  - `Dividend` -> `dividend`
  - `Interest` -> `interest`
  - `Expense` -> `expense`
  - `Income` -> `income`
  - `Maintenance Fee` -> `maintenance_fee`
  - `Profit` -> `profit`
  - `Adjustment` -> `adjustment`
  - `Valuation Update` -> `valuation_update`
  - `Bonus Share` -> `bonus_share`
  - `Rights Share` -> `rights_share`
  - `Asset Purchase` -> `asset_purchase`
  - `Asset Sale` -> `asset_sale`

### Goals

- Convert priorities:
  - `Low` -> `low`
  - `Medium` -> `medium`
  - `High` -> `high`
- Convert status:
  - `Active` -> `active`
  - `Completed` -> `completed`

## 5. Frontend API replacement plan

Current frontend entry points:

- [frontend/js/app.js](/d:/Masum/Projects/Wealth-OS/frontend/js/app.js)
- [frontend/js/api.js](/d:/Masum/Projects/Wealth-OS/frontend/js/api.js)

### Current state

`app.js` still calls `google.script.run.*`.

`api.js` currently shims `google.script.run` and forwards to an HTTP API.

### Recommended Supabase migration path

#### Phase 1: Replace Apps Script API with Supabase-backed HTTP layer

Keep `app.js` unchanged initially.

Replace the endpoint implementation behind [frontend/js/api.js](/d:/Masum/Projects/Wealth-OS/frontend/js/api.js) with:

- Supabase Edge Functions, or
- a small server API layer using Supabase server credentials

Map current calls:

- `verifyPassword` -> `POST /auth/login`
- `verifyPin` -> `POST /auth/verify-pin`
- `getWallets` -> `GET /wallets/basic`
- `getWalletsDetailed` -> `GET /wallets`
- `getAssets` -> `GET /assets`
- `getTransactions` -> `GET /transactions`
- `getGoals` -> `GET /goals`
- `getDashboardData` -> `GET /dashboard`

This is the lowest-risk migration because:

- the frontend behavior stays stable
- only backend persistence changes

#### Phase 2: Remove `google.script.run` compatibility layer

After the Supabase-backed API is stable:

- refactor `app.js` to call explicit functions like `api.login()`, `api.getAssets()`, etc.
- retire the `google.script.run` shim

#### Phase 3: Move authentication to Supabase Auth

Current app uses:

- password hash
- secondary 4-digit PIN

Recommended end state:

- use Supabase Auth for primary login
- keep `pin_hash` in `public.users` if the second-factor PIN remains a product requirement

## 6. Dashboard replacement notes

Current dashboard logic in [Dashboard.js](/d:/Masum/Projects/Wealth-OS/Dashboard.js) is computed from:

- users
- wallets
- assets
- transactions
- goals
- categories

For Supabase, move that logic into:

- a SQL view set for KPIs, or
- a server function / edge function that aggregates:
  - net worth
  - total cash
  - total portfolio
  - asset allocation
  - income vs expense
  - recent transactions
  - goal progress

Do not duplicate that business logic in the browser.

## 7. Production considerations

- Enable Row Level Security on all tables.
- Restrict all rows by `user_id`.
- Do not expose `password_hash` or `pin_hash` to the browser.
- Use service-role credentials only in trusted server environments.
- Add audit logging in a later phase if Apps Script `AuditLogs` parity is needed.

## 8. Validation checklist

- User can log in.
- User sees only their own wallets/assets/transactions/goals.
- Wallet balances match legacy outputs.
- Asset ROI/profit values match legacy outputs.
- Goal completion status matches legacy outputs.
- Dashboard totals match legacy outputs for a sample migrated account.
