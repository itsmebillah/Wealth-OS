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
  if exists (
    select 1
    from public.assets a
    join public.current_valuation_selections selection on selection.asset_id = a.id
    join public.valuations valuation on valuation.id = selection.valuation_id
    where valuation.value is distinct from a.current_value
  ) then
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
          select sum(case when asset_type.code = 'loan_taken' then -a.current_value else a.current_value end)
          from public.assets a
          left join public.asset_types asset_type on asset_type.id = a.asset_type_id
          where a.user_id = u.id
            and a.status::text not in ('archived', 'sold', 'closed')
        ), 0)::numeric(20,2) as expected_assets
      from public.users u
    ), canonical_by_user as (
      select
        u.id as user_id,
        coalesce((
          select sum(valuation.value)
          from public.financial_accounts account
          join public.current_valuation_selections selection on selection.financial_account_id = account.id
          join public.valuations valuation on valuation.id = selection.valuation_id
          where account.user_id = u.id
            and account.status <> 'archived'
        ), 0)::numeric(20,2) as canonical_financial_accounts,
        coalesce((
          select sum(case when asset_type.code = 'loan_taken' then -valuation.value else valuation.value end)
          from public.assets asset
          left join public.asset_types asset_type on asset_type.id = asset.asset_type_id
          join public.current_valuation_selections selection on selection.asset_id = asset.id
          join public.valuations valuation on valuation.id = selection.valuation_id
          where asset.user_id = u.id
            and asset.status::text not in ('archived', 'sold', 'closed')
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
    coalesce((select sum(case when asset_type.code = 'loan_taken' then -a.current_value else a.current_value end)
      from public.assets a
      left join public.asset_types asset_type on asset_type.id = a.asset_type_id
      where a.user_id = u.id and a.status::text not in ('archived', 'sold', 'closed')), 0)::numeric(20,2) as expected_assets
  from public.users u
), canonical_by_user as (
  select
    u.id as user_id,
    coalesce((select sum(valuation.value)
      from public.financial_accounts account
      join public.current_valuation_selections selection on selection.financial_account_id = account.id
      join public.valuations valuation on valuation.id = selection.valuation_id
      where account.user_id = u.id and account.status <> 'archived'), 0)::numeric(20,2) as canonical_financial_accounts,
    coalesce((select sum(case when asset_type.code = 'loan_taken' then -valuation.value else valuation.value end)
      from public.assets asset
      left join public.asset_types asset_type on asset_type.id = asset.asset_type_id
      join public.current_valuation_selections selection on selection.asset_id = asset.id
      join public.valuations valuation on valuation.id = selection.valuation_id
      where asset.user_id = u.id and asset.status::text not in ('archived', 'sold', 'closed')), 0)::numeric(20,2) as canonical_assets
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

select * from (
select account.user_id, 'financial_account'::text subject_type, account.id subject_id,
  account.name subject_name, account_type.code subject_family,
  valuation.valuation_method, valuation.valuation_source, valuation.value current_value,
  valuation.effective_date, valuation.recorded_at, valuation.confidence,
  valuation.verification_status, false missing_data, valuation.value net_worth_value
from public.financial_accounts account
join public.financial_account_types account_type on account_type.id = account.account_type_id
join public.current_valuation_selections selection on selection.financial_account_id = account.id
join public.valuations valuation on valuation.id = selection.valuation_id
union all
select asset.user_id, 'asset'::text, asset.id, asset.name,
  coalesce(asset_type.code, 'future_product'), valuation.valuation_method,
  valuation.valuation_source, valuation.value, valuation.effective_date,
  valuation.recorded_at, valuation.confidence, valuation.verification_status,
  false, case when asset_type.code = 'loan_taken' then -valuation.value else valuation.value end
from public.assets asset
left join public.asset_types asset_type on asset_type.id = asset.asset_type_id
join public.current_valuation_selections selection on selection.asset_id = asset.id
join public.valuations valuation on valuation.id = selection.valuation_id
) canonical_rows
order by user_id, subject_type, lower(subject_name), subject_id;

rollback;
