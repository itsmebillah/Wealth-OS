# Wealth OS Release Notes

> **Current Version:** v1.2.6<br>
> **Release Date:** 2026-07-19<br>
> **Build:** 2026.07.19<br>
> **Source Baseline:** `b29fb4c`<br>
> **Status:** Stable source; production database synchronized through migration `20260719143546`. Native device checks remain post-deployment QA.

## What's New

- Existing in-app alerts can now also appear as native browser or installed-PWA notifications.
- Settings provides the browser permission flow and current permission status.

## Fixed

- Canonical notification IDs prevent repeat native delivery when alerts are regenerated.
- Selecting an OS notification focuses or opens Wealth OS and routes to the existing related page.

## Improved

- Native delivery reuses every existing notification type and payload without changing generation or business rules.
- The service worker requests normal OS sound and supported-device vibration; final behavior follows browser/device settings.

## Database and Breaking Changes

No database migration. Accounting, business rules, public APIs, and notification generation are unchanged.

## Known Issues

- Automatic deposit execution and FDR renewal execution are not implemented.
- Financial Product PDF/Excel exports remain planned.
- Authenticated browser E2E automation is not configured.
- Corporate-action command workflows and automated market-price feeds remain planned.
- Closed-app push delivery remains planned; the current channel delivers when Wealth OS can generate its canonical in-app alerts, including a backgrounded tab/PWA.

## Upcoming Features

Web Push subscription infrastructure, corporate-action commands, market-data integration, deposit automation/reconciliation, FDR renewal, PDF/Excel statements, and authenticated browser regression coverage.

## Older Releases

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
