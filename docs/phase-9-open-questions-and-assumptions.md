# Phase 9 Open Questions And Assumptions

## Assumptions

### A1. Wallets remain the only account-like table

Assumption:

- Wealth OS will not introduce a separate account, broker account, or custody account table in Phase 9

Impact:

- `wallets` must carry both cash-wallet and broker-wallet roles

### A2. Funding source remains transaction-led

Assumption:

- Funding source should continue to be derived from `asset_purchase.wallet_id`

Impact:

- Phase 9 should not add `funding_wallet_id` to `assets`

### A3. Custody is current-state metadata

Assumption:

- `custody_wallet_id` represents where the asset is currently held, not necessarily where it was originally funded from

Impact:

- custody may differ from funding wallet

### A4. Imported holdings remain supported

Assumption:

- Imported assets can exist without a historical purchase funding transaction

Impact:

- custody must not depend on transaction history

### A5. Net worth formulas remain unchanged

Assumption:

- Custody tracking must not change net worth, cash, or portfolio math

Impact:

- custody cannot be treated as a second value source

## Open Questions

### Q1. Should `fixed_deposit` require a `bank` wallet specifically?

Reason:

- Fixed deposits may be bank-held rather than broker-held

Decision needed:

- allow any wallet initially
- prefer bank in UI only
- enforce bank at database or application layer

### Q2. Should `business_investment` require custody in some cases?

Reason:

- Some business investments are managed through brokerage or nominee structures

Decision needed:

- keep optional for all
- split into more specific asset types later

### Q3. How should partial sales affect custody?

Reason:

- A partially sold asset may remain in the same custody wallet

Decision needed:

- no automatic custody change
- require manual review only when asset is fully sold

### Q4. How should full sale affect custody?

Reason:

- Once an asset is sold, active custody may no longer apply

Decision needed:

- clear `custody_wallet_id`
- preserve last custody for historical reporting
- preserve custody and rely on status = `sold`

### Q5. Should dividends be required to settle into the custody wallet?

Reason:

- Some brokers sweep income to linked bank accounts

Decision needed:

- allow any owned wallet
- optionally warn when income wallet differs from custody wallet

### Q6. Should custody be editable after creation?

Reason:

- Investors may transfer holdings between brokers or custodians

Decision needed:

- allow direct edit
- require a future transfer workflow
- allow edit now and formalize transfer later

### Q7. How should crypto custody be modeled?

Reason:

- Crypto may be held with brokers, exchanges, or self-custody

Decision needed:

- map to broker wallet for now
- expand wallet types later

### Q8. Should ambiguous legacy assets block enforcement?

Reason:

- Some assets may not have enough history for safe backfill

Decision needed:

- allow null custody for legacy rows until reviewed
- force manual review before final enforcement

## Recommended Answers For Initial Phase 9 Scope

- Treat `fixed_deposit` as custody-required, with `bank` preferred
- Keep `business_investment` optional
- Do not auto-change custody on partial sale
- Preserve custody on full sale until a later historical policy is defined
- Allow income wallet to differ from custody wallet
- Allow custody edits in Phase 9, with stronger transfer modeling later
- Treat crypto as broker-wallet compatible for now
- Do not block rollout on ambiguous legacy assets; use phased enforcement
