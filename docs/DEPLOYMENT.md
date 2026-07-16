# Deployment Runbook

> **Purpose:** Define a safe release and rollback checklist  
> **Last Updated:** 2026-07-17  
> **Status:** Current  
> **Related Documents:** [Developer Guide](DEVELOPER_GUIDE.md) · [Testing](TESTING.md) · [Security](SECURITY.md)

## Table of Contents

- [Preflight](#preflight)
- [Database](#database)
- [Application](#application)
- [Verification](#verification)
- [Rollback](#rollback)

## Preflight

- Confirm clean review scope, target environment, backups, migration order, compatible frontend release, and authorized operator.
- Run `npm test`; review changed SQL plus its verification file; record current row counts and financial baselines.
- Confirm Supabase URL/key pairing, Vercel project/branch/domain, redirect URLs, Storage policies, and secret hygiene.

## Database

Apply only unapplied migrations in order. Do not skip prerequisite engines. Run the matching verification SQL through the required authenticated/admin context. Check objects/signatures, RLS/grants, invariants, orphan counts, baseline cash/net worth/profitability, and account deletion/storage behavior when relevant.

## Application

Deploy the static frontend to Vercel after compatible database objects pass verification. Verify `vercel.json` routes, assets, PWA manifest/service worker, auth callback/reset path, and browser console/network errors. Deploy Apps Script only when `Code.js` changed and its legacy API is in release scope.

## Verification

Smoke-test sign-in/out, dashboard, assets, transactions, wallets/accounts, contracts, investments, valuations, analytics, budgets, recurring, goals, search, documents, export, settings, and mobile navigation. Compare canonical totals before/after. Monitor Supabase logs, Vercel function/static errors, Analytics, and Speed Insights.

## Rollback

Prefer forward database repair: destructive down migrations can corrupt financial history. If safe, roll Vercel back to the last compatible deployment. For a failed uncommitted migration, PostgreSQL transaction rollback is automatic; for committed changes, execute a reviewed compensating migration after backup. Restore data only from a verified backup and reconcile ledger/canonical outputs. Record incident and follow-up in [Changelog](CHANGELOG.md) and [Known Issues](KNOWN_ISSUES.md).
