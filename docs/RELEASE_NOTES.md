# Wealth OS Release Notes

> **Current Version:** v1.2.12<br>
> **Release Date:** 2026-07-19<br>
> **Build:** 2026.07.19<br>
> **Source Baseline:** `3a083e5`<br>
> **Status:** Stable source; production database synchronized through migration `20260719155907`.

## What's New

- First-run native-notification education and a complete Notification Settings experience.
- Test notification, delivery history, retry, enable/disable, sound, vibration, permission, browser, service-worker, read, and click status.

## Fixed

- Failed native deliveries are no longer silently lost and retry next session.
- Shared-device history and retries are owner-scoped; successful canonical IDs remain deduplicated.

## Improved

- Notification clicks focus an existing Wealth OS tab when possible and retain canonical related-page routing.

## Database and Breaking Changes

No migration is required. The canonical notification generator, payload, public signatures, calculations, accounting, ownership, and compatibility architecture are unchanged.

## Known Issues

- Authenticated browser E2E automation is not configured.
- Automated market-price feeds remain planned.
- Canonical ownership compatibility blockers remain intentionally unchanged.

## Upcoming Features

Canonical Ownership Refactor, market-data integration, and authenticated browser regression coverage.

## Older Releases

- **v1.2.11:** Canonical Number Display.
- **v1.2.10:** Executive Dashboard Simplification.
- **v1.2.9:** Wallet-funded Asset Purchase Recovery.
- **v1.2.8:** Investment Buy Recovery.
- **v1.2.7:** Investment & Asset Valuation UX.
- **v1.2.6:** Native Browser/PWA Notifications.
- **v1.2.5:** Dashboard Financial Products Integration.
- **v1.2.4:** Mutual Fund Creation Recovery.
- **v1.2.3:** Dashboard KPI Drill-downs.
- **v1.2.2:** Smart Valuation Engine.
- **v1.2.1:** Asset-aware Valuation UX and governed unit-price persistence.
- **v1.2.0:** Brokerage-style Investment Position Engine Upgrade.
- **v1.1:** Financial Products Engine, projection versus reality, premium CRUD, Dashboard, Analytics, banking UX, reports, and reminders.
- **v1.0:** Canonical accounts, contracts, investments, valuations, performance, portfolio, analytics, and release hardening.

See [Changelog](CHANGELOG.md), [Financial Products](FINANCIAL_PRODUCTS.md), and the canonical [Future Roadmap](FUTURE.md).
- **v1.1.1:** Simplified Financial Products creation and synchronized documentation.
