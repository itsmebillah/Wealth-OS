# Phase 9 Dependency Map

## Purpose

This document maps the components affected by custody wallet tracking and shows how the proposed Phase 9 design interacts with existing Wealth OS modules.

## Dependency Overview

```text
asset_types
  -> determines whether custody is required
  -> determines preferred custody wallet type

wallets
  -> provides broker/bank/cash wallet records
  -> supplies candidate custody locations
  -> remains source container for transaction cash movement

assets
  -> stores asset classification
  -> stores acquisition_mode
  -> will become the home of current custody state

transactions
  -> remains source of funding history
  -> remains source of sale proceeds
  -> does not become the sole custody source

asset_income_events
  -> records income associated with an asset
  -> records the wallet where income was received
  -> can be compared against custody for settlement analysis

portfolio reporting
  -> reads assets.current_value
  -> will group by custody wallet
  -> must not count custody as extra value

future dividend workflows
  -> rely on asset-to-custody context
  -> rely on income-event-to-wallet settlement context
```

## Component-Level Impact

## 1. Assets

Current role:

- source of asset value and status
- source of classification and acquisition mode

Phase 9 impact:

- add current custody concept to asset state

Expected dependency effect:

- asset create/edit flows need custody-aware validation
- asset detail views can display custody location
- portfolio grouping can aggregate by custody wallet

## 2. Transactions

Current role:

- source of wallet movement
- source of acquisition funding for wallet-funded assets
- source of sale proceeds

Phase 9 impact:

- no replacement of transaction funding logic
- funding continues to be derived from transaction history

Expected dependency effect:

- `asset_purchase` remains the funding source
- `asset_sale` remains the proceeds destination
- future broker transfer workflows may later need explicit transaction conventions

## 3. Asset Income Events

Current role:

- records dividends, interest, rent, farm profit, and other income
- optionally stores destination wallet

Phase 9 impact:

- becomes more valuable because it can be compared with custody state

Expected dependency effect:

- future reporting can answer:
  - which broker holds the asset
  - which wallet received the income
  - whether income was settled inside or outside custody

## 4. Portfolio Reporting

Current role:

- portfolio value is asset-led
- dashboard aggregates `assets.current_value`

Phase 9 impact:

- introduce broker-wise and custody-wise grouping

Expected dependency effect:

- enable holdings by broker
- enable custody allocation charts
- enable uncustodied asset exception reports

Guardrail:

- no change to total portfolio value formula

## 5. Net Worth Reporting

Current role:

- cash side comes from wallet flows
- asset side comes from asset values

Phase 9 impact:

- classification only

Expected dependency effect:

- none on arithmetic

Guardrail:

- custody must never be treated as additional wealth

## 6. Future Dividend Workflows

Current role:

- not fully implemented end-to-end
- data model already exists via `asset_income_events`

Phase 9 impact:

- establishes the missing context for broker-aware dividend analytics

Expected dependency effect:

- future dividend dashboards can group by custody broker
- future income reconciliation can compare custody and settlement wallet
- future exceptions can highlight unexpected settlement destinations

## Frontend Dependency Areas

Expected impact zones:

- Add Asset form
- Edit Asset form
- Asset detail page
- Portfolio list and filters
- Broker-wise analytics
- Dividend/income views

Special note:

- Existing duplicated UI logic in transaction flows should be reviewed before custody rules are introduced, to avoid validation drift between entry paths

## Database Dependency Areas

Expected impact zones:

- `assets`
- `asset_types`
- asset ownership validation logic
- future post-migration verification scripts

No expected impact on:

- `goal_contributions`
- `notifications`
- `documents`
- `recurring_rules`

## Rollout Dependency Order

1. Asset type rule definition
2. Asset schema extension for custody
3. Legacy backfill review
4. Frontend capture and edit support
5. Portfolio and broker reporting updates
6. Dividend workflow enhancements

## Summary

Phase 9 custody tracking is primarily an `assets` and reporting enhancement that depends on existing `wallets`, `transactions`, and `asset_income_events`.

Its core design principle is:

- funding stays transaction-led
- custody becomes asset-led
- income settlement stays event-led

That separation keeps Wealth OS consistent, extensible, and migration-safe.
