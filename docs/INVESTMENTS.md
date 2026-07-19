# Investments

> **Version:** v1.2.2
> **Last Updated:** 2026-07-17  
> **Status:** Production migrations through `20260717065001` applied

## Canonical workflow

Investments owns Stock, Mutual Fund, ETF, and Gold positions. A buy or sell records only real-world trade facts. Market updates accept only the relevant share, NAV, unit, gram, or coin price. The frontend never accepts average cost, total investment, market value, profit/loss, ROI, or gain percentage. Valuation previews map canonical position quantity and cost basis returned by PostgreSQL.

Investment posting writes the generated cost-basis inputs (`purchase_price` and `acquisition_costs`) on the compatibility Asset projection. PostgreSQL alone derives `total_cost_basis`; canonical buy and synchronization RPCs never assign that generated column. Migration `20260719153941` enforces this boundary without changing trade arithmetic.

For a newly opened Position, the one canonical transaction is classified as `asset_purchase` so the required wallet-funded Asset compatibility projection has a funded purchase link. Its `investment_trade_id` still owns brokerage identity and subsequent lots remain `buy`; Wealth OS never posts a duplicate purchase transaction.

The mandatory ownership matrix assigns Investments only Stocks, Mutual Funds, ETFs, Bonds, tradeable Sukuk, and Crypto; physical Gold belongs to Assets. The current Position engine’s required `legacy_asset_id` Asset projection and its operational generic Gold type are recorded compatibility blockers. Do not extend these paths until Positions become the sole Investment entity and Gold ownership is explicitly separated without losing trades, lots, valuations, or ledger links.

Exchange-traded products require their real symbol. Mutual Funds may instead provide an optional fund code because many funds have no exchange ticker. When omitted, `record_investment_buy(jsonb)` derives a deterministic `MF-…` internal identifier from the normalized fund name, then delegates the unchanged trade to `execute_investment_buy(jsonb)`. The identifier is an identity fallback only; it does not calculate or alter accounting.

`record_investment_buy` delegates accounting to `execute_investment_buy`; sells continue through `execute_investment_sell`; price updates continue through `update_position_market_price`. Canonical Transactions, lots, disposals, Wallet balances, and Asset compatibility projections are unchanged.

## Derived position model

`preview_investment_trade` provides live backend previews. `investment_position_engine` returns portfolio totals, position quantity, weighted average cost, current price/value, invested and remaining basis, realized/unrealized/total return, ROI/gain percentage, day gain, portfolio contribution, and unified history.

## Price Updates And History

The Investment page labels the one real-world input by instrument: **Current Price Per Share** for Stock, **Current NAV Per Unit** for Mutual Fund, **Current Price Per Unit** for ETF, **Current Coin Price** for Crypto, and governed unit/market labels for future Gold ETF, Bond, and Sukuk instruments. `preview_position_market_price(uuid,numeric)` returns quantity, average cost, proposed market value, unrealized result, ROI, and gain percentage; the browser displays these values without recalculating them.

An update may include an optional evidence source—Manual, DSE, CSE, Website, Broker, Bank, or API—and optional notes such as “Market close” or “Manual correction.” `record_position_market_price(jsonb)` delegates the actual price/value update to the unchanged `update_position_market_price(uuid,numeric,date)` RPC and attaches only presentation metadata. `position_valuation_history(uuid,integer,integer)` returns newest-first paginated history with previous/current price, change, market value, canonical trade-basis performance, source, notes, updater, and timestamp.

Example: a 35-unit position with BDT 3,450 remaining basis previewed at BDT 103 returns BDT 3,605 market value, BDT 155 unrealized profit, and 4.4928% ROI. No ownership, holdings, accounting, or compatibility projection is recalculated in the UI.

For 10 shares at 100, 5 at 110, and 20 at 95, the canonical position is 35 shares with BDT 3,450 cost and 98.571428… average cost. At market price 103, the smart valuation preview returns BDT 3,605 value, BDT 155 unrealized profit, and 4.4928% ROI.

Unlimited buys create lots and update running position state. Sells are rejected above available quantity and consume basis according to the position's governed method. Position History includes buys and sells plus mapped dividend, bonus, split, and rights events.

## Corporate actions

The existing `corporate_actions` aggregate supports stock split, reverse split, bonus shares, rights issue, cash dividend, and stock dividend without redesigning positions or trades. Applying those future workflows remains separate work; migration 060 exposes their history without inventing accounting entries.

## Verification

Run `supabase/060_investment_position_engine_upgrade_verification.sql`, `npm test`, and authenticated browser checks for load, buy, multiple buy, oversell rejection, sell, price update, and position history.
