# Accounting and Investment Rules

> **Purpose:** Define canonical financial meanings and calculation ownership  
> **Last Updated:** 2026-07-17  
> **Status:** Current repository contracts  
> **Related Documents:** [Database Schema](DATABASE_SCHEMA.md) · [API](API.md) · [Testing](TESTING.md)

## Table of Contents

- [Canonical Sources](#canonical-sources)
- [Cash and Expenses](#cash-and-expenses)
- [Assets, Valuation, and Net Worth](#assets-valuation-and-net-worth)
- [Profit, ROI, and Performance](#profit-roi-and-performance)
- [Investments and Contracts](#investments-and-contracts)
- [Portfolio and Forecasting](#portfolio-and-forecasting)

## Canonical Sources

Transactions are the cash ledger. Wallet/account balances are opening balances plus signed transaction deltas. Valuation-v1 selects append-only valuation observations deterministically. Performance-v1 consumes canonical valuation/performance inputs. Portfolio-v1 owns holdings, aggregation, allocation, and net worth. Analytics-v1 delegates to those engines and must not recalculate their outputs.

## Cash and Expenses

Deposits/income increase cash; withdrawals/expenses/purchases decrease source cash; transfers decrease source and increase destination without changing net worth. Fees and taxes are included where the governing transaction/RPC specifies them. An allocated expense has one source ledger transaction and immutable allocation lines whose amounts must balance to its source total. Budget actuals derive from transactions and allocation charge lines, never duplicated counters.

## Assets, Valuation, and Net Worth

Imported assets carry recorded values without creating historical funding. Wallet-funded acquisition must validate available balance and create the linked purchase atomically. Market assets use position/quantity and market valuation semantics. Canonical net worth is total canonical assets minus canonical liabilities. Contracts and investment positions enrich their linked asset projections and are not counted again.

## Profit, ROI, and Performance

Asset profitability combines current/returned value and income, less cost basis and direct/allocated expenses according to the canonical performance function. `raw_profit` is the unrounded monetary result; `raw_roi` is percentage return against the engine's eligible denominator. If the denominator or required data is unavailable, status is `unavailable` rather than a fabricated zero. Ranking consumes canonical performance outputs.

## Investments and Contracts

Governed buy/sell RPCs create trades, lots/disposals, ledger effects, and legacy asset projection changes as one operation. A sell realizes lot outcomes according to implemented engine rules. Price updates append valuation state and synchronize the asset compatibility projection. Contracts separate root identity, subtype terms, schedules, state history, and valuations. Schedule entries are planned cash flows, not automatic postings unless explicitly executed by implemented logic.

## Portfolio and Forecasting

Portfolio allocation percentages use the complete portfolio denominator. Liquidity, concentration, diversification, and exposure are read-model outputs. Daily snapshots are protected historical aggregates. Forecasts are projections from current wallets/assets, recurring rules, budgets, and goals—not booked transactions or guaranteed outcomes. Advanced time-weighted/money-weighted metrics requiring approved historical series remain **Not Yet Implemented** where marked unavailable.
