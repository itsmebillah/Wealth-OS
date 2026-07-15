begin;

-- Keep the database profitability snapshot aligned with the position-based
-- values used by the asset service for market assets. Legacy stored values
-- remain the source for every other asset type.
create or replace function public.asset_profitability_snapshot()
returns table (
  asset_id uuid,
  asset_name text,
  asset_type_id uuid,
  purchase_value numeric(18,2),
  current_value numeric(18,2),
  returned_capital numeric(18,2),
  passive_income numeric(18,2),
  direct_expense numeric(18,2),
  allocated_expense numeric(18,2),
  total_expense numeric(18,2),
  profit numeric(18,2),
  roi numeric(18,2)
)
language sql
stable
security definer
set search_path = public
as $$
  with asset_values as (
    select
      a.id,
      a.user_id,
      a.name,
      a.asset_type_id,
      case
        when at.code in ('stock', 'dividend_stock', 'mutual_fund', 'bond', 'crypto')
          then coalesce(round(a.quantity * a.unit_cost, 2), 0)
        else coalesce(a.total_cost_basis, a.purchase_value, 0)
      end::numeric(18,2) as purchase_value,
      case
        when at.code in ('stock', 'dividend_stock', 'mutual_fund', 'bond', 'crypto')
          then coalesce(round(a.quantity * a.market_price, 2), 0)
        else coalesce(a.current_value, 0)
      end::numeric(18,2) as current_value
    from public.assets a
    left join public.asset_types at
      on at.id = a.asset_type_id
    where a.user_id = public.current_app_user_id()
  ),
  txn_rollups as (
    select
      av.id as asset_id,
      coalesce(sum(
        case
          when t.transaction_type in ('sell', 'asset_sale')
            then t.amount - t.fee
          else 0
        end
      ), 0)::numeric(18,2) as returned_capital,
      coalesce(sum(
        case
          when t.transaction_type in ('dividend', 'interest', 'profit')
            then t.amount
          else 0
        end
      ), 0)::numeric(18,2) as passive_income
    from asset_values av
    left join public.transactions t
      on t.asset_id = av.id
     and t.user_id = av.user_id
    group by av.id
  ),
  expense_rollups as (
    select
      l.asset_id,
      coalesce(sum(case when l.charge_type = 'direct' then l.amount else 0 end), 0)::numeric(18,2) as direct_expense,
      coalesce(sum(case when l.charge_type = 'allocated' then l.amount else 0 end), 0)::numeric(18,2) as allocated_expense
    from public.asset_expense_charge_lines() l
    group by l.asset_id
  ),
  profitability as (
    select
      av.id as asset_id,
      av.name as asset_name,
      av.asset_type_id,
      av.purchase_value,
      av.current_value,
      coalesce(tx.returned_capital, 0)::numeric(18,2) as returned_capital,
      coalesce(tx.passive_income, 0)::numeric(18,2) as passive_income,
      coalesce(er.direct_expense, 0)::numeric(18,2) as direct_expense,
      coalesce(er.allocated_expense, 0)::numeric(18,2) as allocated_expense
    from asset_values av
    left join txn_rollups tx
      on tx.asset_id = av.id
    left join expense_rollups er
      on er.asset_id = av.id
  ),
  calculated as (
    select
      p.*,
      (p.direct_expense + p.allocated_expense)::numeric(18,2) as total_expense,
      (
        p.current_value
        + p.returned_capital
        + p.passive_income
        - p.purchase_value
        - p.direct_expense
        - p.allocated_expense
      )::numeric(18,2) as profit
    from profitability p
  )
  select
    c.asset_id,
    c.asset_name,
    c.asset_type_id,
    c.purchase_value,
    c.current_value,
    c.returned_capital,
    c.passive_income,
    c.direct_expense,
    c.allocated_expense,
    c.total_expense,
    c.profit,
    case
      when c.purchase_value > 0
        then ((c.profit / c.purchase_value) * 100)::numeric(18,2)
      else 0::numeric(18,2)
    end as roi
  from calculated c;
$$;

comment on function public.asset_profitability_snapshot() is
  'Canonical per-asset profitability rollup using position-derived values for market assets and including direct and allocated expenses.';

revoke all on function public.asset_profitability_snapshot() from public;
grant execute on function public.asset_profitability_snapshot() to authenticated;

commit;
