# AI Token System / AI টোকেন সিস্টেম

Prottek user-er **alada AI token**. Settings > Profile > AI Token theke
banano jay. Raw token (`wos_ai_...`) ekbar-i dekhay, DB-te shudhu SHA-256
hash thake. Token diye entry shudhu **token owner-er account-e** jay,
onner data keu dekhte/ba bodlate pare na. Visual/design bodlano hoyni —
existing Profile card style-i use hoyeche.

## Scope

| Scope | Kaj |
|---|---|
| `entry` | expense, income, deposit, withdrawal, transfer, profit, interest, maintenance_fee, adjustment, daan, loan |
| `share` | share_buy, share_sell, share_dividend, share_price |
| `read` | profile, accounts, positions dekha (AI account/position name jante) |

Token-e expiry (30/90/365 din ba never) ar revoke ache. Max 10 active
token per user. Prottek use audit log-e thake (`ai_token_audit`).
`idempotency_key` dile ek-i entry dubar hobe na (AI retry safe).

## Entry API

```
POST /functions/v1/ai-entry
x-ai-token: wos_ai_...
Content-Type: application/json
```

```json
{"type":"expense","date":"2027-01-01","amount":500,"wallet":"Cash","note":"Bazar","idempotency_key":"ai-001"}
{"type":"income","date":"2027-01-01","amount":50000,"wallet":"Bank","note":"Salary"}
{"type":"transfer","date":"2027-01-01","amount":10000,"wallet":"Bank","to_wallet":"Cash"}
{"type":"daan","daan_type":"deposit","date":"2027-01-01","amount":1000,"section":"Zakat"}
{"type":"loan","loan_type":"lent","person":"Rahim","date":"2027-01-01","amount":5000}
{"type":"share_buy","date":"2027-01-01","symbol":"GP","name":"Grameenphone","account":"BO Account","quantity":100,"unitPrice":250,"fees":50}
{"type":"share_sell","date":"2027-01-01","symbol":"GP","account":"BO Account","quantity":50,"unitPrice":280}
{"type":"share_dividend","date":"2027-01-01","symbol":"GP","amount":1200,"wallet":"Bank"}
{"type":"share_price","date":"2027-01-01","symbol":"GP","marketPrice":265}
```

Share buy/sell canonical investment RPC diye jay — position, lot,
cost basis, transaction sob app-er motoi hobe. `account` holo financial
account-er name (ba `fundingAccountId`/`destinationAccountId`).
`symbol` diye open position khuje ney, ba `positionId` deya jay.

## Read API (read scope lagbe)

```
GET /functions/v1/ai-entry?action=profile|accounts|positions
x-ai-token: wos_ai_...
```

AI age `accounts`/`positions` dekhe name miliye entry dite parbe.

## Deploy (Manager)

1. Migration apply: `20270101000003_ai_token_system.sql`
2. `supabase functions deploy ai-entry --no-verify-jwt`
   (secrets: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`)
3. Build pass kore push. Live test: 2 account-e token baniye ekjoner
   token diye onner data entry/read hoy na confirm; share buy/sell ekta
   kore; revoke/expiry por 401 confirm.

## Baki / note

- Asset create, budget, goal, recurring, document AI token diye na —
  ogula app thekei; lagle porer patch-e scope jog hobe.
- Purono `add-entry` API key system ager motoi ache, bodlano hoyni.
