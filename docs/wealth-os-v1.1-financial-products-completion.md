# Wealth OS v1.1 Financial Products Engine

> **Status:** Production migrations synchronized through 059; v1.1.1 UX current<br>
> **Last Updated:** 2026-07-17

## Implementation Summary

Wealth OS v1.1 provides product-native DPS and Fixed Deposit records with canonical funding transactions, immutable assumptions, projected and actual histories, lifecycle events, premium CRUD, Dashboard widgets, Analytics, banking-style schedules, statements, and automatic reminders.

Completed surfaces include Basic Information with collapsible Advanced Settings, live derived maturity/profit/deposit/tenure values, monthly projection schedules, drafts, duplication, archive, attachments, audit history, activity timeline, progress, countdowns, status badges, independent expected/actual comparisons, Future Wealth contribution, reports, and in-app product reminders.

## Architecture Summary

Financial Products use `contracts` as the aggregate. DPS and FDR terms remain in product-specific term tables. Funding and confirmed deposits reuse canonical `transactions`; no parallel accounting ledger exists.

Original assumptions are versioned in `financial_product_assumption_versions`. Reality-changing activity is appended to `financial_product_events`. Recalculation appends `financial_product_projection_snapshots`; historical rows are immutable. Current screens read `current_financial_product_projection`.

Frontend responsibilities are separated:

- `contracts.service.js`: product commands;
- `financial-products.analytics.service.js`: Dashboard and Analytics reads;
- `financial-products.banking.service.js`: calendars, schedules, progress, and activity;
- `financial-products.completion.service.js`: reports and derived reminders.

Reports and reminders are derived from canonical schedules, deposits, terms, and snapshots. Reminder IDs are deterministic, preventing duplicate alerts. Deploy migrations 049–058 in order before the matching frontend. Verification SQL files 049–058 are read-only.

## Remaining Future Work

- Add Pension, Bonds, Sukuk, Insurance, and Monthly Income Schemes through the same shared interfaces.
- Add institution statement import and reconciliation.
- Add optional email, push, and SMS delivery; current reminders are derived in-app.
- Add jurisdiction-specific tax, penalty, and early-closure rule catalogs after policy review.
- Establish production performance baselines and monitoring after deployment.
- Complete authenticated production smoke tests with representative DPS/FDR data.

No future product should bypass canonical Transactions, overwrite projection history, or introduce a product-specific Dashboard or Analytics architecture.
