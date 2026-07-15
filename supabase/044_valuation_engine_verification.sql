begin;

do $$
begin
  if to_regclass('public.valuations') is null
     or to_regclass('public.current_valuation_selections') is null
     or to_regclass('public.canonical_wealth_valuations') is null
     or to_regclass('public.canonical_asset_performance_inputs') is null then
    raise exception 'Sprint 4 valuation objects are missing';
  end if;
  if exists (select 1 from public.assets a left join public.current_valuation_selections s on s.asset_id=a.id where s.id is null) then
    raise exception 'An asset has no current valuation';
  end if;
  if exists (select 1 from public.financial_accounts fa left join public.current_valuation_selections s on s.financial_account_id=fa.id where s.id is null) then
    raise exception 'A financial account has no current valuation';
  end if;
  if exists (select asset_id from public.current_valuation_selections where asset_id is not null group by asset_id having count(*) > 1) then
    raise exception 'An asset has multiple current valuations';
  end if;
  if exists (select 1 from public.current_valuation_selections s join public.valuations v on v.id=s.valuation_id
    where s.user_id <> v.user_id or s.asset_id is distinct from v.asset_id or s.financial_account_id is distinct from v.financial_account_id) then
    raise exception 'A current selection does not match its valuation subject';
  end if;
  if exists (select 1 from public.canonical_asset_valuations cav join public.assets a on a.id=cav.asset_id
    where cav.current_value <> a.current_value) then
    raise exception 'Canonical and compatibility asset values differ after migration';
  end if;
  if exists (
    with expected_by_user as (
      select
        u.id as user_id,
        coalesce((
          select sum(wb.current_balance)
          from public.wallet_balances wb
          where wb.user_id = u.id and wb.status::text <> 'archived'
        ), 0)::numeric(20,2) as expected_financial_accounts,
        coalesce((
          select sum(a.current_value)
          from public.assets a
          where a.user_id = u.id
            and a.status::text not in ('archived', 'sold', 'closed')
        ), 0)::numeric(20,2) as expected_assets
      from public.users u
    ), canonical_by_user as (
      select
        u.id as user_id,
        coalesce((
          select sum(c.net_worth_value)
          from public.canonical_wealth_valuations c
          where c.user_id = u.id
            and c.subject_type = 'financial_account'
            and c.status <> 'archived'
        ), 0)::numeric(20,2) as canonical_financial_accounts,
        coalesce((
          select sum(c.net_worth_value)
          from public.canonical_wealth_valuations c
          where c.user_id = u.id
            and c.subject_type = 'asset'
            and c.status not in ('archived', 'sold', 'closed')
        ), 0)::numeric(20,2) as canonical_assets
      from public.users u
    )
    select 1
    from expected_by_user expected
    join canonical_by_user canonical using (user_id)
    where expected.expected_financial_accounts is distinct from canonical.canonical_financial_accounts
       or expected.expected_assets is distinct from canonical.canonical_assets
       or (expected.expected_financial_accounts + expected.expected_assets)
          is distinct from
          (canonical.canonical_financial_accounts + canonical.canonical_assets)
  ) then
    raise exception 'Canonical net worth differs from expected legacy totals for at least one user';
  end if;
end;
$$;

with expected_by_user as (
  select
    u.id as user_id,
    coalesce((select sum(wb.current_balance) from public.wallet_balances wb
      where wb.user_id = u.id and wb.status::text <> 'archived'), 0)::numeric(20,2) as expected_financial_accounts,
    coalesce((select sum(a.current_value) from public.assets a
      where a.user_id = u.id and a.status::text not in ('archived', 'sold', 'closed')), 0)::numeric(20,2) as expected_assets
  from public.users u
), canonical_by_user as (
  select
    u.id as user_id,
    coalesce((select sum(c.net_worth_value) from public.canonical_wealth_valuations c
      where c.user_id = u.id and c.subject_type = 'financial_account' and c.status <> 'archived'), 0)::numeric(20,2) as canonical_financial_accounts,
    coalesce((select sum(c.net_worth_value) from public.canonical_wealth_valuations c
      where c.user_id = u.id and c.subject_type = 'asset' and c.status not in ('archived', 'sold', 'closed')), 0)::numeric(20,2) as canonical_assets
  from public.users u
)
select
  expected.user_id,
  expected.expected_financial_accounts,
  canonical.canonical_financial_accounts,
  expected.expected_assets,
  canonical.canonical_assets,
  (expected.expected_financial_accounts + expected.expected_assets)::numeric(20,2) as expected_net_worth,
  (canonical.canonical_financial_accounts + canonical.canonical_assets)::numeric(20,2) as canonical_net_worth,
  ((expected.expected_financial_accounts + expected.expected_assets)
    = (canonical.canonical_financial_accounts + canonical.canonical_assets)) as totals_match
from expected_by_user expected
join canonical_by_user canonical using (user_id)
order by expected.user_id;

select user_id, subject_type, subject_id, subject_name, subject_family,
  valuation_method, valuation_source, current_value, freshness, confidence,
  verification_status, missing_data, net_worth_value
from public.canonical_wealth_valuations
order by user_id, subject_type, lower(subject_name), subject_id;

rollback;
