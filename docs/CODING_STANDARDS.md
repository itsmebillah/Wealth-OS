# Coding Standards

> **Purpose:** Define JavaScript, SQL, migration, and documentation conventions  
> **Last Updated:** 2026-07-17  
> **Status:** Current  
> **Related Documents:** [Contributing](CONTRIBUTING.md) · [AI Guide](AI_GUIDE.md) · [Testing](TESTING.md)

## Table of Contents

- [Naming and Structure](#naming-and-structure)
- [JavaScript](#javascript)
- [SQL and Migrations](#sql-and-migrations)
- [Documentation](#documentation)

## Naming and Structure

Use kebab-case for general asset filenames, established dot-suffix service names, camelCase for JavaScript variables/functions/models, PascalCase only for constructor-like concepts, and snake_case for SQL objects/columns/parameters. Keep frontend code in `frontend/`, tests in `tests/`, ordered migrations in `supabase/migrations/`, verification SQL in `supabase/`, and project guidance in `docs/`.

## JavaScript

Follow the existing ES5-compatible module/IIFE style unless a scoped modernization is approved. Use `async/await` for I/O, validate inputs before mutation, normalize at service boundaries, escape user-controlled HTML, use strict equality, preserve null/unavailable states, and provide actionable errors. Do not duplicate canonical accounting calculations or introduce hidden global dependencies. Keep Node-testable services behind their existing UMD wrappers.

## SQL and Migrations

Schema-qualify objects; use lower snake_case; specify types and constraints; index owner/FK/date/lookups; enable RLS and define least-privilege policies; revoke broad function access then grant intentionally. Security-definer routines must pin `search_path`, derive authenticated ownership, and validate every related record. Use deterministic ordering, numeric precision, explicit dates/time zones, transactional DDL where suitable, new append-only migration files, and paired verification SQL. Never invent compatibility enums/columns.

## Documentation

Every canonical document includes title, purpose, last-updated date, status, related documents, and a table of contents. Link to canonical sources instead of copying formulas/object definitions repeatedly. Use repository-relative Markdown links, executable examples, exact status labels (`Planned`, `Not Yet Implemented`), and distinguish repository implementation from verified production state. Update docs with material code, schema, security, or deployment changes.
