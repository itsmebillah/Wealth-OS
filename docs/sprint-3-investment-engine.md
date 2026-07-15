# Sprint 3 Investment Engine

## Canonical model

`instruments` identifies the financial product. `positions` owns the current holding and accounting method. `position_lots` owns acquisition-level quantity and remaining cost basis. `investment_trades` and `lot_disposals` provide immutable trade and disposal evidence.

The linked `assets` row remains the compatibility projection for the current Dashboard, Portfolio, Reports, profitability RPC, and ranking engine. Position values must never be added separately to existing net-worth totals.

## Operational products

- Stock
- Mutual Fund
- ETF
- Gold

Crypto and Business Investment types are schema foundations only. Their creation and trading are rejected in Sprint 3.

## Cost basis

Buy cost basis equals gross consideration plus fees and taxes. Every buy creates a new lot. Position average cost equals remaining cost basis divided by remaining quantity.

FIFO sales consume the oldest open lots. Average Cost sales use the pooled position cost per unit and reduce every remaining lot proportionally. Every disposal is linked to the governed sell trade.

Realized gain equals net sale proceeds minus disposed cost basis. Current profit is market value minus remaining cost basis. Current ROI is current profit divided by remaining cost basis. Total position profit combines realized and current profit.

## Cash and compatibility

Every buy or sell creates exactly one canonical transaction. For Investment Engine trades only, wallet cash includes transaction tax in addition to amount and fees. Legacy transaction behavior is unchanged.

Position updates project quantity, average cost, market price, lifetime invested cost, current value, and lifecycle state into the linked asset. Direct mutation of linked accounting fields and governed investment transactions is rejected.

Legacy quantity-aware holdings are linked only when quantity, unit cost, market price, custody, and Financial Account projections already exist. They are marked `needs_review`; missing history is never invented.

## Corporate actions

The schema recognizes bonus shares, rights issues, stock splits, reverse splits, cash dividends, and stock dividends. Sprint 3 does not apply or automate corporate actions.

## Deployment

Apply migration 043 after migrations 041 and 042, then execute `043_investment_engine_verification.sql`. Production approval requires zero ownership, position/lot reconciliation, realized-gain, projection, and allocation discrepancies.
