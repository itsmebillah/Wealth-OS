# Wealth OS User Guide

> **Version:** v1.2.13
> **Last Updated:** 2026-07-19
> **Status:** Current

## Getting Started

Sign in, create Financial Accounts for cash locations, then record assets, investments, contracts, and transactions in their canonical modules. Dashboard and Analytics update from those records.

## Module Guide

- **Assets:** Non-investment holdings such as real estate, business, and livestock. Wallet Funded creation requires a Funding Wallet; Cash accounts are valid funding sources. Imported Holding creates no cash transaction.
- **Investments:** Select a Stock, Mutual Fund, ETF, or Gold asset; enter buy/sell facts only. Symbols remain required for exchange-traded products. For a Mutual Fund, Fund Code is optional and Wealth OS generates a stable internal identifier when the fund has no ticker. Cost basis is generated automatically from canonical purchase price and costs—never enter it manually. Choose **Update Price** to receive an instrument-specific label and live backend preview. Source and notes are optional. Choose **Price History** for newest-first Timeline/Table views with price movement and canonical performance analytics.
- **Valuations:** Enter only the real-world price: share price for Stock, NAV per unit for Mutual Fund, unit price for ETF/Bond, price per gram for Gold, or coin price for Crypto. Wealth OS previews canonical quantity, value, average cost, invested amount, unrealized profit, ROI/gain, and portfolio contribution. Land, Rental Property, Business, Artwork, Collectibles, and Livestock accept a direct estimate. Asset History displays previous/current values, appreciation/depreciation, change percentage, and elapsed time without changing accounting.
- **Financial Accounts:** Cash, savings, MFS, and broker cash locations.
- **Contracts:** DPS/FDR creation, deposits, attachments, history, archive, and closure.
- **Transactions:** Income, expenses, transfers, purchases, sales, and confirmed funding. For Expense or Maintenance Fee, choose Allocated Expense, an Asset Category, and Equal or Value Based distribution; Wealth OS creates one canonical source transaction and immutable allocation snapshot.
- **Dashboard:** The executive view answers how much wealth and liquid cash you have, how the portfolio is performing, and what needs attention today. Select **Portfolio Value**, **Net Worth**, or **Cash Available** for canonical drill-downs. **Portfolio Performance**, **Passive Income**, allocation, recent activity, and goals remain visible. **Upcoming Product Events** shows DPS deposits, due/missed deposits, and DPS/FDR maturities; select it to open Financial Products. Product totals, ROI, institution/product distribution, health, deposit statistics, and history remain in Financial Products Analytics and Reports. Locked DPS/FDR values never enter Cash Available.
- **Analytics:** Expected versus actual, trends, allocation, ROI, maturity, interest, and wealth contribution.
- **Financial Products:** Enter Basic Information; maturity date/value, expected profit, total deposit, remaining deposits/days, and monthly schedules calculate live. Optional values are under **Advanced Settings**.
- **Reports:** Product statements, deposit history, interest summaries, maturity reports, and general reports.
- **Notifications:** On the first authenticated visit, Wealth OS explains native reminders before requesting browser permission. Every canonical alert remains in-app and, when enabled, also appears in Windows Notification Center or a supported Android PWA tray. Settings → Notifications shows permission/browser/service-worker status, enable/disable, sound, vibration, test delivery, and the latest 30 delivery attempts. Selecting an OS notification focuses or opens Wealth OS and routes to the related page. Failed attempts retry on the next application session; successful canonical IDs are not delivered twice.
- **Settings:** Profile, security, features, backup, notification permission, appearance, Number Display, User Manual, About, and Release Notes. Number Display always shows amounts below BDT 100,000 in full. **Full Numbers** expands every amount, **Compact** uses L/Cr from BDT 100,000, and **Auto** keeps values full below BDT 1 crore and compacts larger totals.

## FAQ, Tips, and Troubleshooting

- Derived maturity and profit values are read-only because the projection engine calculates them.
- Investment position values are read-only because the canonical position engine calculates them. A sell above available quantity is rejected.
- Record deposits only after confirmation; automatic debit execution is not yet available.
- Use global search and manual search to locate features and guidance.
- If a page fails, confirm authentication/connectivity, refresh once, and capture console/network errors.
- If native alerts do not appear, open Settings → Notifications and inspect Permission Status and Service Worker Status, then send a test notification. A denied permission must be restored using the site controls beside the browser address bar. OS settings control whether Windows/Android permits sound and vibration.
- Export a backup before account lifecycle operations. Forecasts are planning information, not guarantees.

See [Investments](INVESTMENTS.md), [Valuation](VALUATION.md), [Financial Products](FINANCIAL_PRODUCTS.md), [Testing](TESTING.md), and [Security](SECURITY.md).
