# Current Release Notes

> **Purpose:** Summarize the latest repository release candidate  
> **Last Updated:** 2026-07-17  
> **Status:** Local release candidate; production deployment not verified  
> **Related Documents:** [Changelog](CHANGELOG.md) · [Deployment](DEPLOYMENT.md) · [Roadmap](ROADMAP.md)

## Table of Contents

- [Summary](#summary)
- [Features](#features)
- [Fixes and Security](#fixes-and-security)
- [Performance and Database](#performance-and-database)
- [Breaking Changes](#breaking-changes)

## Summary

The current repository release candidate completes Sprints 1–7, release hardening, and the Wealth OS v1.1 Financial Products Engine, including product-native DPS/FDR, immutable projection-versus-reality history, banking schedules, reports, reminders, Dashboard, and Analytics integration.

## Features

Canonical accounts and balances; DPS/FDR contract records; instruments, positions, lots, trades, disposals, and price updates; append-only valuations; canonical performance/ranking; portfolio allocations/exposures/history; unified analytics/time series; expanded UI pages and services.

## Fixes and Security

Account deletion dependency and Storage API repairs; type-safe recurring/global search hotfixes; owner-scoped RLS/RPC grants; protected immutable histories/snapshots; release orphan/invariant audits. Secrets or infrastructure policy still require external verification.

## Performance and Database

Read engines consolidate calculations and indexed canonical tables support owner/date/current-selection access. Migration 048 hardens cross-engine consistency. Exact production query performance is **not verified** by repository tests.

## Breaking Changes

No intended public breaking change. Consumers should migrate analytical reads to canonical service/engine outputs and preserve legacy projections during transition. Database migrations must precede the compatible frontend. Production rollout status and semantic version number are **Not Yet Implemented**.
