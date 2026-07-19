# System Architecture

> **Purpose:** Describe the complete implemented runtime and data architecture  
> **Last Updated:** 2026-07-17  
> **Status:** Current repository architecture; deployment state noted separately  
> **Related Documents:** [Database Schema](DATABASE_SCHEMA.md) · [Frontend](FRONTEND.md) · [Security](SECURITY.md)

## Table of Contents

- [System Context](#system-context)
- [Frontend](#frontend)
- [Backend and Supabase](#backend-and-supabase)
- [Apps Script](#apps-script)
- [Database Architecture](#database-architecture)
- [Authentication and Authorization](#authentication-and-authorization)
- [Services and Caching](#services-and-caching)

## System Context

Wealth OS is a static SPA. Vercel maps `/`, `/css/*`, `/js/*`, and clean paths into `frontend/`. Browser JavaScript calls the Supabase client for Auth, table/view access, PostgreSQL RPCs, and Storage. No Node application server exists in the repository.

## Frontend

`frontend/index.html` contains the application shell, pages, dialogs, and script loading. `app.js` owns routing and most orchestration; domain service files expose APIs on `window.wealthData` or dedicated namespaces (`wealthPortfolio`, `wealthPerformance`, etc.). `styles.css` provides the design system. `manifest.webmanifest`, `sw.js`, and icon assets provide PWA behavior. `reset-password.html/js` isolates password recovery.

## Backend and Supabase

- **Auth:** Supabase email/password session and recovery.
- **PostgREST:** owner-scoped CRUD for suitable tables/views.
- **RPC:** security-definer and invoker functions validate multi-row operations and centralize accounting.
- **Storage:** `wealth-documents` stores user documents; metadata lives in `documents`.
- **PostgreSQL:** ordered migrations define constraints, triggers, RLS, compatibility projections, and canonical engines.

## Apps Script

`Code.js` and `appsscript.json` define a V8 web app (`executeAs: USER_ACCESSING`, access `ANYONE`) with JSON action dispatch and spreadsheet-backed legacy operations. It is a repository-supported compatibility interface; the modular frontend's primary backend is Supabase. Apps Script deployment identity and active production use are **not verifiable** here.

## Database Architecture

The layers are: identity (`auth.users` → `public.users`), ledger (`transactions`), compatibility entities (`wallets`, `assets`), domain records (budgets, recurring, allocations, documents), canonical foundations (accounts, contracts, investments, valuations), and read engines (performance, portfolio, analytics). Views offer simple projections; functions returning sets/JSON implement parameterized engines. Triggers protect ownership, immutability, synchronization, and balance invariants.

## Authentication and Authorization

The browser authenticates with Supabase. `current_app_user_id()` maps `auth.uid()` to the application user. RLS restricts owner tables; reference catalogs are authenticated-readable. RPC execution is explicitly granted and functions validate ownership. Account deletion removes owned application data, storage rows, profile, and `auth.users` in one transaction.

## Services and Caching

Services normalize snake_case database rows to UI models and keep calculations out of rendering code. In-memory lists are held during a session; browser local storage is used for preferences/achievement history and the service worker caches static assets. There is no repository evidence of Redis, CDN data caching, or offline mutation synchronization; these are **Not Yet Implemented**.

Financial Products creation reuses the pure projection functions in `contracts.service.js` for live previews and final command payloads. The UI does not maintain a second formula implementation. Confirmed accounting still flows through Supabase RPCs and canonical Transactions.

Investment trade facts flow from `investments.service.js` to canonical RPCs. Migration 060 keeps `execute_investment_buy` and `execute_investment_sell` as accounting owners, adds a note-preserving buy wrapper, and centralizes live previews plus portfolio/position summaries in PostgreSQL. The browser maps returned values and never derives cost basis, weighted average, realized/unrealized gain, ROI, day gain, or allocation.

Migration `20260719142121` keeps that boundary intact while permitting tickerless Mutual Funds. The wrapper derives an identity-only fund code when omitted and immediately delegates to `execute_investment_buy`; no accounting calculation or public API is duplicated.

Migration 061 governs asset valuation inputs. PostgreSQL selects the asset-specific label and canonical position/holding quantity, calculates unit price × quantity, and persists input evidence plus total valuation. Direct totals are accepted only for non-quantity asset families; the browser never calculates or submits a quantity asset's total value.

Migration `20260717065001` extends that same calculator with canonical average cost, invested basis, unrealized profit, ROI/gain, current position value, and portfolio contribution. It adds no accounting path; the browser renders returned values only.

Dashboard KPI drill-downs call `dashboard_kpi_drilldowns(date)`. Migrations `20260719133955` and `20260719134905` compose existing canonical holdings, positions, performance, and financial-account reads into UI-ready groups and summaries. The RPC is stable/read-only and owns no accounting calculation or mutation.

Migration `20260719143546` closes the product-native boundary introduced by migration 049. New DPS/FDR contracts have no legacy Asset, so canonical holdings unions their existing `financial_product_snapshot` and immutable projection output exactly once. The same row feeds Portfolio, Net Worth, allocations, Analytics, and Reports. `dashboard_financial_products_drilldown(date)` adds product detail composition; Cash remains restricted to Financial Account rows.
