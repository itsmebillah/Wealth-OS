# Investments

> **Version:** v1.2.1
> **Last Updated:** 2026-07-17  
> **Status:** Production migrations through 061 applied

## Canonical workflow

Investments owns Stock, Mutual Fund, ETF, and Gold positions. A buy records asset identity, date, quantity, price per share, broker fee, optional tax, and notes. A sell records asset, date, quantity, price per share, and broker fee. Market updates accept only price per share. The frontend does not accept or calculate average cost, total investment, market value, profit/loss, ROI, or gain percentage. The Valuations page follows the same boundary: position-linked securities accept only current price per share/unit and derive total market value from canonical position quantity.

`record_investment_buy` delegates accounting to `execute_investment_buy`; sells continue through `execute_investment_sell`; price updates continue through `update_position_market_price`. Canonical Transactions, lots, disposals, Wallet balances, and Asset compatibility projections are unchanged.

## Derived position model

`preview_investment_trade` provides live backend previews. `investment_position_engine` returns portfolio totals, position quantity, weighted average cost, current price/value, invested and remaining basis, realized/unrealized/total return, ROI/gain percentage, day gain, portfolio contribution, and unified history.

Unlimited buys create lots and update running position state. Sells are rejected above available quantity and consume basis according to the position's governed method. Position History includes buys and sells plus mapped dividend, bonus, split, and rights events.

## Corporate actions

The existing `corporate_actions` aggregate supports stock split, reverse split, bonus shares, rights issue, cash dividend, and stock dividend without redesigning positions or trades. Applying those future workflows remains separate work; migration 060 exposes their history without inventing accounting entries.

## Verification

Run `supabase/060_investment_position_engine_upgrade_verification.sql`, `npm test`, and authenticated browser checks for load, buy, multiple buy, oversell rejection, sell, price update, and position history.
