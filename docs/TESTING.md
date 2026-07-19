# Testing Strategy

> **Purpose:** Define automated, SQL, regression, and production verification  
> **Last Updated:** 2026-07-19
> **Status:** Current  
> **Related Documents:** [Deployment](DEPLOYMENT.md) · [Accounting](ACCOUNTING.md) · [Developer Guide](DEVELOPER_GUIDE.md)

## Table of Contents

- [Automated Tests](#automated-tests)
- [Database Verification](#database-verification)
- [Manual Regression](#manual-regression)
- [Production Verification](#production-verification)

## Automated Tests

Run `npm test`. The package script executes Node tests sequentially for allocated expenses, asset ranking, profitability, financial accounts, contracts, investments, valuations, performance, portfolio, analytics, native notifications, and release hardening. These tests validate service mappings, pure rules, error states, engine contracts, compatibility projections, and cross-module invariants. There is no configured committed browser E2E runner, coverage tool, lint command, or unit-test framework dependency; those are **Not Yet Implemented**.

Native-notification regression coverage verifies unchanged action metadata, owner-scoped canonical-ID deduplication, first-run education, all permission states, enable/disable and sound/vibration preferences, test delivery, the latest-30 delivery ledger, failure retention/retry, the single canonical delivery hook, service-worker display, existing-tab focus, and click routing. Manual verification must use HTTPS and check Chrome, Edge, supported Firefox behavior, permission grant/denial/revocation, foreground/background tabs, multiple tabs, installed PWA, Windows/Android OS delivery, device-controlled sound/vibration, related-page navigation, service-worker updates, repeat-load deduplication, and a failed-then-retried session. Closed-app push is not expected until a Push subscription service is implemented.

Financial Products regression coverage asserts live DPS/FDR projections, confirmed-deposit progress, FDR monthly schedules, hidden derived inputs, Basic/Advanced form boundaries, canonical RPC creation, lifecycle tools, Dashboard, Analytics, reports, and reminders.

Investment regression coverage asserts simplified real-world trade inputs, backend-only cost-basis/performance calculations, oversell prevention, canonical RPC ownership, corporate-action extensibility, position-summary mapping, optional Mutual Fund codes, and deterministic tickerless-fund identity. Migration 060 is paired with `supabase/060_investment_position_engine_upgrade_verification.sql`; migration `20260719142121` is paired with `supabase/064_mutual_fund_identifier_fallback_verification.sql`.

Valuation UX regression coverage asserts instrument-aware price labels, removal of the generic prompt, backend-only price preview, optional source/notes, paginated chronological history mapping, exact metadata-row resolution, Asset appreciation/depreciation presentation analytics, and preservation of ownership/accounting boundaries. Run `supabase/066_investment_asset_valuation_ux_verification.sql` after migrations through `20260719152612`.

Dashboard regression coverage asserts the original three clickable KPI entry points, canonical RPC composition, every requested portfolio/cash group, Net Worth reconciliation inputs, responsive drill-down CSS, professional Lowest Performer labels, empty states, and payload mapping. Run `supabase/063_dashboard_kpi_drilldowns_verification.sql` after migrations `20260719133955` and `20260719134905`.

Financial Products Dashboard integration coverage asserts the fourth clickable KPI, type-generic DPS/FDR mapping, exact-once native-contract inclusion, legacy Asset deduplication, liquid-only Cash, product detail fields, and propagation through the canonical Portfolio/Analytics/Reports boundary. Run `supabase/065_dashboard_financial_products_canonical_integration_verification.sql` after migration `20260719143546`.

Valuation regression coverage asserts every asset-type label, unit-price versus direct-value validation, backend-only value/performance calculation, canonical quantity and cost-basis use, removal of the generic Value field, legacy RPC revocation, migration 061 verification, migration `20260717065001`, and the exact GP 35-share example. Run `supabase/062_smart_valuation_engine_verification.sql` for the production database assertions.

## Database Verification

Allocated-expense recovery is paired with `supabase/060_allocated_expense_text_tags_snapshot_verification.sql`; RPC ambiguity recovery is paired with `supabase/061_runtime_rpc_column_ambiguity_verification.sql`. Production runtime verification must create a Maintenance Fee allocation, confirm the canonical source/allocation/line response, and use isolated disposable data because allocation history is intentionally immutable. Linked `supabase db lint --level error` must return no findings.

Migration phases include `supabase/*_verification.sql`. Execute the file paired with each migration in the correct authenticated/admin context. Verification should cover object existence/signatures, constraints, indexes, RLS/policies/grants, source-to-output totals, orphan/drift audits, idempotency, and forbidden mutations. Verification SQL is release evidence, not a replacement for backups.

## Manual Regression

Test authentication/recovery/logout; desktop/mobile routing; dashboard totals; CRUD and validation for all active pages; canonical valuation/performance/portfolio/analytics agreement; exports; documents/storage; theme/preferences; account deletion in an isolated test user; and error, loading, empty, null/unavailable states. Check console and network errors.

## Production Verification

Before rollout record cash, asset value, liabilities, net worth, profit, ROI, allocation totals, and row counts. Apply migrations, run verification, deploy compatible frontend, then compare baselines and sample user-owned records. Monitor logs and client telemetry. Never use destructive deletion tests on a real user. Document variances and rollback/forward-fix decisions.
