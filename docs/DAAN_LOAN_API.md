# Daan Fund, Loans, API Entry / দান ফান্ড, লোন, API এন্ট্রি

Concepts ported from masum-finance into Wealth OS. No personal data is included;
each signed-in user sees only their own rows (RLS `user_id = current_app_user_id()`).

## Already in Wealth OS (not duplicated)
- Monthly/yearly budget: `budget.service.js` + `current_budget_tracking` RPC.
- Share/invest: instruments, positions, lots, trades (buy/sell/dividend/bonus/
  rights), corporate actions, `asset-ranking.js` ranking.
- Net worth: `current_net_worth()` canonical engine.

## Added
- `daan_fund_entries` — deposit/donation/fee/adjustment, section, note.
  Daan stays separate: excluded from net worth, shown as its own balance.
- `loan_people` (opening owed-to-you / you-owe) + `loan_entries`
  (lent/repayment/borrowed/repaid, per person).
- `loan_balances()`, `daan_loan_summary()`,
  `current_net_worth_with_loans()` — receivable added as asset side,
  payable subtracted as liability side, daan reported separately.
- `frontend/js/daan-loan.service.js` — EN/BN labels, CRUD + summary + API keys.
- UI wired in `app.js` + `index.html`: Daan Fund page (summary cards, entry
  list, add-entry modal), Loans page (receivable/payable/net summary, per-person
  balances, entry list, add-entry modal), API Entry Keys section on the Loans
  page (create with raw key shown once, list, revoke). Both pages are
  feature-flag hideable in Settings like Budgets. Entry edit/delete UI is not
  included (service has no delete yet).

## API entry
1. Signed-in user creates a key: `create_api_entry_key('label')` returns the
   raw `wos_...` key once; only its SHA-256 hash is stored.
2. Deploy edge function: `supabase functions deploy add-entry --no-verify-jwt`
   with `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` secrets (server only).
3. `POST /functions/v1/add-entry`, header `x-api-key: wos_...`, JSON body:
   - `{"type":"expense"|"income","date":"YYYY-MM-DD","amount":100,"note":"..."}`
   - `{"type":"daan","daan_type":"deposit|donation|fee|adjustment","date":"...","amount":100,"section":"..."}`
   - `{"type":"loan","loan_type":"lent|repayment|borrowed|repaid","person":"Name","date":"...","amount":100}`
   Entry lands only in the key owner's account. Revoke: `revoke_api_entry_key(id)`.

## Public multi-user / Play Store readiness
- Isolation: auth + RLS own-rows on every table above; anon revoked;
  API keys hashed, per-user, revocable. Before public launch, audit every
  existing table/policy the same way (some lookup tables are read-all by design).
- Still needed for Play Store: TWA/Android wrapper (Bubblewrap) around the PWA,
  privacy policy + data-safety form (financial data), account deletion in-app
  (exists per README), target API level, signed AAB, store listing.
  This patch does not publish anything.
