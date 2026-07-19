# Security Model

> **Purpose:** Document authentication, authorization, data protection, and threats  
> **Last Updated:** 2026-07-19
> **Status:** Current repository controls  
> **Related Documents:** [Deployment](DEPLOYMENT.md) · [Database Schema](DATABASE_SCHEMA.md) · [API](API.md)

## Table of Contents

- [Authentication](#authentication)
- [Authorization and RLS](#authorization-and-rls)
- [RPC and Secrets](#rpc-and-secrets)
- [Account Deletion](#account-deletion)
- [Threat Model](#threat-model)

## Authentication

Supabase Auth provides email/password sessions, password recovery, and session-derived `auth.uid()`. The application profile maps through `users.auth_user_id`. Client-side checks improve UX but are not security boundaries.

## Authorization and RLS

RLS protects owner tables; policies compare rows with the current application user. Reference catalogs allow authenticated reads. Ownership/validation triggers reject cross-user relationships. Sensitive deletion audit rows deny client access. Storage must enforce user path/metadata ownership independently of document-table RLS.

## RPC and Secrets

Public privileges are revoked and specific RPC execution is granted to authenticated roles. Security-definer routines pin `search_path`, derive identity server-side, validate ownership, and should expose minimal results. The anon/publishable browser key is not a service-role secret; RLS remains mandatory. Never place service-role keys, database credentials, deployment tokens, or private API keys in frontend files, Git, logs, or docs.

Native notifications require an explicit browser permission gesture. Delivery reuses the already authorized in-app payload, stores only per-user notification IDs and delivery timestamps locally for deduplication, and passes route metadata to the same-origin service worker. It does not expose Supabase credentials or introduce a push subscription endpoint.

## Account Deletion

The deletion RPC transactionally removes dependent app records, Storage object rows, the public profile, and auth user, while retaining only a one-way email digest, timestamp, and source in a deny-all audit table. Migration 039 repairs Storage deletion through the supported API boundary. Verify the latest function, grants, bucket cleanup, and rollback behavior in the target environment.

## Threat Model

Primary threats are cross-tenant access, privilege escalation through security-definer functions, forged ownership IDs, XSS from stored text, secret leakage, Storage path bypass, ledger mutation/double counting, account-deletion residue, and dependency/supply-chain compromise. Controls include RLS, grants, ownership triggers, output escaping, append/protection triggers, constrained RPCs, CSP/provider configuration (**verify externally**), dependency review, and release verification. Formal penetration testing and incident-response automation are **Not Yet Implemented**.
