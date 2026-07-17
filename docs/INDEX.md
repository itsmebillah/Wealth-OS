# Wealth OS Documentation

> **Purpose:** Canonical documentation homepage  
> **Last Updated:** 2026-07-17  
> **Status:** Current  
> **Related Documents:** [Repository README](../README.md) · [AI Memory](AI_MEMORY.md)

## Table of Contents

- [Start Here](#start-here)
- [System Reference](#system-reference)
- [Operations and Governance](#operations-and-governance)
- [Historical References](#historical-references)

## Start Here

| Audience | Read first |
|---|---|
| New maintainer | [Project Overview](PROJECT_OVERVIEW.md), [Architecture](ARCHITECTURE.md), [Developer Guide](DEVELOPER_GUIDE.md) |
| AI agent | [AI Guide](AI_GUIDE.md), [AI Memory](AI_MEMORY.md), [Known Issues](KNOWN_ISSUES.md) |
| Database developer | [Database Schema](DATABASE_SCHEMA.md), [Accounting](ACCOUNTING.md), [API](API.md) |
| Frontend developer | [Frontend](FRONTEND.md), [Services](SERVICES.md), [Coding Standards](CODING_STANDARDS.md) |
| Release operator | [Deployment](DEPLOYMENT.md), [Testing](TESTING.md), [Release Notes](RELEASE_NOTES.md) |

## System Reference

- [Project Overview](PROJECT_OVERVIEW.md) — vision, scope, state, direction.
- [Architecture](ARCHITECTURE.md) — runtime components and boundaries.
- [Database Schema](DATABASE_SCHEMA.md) — tables, relationships, views, functions, RLS.
- [Accounting](ACCOUNTING.md) — canonical financial rules and formulas.
- [API](API.md) — browser, Supabase RPC, and Apps Script interfaces.
- [Services](SERVICES.md) — frontend service modules and ownership.
- [Frontend](FRONTEND.md) — pages, navigation, components, and state.
- [Security](SECURITY.md) — authentication, authorization, threats, secrets.
- [Wealth OS v1.1 Financial Products Completion](wealth-os-v1.1-financial-products-completion.md) — implementation evidence and architecture.
- [Financial Products](FINANCIAL_PRODUCTS.md) — current DPS/FDR behavior and boundaries.
- [Investments](INVESTMENTS.md) — brokerage position workflows, calculations, history, and boundaries.
- [Valuation](VALUATION.md) — asset-type inputs, canonical backend previews, history, and verification.
- [User Guide](USER_GUIDE.md) — end-user workflows, FAQ, tips, and troubleshooting.

## Operations and Governance

- [Developer Guide](DEVELOPER_GUIDE.md) · [Deployment](DEPLOYMENT.md) · [Testing](TESTING.md)
- [Contributing](CONTRIBUTING.md) · [Coding Standards](CODING_STANDARDS.md)
- [Canonical Future Roadmap](FUTURE.md) · [Roadmap compatibility index](ROADMAP.md) · [Future Features compatibility index](FUTURE_FEATURES.md)
- [Changelog](CHANGELOG.md) · [Release Notes](RELEASE_NOTES.md) · [Known Issues](KNOWN_ISSUES.md)

## Historical References

Existing phase, sprint, audit, architecture, and production-schema documents remain evidence, not automatically current truth. Start with this index and consult [PRODUCTION_SCHEMA.md](PRODUCTION_SCHEMA.md), [MASTER_ARCHITECTURE.md](MASTER_ARCHITECTURE.md), and sprint documents for migration-specific detail.

### Historical and Audit Catalog

- [Pre-migration Accounting Audit](008_pre_migration_accounting_audit.md) · [Active Module](ACTIVE_MODULE.md) · [Asset Performance Ranking](asset-performance-ranking.md)
- [Phase 1 Security](phase-1-security-foundation.md) · [Phase 1.1 Notes](phase-1-1-implementation-notes.md) · [Phase 1.1 Verification](phase-1-1-schema-verification-report.md)
- [Phase 2 Dependency Review](phase-2-dependency-review.md) · [Phase 2 Income Assets](phase-2-income-producing-assets-foundation.md) · [Phase 2 Verification](phase-2-database-verification-report.md)
- [Phase 9 Custody](phase-9-custody-wallet-architecture.md) · [Dependency Map](phase-9-dependency-map.md) · [Readiness](phase-9-migration-readiness-checklist.md) · [Open Questions](phase-9-open-questions-and-assumptions.md)
- [Phase 10 Market Positions](phase-10-market-asset-position-planning.md) · [Production Audit](production-schema-audit-2026-07-15.md)
- [Release Hardening](release-hardening.md) · [Orphan Audit](release-hardening-orphan-audit.md)
- [Sprint 1](sprint-1-financial-accounts-foundation.md) · [Sprint 2](sprint-2-contract-engine-foundation.md) · [Sprint 3](sprint-3-investment-engine.md) · [Sprint 4](sprint-4-valuation-engine.md) · [Sprint 5](sprint-5-canonical-performance-engine.md) · [Sprint 6](sprint-6-portfolio-net-worth-engine.md) · [Sprint 7](sprint-7-analytics-reporting-engine.md)
- [Supabase Core Plan](supabase-core-migration-plan.md) · [Supabase Frontend Roadmap](supabase-frontend-roadmap.md)
