# Contributing

> **Purpose:** Define the collaboration, Git, review, and release process  
> **Last Updated:** 2026-07-17  
> **Status:** Current project policy  
> **Related Documents:** [Coding Standards](CODING_STANDARDS.md) · [Testing](TESTING.md) · [Security](SECURITY.md)

## Table of Contents

- [Before You Start](#before-you-start)
- [Git Workflow](#git-workflow)
- [Review](#review)
- [Definition of Done](#definition-of-done)

## Before You Start

Read the documentation index and domain contract. Verify current schema rather than inferring it. Scope one coherent change; identify accounting, security, compatibility, migration, and deployment impact before implementation.

## Git Workflow

Use a short-lived branch from the agreed integration branch. Repository evidence does not define a mandatory branch naming convention; recommended names are `feature/<topic>`, `fix/<topic>`, and `docs/<topic>`. Keep commits focused and imperative, for example `fix: preserve unavailable ROI state`. Do not rewrite shared history or modify applied migrations.

## Review

Pull requests should state problem, implementation, user impact, database/API changes, security/accounting impact, verification performed, screenshots for UI changes, rollout order, and rollback/forward-fix plan. Reviewers must compare formulas to [Accounting](ACCOUNTING.md), database changes to RLS/grant conventions, and UI calls to canonical services.

## Definition of Done

Code and docs agree; unknowns are labeled; tests pass; migration and verification SQL are paired; responsive/error/empty states are checked; secrets and unrelated files are absent; backward compatibility and production drift are addressed; release notes/changelog are updated when material.

Feature completion must follow [FUTURE.md](FUTURE.md): move the checklist item to Completed, record release version, commit hash, and migration version (or Not applicable), then synchronize Changelog, Release Notes, in-app About metadata, and User Guide before the final commit. Roadmap audits must use `FUTURE.md`, not compatibility indexes or prior reports.

Before changing a financial workflow, identify its immutable canonical owner in [Architecture](ARCHITECTURE.md#canonical-ownership-rule). Do not add cross-module create/edit/delete paths, shadow records, compatibility copies, or aggregator-owned calculations. If existing implementation duplicates ownership, stop feature work and design a forward-only migration that preserves identity, ledger history, RLS, and aggregation before continuing.
