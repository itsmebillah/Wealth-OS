# Release Hardening Orphan Audit

Audit date: 2026-07-15  
Environment: linked production Supabase project  
Method: read-only SQL; no records were inserted, updated, reassigned, or deleted.

## Scope and classification rules

- **Historical**: persisted before the hardening audit and still referenced by a financial table.
- **Fixture**: explicitly identified by durable fixture metadata or an unambiguous test/demo/mock name.
- **Corrupt**: proven to violate a business invariant, not merely unusual.
- **Recoverable**: ownership can be restored from authoritative evidence such as a backup, audit event, or identity mapping.

The audit does not infer ownership from similar values, dates, names, or record order.

## Production totals

| Record type | Total | Missing `public.users` owner |
|---|---:|---:|
| Assets | 23 | 15 |
| Wallets | 32 | 25 |
| Transactions | 30 | 20 |

The unresolved records contain 56,295 in asset current value and 8,258,686,741 in wallet current balance. These amounts are reported as stored; this audit does not certify them as legitimate balances.

## Pseudonymized owner groups

| Fingerprint | Assets | Wallets | Transactions | Asset value | Wallet balance | Evidence-based classification |
|---|---:|---:|---:|---:|---:|---|
| `a40e52269610f762969e0976c15cef95` | 1 | 9 | 6 | 2,000 | 3,990 | Historical; potentially recoverable; owner evidence missing |
| `a3c399750932bb9339f13bb07ac7a07a` | 5 | 3 | 7 | 28,865 | 65,165 | Historical; potentially recoverable; owner evidence missing |
| `03c5f3de04e491cf4c2ceb20ad550b26` | 0 | 5 | 0 | 0 | 0 | Historical empty accounts; fixture status unproven |
| `4e510b06e92d201083e91fc9e999e23f` | 0 | 1 | 0 | 0 | 8,258,478,336 | Historical; corruption candidate due to isolated extreme balance, but not proven corrupt |
| `7b17166e75d3f510d639d25879eebc47` | 1 | 2 | 4 | 20,000 | 130,000 | Historical; potentially recoverable; owner evidence missing |
| `1c267ae2f94854a074a65c14504a42d6` | 8 | 5 | 3 | 5,430 | 9,250 | Historical; potentially recoverable; owner evidence missing |

Creation timestamps span 2026-06-14 through 2026-07-06. No orphan entity name contains an explicit `test`, `demo`, `sample`, `mock`, `fixture`, or `dummy` marker. Therefore no group is classified as a confirmed fixture.

## Integrity consequences

- `valuations_user_id_fkey` remains `NOT VALID`.
- `current_valuation_selections_user_id_fkey` remains `NOT VALID`.
- Per-user canonical RPCs intentionally exclude owner IDs that cannot resolve through `public.users`.
- Reassigning or deleting these records without authoritative evidence would violate the zero-data-loss rule.

## Required external evidence

Before remediation, obtain at least one authoritative mapping source:

1. A database backup containing the deleted/missing `public.users` rows.
2. Identity or audit logs linking the old public user IDs to `auth_user_id` values.
3. A signed owner-confirmation workflow that proves record ownership.
4. Deployment/test records proving a group was generated as fixture data.

Until that evidence exists, every group remains quarantined as unresolved historical data. No automatic ownership migration is approved.
