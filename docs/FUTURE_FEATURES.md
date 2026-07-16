# Future Features

> **Purpose:** Track candidate work without presenting it as implemented  
> **Last Updated:** 2026-07-17  
> **Status:** Planned candidates; not commitments  
> **Related Documents:** [Roadmap](ROADMAP.md) · [Known Issues](KNOWN_ISSUES.md) · [Accounting](ACCOUNTING.md)

## Table of Contents

- [Priorities](#priorities)
- [Candidate Backlog](#candidate-backlog)
- [Entry Criteria](#entry-criteria)

## Priorities

P0 protects correctness/security; P1 completes established architecture; P2 expands product capabilities; P3 is exploratory. Estimated sprints are intentionally ranges because no approved Sprint 8–10 plan exists.

## Candidate Backlog

| Feature | Priority | Status | Dependencies | Estimated Sprint |
|---|---:|---|---|---|
| Verify/deploy migrations 041–048 in production | P0 | Planned | Backup, drift audit, verification SQL, compatible frontend | 8+ |
| Formal environment template and secret runbook | P0 | Planned | Deployment owner decisions | 8+ |
| Browser E2E/auth/storage deletion suite | P1 | Planned | Test environment and runner choice | 8+ |
| Durable scheduled recurring runner | P1 | Planned | Trusted scheduler, idempotency, monitoring | 8–9+ |
| Historical series for advanced performance metrics | P1 | Planned | Approved formulas and complete cash-flow/value history | 9+ |
| Persisted audit/activity model | P2 | Planned | Threat/privacy model and migration | 9+ |
| Bank/feed aggregation and reconciliation | P2 | Planned | Provider, consent, import/reconciliation contracts | 10+ |
| OCR/document extraction | P2 | Planned | Secure processing, retention, review workflow | 10+ |
| Household collaboration | P2 | Planned | Tenant/role redesign and RLS proof | 10+ |
| Offline mutation synchronization | P3 | Planned | Conflict/idempotency design | Future |

## Entry Criteria

Every feature needs a verified problem statement, scope, schema/API/accounting contract, threat model, compatibility/rollback plan, tests, migration verification, UI states, documentation, and explicit approval. Until then it is not implemented.
