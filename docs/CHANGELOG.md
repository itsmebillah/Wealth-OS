# Changelog

> **Purpose:** Summarize chronological project milestones  
> **Last Updated:** 2026-07-19
> **Status:** Repository-derived  
> **Related Documents:** [Canonical Future Roadmap](FUTURE.md) · [Release Notes](RELEASE_NOTES.md)

## Table of Contents

- [v1.2.13 — 2026-07-19](#v1213--2026-07-19)
- [v1.2.12 — 2026-07-19](#v1212--2026-07-19)
- [v1.2.11 — 2026-07-19](#v1211--2026-07-19)
- [v1.2.10 — 2026-07-19](#v1210--2026-07-19)
- [v1.2.9 — 2026-07-19](#v129--2026-07-19)
- [v1.2.8 — 2026-07-19](#v128--2026-07-19)
- [v1.2.7 — 2026-07-19](#v127--2026-07-19)
- [v1.2.6 — 2026-07-19](#v126--2026-07-19)
- [v1.2.5 — 2026-07-19](#v125--2026-07-19)
- [v1.2.4 — 2026-07-19](#v124--2026-07-19)
- [v1.2.3 — 2026-07-19](#v123--2026-07-19)
- [v1.2.2 — 2026-07-17](#v122--2026-07-17)
- [v1.2.1 — 2026-07-17](#v121--2026-07-17)
- [v1.2.0 — 2026-07-17](#v120--2026-07-17)
- [v1.1.1 — 2026-07-17](#v111--2026-07-17)
- [2026-07-15](#2026-07-15)
- [Earlier Phases](#earlier-phases)
- [Breaking and Compatibility Notes](#breaking-and-compatibility-notes)

## v1.2.13 — 2026-07-19

**Summary:** Recovered canonical allocated Maintenance Expense creation after authenticated production runtime reproduction.

### Features

- Added authenticated production page/service runtime coverage and an allocated-expense regression test.

### Bug Fixes

- Converted live text Asset tags to the immutable allocation line `text[]` snapshot contract inside the existing canonical RPC.
- Qualified recurring-run, budget-period, and financial-account RPC columns that PostgreSQL reported as runtime-ambiguous.

### Database Changes

- `20260719183000` repairs `create_allocated_expense` without changing its signature or allocation accounting.
- `20260719183500` removes only the guarded runtime-audit allocation and restores immutable triggers.
- `20260719184500` repairs three `42702` ambiguity paths without changing function signatures or business rules.

### Breaking Changes

None.

### Migration Notes

Apply both migrations in order through Supabase CLI and run `supabase/060_allocated_expense_text_tags_snapshot_verification.sql`.

### Known Limitations

Full destructive CRUD coverage requires an isolated production-like test account; immutable allocation records cannot be removed through user workflows by design.

### Future Work

Add a dedicated isolated authenticated browser regression environment.

## v1.2.12 — 2026-07-19

**Summary:** Completed the existing native browser/PWA delivery channel without changing canonical notification generation.

### Features

- Added authenticated first-run education before the browser permission prompt.
- Added complete permission, browser, service-worker, last-delivery, enable/disable, sound, vibration, and test-notification controls.
- Added an owner-scoped latest-30 delivery history with delivered/read/clicked states.

### Bug Fixes

- Failed deliveries are retained and retried during the next canonical notification session.
- Successful canonical notification IDs remain deduplicated across repeated loads and multiple tabs.
- Shared-device pending/history records are isolated by authenticated owner.

### Database Changes

None. Device delivery state remains local presentation infrastructure.

### Breaking Changes

None. The canonical generator, payload actions, business logic, accounting, RPCs, and database remain unchanged.

### Migration Notes

No migration is required. The service-worker cache version advances so clients receive the completed delivery channel.

### Known Limitations

Closed-app remote delivery still requires future Web Push subscription infrastructure. Browser security requires users to change denied/revoked permission through browser site controls. Physical OS-tray, sound, and vibration checks remain device QA.

### Future Work

Web Push subscriptions for delivery while Wealth OS is completely closed remain planned.

## v1.2.11 — 2026-07-19

**Summary:** Standardized financial amount presentation behind one user-controlled canonical formatter.

### Features

- Added Full Numbers, Compact, and Auto preferences under Settings → Appearance.
- Amounts below BDT 100,000 are always displayed in full; Compact abbreviates at one lakh and Auto at one crore.

### Bug Fixes

- Removed K abbreviation below one lakh and preserved up to two meaningful decimal places.
- Removed the duplicate Performance money formatter while preserving its compatibility export.

### Database Changes

None. This release changes presentation only.

### Breaking Changes

None. Stored numbers, calculations, RPCs, accounting, and exports remain unchanged.

### Migration Notes

No migration is required.

### Known Limitations

The preference is device-local and does not yet sync across browsers.

### Future Work

Consider account-level preference synchronization after the Canonical Ownership Refactor.

## v1.2.10 — 2026-07-19

**Summary:** Simplified the Dashboard into an executive view without changing canonical calculations or Financial Products capabilities.

### Features

- Added a focused Upcoming Product Events card for DPS deposits, due/missed deposits, and DPS/FDR maturities.
- The complete card is keyboard accessible and opens the Financial Products workspace.

### Bug Fixes

None.

### Database Changes

None. Existing Dashboard and Financial Products RPCs remain unchanged.

### Breaking Changes

None. Product analytics, reports, calculations, drill-down rendering, ownership, and accounting remain available.

### Migration Notes

No migration is required.

### Known Limitations

Authenticated browser E2E automation still requires an authorized test session.

### Future Work

Continue Dashboard evolution only through the canonical roadmap after the Ownership Refactor.

## v1.2.9 — 2026-07-19

**Summary:** Restored new Investment creation by aligning its single ledger transaction with the wallet-funded Asset compatibility invariant.

### Features

None.

### Bug Fixes

- New Investment Positions now classify their linked transaction as `asset_purchase`, satisfying the deferred Wallet requirement.
- Additional purchases remain `buy` transactions and no duplicate accounting row is created.

### Database Changes

Migration `20260719155907` changes only the initial transaction classification inside `execute_investment_buy(jsonb)`. It preserves the Financial Account-to-Wallet resolution, Investment Trade linkage, amount, fee, tax, cost basis, and public signature.

### Breaking Changes

None.

### Migration Notes

Apply migration `20260719155907`, then run `supabase/067_wallet_funded_asset_purchase_verification.sql`.

### Known Limitations

Authenticated browser CRUD automation still requires an authorized test session.

### Future Work

Replace compatibility projections only through the planned Canonical Ownership Refactor.

## v1.2.8 — 2026-07-19

**Summary:** Restored canonical Investment posting after locating a generated-column contract violation in migration 043.

### Features

None.

### Bug Fixes

- Initial buys no longer insert a non-default value into generated `assets.total_cost_basis`.
- Additional buys, sells, and market-price updates no longer hit the same invalid assignment during Position-to-Asset projection synchronization.

### Database Changes

Migration `20260719153941` removes only invalid generated-column assignments from `execute_investment_buy(jsonb)` and `sync_position_asset_projection(uuid)`. PostgreSQL continues deriving `total_cost_basis` as `purchase_price + acquisition_costs`.

### Breaking Changes

None. RPC signatures, accounting arithmetic, tables, constraints, and the generated column are unchanged.

### Migration Notes

Apply migration `20260719153941`, then run `supabase/066_investment_generated_cost_basis_fix_verification.sql` through the linked CLI.

### Known Limitations

Authenticated browser lifecycle QA requires an authorized test session; production-user impersonation is intentionally prohibited.

### Future Work

Add a dedicated non-production authenticated E2E fixture for buy, additional lot, sell, and valuation workflows.

## v1.2.7 — 2026-07-19

**Summary:** Replaced ambiguous Investment price entry with instrument-aware canonical previews and professional Investment/Asset valuation histories.

### Features

- Smart price labels for Stock, Mutual Fund, ETF, Crypto, Gold ETF, Bond, Sukuk, and Gold contexts.
- Backend live preview for quantity, average cost, market value, unrealized result, ROI, and gain percentage.
- Optional source/notes evidence plus newest-first paginated Investment Timeline/Table.
- Asset history presentation for previous/current value, increase/decrease, appreciation/depreciation, percentage change, and elapsed time.

### Bug Fixes

- Removed the generic `window.prompt` price workflow.
- Connected existing position valuation observations to a visible history experience.
- Repaired metadata attachment to resolve the exact inserted observation independent of transaction duration.

### Database Changes

Migration `20260719151742` adds optional `source_label` and `notes` columns and new preview, record-wrapper, and history RPCs. Migration `20260719152612` hardens exact new-row resolution. No ownership, holdings, accounting, Portfolio, or compatibility objects change.

### Breaking Changes

None. Existing public RPC signatures and canonical calculations remain unchanged.

### Migration Notes

Apply migrations through `20260719152612` and run `supabase/066_investment_asset_valuation_ux_verification.sql`.

### Known Limitations

Automated market feeds and authenticated browser E2E remain planned. Canonical ownership compatibility blockers are unchanged by design.

### Future Work

Complete the Canonical Ownership Refactor before any owner-model expansion.

## v1.2.6 — 2026-07-19

**Summary:** Added native browser/PWA delivery for the existing canonical notification engine.

### Features

- Added user-initiated Notifications API permission controls.
- Added service-worker notification display, Windows/Android OS integration, default sound/vibration hints, and related-page click routing.
- Added per-user canonical-ID deduplication while retaining every alert in-app.

### Bug Fixes

- None.

### Database Changes

None. No migration is required.

### Breaking Changes

None. Notification payloads, generation, accounting, and public APIs are unchanged.

### Migration Notes

None. Deploy the updated frontend and service worker together so the cache version advances.

### Known Limitations

Browser/OS policy controls sound and vibration. Closed-app delivery requires future Web Push subscription infrastructure; current delivery occurs when the application generates its canonical alerts, including while the tab/PWA is backgrounded. Authenticated browser E2E automation remains unconfigured.

### Future Work

Add a trusted Push subscription service and scheduler for closed-app delivery.

## v1.2.5 — 2026-07-19

**Summary:** Restored product-native DPS/FDR participation in Dashboard and canonical wealth aggregation.

### Features

- Added a clickable Financial Products KPI with DPS/FDR totals and product details for institution, current value, expected maturity, actual projection, health, remaining tenure, next deposit, ROI, and status.

### Bug Fixes

- Product-native contracts now enter Portfolio Value, Net Worth, allocation, Analytics, and general Reports exactly once.
- Cash Available remains restricted to liquid Financial Account rows and excludes DPS/FDR.
- Legacy Asset-backed contracts remain excluded from the native branch to prevent double counting.

### Database Changes

Migration `20260719143546` extends canonical holdings with the existing Financial Products snapshot/projection models and adds the read-only product drill-down RPC. Accounting tables and posting rules are unchanged.

### Breaking Changes

None. Existing Portfolio, Net Worth, Analytics, Reports, and Financial Products public APIs remain compatible.

### Migration Notes

Apply migration `20260719143546` through the linked Supabase CLI and run `supabase/065_dashboard_financial_products_canonical_integration_verification.sql`.

### Known Limitations

Production contained three active DPS records and no FDR record at verification time. The shared FDR path is regression-tested, but no production FDR was invented for verification. Authenticated browser E2E automation remains unconfigured.

### Future Work

Add isolated authenticated browser fixtures and governed Sukuk/Treasury product types in their planned phases.

## v1.2.4 — 2026-07-19

**Summary:** Restored canonical Mutual Fund creation for funds that do not have an exchange ticker.

### Features

- Mutual Fund creation now accepts an optional fund code and generates a deterministic internal identifier when it is unavailable.

### Bug Fixes

- Removed the generic mandatory-symbol validation that blocked otherwise valid Mutual Fund buys.
- The form now labels the identifier as “Fund Code (optional)” for Mutual Funds while retaining required symbols for exchange-traded products.

### Database Changes

Migration `20260719142121` updates only the `record_investment_buy(jsonb)` compatibility wrapper. It derives identity before delegating unchanged posting and accounting to `execute_investment_buy(jsonb)`.

### Breaking Changes

None. The public RPC signature and canonical accounting behavior are unchanged.

### Migration Notes

Apply migration `20260719142121` through the linked Supabase CLI and run `supabase/064_mutual_fund_identifier_fallback_verification.sql`.

### Known Limitations

Authenticated browser E2E automation remains unconfigured; market prices remain manually sourced.

### Future Work

Add governed fund master data and authenticated browser regression coverage.

## v1.2.3 — 2026-07-19

**Summary:** Added professional canonical drill-downs for Dashboard Portfolio Value, Net Worth, and Cash Available KPIs.

### Features

- Clickable and keyboard-accessible KPI cards with responsive modal/bottom-sheet detail.
- Portfolio asset-class groups, holding value/allocation/performance/position facts, row navigation, smart summaries, and allocation chart.
- Net Worth categories and explicit Assets minus Liabilities reconciliation.
- Cash account categories, balances, institution availability, timestamps, summaries, and allocation chart.

### Bug Fixes

- Replaced visible “Worst Asset/Performers” wording with “Lowest Performer/Performers.”
- Petty Cash is classified before generic Cash.

### Database Changes

Migration `20260719133955` adds the read-only canonical drill-down RPC. Migration `20260719134905` corrects Petty Cash precedence. No accounting tables or formulas changed.

### Breaking Changes

None.

### Migration Notes

Apply both migrations through the linked Supabase CLI and run `supabase/063_dashboard_kpi_drilldowns_verification.sql`.

### Known Limitations

Financial-account institution is shown as unavailable until governed institution master data exists. Authenticated browser E2E automation remains unconfigured.

### Future Work

Add authenticated automated browser coverage and governed bank/institution master data.

## v1.2.2 — 2026-07-17

**Summary:** Completed brokerage-grade smart valuation previews without changing canonical accounting.

### Features

- Dynamic share, NAV, unit, gram, coin, and direct-estimate labels.
- Backend previews for current value, average cost, invested amount, unrealized profit, ROI/gain, current position value, and portfolio contribution.
- Future-compatible classification for Gold ETF, bond units, and Sukuk units without creating those planned products.

### Bug Fixes

- Mutual Funds now request NAV per unit instead of a generic price.
- Quantity assets never accept a caller-supplied total market value.

### Database Changes

Migration `20260717065001` extends the existing valuation context and calculator RPCs. No accounting tables or rules are changed.

### Breaking Changes

None. Existing asset-aware RPC signatures remain compatible.

### Migration Notes

Apply through the linked Supabase CLI and run `supabase/062_smart_valuation_engine_verification.sql`.

### Known Limitations

Market prices remain manually sourced. Sukuk and Gold ETF product creation remains planned.

### Future Work

Connect governed market-data providers and implement planned product types through their canonical modules.

## v1.2.1 — 2026-07-17

**Summary:** Replaced generic asset valuation totals with asset-type-aware real-world inputs and backend-derived totals.

### Features

- Per-share/unit pricing for securities, per-gram Gold pricing, per-coin Crypto pricing, and direct Land/Property/Business estimates.
- Valuation evidence records the submitted unit price and canonical quantity.

### Bug Fixes

- Quantity-based assets no longer accept manually entered total market value.
- Authenticated clients cannot call the legacy direct-total valuation RPC.

### Database Changes

Migration `20260717000061` adds valuation input evidence and canonical context, calculation, and persistence RPCs.

### Breaking Changes

Authenticated callers must replace `record_asset_valuation(jsonb)` with `record_asset_type_aware_valuation(jsonb)`. Service-role compatibility is preserved.

### Migration Notes

Apply migration 061 through the linked Supabase CLI and run `supabase/061_asset_type_aware_valuation_verification.sql`.

### Known Limitations

Market prices remain manually sourced; live market feeds are planned.

### Future Work

Connect governed market-data providers without changing the canonical quantity-derived valuation contract.

## v1.2.0 — 2026-07-17

**Summary:** Upgraded Investments to a backend-calculated brokerage position experience.

### Features

- Simplified buy, sell, and price-update forms with live backend previews.
- Canonical position and portfolio summaries, unlimited-buy history, day gain, and contribution.
- Unified buy, sell, dividend, bonus, split, rights, and adjustment history model.

### Bug Fixes

- Removed manual and browser-derived cost basis, value, profit/loss, ROI, and gain fields.
- Preserved backend oversell enforcement and exposed validation before submission.

### Database Changes

Migration 060 adds optional trade notes and the `record_investment_buy`, `preview_investment_trade`, and `investment_position_engine` RPCs. Existing posting functions, Transactions, lots, and accounting rules are unchanged.

### Breaking Changes

None. Existing investment posting RPCs and persisted positions remain compatible.

### Migration Notes

Apply migration 060 through the linked Supabase CLI and run `supabase/060_investment_position_engine_upgrade_verification.sql`.

### Known Limitations

Corporate-action persistence exists, but applying split, bonus, rights, and dividend events is future work. Authenticated browser E2E automation is not configured.

### Future Work

Add governed corporate-action command workflows and automated market-data providers without bypassing the canonical position engine.

## v1.1.1 — 2026-07-17

**Summary:** Simplified Financial Products creation and synchronized repository/in-app documentation.

### Features

- Basic Information with collapsible Advanced Settings for DPS/FDR.
- Live total deposit, expected profit/maturity, maturity date, remaining deposits/days, and monthly schedules.
- In-app v1.1.1 About metadata, searchable User Manual, and Release Notes.

### Bug Fixes

- Removed manual derived-value inputs and aligned FDR preview/submission settings.
- DPS progress now uses confirmed deposited value.

### Database Changes

None. Production history remains synchronized through 059.

### Breaking Changes

The five-step creation wizard is replaced by Basic/Advanced. RPC and database contracts are unchanged.

### Migration Notes

No migration is required; deploy the static frontend after verification.

### Known Limitations

Automatic deposits, FDR renewal execution, PDF/Excel product exports, and authenticated browser E2E are not implemented.

### Future Work

Implement those limitations without bypassing canonical Transactions or projection history.

## 2026-07-15

- Consolidated ordered migrations 001–048 and verification assets.
- Sprints 1–7 introduced accounts, contracts, investments, valuations, performance, portfolio/net worth, and analytics/reporting.
- Release hardening added cross-engine protection and regression tests.
- Account deletion was repaired for backend dependencies and Storage API behavior.
- Search/recurring hotfixes removed unsafe enum/column assumptions.

## Earlier Phases

- Core schema/RLS; income assets; cost-basis, funding, custody, and accounting hardening.
- Global expense allocation and transaction locking.
- Recurring rule CRUD/run-once/due-run foundation.
- Budget tracking and forecasts for goals, cash flow, and net worth.
- Global search, document storage metadata, export/audit experiences, notification/activity integration.

## Breaking and Compatibility Notes

No public database or RPC break is introduced by v1.1.1. Canonical engines retain legacy wallet/asset projections while changing read ownership. Known production absences (`transaction_type` enum, `reference_no`, goal `updated_at`) required text-safe compatibility fixes. Semantic releases are tracked from v1.1 onward.
