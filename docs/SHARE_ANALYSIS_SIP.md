# Share Analysis, SIP and Central Server Prices

Visual design is unchanged: the new panels reuse the existing
`card-panel`, `investment-summary`, button and modal styles of the
Investments page. No CSS was changed.

## Feature on/off

Settings > Feature Management has two new toggles, synced to the user's
own account like every other module:

- **Share Analysis / শেয়ার বিশ্লেষণ** (`shareAnalysis`)
- **SIP Plans / SIP পরিকল্পনা** (`sip`)

Off hides the panel only; data is kept.

## Share analysis + user-selected profile

The Share Analysis panel (Investments page) shows, from the user's own
open positions: equity share vs target, unrealized profit, winners/losers,
per-holding allocation and ROI, and plain notes (for example a holding
above the profile's single-holding level).

Each user selects an analysis profile — Conservative, Balanced, Growth or
Income. The choice is saved in `user_analysis_settings` (own row, RLS), so
it follows the account across devices. Profiles only change the target
levels used by the analysis; they never change or trade anything.
This is information, not financial advice.

## Central server price update

`central_market_prices` is the single central price list for all users:

- Signed-in users can **read** it; no normal user account can write it.
- Prices are published centrally with the Supabase **service_role** key
  (admin job / dashboard), for example:

```sql
insert into public.central_market_prices
  (symbol, exchange_code, instrument_type_code, currency_code, price, as_of, source)
values ('ABC', 'DSE', 'stock', 'BDT', 123.45, current_date, 'central')
on conflict (upper(symbol), exchange_code, instrument_type_code, currency_code)
do update set price = excluded.price, as_of = excluded.as_of,
              source = excluded.source;
```

- **Central Server Update** button (Investments page) calls
  `apply_central_market_prices()`, which copies matching central prices
  (symbol + exchange + currency) into the caller's own open positions
  through the existing canonical `update_position_market_price()` path,
  so valuation history and asset projection stay consistent. Positions
  with no central match, or a central price older than the latest recorded
  valuation, are skipped and counted in the result toast.

## SIP

`sip_plans` + `sip_installments` (own rows, RLS). A plan has symbol,
amount, frequency (weekly/monthly/quarterly), start/end dates and next
due date. **Record** asks the installment price, stores amount, price and
quantity (`amount / price`), and advances the schedule via
`record_sip_installment()`; **Skip** advances without recording a payment;
plans can be paused/resumed and complete automatically after the end date.

Recording an installment tracks the SIP schedule. The share purchase
itself is still entered through the normal Buy Investment flow, so cost
basis, lots and funding-account accounting stay canonical.

## Deploy steps (Manager)

1. Apply migration `20270101000003_share_analysis_sip_central.sql`.
2. Build check, then push (patch only from Coder; no direct push).
3. Publish central prices with service_role (never in the frontend).
4. Live test: two accounts — profile choice and SIP plans stay separate;
   central price update changes only the caller's positions; turning
   Share Analysis / SIP off in Feature Management hides the panels and
   turning them back on restores them with data intact.
