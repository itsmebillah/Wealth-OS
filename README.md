# Wealth OS

**Current Release:** v1.2.13 · Runtime Stability Recovery · Build 2026.07.19 · Source baseline `9a28d09`

> **Purpose:** Project entry point and operating overview  
> **Last Updated:** 2026-07-19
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

No canonical screenshots are stored in the repository. **Planned:** add versioned Dashboard, Portfolio, Analytics, and mobile screenshots.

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
