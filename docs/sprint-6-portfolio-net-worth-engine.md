# Sprint 6 - Portfolio and Net Worth Engine

## Canonical contract

`canonical_portfolio_holdings(date)` is the only approved holdings projection. It includes Financial Accounts and active Asset projections. Positions and Contracts enrich their linked Asset row and never add a second value.

`canonical_portfolio_engine(date)` returns one versioned response containing:

- gross assets, liabilities, Net Worth, Portfolio Value, and projected Net Worth;
- liquid and illiquid assets, liquidity percentage, concentration, and diversification;
- largest and smallest positive holdings;
- holdings and Financial Account exposure details;
- Asset Class, Institution, Currency, Risk, Liquidity, Investment Type, and Sector allocations.

All allocation percentages use positive asset values as one denominator. Liabilities reduce Net Worth but never receive an asset-allocation percentage.

## Inclusion and double-counting rules

- Financial Accounts are included once using canonical account valuation.
- Assets are included once using canonical valuation.
- Archived Financial Accounts are excluded.
- Archived, sold, and closed Assets are excluded, preserving the approved Net Worth rule.
- A Position references its Asset projection; its value is not added independently.
- DPS and Fixed Deposit Contracts reference their Asset projection; their carrying value is not added independently.
- Credit Card and Loan Taken values have liability balance nature and reduce Net Worth once.
- Receivables such as Loan Given retain asset balance nature.

Existing `current_net_worth()` and `position_snapshot` response contracts remain available and delegate to this engine.

## Classification and data quality

`portfolio_classification_rules` governs Asset Class, Investment Type, Liquidity, and default risk for supported products. Record-level Asset risk overrides the default. Unknown future products remain visible through explicit schema-derived fallbacks instead of being discarded.

Institution and Sector are reported only from explicit Instrument metadata. The current approved schema does not contain a canonical Institution entity for Financial Accounts, so missing values are reported as `Unspecified`; account names are not guessed to be institutions.

All existing values are BDT unless an Instrument, Contract, or Financial Account explicitly provides another currency. Sprint 6 groups currency exposure but does not invent exchange rates or perform currency conversion.

## Diversification and liquidity

Concentration is the sum of squared holding weights multiplied by 100. Diversification is `100 - concentration`. This is deterministic, reproducible, and derived only from canonical allocation values.

Cash, Savings Accounts, Broker Cash, Mobile Financial Services, listed investments, Gold, Crypto, and Bonds are classified as liquid. Contract deposits, Real Estate, Business, Agriculture, and Receivables are classified as illiquid. The governed classification table allows later approved changes without duplicating conditions in consumers.

## Projected and historical Net Worth

Projected Net Worth replaces the current carrying value of an active DPS or Fixed Deposit Asset with its approved expected maturity amount. It does not forecast market prices, currency rates, future income, or unapproved products.

`portfolio_daily_snapshots` stores immutable intraday observations. `capture_daily_portfolio_snapshot(date)` deduplicates identical snapshots, while retaining changed same-day observations. `canonical_net_worth_history(date,date)` selects the last recorded observation for each day. Dashboard loading captures the current observation and reads this history; it no longer reconstructs historical Net Worth from cash flow.

Historical accuracy begins when snapshots are captured. Earlier valuations cannot reconstruct lifecycle state that the legacy schema never stored, so Sprint 6 does not fabricate pre-migration daily history.

Monthly reports preserve their existing contract: the selected month controls transaction cash flow, while the balance-sheet section uses the current canonical Portfolio and Net Worth result. Historical balance sheets must use captured snapshots; pre-migration month-end values are not inferred.

Sprint 7 supersedes the report adapter with an explicit as-of-period canonical Analytics response. The underlying restriction remains: unavailable pre-migration valuation or snapshot history is never inferred.

## Deployment

Apply migration 046 after migrations 041 through 045, then execute `046_portfolio_net_worth_engine_verification.sql` from an authenticated Wealth OS application session. The verification must reconcile Assets less Liabilities to Net Worth, liquid plus illiquid values to Portfolio Value, allocation to 100 percent, compatibility RPC output, Position allocation, and daily snapshot capture.
