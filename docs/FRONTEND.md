# Frontend Guide

> **Purpose:** Explain UI structure, navigation, pages, and component conventions  
> **Last Updated:** 2026-07-19
> **Status:** Current  
> **Related Documents:** [Services](SERVICES.md) · [Architecture](ARCHITECTURE.md) · [Developer Guide](DEVELOPER_GUIDE.md)

## Table of Contents

- [Structure](#structure)
- [Navigation and Pages](#navigation-and-pages)
- [Components and State](#components-and-state)
- [Key Experiences](#key-experiences)

## Structure

The frontend is vanilla HTML/CSS/JavaScript. `index.html` contains the authenticated shell and modal markup; `app.js` switches pages and coordinates feature loading. CSS classes implement cards, tables, forms, dialogs, responsive navigation, themes, charts, badges, empty/error/loading states. Chart.js and Supabase are browser dependencies loaded by the page.

## Navigation and Pages

Sidebar routes are Dashboard, Assets, Investments, Transactions, Wallets, Contracts, Analytics, Valuations, Goals, Budget, Reports, Recurring, Documents, Notifications, and Settings. Global search and quick actions provide cross-module entry. Settings includes profile, security/privacy, feature preferences, notifications, appearance, backup/export, manual/help, and about views.

## Components and State

Pages use shared top bar/sidebar, cards, KPI tiles, lists/tables, tabs, filters, charts, forms/modals, toasts, and empty states. State is session-local JavaScript plus Supabase data; preferences/theme/achievement history use browser storage. Pages reload from services after mutations. There is no framework router or centralized Redux-style store.

## Key Experiences

- Dashboard consumes canonical analytics/portfolio results for net worth, cash flow, ROI/profit, trends, and contributors.
- Analytics and Reports consume analytics-v1; Portfolio views consume portfolio-v1; asset detail consumes performance-v1.
- Goals, budgets, recurring rules, transactions, accounts/contracts/investments, valuations, and documents expose focused forms and histories.
- Notifications/activity are generated/reused client-side unless a production persisted table is verified. `native-notifications.js` mirrors each unread canonical payload once to the existing service worker; `sw.js` owns OS display and click routing. Native sound/vibration follow browser and device support.
- Account deletion uses a staged confirmation and the deletion RPC.
- PWA installation and service-worker caching improve static availability; offline database writes are **Not Yet Implemented**.
- Native delivery works while the application can generate its in-app alerts, including a backgrounded tab/PWA. Closed-app server push remains separate future work because no Push subscription or trusted scheduler exists.
