# Release Hardening Sprint

This sprint contains stabilization only. It introduces no Sprint 8 features and changes no approved accounting formula.

## Migration governance

- Executable migrations live only in `supabase/migrations`.
- Read-only verification scripts remain in `supabase` and are not migration-ledger entries.
- Each file uses a 14-digit Supabase migration version followed by its preserved historical phase number (for example, `20260715000041_041_...`). Documented phase gaps are verification-only historical phases.
- Migration 048 revokes anonymous execution from every public `SECURITY DEFINER` function and grants operational execution to `service_role`.
- Production migration history must be repaired only after confirming that versions 001–047 are already represented by the deployed schema and migration 048 has committed.

### Production baseline procedure

The linked schema already contains the objects introduced by historical phases 001–047. Establish their ledger baseline without re-executing them:

```text
supabase migration repair 20260715000001 20260715000002 20260715000004 20260715000005 20260715000007 20260715000008 20260715000009 20260715000010 20260715000011 20260715000012 20260715000013 20260715000014 20260715000015 20260715000016 20260715000017 20260715000018 20260715000019 20260715000020 20260715000021 20260715000022 20260715000023 20260715000024 20260715000025 20260715000026 20260715000027 20260715000028 20260715000029 20260715000030 20260715000031 20260715000032 20260715000033 20260715000034 20260715000035 20260715000036 20260715000037 20260715000038 20260715000039 20260715000040 20260715000041 20260715000042 20260715000043 20260715000044 20260715000045 20260715000046 20260715000047 --status applied --linked
supabase migration list --linked
supabase db push --linked
supabase migration list --linked
```

`db push` must apply only `20260715000048_048_release_hardening.sql`. If any earlier version appears pending after repair, stop without pushing. A clean-database proof uses the same migration directory with `supabase db reset` on an isolated local stack or disposable Supabase branch; never reset the linked production project.

## Verification governance

- Sprint 3 and Sprint 4 verification scripts are final-schema compatible.
- Management connections iterate `public.users.id` or query canonical source tables directly.
- Verification scripts do not fabricate JWTs or mutate `auth.uid()`.
- Verification scripts are read-only; transaction-wrapped scripts end with `ROLLBACK`.

## Apps Script compatibility

The legacy Apps Script deployment is a signed-in redirect bridge only. It no longer reads Google Sheets financial data, exposes a financial API, or calculates balances, valuation, performance, allocation, ranking, analytics, reports, or net worth. The canonical Vercel/Supabase application is the sole financial runtime.

## Diagnostic cleanup

- Ranking Debug module removed.
- `debugRanking` URL hook removed.
- Dynamic debug loader removed.
- HTML script inclusion removed.
- Service-worker cache entry removed and shell cache version advanced.
