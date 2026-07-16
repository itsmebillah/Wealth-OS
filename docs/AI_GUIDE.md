# AI Contributor Guide

> **Purpose:** Guard future AI sessions against architectural and accounting regressions  
> **Last Updated:** 2026-07-17  
> **Status:** Mandatory project guidance  
> **Related Documents:** [AI Memory](AI_MEMORY.md) · [Coding Standards](CODING_STANDARDS.md) · [Known Issues](KNOWN_ISSUES.md)

## Table of Contents

- [Read Order](#read-order)
- [Conventions](#conventions)
- [Never Change Casually](#never-change-casually)
- [Safe Extensions](#safe-extensions)
- [Pitfalls](#pitfalls)

## Read Order

Read `docs/INDEX.md`, `AI_MEMORY.md`, the relevant canonical domain document, latest migration, paired verification SQL, and tests before editing. Inspect the actual production schema separately when deployment facts matter.

## Conventions

Browser code is vanilla JS; database names are snake_case and UI models camelCase. Services own Supabase calls/mapping. Migrations are append-only, ordered, transactional where possible, and accompanied by verification SQL/tests. RPCs derive the authenticated user; callers do not supply trusted ownership IDs.

## Never Change Casually

- Transaction sign/balance semantics, cost basis, profit/ROI, valuation selection, net-worth denominator, or engine version contracts.
- Compatibility rule that linked contracts/positions are not double-counted beside assets.
- RLS, grants, security-definer search paths, ownership triggers, immutable histories, or account-deletion completeness.
- Historical migrations already deployed; add a new migration.
- Known production guardrails: do not assume `public.transaction_type`, `transactions.reference_no`, or `goals.updated_at`.

## Safe Extensions

Add presentation components over existing service results, add null-safe mappings, extend tests/docs, add reference catalog entries through new migrations, or add optional fields with adaptive migration and explicit backward compatibility. “Safe” still requires relevant verification.

## Pitfalls

Repository migration presence is not proof of production deployment. Do not invent columns/features. Do not convert unavailable metrics to zero. Avoid direct UI calculations that fork canonical engines. Account for legacy schema shapes, text-array tags, clean URL routing, script load order, browser globals, and generated (not persisted) activity. Mark unverifiable work **Planned** or **Not Yet Implemented**.
