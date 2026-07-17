# AI Memory

> **Purpose:** Give a new AI session a compact, reliable project model  
> **Last Updated:** 2026-07-17  
> **Status:** Current condensed reference  
> **Related Documents:** [AI Guide](AI_GUIDE.md) · [Architecture](ARCHITECTURE.md) · [Known Issues](KNOWN_ISSUES.md)

## Table of Contents

- [System in One Minute](#system-in-one-minute)
- [Business and Accounting Rules](#business-and-accounting-rules)
- [Conventions](#conventions)
- [Pitfalls and Future](#pitfalls-and-future)

## System in One Minute

Wealth OS is a vanilla-JS static SPA under `frontend/`, hosted through Vercel rewrites. Supabase provides Auth, PostgREST, PostgreSQL RPCs, and Storage. Root `Code.js` is a legacy Apps Script JSON backend. Database migrations 001–048 are ordered under `supabase/migrations/`; matching verification SQL is under `supabase/`. Tests are plain Node scripts run by `npm test`.

Latest local architecture: accounts → contracts → investments → valuation-v1 → performance-v1 → portfolio-v1 → analytics-v1 → release hardening. Local implementation does not prove production deployment.

## Business and Accounting Rules

Transactions are the cash ledger. Wallet balance = opening balance + signed ledger deltas. Allocated expenses have one source expense and balanced immutable per-asset lines. Valuations are append-only and selected deterministically. Performance consumes canonical valuation inputs and preserves unavailable states. Portfolio owns aggregation/net worth and uses a complete denominator. Linked contracts/positions enrich legacy assets and are never counted twice. Analytics delegates to canonical engines. Forecasts are projections, not booked facts.

## Conventions

DB snake_case; UI camelCase. UUID keys; owner tables use `user_id`; auth maps through `users.auth_user_id`. Use services, not rendering code, for Supabase calls. Use a new ordered migration—never edit deployed history. Pair migration with verification SQL/tests. Security-definer RPCs pin search path, derive user identity, validate ownership, and have explicit grants. Mark uncertain items `Planned` or `Not Yet Implemented`.

## Pitfalls and Future

Do not assume `public.transaction_type`, `transactions.reference_no`, or `goals.updated_at`. Documents and optional legacy tables can drift. Activity/notifications may be generated. Do not turn null/unavailable metrics into zero or duplicate canonical formulas. `app.js`/`supabase.js` are large and browser-global load order matters. Future sprint numbers and ideas are uncommitted; audit against canonical [FUTURE.md](FUTURE.md).
