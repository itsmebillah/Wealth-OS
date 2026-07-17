# Project Overview

> **Purpose:** Define Wealth OS vision, scope, state, and principles  
> **Last Updated:** 2026-07-17  
> **Status:** Current  
> **Related Documents:** [Architecture](ARCHITECTURE.md) · [Canonical Future Roadmap](FUTURE.md) · [Index](INDEX.md)

## Table of Contents

- [Vision](#vision)
- [Goals](#goals)
- [Current Status](#current-status)
- [Scope](#scope)
- [Design Principles](#design-principles)
- [Future Direction](#future-direction)

## Vision

Provide one owner-scoped system for understanding cash, assets, liabilities, investments, contracts, goals, budgets, and wealth performance without fragmenting accounting truth across UI modules.

## Goals

- Maintain a transaction-backed record of financial activity.
- Produce deterministic valuations, performance, portfolio, net-worth, and analytics outputs.
- Preserve explainability through source transactions, allocations, lots, valuations, and versioned engines.
- Protect every user's records through Supabase authentication, RLS, validation triggers, and constrained RPC grants.
- Remain usable as a static, installable web application.

## Current Status

The repository implements the core application and a 48-migration chain culminating in canonical analytics/reporting and release hardening. Node regression tests cover ranking, profitability, accounts, contracts, investments, valuations, performance, portfolio, analytics, and hardening. Production deployment of the latest local migrations is **not verified by repository evidence**.

## Scope

In scope: personal finance records, wealth accounting, dashboards, planning/forecast views, document metadata/storage, export, settings, and account lifecycle. Multi-user household collaboration, bank aggregation, tax filing, trading execution with brokers, and professional accounting certification are **Not Yet Implemented**.

## Design Principles

Database engines are canonical; transactions are the cash ledger; legacy assets/wallets remain compatibility projections while canonical models evolve; user ownership is enforced server-side; optional modules degrade safely; migrations are ordered and paired with verification; unavailable metrics are labeled instead of fabricated.

## Future Direction

Future work is tracked in canonical [FUTURE.md](FUTURE.md): expanded automation, Bangladesh-first capabilities, wealth intelligence, integrations, and engineering backlog items remain Planned or In Progress until explicit contracts, tests, and release evidence exist.
