# Known Issues and Limitations

> **Purpose:** Record verified limitations, drift risks, and technical debt  
> **Last Updated:** 2026-07-17  
> **Status:** Current  
> **Related Documents:** [Production Schema](PRODUCTION_SCHEMA.md) · [Security](SECURITY.md) · [Canonical Future Roadmap](FUTURE.md)

## Table of Contents

- [Schema and Deployment](#schema-and-deployment)
- [Product Limitations](#product-limitations)
- [Technical Debt](#technical-debt)

## Schema and Deployment

- Latest migrations exist locally, but production application is not repository-verifiable.
- Production historically lacks `public.transaction_type`, `transactions.reference_no`, and `goals.updated_at`.
- Documents have legacy and canonical metadata shapes; verify columns before use.
- Optional legacy `notifications`, `asset_notes`, and `goal_contributions` tables are referenced defensively, not created by the canonical chain.

## Product Limitations

- Recurring run-once and due-run backend exist; an always-on frontend scheduler is **Not Yet Implemented**.
- Activity/notifications may be frontend-generated; durable activity audit is not guaranteed.
- OCR/AI document extraction, bank feeds, household collaboration, broker execution, tax filing, and offline writes are **Not Yet Implemented**.
- Some advanced performance metrics remain unavailable without historical cash-flow/value series.
- Canonical screenshots, formal semantic releases, and an explicit software license are absent.

## Technical Debt

`app.js` and `supabase.js` remain large shared modules. Browser globals and script order are coupling points. Environment values lack a committed template. Apps Script's active role is ambiguous. Production drift verification remains an operational requirement. Improvements are **Planned**, not authorization to refactor accounting or architecture without review.
