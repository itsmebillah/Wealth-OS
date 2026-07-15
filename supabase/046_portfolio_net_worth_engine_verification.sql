begin;

-- Read-only management-session verification. It evaluates the same private
-- calculation core used by the authenticated public RPC for every public user.
do $$
declare
  v_user record;
  v_engine jsonb;
  v_summary jsonb;
begin
  if to_regclass('public.portfolio_classification_rules') is null
     or to_regclass('public.portfolio_daily_snapshots') is null
     or to_regprocedure('public.canonical_portfolio_holdings(date)') is null
     or to_regprocedure('public.canonical_portfolio_holdings_for_user(uuid,date)') is null
     or to_regprocedure('public.canonical_portfolio_engine(date)') is null
     or to_regprocedure('public.canonical_portfolio_engine_for_user(uuid,date)') is null
     or to_regprocedure('public.capture_daily_portfolio_snapshot(date)') is null
     or to_regprocedure('public.canonical_net_worth_history(date,date)') is null then
    raise exception 'Sprint 6 Portfolio or Net Worth objects are missing';
  end if;

  if exists(
    select verification_user.id,holding.subject_type,holding.subject_id
    from public.users verification_user
    cross join lateral public.canonical_portfolio_holdings_for_user(verification_user.id,current_date) holding
    group by verification_user.id,holding.subject_type,holding.subject_id
    having count(*)<>1
  ) then raise exception 'An economic subject is duplicated in the canonical portfolio'; end if;

  if exists(
    select 1 from public.users verification_user
    cross join lateral public.canonical_portfolio_holdings_for_user(verification_user.id,current_date) holding
    where holding.allocation_percent is not null
      and (holding.allocation_percent<0 or holding.allocation_percent>100.0001)
  ) then raise exception 'A canonical holding has an invalid allocation percentage'; end if;

  if exists(
    select verification_user.id
    from public.users verification_user
    cross join lateral public.canonical_portfolio_holdings_for_user(verification_user.id,current_date) holding
    group by verification_user.id
    having sum(holding.allocation_value)>0 and abs(coalesce(sum(holding.allocation_percent),0)-100)>0.01
  ) then raise exception 'Canonical allocation percentages do not total 100'; end if;

  if exists(
    select 1 from public.users verification_user
    cross join lateral public.canonical_portfolio_holdings_for_user(verification_user.id,current_date) holding
    where holding.balance_nature='liability'
      and (holding.net_worth_value>0 or holding.allocation_value<>0)
  ) then raise exception 'A liability increased allocation or Net Worth'; end if;

  if exists(
    select 1 from public.users verification_user
    cross join lateral public.canonical_portfolio_holdings_for_user(verification_user.id,current_date) holding
    where holding.contract_id is not null and holding.subject_type<>'asset'
  ) then raise exception 'A Contract was counted independently from its Asset projection'; end if;

  for v_user in select id from public.users loop
    v_engine:=public.canonical_portfolio_engine_for_user(v_user.id,current_date);
    v_summary:=v_engine->'summary';
    if (v_summary->>'netWorth')::numeric is distinct from
       ((v_summary->>'totalAssets')::numeric-(v_summary->>'totalLiabilities')::numeric) then
      raise exception 'Net Worth does not equal Assets less Liabilities for user %',v_user.id;
    end if;
    if (v_summary->>'portfolioValue')::numeric is distinct from
       ((v_summary->>'liquidAssets')::numeric+(v_summary->>'illiquidAssets')::numeric) then
      raise exception 'Liquid and illiquid assets do not reconcile to Portfolio Value for user %',v_user.id;
    end if;
    if jsonb_typeof(v_engine->'holdings')<>'array' or jsonb_typeof(v_engine->'allocations')<>'object' then
      raise exception 'Canonical Portfolio API response shape is invalid for user %',v_user.id;
    end if;
  end loop;

  if exists(
    with expected as (
      select u.id user_id,
        (coalesce((select sum(wb.current_balance) from public.wallet_balances wb
          where wb.user_id=u.id and wb.status::text<>'archived'),0)
        +coalesce((select sum(a.current_value) from public.assets a where a.user_id=u.id
          and a.status::text not in ('archived','sold','closed')),0))::numeric(20,2) net_worth
      from public.users u
    ), actual as (
      select u.id user_id,coalesce(sum(h.net_worth_value),0)::numeric(20,2) net_worth
      from public.users u
      left join lateral public.canonical_portfolio_holdings_for_user(u.id,current_date) h on true
      group by u.id
    )
    select 1 from expected join actual using(user_id)
    where expected.net_worth is distinct from actual.net_worth
  ) then raise exception 'Canonical Net Worth diverged from legacy-compatible totals'; end if;

  if not exists(
    select 1 from pg_trigger
    where tgrelid='public.portfolio_daily_snapshots'::regclass
      and tgname='trg_portfolio_daily_snapshots_immutable' and tgenabled<>'D'
  ) then raise exception 'Portfolio snapshot immutability trigger is missing or disabled'; end if;

  if not exists(
    select 1 from pg_constraint
    where conrelid='public.portfolio_daily_snapshots'::regclass
      and contype='u'
      and pg_get_constraintdef(oid) like 'UNIQUE (user_id, snapshot_date, snapshot_hash)%'
  ) then raise exception 'Portfolio snapshot deduplication constraint is missing'; end if;
end;
$$;

select verification_user.id user_id,holding.*
from public.users verification_user
cross join lateral public.canonical_portfolio_holdings_for_user(verification_user.id,current_date) holding
order by verification_user.id,holding.allocation_value desc,holding.subject_type,holding.subject_id;

select verification_user.id user_id,
  public.canonical_portfolio_engine_for_user(verification_user.id,current_date) portfolio_engine
from public.users verification_user
order by verification_user.id;

rollback;
