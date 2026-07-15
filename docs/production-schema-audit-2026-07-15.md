# Wealth OS Production Schema Audit

Audit date: 2026-07-15  
Linked project: `sxprvxdvsaoywhafhuum` (`wealth-os`)  
Source: live, read-only queries against `information_schema` and PostgreSQL catalogs.  
State captured after the successful, value-neutral deployment of migration 041.

## Scope and notation

This is the compatibility baseline for migrations 041-045. `NN` means `NOT NULL`.
Views are identified explicitly. Columns not listed here must not be assumed to
exist.

## Required legacy relations

### `public.wallets`

`id uuid NN`, `name text NN`, `wallet_type text`, `balance numeric`, `notes text`,
`created_at timestamptz`, `user_id uuid`, `opening_balance numeric NN`,
`currency_code text NN`, `status text NN`.

There is no `updated_at` column. Production nevertheless contains a legacy
`trg_wallets_updated_at` trigger that calls `set_updated_at()`. Any update of a
wallet can therefore fail unless that invalid trigger is removed.

### `public.assets`

`id uuid NN`, `name text NN`, `category text`, `purchase_value numeric`,
`current_value numeric`, `wallet_id uuid`, `favorite boolean`, `notes text`,
`created_at timestamptz`, `user_id uuid`, `category_id uuid`, `purchase_date date`,
`status text`, `risk_level text`, `tags text`, `is_favorite boolean`,
`asset_type_id uuid`, `is_income_producing boolean NN`,
`income_profile asset_income_profile NN`, `income_frequency_hint income_frequency`,
`inception_date date`, `purchase_price numeric NN`, `acquisition_costs numeric NN`,
`total_cost_basis numeric`, `acquisition_mode asset_acquisition_mode NN`,
`custody_wallet_id uuid`, `quantity numeric`, `unit_cost numeric`,
`market_price numeric`.

There is no `updated_at` column. Production nevertheless contains a legacy
`trg_assets_updated_at` trigger that calls `set_updated_at()`. Migrations that
update assets must remove that invalid trigger first.

### `public.transactions`

`id uuid NN`, `transaction_date date NN`, `transaction_type text NN`,
`category text`, `asset_id uuid`, `wallet_id uuid`, `amount numeric NN`,
`notes text`, `created_at timestamptz`, `user_id uuid`, `to_wallet_id uuid`,
`fee numeric NN`, `tax numeric NN`, `description text`.

There is no `updated_at`, `reference_no`, `quantity`, `unit_price`, or
`investment_trade_id` column in this baseline.

### `public.wallet_balances` (view)

`wallet_id uuid`, `user_id uuid`, `name text`, `wallet_type text`,
`currency_code text`, `status text`, `opening_balance numeric`,
`current_balance numeric`.

### `public.users`

`id uuid NN`, `email text`, `full_name text`, `password_hash text`, `pin_hash text`,
`theme text`, `created_at timestamptz`, `auth_user_id uuid`, `status text`,
`last_login_at timestamptz`, `updated_at timestamptz`.

There is no `legacy_user_id` column.

## Complete public relation inventory

The production `public` schema contains the following base tables before
migrations 042-045:

