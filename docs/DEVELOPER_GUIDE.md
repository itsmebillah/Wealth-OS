# Developer Guide

> **Purpose:** Provide local setup, testing, migration, and deployment workflows  
> **Last Updated:** 2026-07-17  
> **Status:** Current; environment-specific values excluded  
> **Related Documents:** [Deployment](DEPLOYMENT.md) · [Testing](TESTING.md) · [Coding Standards](CODING_STANDARDS.md)

## Table of Contents

- [Prerequisites and Setup](#prerequisites-and-setup)
- [Environment](#environment)
- [Development](#development)
- [Supabase Migrations](#supabase-migrations)
- [Vercel and Apps Script](#vercel-and-apps-script)

## Prerequisites and Setup

Install Git, a current Node.js runtime, npm, and access to a development Supabase project. Clone the repository, run `npm install`, configure development Supabase values, apply migrations in filename order, serve with Vercel-compatible routing, and run `npm test`.

## Environment

The browser requires a Supabase project URL and public anon/publishable key as consumed by `frontend/js/config.js`. These are not privileged server secrets, but should still be scoped to the intended project. Service-role keys, database passwords, Apps Script credentials, and deployment tokens must remain in provider-managed environment/secret stores. The repository has no `.env.example`; formal environment templating is **Not Yet Implemented**.

## Development

Use a local static server or Vercel development tooling so rewrites and auth redirects behave consistently. Preserve script order in `index.html`. Make domain calls through the services in [Services](SERVICES.md). Run the full tests after engine/service changes and manually exercise login, responsive navigation, target page, error/empty/loading states, and logout.

## Supabase Migrations

Never edit an applied migration. Add the next ordered file under `supabase/migrations/`, use `begin/commit` when safe, qualify objects, pin `search_path` for security-definer functions, add RLS/grants, and add a paired root `supabase/*_verification.sql`. Verify prerequisites, object signatures, policies, baseline totals, drift/orphans, rollback feasibility, and client compatibility.

For feature completion, treat [FUTURE.md](FUTURE.md) as the canonical checklist. A feature cannot be reported complete until its row records the version, final commit hash, migration version or Not applicable, and Changelog, Release Notes, About metadata, and User Guide are synchronized.

## Vercel and Apps Script

`vercel.json` rewrites static routes into `frontend/`. Build compilation is not required; `npm run build` does not exist. Apps Script uses root `Code.js` and `appsscript.json`; deploy it only if the legacy integration is intentionally in scope. Its timezone is Asia/Dhaka. Production project IDs, URLs, and clasp configuration are **not stored**.
