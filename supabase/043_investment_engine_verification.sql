-- Sprint 3 Investment Engine verification. Run after migration 043.

select to_regclass('public.instruments') as instruments,
       to_regclass('public.positions') as positions,
       to_regclass('public.position_lots') as position_lots,
       to_regclass('public.investment_trades') as investment_trades,
       to_regclass('public.lot_disposals') as lot_disposals,
       to_regclass('public.corporate_actions') as corporate_actions,
       to_regprocedure('public.execute_investment_buy(jsonb)') as buy_rpc,
       to_regprocedure('public.execute_investment_sell(jsonb)') as sell_rpc,
       to_regprocedure('public.update_position_market_price(uuid,numeric,date)') as valuation_rpc,
       to_regprocedure('public.delete_current_user_account(text)') as account_deletion_rpc;

select code, operational_status, asset_type_code
from public.instrument_types order by code;
-- Expected active: stock, mutual_fund, etf, gold. Foundation: crypto, business_investment.

select p.id, p.user_id, i.user_id as instrument_owner, fa.user_id as account_owner, a.user_id as asset_owner
from public.positions p
join public.instruments i on i.id = p.instrument_id
join public.financial_accounts fa on fa.id = p.financial_account_id
join public.assets a on a.id = p.legacy_asset_id
where p.user_id is distinct from i.user_id or p.user_id is distinct from fa.user_id or p.user_id is distinct from a.user_id;
-- Expected: zero rows.

select p.id, p.quantity, coalesce(sum(l.remaining_quantity), 0) as lot_quantity,
       p.cost_basis, coalesce(sum(l.remaining_cost_basis), 0) as lot_basis
from public.positions p left join public.position_lots l on l.position_id = p.id
group by p.id, p.quantity, p.cost_basis
having p.quantity is distinct from coalesce(sum(l.remaining_quantity), 0)
    or abs(p.cost_basis - coalesce(sum(l.remaining_cost_basis), 0)) > 0.01;
-- Expected: zero rows.

select p.id, p.quantity, p.average_cost, p.cost_basis, p.market_price, p.market_value
from public.positions p
where abs(p.cost_basis - round(p.quantity * p.average_cost, 2)) > 0.01
   or p.market_value is distinct from round(p.quantity * p.market_price, 2);
-- Expected: zero rows.

select t.id, t.realized_gain, t.net_cash_flow, t.disposed_cost_basis
from public.investment_trades t
where t.trade_type = 'sell'
  and t.realized_gain is distinct from t.net_cash_flow - t.disposed_cost_basis;
-- Expected: zero rows.

select t.id from public.investment_trades t
left join public.transactions tx on tx.id = t.transaction_id and tx.investment_trade_id = t.id
where tx.id is null;
-- Expected: zero rows.

-- Final-schema verification must not call authenticated wrapper views from a
-- management connection. Iterate application users through the private,
-- explicit-user cores introduced by Sprints 5 and 6.
do $$
declare
  v_user record;
begin
  for v_user in select id from public.users order by id loop
    if exists (
      select 1
      from public.positions p
      join public.assets a on a.id = p.legacy_asset_id
      join public.canonical_performance_snapshot_for_user(v_user.id, current_date) perf
        on perf.subject_type = 'asset' and perf.asset_id = p.legacy_asset_id
      where p.user_id = v_user.id
        and p.data_quality_status = 'complete'
        and (p.quantity is distinct from a.quantity
          or perf.current_value is distinct from a.current_value)
    ) then
      raise exception 'Sprint 3 compatibility projection differs for user %', v_user.id;
    end if;

    if exists (
      select 1
      from public.canonical_portfolio_holdings_for_user(v_user.id, current_date) holding
      where holding.position_id is not null
        and (holding.allocation_percent < 0 or holding.allocation_percent > 100.0001)
    ) then
      raise exception 'Sprint 3 position allocation is outside 0-100 for user %', v_user.id;
    end if;

    if exists (
      select 1
      from public.positions p
      join public.canonical_portfolio_holdings_for_user(v_user.id, current_date) holding
        on holding.position_id = p.id
      cross join lateral (
        select coalesce(sum(allocation_value), 0)::numeric as portfolio_value
        from public.canonical_portfolio_holdings_for_user(v_user.id, current_date)
      ) total
      where p.user_id = v_user.id
        and p.status = 'open'
        and holding.allocation_percent is distinct from
          case when total.portfolio_value > 0
            then round(holding.allocation_value / total.portfolio_value * 100, 6)
            else null
          end
    ) then
      raise exception 'Sprint 3 position allocation differs from the canonical portfolio denominator for user %', v_user.id;
    end if;
  end loop;
end;
$$;

select policyname, tablename, cmd, roles
from pg_policies where schemaname = 'public'
  and tablename in ('instruments','positions','position_lots','investment_trades','lot_disposals','position_valuations','corporate_actions')
order by tablename, policyname;
-- Expected: owner-select policies only; writes use governed RPCs.

select to_regclass('public.assets') as legacy_assets,
       to_regclass('public.transactions') as legacy_transactions,
       to_regclass('public.wallet_balances') as wallet_balances,
       to_regprocedure('public.asset_profitability_snapshot()') as profitability_rpc;