- `asset_categories`: `id`, `name`, `icon`, `sort_order`, `status`, `created_at`
- `asset_income_events`: `id`, `user_id`, `asset_id`, `wallet_id`, `income_date`, `income_type`, `gross_amount`, `expense_amount`, `net_amount`, `frequency_hint`, `period_start`, `period_end`, `notes`, `reference_no`, `created_at`, `updated_at`
- `asset_notes`: `id`, `asset_id`, `note_text`, `created_at`
- `asset_types`: `id`, `code`, `name`, `classification_category`, `income_profile`, `default_income_frequency`, `description`, `status`, `sort_order`, `created_at`, `updated_at`, `requires_custody_wallet`
- `assets`: exact definition above
- `budget_lines`: `id`, `user_id`, `budget_period_id`, `scope_type`, `scope_key`, `asset_type_id`, `wallet_id`, `direction`, `budget_amount`, `alert_threshold_pct`, `status`, `notes`, `created_at`, `updated_at`
- `budget_periods`: `id`, `user_id`, `period_type`, `period_start`, `period_end`, `name`, `status`, `created_at`, `updated_at`
- `deleted_accounts_audit`: `id`, `deleted_at`, `email_hash`, `deletion_source`
- `documents`: `id`, `asset_id`, `file_name`, `file_url`, `document_type`, `notes`, `created_at`, `user_id`, `title`, `category`, `linked_entity_type`, `linked_entity_id`, `file_path`, `mime_type`, `file_size`, `updated_at`
- `expense_allocation_lines`: `id`, `allocation_id`, `user_id`, `asset_id`, snapshot/basis/allocation fields, `created_at`
- `expense_allocations`: `id`, `user_id`, source transaction/allocation fields, `target_snapshot`, `notes`, `created_at`
- `financial_account_types`: migration-041 account type registry
- `financial_accounts`: migration-041 canonical identity linked by `legacy_wallet_id`
- `goal_contributions`: `id`, `goal_id`, `amount`, `contribution_date`, `created_at`
- `goals`: `id`, `name`, `target_amount`, `current_amount`, `target_date`, `status`, `created_at`, `user_id`, `priority`, `notes`
- `notifications`: `id`, `title`, `message`, `is_read`, `created_at`, `user_id`
- `recurring_rule_runs`: `id`, `user_id`, `rule_id`, scheduling/result fields, `created_at`
- `recurring_rules`: legacy and canonical recurring-rule fields through `updated_at`
- `transactions`: exact definition above
- `users`: exact definition above
- `wallets`: exact definition above

Views are `financial_account_balances` and `wallet_balances`.

## Production data integrity findings

| Measure | Count |
|---|---:|
| Users | 6 |
| Wallets | 32 |
| Assets | 23 |
| Transactions | 30 |
| Wallets without a matching `public.users` owner | 25 |
| Distinct missing wallet owners | 6 |
| Assets without a matching `public.users` owner | 15 |
| Transactions without a matching `public.users` owner | 20 |

These records predate enforced ownership foreign keys. Compatible migrations
must preserve them unchanged, must not invent users, and must not insert them
into new tables whose `user_id` has a foreign key to `public.users`. Backfills
must join to `public.users`; verification must report skipped orphan rows.

## Architecture comparison

| Approved architecture requirement | Production state | Migration implication |
|---|---|---|
| Financial Account identity separate from balances | Introduced by 041; legacy wallets remain operational projection | Keep one-to-one `legacy_wallet_id`; never double-count balances |
| Contract domain | Absent | 042 may add it, but legacy contract-asset backfill must include valid owners only |
| Instrument, Position, and Lot domains | Absent | 043 may add them; legacy investment backfill must include valid owners only |
| Immutable valuation history and one current selection | Absent | 044 may add it; seed only owner-valid assets/accounts and preserve legacy values |
| Canonical performance output | Legacy `asset_profitability_snapshot()` only | 045 may add canonical read models without changing accounting inputs |
| Ledger as canonical accounting source | Not present in the current schema | Migrations 041-045 must not claim or simulate a ledger and must preserve compatibility projections |
| Strict ownership | Historical orphan rows exist | New domains enforce ownership prospectively; legacy orphans require a separate remediation plan |

## Compatibility gates for migrations 041-045

1. Never reference `wallets.updated_at` or `assets.updated_at`.
2. Remove the invalid legacy `updated_at` trigger before updating its table.
3. Never reference new transaction columns before the migration adds them.
4. Join legacy backfills to `public.users` before inserting into owner-FK tables.
5. Preserve counts and sums for wallets, assets, transactions, wallet balances,
   portfolio values, and net worth across every migration transaction.
6. Treat `financial_accounts` as identity/projection metadata while wallets
   remain the operational balance source.
7. Stop at the first PostgreSQL error; transactional migrations must roll back
   completely.
