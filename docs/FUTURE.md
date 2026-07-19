# Wealth OS Future Roadmap

> **Purpose:** Canonical checklist and single source of truth for all planned Wealth OS features
> **Last Updated:** 2026-07-19
> **Audit Baseline:** Repository and production migrations through `20260719155907`
> **Related Documents:** [Changelog](CHANGELOG.md) · [Release Notes](RELEASE_NOTES.md) · [Known Issues](KNOWN_ISSUES.md)

Every completed item must be moved from Planned or In Progress to Completed and record its release version, implementing commit hash, and migration version when applicable. Every roadmap audit must compare the current repository against this document. Repository evidence—not prior reports or intent—determines status.

## Status Legend

- ⬜ Planned
- 🟡 In Progress
- ✅ Completed
- ❌ Cancelled
- 🔁 Deferred

## v1.2 — UX & Automation Sprint

**Status:** 🟡 In Progress

### Goals

| Goal | Status | Repository evidence / release |
|---|---|---|
| Reduce manual user input across all modules | 🟡 In Progress | Investments shipped backend-derived position UX in [v1.2.0](CHANGELOG.md#v120--2026-07-17); Financial Products shipped simplified derived-value UX in [v1.1.1](CHANGELOG.md#v111--2026-07-17). Other modules have not completed the same audit. |
| Calculate every derived financial value automatically | 🟡 In Progress | Canonical investment, contract, performance, portfolio, analytics, budget, and forecast engines exist, but several legacy forms still accept derived values. |
| Simplify forms | 🟡 In Progress | Financial Products and Investments are evidence-backed; Assets, Financial Accounts, Goals, Reports, and Settings remain unaudited against this goal. |
| Improve mobile UX | 🟡 In Progress | Responsive navigation/layout exists, but the complete module-by-module mobile acceptance audit is not recorded. |
| Backend is the single source of financial calculations | 🟡 In Progress | Canonical RPC/service boundaries cover major engines; repository-wide elimination of browser financial formulas is not complete. |

### Completed UX Capabilities

| Feature | Status | Evidence / release |
|---|---|---|
| Asset-type-aware valuation inputs | ✅ Completed | Quantity assets accept unit price only; direct totals are limited to non-quantity assets. Release [v1.2.1](CHANGELOG.md#v121--2026-07-17) · commit `8246b38` · migration `20260717000061`. |
| Smart brokerage valuation preview | ✅ Completed | Canonical quantity/cost basis drives value, average cost, invested amount, unrealized profit, ROI/gain, position value, and contribution. Release [v1.2.2](CHANGELOG.md#v122--2026-07-17) · commit `2c645f0` · migration `20260717065001`. |
| Dashboard KPI drill-downs | ✅ Completed | Portfolio, Net Worth, and Cash KPIs expose canonical allocation, account/holding details, summaries, charts, reconciliation, empty states, and mobile panels. Release [v1.2.3](CHANGELOG.md#v123--2026-07-19) · commit `5aa2a47` · migration `20260719133955` with corrective migration `20260719134905`. |
| Tickerless Mutual Fund creation | ✅ Completed | Mutual Fund Code is optional; a deterministic internal identifier preserves canonical creation without changing accounting. Release [v1.2.4](CHANGELOG.md#v124--2026-07-19) · commit `718fa67` · migration `20260719142121`. |
| Dashboard Financial Products canonical integration | ✅ Completed | Product-native DPS/FDR enter Portfolio, Net Worth, allocation, Analytics, and Reports once; Cash stays liquid-only and the dedicated KPI exposes canonical details. Release [v1.2.5](CHANGELOG.md#v125--2026-07-19) · commit `c25eccd` · migration `20260719143546`. |
| Investment generated cost-basis recovery | ✅ Completed | Buy and projection sync write only generated-column inputs; PostgreSQL derives Asset compatibility cost basis. Release [v1.2.8](CHANGELOG.md#v128--2026-07-19) · commit `8d183e9` (source baseline) · migration `20260719153941`. |
| Wallet-funded Investment purchase recovery | ✅ Completed | A new Position's single linked transaction satisfies the required Asset `asset_purchase`/Wallet invariant; later lots remain `buy` and no duplicate ledger row is created. Release [v1.2.9](CHANGELOG.md#v129--2026-07-19) · commit `dd26425` (source baseline) · migration `20260719155907`. |
| Runtime RPC stability recovery | ✅ Completed | Production text Asset tags are converted into immutable allocation snapshot arrays; recurring, budget, and account ambiguity paths are qualified. Release [v1.2.13](CHANGELOG.md#v1213--2026-07-19) · commit `9a28d09` (source baseline) · migration `20260719183000` through `20260719184500`. |

### Module Scope

| Module | Status | Evidence / remaining boundary |
|---|---|---|
| Assets | 🟡 In Progress | Canonical profitability/valuation exists; creation UX still contains manually maintained value inputs. |
| Investments | ✅ Completed | Backend previews, cost basis, weighted average, gains, ROI, day gain, contribution, and history. Release [v1.2.0](CHANGELOG.md#v120--2026-07-17) · commit `c2c320f` · migration `20260717000060`. |
| Financial Accounts | 🟡 In Progress | Canonical account types and balance compatibility shipped in [v1.0](RELEASE_NOTES.md#older-releases); UX automation audit remains. |
| Contracts | 🟡 In Progress | Canonical DPS/FDR lifecycle exists; non-financial-product contract families remain future work. |
| Financial Products | ✅ Completed | Product engine plus simplified live-derived creation. Release [v1.1.1](CHANGELOG.md#v111--2026-07-17) · commit `b7bf09d` (UX follow-up `cae7c01`) · migrations through `20260717000058`. |
| Goals | 🟡 In Progress | CRUD and completion forecasts exist; contribution still uses a prompt and full planner UX is incomplete. |
| Dashboard | 🟡 In Progress | Canonical Dashboard and four wealth KPI drill-downs, including product-native DPS/FDR integration, shipped through [v1.2.5](CHANGELOG.md#v125--2026-07-19); complete page-level authenticated E2E/mobile automation remains. |
| Analytics | 🟡 In Progress | Canonical analytics and Financial Products analytics exist; Bangladesh tax/provider analytics remain absent. |
| Reports | 🟡 In Progress | General and Financial Products reports exist; PDF/Excel Financial Products export remains planned. |
| Settings | 🟡 In Progress | Profile, security, preferences, About, manual, and release notes exist; complete UX/mobile audit remains. |

### Dashboard Evolution

This is the canonical Dashboard presentation backlog. Completed rows reuse their original release evidence; planned Dashboard experiences are distinct from any underlying backend engine. For example, the canonical Cash Flow Forecast engine is complete, while its dedicated Dashboard experience remains planned. These presentation rows are reported separately from the cross-product audit totals below to avoid double-counting shared engines and completed capabilities.

| Capability | Status | Evidence / remaining work |
|---|---|---|
| KPI Drilldowns | ✅ Completed | Portfolio, Net Worth, Cash Available, and Financial Products drill-downs shipped through [v1.2.5](CHANGELOG.md#v125--2026-07-19) · commit `5aa2a47` with follow-up commit `c25eccd` · migration `20260719133955` with follow-ups `20260719134905` and `20260719143546`. |
| Financial Products KPI | ✅ Completed | Dedicated DPS/FDR KPI and canonical product detail panel. Release [v1.2.5](CHANGELOG.md#v125--2026-07-19) · commit `c25eccd` · migration `20260719143546`. |
| Smart Brokerage Valuation | ✅ Completed | Backend-derived quantity, cost basis, value, profit, ROI, gain, and contribution previews. Release [v1.2.2](CHANGELOG.md#v122--2026-07-17) · commit `2c645f0` · migration `20260717065001`. |
| Investment & Asset Valuation UX | ✅ Completed | Instrument-aware dialog, canonical live preview, optional source/notes, paginated position history, and Asset appreciation/depreciation presentation analytics. Release v1.2.7 · commit `02ba9bf` source baseline · migrations through `20260719152612`. Canonical ownership blockers remain unchanged. |
| Portfolio Breakdown | ✅ Completed | Canonical asset-class groups, holding facts, allocation chart, smart summaries, and row navigation. Release [v1.2.3](CHANGELOG.md#v123--2026-07-19) · commit `5aa2a47` · migration `20260719133955`. |
| Historical Wealth Timeline | ⬜ Planned | Immutable portfolio snapshots exist, but the requested dedicated historical Dashboard experience has not been completed. |
| Allocation Heatmap | ⬜ Planned | No Dashboard heatmap component or acceptance coverage exists. |
| Monthly Wealth Growth | ⬜ Planned | Monthly comparison foundations exist, but no dedicated Dashboard growth experience is completed. |
| Income Source Breakdown | ⬜ Planned | Canonical income analytics exists; the requested Dashboard breakdown is not implemented. |
| Passive Income Dashboard | ⬜ Planned | Passive-income metrics exist in reports/ranking, but no dedicated Dashboard experience exists. |
| Financial Independence Tracker | ⬜ Planned | No governed tracker model, targets, or Dashboard UI exists. |
| FIRE Progress | ⬜ Planned | No FIRE assumptions, calculation policy, or Dashboard UI exists. |
| Asset Health Score | ⬜ Planned | Financial Products have deposit health; no cross-asset governed health score exists. |
| Cash Flow Forecast | ⬜ Planned | The canonical forecast engine shipped in v1.0; dedicated Dashboard visualization and interaction remain planned. |

### Ownership Refactor Sprint

**Status:** ⬜ Planned

This sprint is a mandatory architecture prerequisite for any feature that would extend a known duplicate-ownership compatibility path. Planning this sprint does not authorize schema changes; implementation requires a forward-only migration design, production baseline, rollback/forward-fix strategy, and proof that historical accounting remains unchanged.

#### Objectives

| Objective | Status | Required outcome |
|---|---|---|
| Remove Investment → Asset duplication | ⬜ Planned | Positions and their trade/lot history become the sole records for Investments; no shadow Asset entity remains. |
| Remove Financial Account → Wallet duplication | ⬜ Planned | Financial Accounts become the sole records for Cash, Bank Accounts, MFS, and Broker Cash without losing ledger identity or balances. |
| Remove Product → Asset duplication | ⬜ Planned | All historical and future Financial Products are product-native; legacy Asset projections are migrated without changing accounting history. |
| Separate Physical Gold from Investment Gold | ⬜ Planned | Assets owns measurable physical Gold; tradeable Gold instruments, if supported, receive an explicitly governed Investment type and cannot share identity or creation paths. |
| Build Canonical Holdings Engine | ⬜ Planned | One read engine composes references to owner-service records without copying entities or financial calculations. |

#### Success Criteria

- Every financial entity has exactly one immutable owner.
- No duplicate records, accounting, calculations, or aggregation paths remain.
- Dashboard reads canonical holdings only.
- Analytics reads canonical holdings only.
- Reports read canonical holdings only.
- Net Worth reads canonical holdings only.
- Portfolio reads canonical holdings only.
- Production migration verification proves value, ledger, history, RLS, and entity-count reconciliation before and after cutover.
- Compatibility columns, triggers, RPCs, services, and UI paths cannot recreate duplicate ownership after cutover.

## v1.2 — Bangladesh First

**Status:** 🟡 In Progress

### Banking

| Feature | Status | Evidence / remaining work |
|---|---|---|
| Conventional Banks | ⬜ Planned | No Bangladesh bank catalog or classification exists. |
| Islamic Banks | ⬜ Planned | No Islamic-bank catalog or classification exists. |
| Bank Master Data | ⬜ Planned | Institution fields are free text; no governed bank master table/service exists. |

### Mobile Financial Services

| Feature | Status | Evidence / remaining work |
|---|---|---|
| bKash | ⬜ Planned | A UI placeholder example is not provider support; only generic MFS accounts exist. |
| Nagad | ⬜ Planned | Generic MFS foundation only. |
| Rocket | ⬜ Planned | Generic MFS foundation only. |
| Upay | ⬜ Planned | Generic MFS foundation only. |

### Investments

| Feature | Status | Evidence / remaining work |
|---|---|---|
| DSE | 🟡 In Progress | Investments accept a free-text exchange code; no DSE master data, validation, or market feed exists. |
| CSE | 🟡 In Progress | Investments accept a free-text exchange code; no CSE master data, validation, or market feed exists. |
| BO Account | 🟡 In Progress | Generic broker/custody accounts exist, but BO-specific identity and validation do not. |
| Broker Houses | 🟡 In Progress | Generic broker accounts/custody exist, but no Bangladesh broker master data exists. |
| CDBL | ⬜ Planned | No CDBL integration or import exists. |

### Financial Products

| Feature | Status | Evidence / release |
|---|---|---|
| DPS | ✅ Completed | Product-native engine, projection/reality, CRUD, Dashboard, Analytics, reports, and reminders. Release [v1.1](RELEASE_NOTES.md#older-releases) · commit `b7bf09d` · migration `20260717000058`. |
| FDR | ✅ Completed | Product-native engine and related experiences. Release [v1.1](RELEASE_NOTES.md#older-releases) · commit `b7bf09d` · migration `20260717000058`. |
| Islamic DPS | ⬜ Planned | No governed product type or calculation policy exists. |
| Islamic FDR | ⬜ Planned | No governed product type or calculation policy exists. |
| Sanchayapatra | ⬜ Planned | No product type or engine exists. |
| Treasury Bond | ⬜ Planned | No Bangladesh Treasury product workflow exists. |
| Sukuk | ⬜ Planned | Mentioned only as future work; no implementation exists. |

### Tax

| Feature | Status | Evidence / remaining work |
|---|---|---|
| NBR Tax | ⬜ Planned | Generic tax fields are not an NBR rules engine. |
| Dividend Tax | ⬜ Planned | No Bangladesh dividend-tax policy engine exists. |
| Capital Gain | ⬜ Planned | Capital gain is calculated as a performance metric, but jurisdictional tax treatment is absent. |
| Investment Rebate | ⬜ Planned | No rebate eligibility or calculation engine exists. |

### Localization

| Feature | Status | Evidence / release |
|---|---|---|
| Bengali Language | 🟡 In Progress | Searchable Bengali User Manual content exists; the full application UI is not localized. |
| BDT | ✅ Completed | Canonical accounts and financial UI use BDT. Release [v1.0](RELEASE_NOTES.md#older-releases) · commit `bd5100b` · migration `20260715000001`. |
| Bangladesh Date Format | 🟡 In Progress | Several views use day-first formatting, but one governed Bangladesh-wide formatter is not used everywhere. |

## v1.3 — Wealth Intelligence

**Status:** 🟡 In Progress

| Feature | Status | Evidence / release |
|---|---|---|
| Net Worth Forecast | ✅ Completed | Canonical 30/90/180/365-day scenario RPCs. Release [v1.0](RELEASE_NOTES.md#older-releases) · commit `3563e16` · migration `20260715000030`. |
| Cash Flow Forecast | ✅ Completed | Canonical cash-flow forecast/window RPCs. Release [v1.0](RELEASE_NOTES.md#older-releases) · commit `3563e16` · migration `20260715000029`. |
| Retirement Planner | ⬜ Planned | No retirement model, inputs, or UI exists. |
| Goal Planner | 🟡 In Progress | Goals and goal-completion forecasts exist; integrated planner/scenario UX is incomplete. |
| Scenario Simulator | 🟡 In Progress | Net-worth scenarios and Financial Product what-if simulation exist; no unified wealth scenario simulator exists. |
| AI Advisor Foundation | ⬜ Planned | No AI provider, advice contract, safety model, or UI exists. |

## Backlog

| Feature | Status | Notes |
|---|---|---|
| Open Banking | ⬜ Planned | Requires provider, consent, reconciliation, and security contracts. |
| Broker API | ⬜ Planned | No trading or broker execution integration. |
| DSE Live Price API | ⬜ Planned | Valuation supports a future market-feed source, but no provider is connected. |
| CDBL Import | ⬜ Planned | No import/reconciliation workflow. |
| Email Notifications | ⬜ Planned | In-app notifications only. |
| SMS Notifications | ⬜ Planned | No SMS provider. |
| Native Browser/PWA Notification Delivery | ✅ Completed | Canonical in-app payloads are mirrored through the existing service worker with first-run education, complete permission/settings states, test delivery, sound/vibration controls, owner-scoped deduplication, latest-30 history, failure retry, and click routing. Completed in release v1.2.12 · commit `3a083e5` (source baseline) · migration `not-applicable`. Physical-device and OS-tray checks remain post-deployment QA. |
| Push Notifications | ⬜ Planned | No web/mobile push subscription service for closed-app delivery. |
| Browser E2E/auth/storage deletion suite | ⬜ Planned | Requires isolated authenticated test environment and runner. |
| Formal environment template and secret runbook | ⬜ Planned | Requires approved environment ownership and rotation procedures. |
| Durable scheduled recurring runner | ⬜ Planned | Requires trusted scheduler, idempotency, and monitoring. |
| Historical advanced-performance series | ⬜ Planned | Requires approved formulas and complete cash-flow/value history. |
| Cross-module persisted audit/activity model | 🟡 In Progress | Financial Products has a product audit trail; one governed application-wide model does not exist. |
| Bank/feed reconciliation | ⬜ Planned | Depends on Open Banking/provider contracts. |
| OCR/document extraction | ⬜ Planned | Requires secure processing, retention, and review. |
| Household collaboration | ⬜ Planned | Requires tenant/role redesign and RLS proof. |
| Offline mutation synchronization | ⬜ Planned | Requires conflict and idempotency design. |

## Current Audit Summary

- **Completed named features:** 10 of 49.
- **Partially completed named features:** 13 of 49.
- **Planned/missing named features:** 26 of 49.
- **Estimated completion:** **34%**, counting completed items as 1 and partial items as 0.5. Module-scope rows and engineering backlog extensions are reported separately to avoid double-counting.
- **Latest completed release evidence:** [v1.2.5 Dashboard Financial Products Integration](CHANGELOG.md#v125--2026-07-19).

## Audit Rules

Every roadmap audit must answer:

- Which items are completed?
- Which items are partially completed?
- Which items are still missing?
- Which release completed each feature?
- What is the estimated completion percentage?

Never infer completion without repository and, where applicable, production-schema evidence. A placeholder, generic foundation, free-text field, future-ready schema, or documentation mention is not a completed feature. Recalculate the audit summary whenever an item changes status.

### Completion Record Requirements

Whenever a feature is completed:

1. Update this `FUTURE.md` checklist and move the item to Completed.
2. Record the release version.
3. Record the implementing Git commit hash.
4. Record the Supabase migration version, or `Not applicable` for changes without a migration.
5. Update [Changelog](CHANGELOG.md).
6. Update [Release Notes](RELEASE_NOTES.md).
7. Update the in-app About metadata.
8. Update [User Guide](USER_GUIDE.md).

A completed row must use this evidence format: `Release vX.Y.Z · commit abc1234 · migration YYYYMMDDNNNNNN` (or `migration: Not applicable`). An item is not Completed until all applicable records and verification are synchronized.

## Entry Criteria

Before an item moves to In Progress it needs an approved problem statement, scope, schema/API/accounting contract, threat model, compatibility and rollback plan, tests, migration verification where applicable, UI state requirements, and documentation impact. It moves to Completed only after implementation, verification, synchronized documentation, and a linked release.
