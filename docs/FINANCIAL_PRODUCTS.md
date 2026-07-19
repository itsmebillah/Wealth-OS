# Financial Products

> **Version:** v1.1.1  
> **Last Updated:** 2026-07-17  
> **Status:** Production migrations synchronized through 059

DPS and Fixed Deposits are native Contracts backed by canonical Transactions, immutable assumptions, lifecycle events, and append-only projection snapshots.

## Simplified Creation

Basic Information is visible initially. Advanced Settings is collapsible. The shared `contracts.service.js` engine calculates expected profit, expected maturity amount, total deposit, maturity date, remaining deposits, remaining days, and monthly schedules live. Derived values are not editable.

## Boundaries

- Confirmed DPS deposits use `record_dps_deposit` and canonical Transactions.
- Automatic deposit execution and FDR renewal execution are not implemented.
- PDF/Excel Financial Product exports and authenticated browser E2E remain planned.
- No UI calculation replaces canonical accounting or projection history.

See [Implementation Evidence](wealth-os-v1.1-financial-products-completion.md), [API](API.md), and [User Guide](USER_GUIDE.md).

Product-native DPS/FDR have no legacy Asset projection. Migration `20260719143546` integrates their existing current value and immutable projection output into canonical Portfolio, Net Worth, allocation, Analytics, and Reports exactly once. The Dashboard Financial Products KPI reads the same engine for product details; locked balances never enter Cash Available.

Financial Products is the immutable owner of DPS, FDR, Sanchayapatra, Pension, and Treasury Products. New DPS/FDR records follow this boundary. Historical contracts that still reference a legacy Asset are compatibility debt and must be migrated forward before those product families receive further ownership-sensitive expansion.
