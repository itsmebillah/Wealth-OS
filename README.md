# Wealth OS

Personal wealth intelligence built on canonical financial data, auditable calculations, and explicit accounting ownership.

![Wealth OS social preview](assets/social-preview/wealth-os-social-preview.png)

[![Version](https://img.shields.io/badge/version-1.2.13-0f766e?style=flat-square)](docs/RELEASE_NOTES.md)
[![Status](https://img.shields.io/badge/status-active-15803d?style=flat-square)](docs/ACTIVE_MODULE.md)
[![Tests](https://img.shields.io/badge/tests-passing-15803d?style=flat-square)](tests)
[![Platform](https://img.shields.io/badge/platform-PWA%20%2B%20Supabase-111827?style=flat-square)](#architecture)

[Live Application](https://wealth-os-sooty-six.vercel.app) | [Documentation](docs/INDEX.md) | [Architecture](docs/ARCHITECTURE.md) | [User Guide](docs/USER_GUIDE.md) | [Roadmap](docs/FUTURE.md)

**Current Release:** v1.2.13 · Runtime Stability Recovery · Build 2026.07.19 · Source baseline `9a28d09`

> **Purpose:** Project entry point and operating overview  
> **Last Updated:** 2026-07-29
> **Status:** Current repository implementation  
> **Related Documents:** [Documentation Index](docs/INDEX.md) · [Architecture](docs/ARCHITECTURE.md) · [Developer Guide](docs/DEVELOPER_GUIDE.md)

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Architecture](#architecture)
- [Screenshots](#screenshots)
- [Installation and Development](#installation-and-development)
- [Deployment](#deployment)
- [Roadmap](#roadmap)
- [Contributing and License](#contributing-and-license)

## Overview

Wealth OS is a personal wealth-management web application for tracking accounts, wallets, assets, investments, contracts, transactions, goals, budgets, recurring activity, valuations, portfolio performance, analytics, documents, and exports. The current UI is a framework-free single-page application backed primarily by Supabase.

## Features

- Email/password authentication, password recovery, profile settings, and hard account deletion.
- Wallets and canonical financial accounts; transaction-ledger balance calculation.
- Assets, custody/funding rules, investments, lots, trades, and market-price updates.
- Mutual Funds may be created without an exchange ticker; Wealth OS assigns a stable internal fund identifier while preserving an optional user-provided fund code.
- Smart asset-type valuation inputs with backend-derived market value, profit, ROI, gain, position value, and portfolio contribution.
- Instrument-aware price updates with canonical live previews, optional evidence metadata, paginated Investment price history, and Asset appreciation/depreciation timelines.
- Canonical Investment buys now respect the generated Asset cost-basis contract; PostgreSQL derives compatibility cost basis from purchase price and acquisition costs.
- Initial Investment creation now classifies its single linked ledger row as `asset_purchase`, satisfying the wallet-funded Asset invariant without duplicate accounting.
- Maintenance Fee and Expense allocations preserve immutable tag snapshots when production Asset tags are stored as text; allocation math and canonical ledger ownership are unchanged.
- Clickable Portfolio Value, Net Worth, and Cash Available KPIs with canonical breakdowns, insights, reconciliation, allocation charts, and mobile layouts.
- Product-native DPS/FDR values participate once in canonical Portfolio, Net Worth, wealth allocation, Analytics, and Reports without treating locked products as cash.
- The executive Dashboard limits KPIs to Net Worth, Portfolio Value, Cash Available, Portfolio Performance, and Passive Income; Upcoming Product Events links DPS/FDR attention items to the full Financial Products workspace.
- A canonical number formatter keeps amounts below BDT 100,000 fully readable and provides Full Numbers, Compact, and Auto display preferences for larger values.
- DPS and fixed-deposit products with live derived creation projections, schedules, immutable history, premium CRUD, Dashboard, Analytics, reports, and reminders.
- Expense allocation, asset profitability, canonical valuation/performance/portfolio engines.
- Goals, budgets, recurring rules, forecasts, analytics, reports, global search, documents, in-app notifications, native browser/PWA delivery, and export.
- PWA manifest/service worker, first-run notification education, permission/status controls, test delivery, canonical-ID deduplication, failure retry, delivery history, click routing, responsive UI, theme preferences, Vercel Analytics, and Speed Insights.

Repository presence does not prove that every migration is deployed to production. See [Database Schema](docs/DATABASE_SCHEMA.md).

## Architecture

`Browser → frontend/*.html + CSS + JavaScript services → Supabase Auth/PostgREST/RPC/Storage → PostgreSQL`

`Code.js` also exposes a Google Apps Script JSON API retained in the repository. The current modular frontend uses Supabase directly. Canonical financial calculations live in database functions, not UI code. See [Architecture](docs/ARCHITECTURE.md).

## Screenshots

![Wealth OS sign-in experience](assets/screenshots/wealth-os-login.png)

The public deployment requires authentication before financial workspaces are shown. Screenshots of authenticated Dashboard, Portfolio, and Analytics views must use a dedicated demo account with synthetic data; no personal financial data should be committed to this repository.

## Repository Structure

```text
frontend/             Static PWA, modular services, styles, icons, and service worker
supabase/migrations/  Ordered PostgreSQL schema, policies, functions, and fixes
supabase/             Read-only verification SQL for released capabilities
tests/                Domain, UI-contract, hardening, and documentation regressions
docs/                 Architecture, API, accounting, operations, and user documentation
Code.js               Retained Google Apps Script redirect/API bridge
```

## Installation and Development

1. Install Node.js and run `npm install`.
2. Configure `frontend/js/config.js` with the intended Supabase project values; never commit privileged secrets.
3. Apply migrations in `supabase/migrations/` order to a development Supabase project.
4. Serve the repository through Vercel-compatible static hosting; opening files directly may break routing/auth redirects.
5. Run `npm test`.

See [Developer Guide](docs/DEVELOPER_GUIDE.md) for the complete workflow.

## Deployment

The repository contains Vercel rewrites, ordered Supabase migrations with verification SQL, and an Apps Script manifest. Follow [Deployment](docs/DEPLOYMENT.md); deployment targets and credentials are environment-owned and are not documented in source.

## Roadmap

Sprints 1–7 and release hardening exist in the migration/test chain. Future work must be treated as **Planned** until repository evidence satisfies the completion policy. Use [FUTURE.md](docs/FUTURE.md) as the canonical roadmap checklist.

## Contributing and License

Read [Contributing](docs/CONTRIBUTING.md), [Coding Standards](docs/CODING_STANDARDS.md), and [Security](docs/SECURITY.md). No license file is present; reuse rights are **Not Yet Implemented / not granted by the repository**.

---

**Md. Masum Billah** | Data Analyst, Automation Developer, and Business Intelligence Specialist

[Portfolio](https://itsmebillah.github.io/) | [GitHub](https://github.com/itsmebillah) | [Email](mailto:itsmbillah@gmail.com) | [Live Demo](https://wealth-os-sooty-six.vercel.app) | [Documentation](docs/INDEX.md) | [Related: Sales Intelligence Platform](https://github.com/itsmebillah/Sales-Dashboard)
