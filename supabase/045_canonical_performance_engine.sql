begin;

-- Sprint 5: one reproducible performance engine over canonical valuations,
-- governed transactions, position trades, and immutable expense allocations.
-- Supported families: Cash, Savings Accounts, Broker Cash, Stock, Mutual Fund,
-- ETF, Gold, Crypto, Business Investments, Real Estate, Loan, DPS, FDR,
-- Savings Certificate, and future products through the generic asset fallback.

do $$
begin
  if to_regclass('public.valuations') is null
     or to_regclass('public.current_valuation_selections') is null
     or to_regclass('public.positions') is null
     or to_regclass('public.investment_trades') is null
     or to_regprocedure('public.asset_expense_charge_lines()') is null then
    raise exception 'Sprint 5 requires Valuation, Investment, and expense allocation foundations';
  end if;
end;
$$;

create temporary table sprint_5_accounting_baseline on commit drop as
select
  (select count(*) from public.assets) asset_count,
  (select coalesce(sum(purchase_value),0) from public.assets) asset_purchase_value,
  (select coalesce(sum(current_value),0) from public.assets) asset_current_value,
  (select count(*) from public.transactions) transaction_count,
  (select coalesce(sum(amount),0) from public.transactions) transaction_amount,
  (select count(*) from public.valuations) valuation_count,
  (select coalesce(sum(value),0) from public.valuations) valuation_value;

create index if not exists idx_transactions_asset_performance
  on public.transactions(user_id,asset_id,transaction_date)
  where asset_id is not null;
create index if not exists idx_transactions_account_performance
  on public.transactions(user_id,wallet_id,transaction_date)
  where wallet_id is not null;

create table if not exists public.performance_metric_definitions (
  metric_code text primary key,
  name text not null unique,
  formula text not null,
  input_fields text[] not null default '{}',
  dependencies text[] not null default '{}',
  accounting_source text not null,
  valuation_source text not null,
  refresh_trigger text not null default 'query_time_after_input_change',
  refresh_strategy text not null,
  applicable_product_families text[] not null default '{}',
  unsupported_product_families text[] not null default '{}',
  availability text not null default 'available',
  calculation_version text not null default 'performance-v1',
  sort_order integer not null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint performance_metric_code_format check (metric_code ~ '^[a-z][a-z0-9_]*$'),
  constraint performance_metric_availability check (availability in ('available','conditional','not_yet_available'))
);

insert into public.performance_metric_definitions (
  metric_code,name,formula,input_fields,dependencies,accounting_source,valuation_source,
  refresh_strategy,applicable_product_families,unsupported_product_families,availability,sort_order
) values
  ('profit','Profit','Net Return','{net_return}','{transactions,expenses,valuations,positions}','Canonical ledger projections and expense allocations','Canonical effective valuation','Calculated at query time after any transaction, expense, trade, or valuation write','{all}','{}','available',10),
  ('loss','Loss','MAX(-Net Return, 0)','{net_return}','{profit}','Canonical Performance Engine','Canonical Performance Engine','Calculated at query time','{all}','{}','available',20),
  ('simple_roi','Simple ROI','Net Return / Purchase Value * 100','{net_return,purchase_value}','{profit}','Canonical cost basis','Canonical effective valuation','Calculated at query time','{assets}','{financial_accounts_without_invested_basis}','conditional',30),
  ('annualized_roi','Annualized ROI','((1 + Simple ROI)^(365 / holding days) - 1) * 100','{simple_roi,purchase_date,as_of_date}','{simple_roi}','Canonical acquisition date','Canonical effective valuation','Calculated at query time','{assets}','{zero_basis,non_positive_growth_factor,same_day_holdings}','conditional',40),
  ('income_yield','Income Yield','Passive Income / Purchase Value * 100','{passive_income,purchase_value}','{transactions}','Dividend, interest, and profit transactions','Canonical cost basis','Calculated at query time','{income_producing_assets}','{zero_basis}','conditional',50),
  ('realized_gain','Realized Gain','SUM(governed sell realized gain)','{investment_trades.realized_gain}','{investment_trades,lot_disposals}','Investment Engine governed sells','Not applicable','Calculated at query time','{position_linked_investments}','{legacy_sales_without_disposed_basis}','conditional',60),
  ('unrealized_gain','Unrealized Gain','Current Value - Remaining Cost Basis','{current_value,remaining_cost_basis}','{positions,valuations}','Investment Engine cost basis or legacy purchase basis','Canonical effective valuation','Calculated at query time','{assets}','{financial_accounts}','available',70),
  ('total_return','Total Return','Capital Gain + Passive Income','{capital_gain,passive_income}','{transactions,positions,valuations}','Canonical income and trade records','Canonical effective valuation','Calculated at query time','{assets,financial_accounts}','{}','available',80),
  ('dividend_return','Dividend Return','Dividend Income / Purchase Value * 100','{dividend_income,purchase_value}','{transactions}','Dividend transactions','Canonical cost basis','Calculated at query time','{dividend_producing_assets}','{zero_basis,non_dividend_products}','conditional',90),
  ('capital_gain','Capital Gain','Realized Gain + Unrealized Gain; legacy = Current Value + Returned Capital - Purchase Value','{realized_gain,unrealized_gain,current_value,returned_capital,purchase_value}','{positions,transactions,valuations}','Governed trades or approved legacy profitability inputs','Canonical effective valuation','Calculated at query time','{assets}','{financial_accounts}','available',100),
  ('net_return','Net Return','Total Return - Direct Expense - Allocated Expense','{total_return,direct_expense,allocated_expense}','{expenses}','Canonical Performance Engine and immutable expense allocations','Canonical effective valuation','Calculated at query time','{all}','{}','available',110),
  ('xirr','Money Weighted Return (XIRR)','Not Yet Available','{}','{future_cash_flow_series}','Future canonical cash-flow series','Canonical valuation history','Framework only; no calculation in Sprint 5','{all}','{}','not_yet_available',200),
  ('twr','Time Weighted Return (TWR)','Not Yet Available','{}','{future_subperiod_returns}','Future canonical subperiod returns','Canonical valuation history','Framework only; no calculation in Sprint 5','{all}','{}','not_yet_available',210),
  ('risk_adjusted_return','Risk Adjusted Return','Not Yet Available','{}','{future_risk_series}','Future performance history','Canonical valuation history','Framework only; no calculation in Sprint 5','{market_instruments}','{insufficient_history}','not_yet_available',220),
  ('benchmark_comparison','Benchmark Comparison','Not Yet Available','{}','{future_benchmark_series}','Future benchmark service','Canonical valuation history','Framework only; no calculation in Sprint 5','{market_instruments}','{missing_benchmark}','not_yet_available',230),
  ('volatility','Volatility','Not Yet Available','{}','{future_periodic_returns}','Future performance history','Canonical valuation history','Framework only; no calculation in Sprint 5','{market_instruments}','{insufficient_history}','not_yet_available',240),
  ('sharpe_ratio','Sharpe Ratio','Not Yet Available','{}','{future_periodic_returns,future_risk_free_rate}','Future performance and reference-rate services','Canonical valuation history','Framework only; no calculation in Sprint 5','{market_instruments}','{insufficient_history}','not_yet_available',250)
on conflict (metric_code) do update set
  name=excluded.name, formula=excluded.formula, input_fields=excluded.input_fields,
  dependencies=excluded.dependencies, accounting_source=excluded.accounting_source,
  valuation_source=excluded.valuation_source, refresh_strategy=excluded.refresh_strategy,
  applicable_product_families=excluded.applicable_product_families,
  unsupported_product_families=excluded.unsupported_product_families,
  availability=excluded.availability, calculation_version=excluded.calculation_version,
  sort_order=excluded.sort_order, updated_at=timezone('utc',now());

comment on table public.performance_metric_definitions is
  'Governed formulas, inputs, sources, applicability, refresh rules, and availability for the canonical Performance Engine.';

drop trigger if exists trg_performance_metric_definitions_updated_at on public.performance_metric_definitions;
create trigger trg_performance_metric_definitions_updated_at before update on public.performance_metric_definitions
for each row execute function public.set_updated_at();

create or replace function public.performance_app_user_id()
returns uuid language plpgsql stable security definer set search_path=public as $$
declare v_user uuid:=public.current_app_user_id();
begin
  if v_user is null then raise exception 'Authenticated application user is required'; end if;
  return v_user;
end;
$$;

create or replace function public.canonical_performance_snapshot_for_user(
  p_user_id uuid,
  p_as_of_date date default current_date
)
returns table (
  subject_type text, subject_id uuid, asset_id uuid, financial_account_id uuid,
  subject_name text, product_type text, subject_status text, ranking_eligible boolean,
  purchase_value numeric(20,2), current_value numeric(20,2), returned_capital numeric(20,2),
  passive_income numeric(20,2), dividend_income numeric(20,2), direct_expense numeric(20,2),
  allocated_expense numeric(20,2), total_expense numeric(20,2), raw_profit numeric(20,2),
  raw_loss numeric(20,2), raw_roi numeric(20,4), annualized_return numeric(20,4),
  income_yield numeric(20,4), realized_gain numeric(20,2), unrealized_gain numeric(20,2),
  total_return numeric(20,2), dividend_return numeric(20,4), capital_gain numeric(20,2),
  net_return numeric(20,2), profit_contribution_percent numeric(20,4),
  performance_status text, calculation_version text, calculated_at timestamptz,
  valuation_effective_date date, data_quality_status text,
  xirr numeric, twr numeric, risk_adjusted_return numeric, benchmark_comparison numeric,
  volatility numeric, sharpe_ratio numeric, advanced_metrics_status text
)
language sql stable security definer set search_path=public as $$
with params as (
  select p_user_id user_id, least(coalesce(p_as_of_date,current_date),current_date) as as_of_date
), asset_valuation as (
  select a.id asset_id, v.value current_value, v.effective_date, v.verification_status,
    row_number() over (partition by a.id order by v.effective_date desc,v.recorded_at desc,v.id desc) rn
  from public.assets a cross join params x
  left join public.valuations v on v.asset_id=a.id and v.is_current_candidate
    and v.verification_status <> 'rejected' and v.effective_date <= x.as_of_date
  where a.user_id=x.user_id
), trade_rollup as (
  select p.id position_id,
    count(t.id) filter(where t.trade_type='buy')::integer trade_count,
    coalesce(sum(case when t.trade_type='buy' then -t.net_cash_flow else 0 end),0)::numeric(20,2) invested_cost,
    (coalesce(sum(case when t.trade_type='buy' then -t.net_cash_flow else 0 end),0)
      - coalesce(sum(case when t.trade_type='sell' then t.disposed_cost_basis else 0 end),0))::numeric(20,2) remaining_basis,
    coalesce(sum(case when t.trade_type='sell' then t.realized_gain else 0 end),0)::numeric(20,2) realized_gain,
    min(t.trade_date) filter(where t.trade_type='buy') first_investment_date
  from public.positions p cross join params x
  left join public.investment_trades t on t.position_id=p.id and t.trade_date <= x.as_of_date
  where p.user_id=x.user_id group by p.id
), transaction_rollup as (
  select a.id asset_id,
    coalesce(sum(case when t.transaction_type in ('sell','asset_sale') then t.amount-t.fee-case when t.investment_trade_id is not null then t.tax else 0 end else 0 end),0)::numeric(20,2) returned_capital,
    coalesce(sum(case when t.transaction_type in ('dividend','interest','profit') then t.amount else 0 end),0)::numeric(20,2) passive_income,
    coalesce(sum(case when t.transaction_type='dividend' then t.amount else 0 end),0)::numeric(20,2) dividend_income
  from public.assets a cross join params x
  left join public.transactions t on t.asset_id=a.id and t.user_id=a.user_id and t.transaction_date <= x.as_of_date
  where a.user_id=x.user_id group by a.id
), expense_rollup as (
  select l.asset_id,
    coalesce(sum(l.amount) filter(where l.charge_type='direct'),0)::numeric(20,2) direct_expense,
    coalesce(sum(l.amount) filter(where l.charge_type='allocated'),0)::numeric(20,2) allocated_expense
  from public.asset_expense_charge_lines() l cross join params x
  where l.expense_date <= x.as_of_date group by l.asset_id
), asset_inputs as (
  select a.id, a.name, coalesce(at.code,'future_product') product_type, a.status::text subject_status,
    (a.status::text not in ('archived','inactive') and av.current_value is not null) ranking_eligible,
    case when p.id is not null then case when tr.trade_count>0 then tr.invested_cost else p.total_invested_cost end
      when at.code in ('stock','dividend_stock','mutual_fund','bond','crypto') then coalesce(round(a.quantity*a.unit_cost,2),0)
      else coalesce(a.total_cost_basis,a.purchase_value,0) end::numeric(20,2) purchase_value,
    av.current_value::numeric(20,2) current_value,
    coalesce(tx.returned_capital,0)::numeric(20,2) returned_capital,
    coalesce(tx.passive_income,0)::numeric(20,2) passive_income,
    coalesce(tx.dividend_income,0)::numeric(20,2) dividend_income,
    coalesce(er.direct_expense,0)::numeric(20,2) direct_expense,
    coalesce(er.allocated_expense,0)::numeric(20,2) allocated_expense,
    case when p.id is not null then case when tr.trade_count>0 then tr.realized_gain else p.realized_gain end
      when coalesce(tx.returned_capital,0)=0 then 0 else null end::numeric(20,2) realized_gain,
    case when av.current_value is null then null
      when p.id is not null then av.current_value-case when tr.trade_count>0 then tr.remaining_basis else p.cost_basis end
      else av.current_value-coalesce(a.total_cost_basis,a.purchase_value,0) end::numeric(20,2) unrealized_gain,
    case when av.current_value is null then null
      when p.id is not null then (case when tr.trade_count>0 then tr.realized_gain else p.realized_gain end)
        +av.current_value-(case when tr.trade_count>0 then tr.remaining_basis else p.cost_basis end)
      else av.current_value+coalesce(tx.returned_capital,0)-coalesce(a.total_cost_basis,a.purchase_value,0) end::numeric(20,2) capital_gain,
    coalesce(tr.first_investment_date,p.opened_on,a.purchase_date,a.created_at::date) investment_date,
    av.effective_date valuation_effective_date,
    case when av.current_value is null then 'missing_valuation'
      when av.verification_status='verified' then 'verified' else 'unverified' end data_quality_status
  from public.assets a cross join params x
  left join public.asset_types at on at.id=a.asset_type_id
  left join public.positions p on p.legacy_asset_id=a.id and p.data_quality_status='complete'
  left join trade_rollup tr on tr.position_id=p.id
  left join asset_valuation av on av.asset_id=a.id and av.rn=1
  left join transaction_rollup tx on tx.asset_id=a.id
  left join expense_rollup er on er.asset_id=a.id
  where a.user_id=x.user_id and coalesce(a.purchase_date,a.created_at::date) <= x.as_of_date
), asset_metrics as (
  select i.*,
    (i.direct_expense+i.allocated_expense)::numeric(20,2) total_expense,
    case when i.capital_gain is null then null else (i.capital_gain+i.passive_income)::numeric(20,2) end total_return,
    case when i.capital_gain is null then null else (i.capital_gain+i.passive_income-i.direct_expense-i.allocated_expense)::numeric(20,2) end net_return
  from asset_inputs i
), account_valuation as (
  select fa.id financial_account_id,v.value current_value,v.effective_date,v.verification_status,
    row_number() over(partition by fa.id order by v.effective_date desc,v.recorded_at desc,v.id desc) rn
  from public.financial_accounts fa cross join params x
  left join public.valuations v on v.financial_account_id=fa.id and v.is_current_candidate
    and v.verification_status <> 'rejected' and v.effective_date <= x.as_of_date
  where fa.user_id=x.user_id
), account_metrics as (
  select fa.id,fa.name,fat.code product_type,fa.status subject_status,av.current_value,
    coalesce(sum(case when t.transaction_type in ('dividend','interest','profit') then t.amount else 0 end),0)::numeric(20,2) passive_income,
    coalesce(sum(case when t.transaction_type='dividend' then t.amount else 0 end),0)::numeric(20,2) dividend_income,
    coalesce(sum(case when t.transaction_type='maintenance_fee' then t.amount+t.fee+t.tax else 0 end),0)::numeric(20,2) direct_expense,
    av.effective_date valuation_effective_date,
    case when av.current_value is null then 'missing_valuation' when av.verification_status='verified' then 'verified' else 'unverified' end data_quality_status
  from public.financial_accounts fa join public.financial_account_types fat on fat.id=fa.account_type_id
  cross join params x left join account_valuation av on av.financial_account_id=fa.id and av.rn=1
  left join public.transactions t on t.wallet_id=fa.legacy_wallet_id and t.user_id=fa.user_id
    and t.asset_id is null and t.transaction_date <= x.as_of_date
  where fa.user_id=x.user_id group by fa.id,fa.name,fat.code,fa.status,av.current_value,av.effective_date,av.verification_status
), combined as (
  select 'asset'::text subject_type,i.id subject_id,i.id asset_id,null::uuid financial_account_id,
    i.name subject_name,i.product_type,i.subject_status,i.ranking_eligible,i.purchase_value,i.current_value,
    i.returned_capital,i.passive_income,i.dividend_income,i.direct_expense,i.allocated_expense,i.total_expense,
    i.net_return raw_profit,case when i.net_return is null then null else greatest(-i.net_return,0)::numeric(20,2) end raw_loss,
    case when i.purchase_value>0 and i.net_return is not null then (i.net_return/i.purchase_value*100)::numeric(20,4) end raw_roi,
    case when i.purchase_value>0 and i.net_return is not null and x.as_of_date>i.investment_date
      and 1+(i.net_return/i.purchase_value)>0
      then ((power((1+(i.net_return/i.purchase_value))::double precision,365.0/(x.as_of_date-i.investment_date))-1)*100)::numeric(20,4) end annualized_return,
    case when i.purchase_value>0 then (i.passive_income/i.purchase_value*100)::numeric(20,4) end income_yield,
    i.realized_gain,i.unrealized_gain,i.total_return,
    case when i.purchase_value>0 then (i.dividend_income/i.purchase_value*100)::numeric(20,4) end dividend_return,
    i.capital_gain,i.net_return,i.valuation_effective_date,i.data_quality_status
  from asset_metrics i cross join params x
  union all
  select 'financial_account',a.id,null::uuid,a.id,a.name,a.product_type,a.subject_status,false,
    null::numeric(20,2),a.current_value,0::numeric(20,2),a.passive_income,a.dividend_income,a.direct_expense,
    0::numeric(20,2),a.direct_expense,
    (a.passive_income-a.direct_expense)::numeric(20,2),greatest(a.direct_expense-a.passive_income,0)::numeric(20,2),
    null::numeric(20,4),null::numeric(20,4),null::numeric(20,4),
    null::numeric(20,2),null::numeric(20,2),a.passive_income,
    null::numeric(20,4),null::numeric(20,2),
    (a.passive_income-a.direct_expense)::numeric(20,2),a.valuation_effective_date,a.data_quality_status
  from account_metrics a
), contributed as (
  select c.*,case when c.subject_type='asset' and sum(c.raw_profit) filter(where c.subject_type='asset') over() <> 0
    then (c.raw_profit/sum(c.raw_profit) filter(where c.subject_type='asset') over()*100)::numeric(20,4) end contribution
  from combined c
)
select c.subject_type,c.subject_id,c.asset_id,c.financial_account_id,c.subject_name,c.product_type,c.subject_status,
  c.ranking_eligible,c.purchase_value,c.current_value,c.returned_capital,c.passive_income,c.dividend_income,
  c.direct_expense,c.allocated_expense,c.total_expense,c.raw_profit,c.raw_loss,c.raw_roi,c.annualized_return,
  c.income_yield,c.realized_gain,c.unrealized_gain,c.total_return,c.dividend_return,c.capital_gain,c.net_return,
  c.contribution,case when c.current_value is null then 'unavailable' when coalesce(c.net_return,0)>0 then 'positive'
    when coalesce(c.net_return,0)<0 then 'negative' else 'flat' end,'performance-v1',now(),
  c.valuation_effective_date,c.data_quality_status,
  null::numeric,null::numeric,null::numeric,null::numeric,null::numeric,null::numeric,
  'not_yet_available'
from contributed c;
$$;

-- Stable public API: authentication remains mandatory. The explicit-user core
-- is private and exists so trusted database jobs and read-only verification can
-- evaluate the exact same engine without fabricating a JWT session.
create or replace function public.canonical_performance_snapshot(p_as_of_date date default current_date)
returns table (
  subject_type text, subject_id uuid, asset_id uuid, financial_account_id uuid,
  subject_name text, product_type text, subject_status text, ranking_eligible boolean,
  purchase_value numeric(20,2), current_value numeric(20,2), returned_capital numeric(20,2),
  passive_income numeric(20,2), dividend_income numeric(20,2), direct_expense numeric(20,2),
  allocated_expense numeric(20,2), total_expense numeric(20,2), raw_profit numeric(20,2),
  raw_loss numeric(20,2), raw_roi numeric(20,4), annualized_return numeric(20,4),
  income_yield numeric(20,4), realized_gain numeric(20,2), unrealized_gain numeric(20,2),
  total_return numeric(20,2), dividend_return numeric(20,4), capital_gain numeric(20,2),
  net_return numeric(20,2), profit_contribution_percent numeric(20,4),
  performance_status text, calculation_version text, calculated_at timestamptz,
  valuation_effective_date date, data_quality_status text,
  xirr numeric, twr numeric, risk_adjusted_return numeric, benchmark_comparison numeric,
  volatility numeric, sharpe_ratio numeric, advanced_metrics_status text
)
language sql stable security definer set search_path=public as $$
  select *
  from public.canonical_performance_snapshot_for_user(
    public.performance_app_user_id(),
    p_as_of_date
  );
$$;

create or replace function public.canonical_portfolio_performance_for_user(
  p_user_id uuid,
  p_as_of_date date default current_date
)
returns table (
  total_purchase_value numeric(20,2),total_current_value numeric(20,2),raw_profit numeric(20,2),
  raw_loss numeric(20,2),raw_roi numeric(20,4),passive_income numeric(20,2),dividend_income numeric(20,2),
  realized_gain numeric(20,2),unrealized_gain numeric(20,2),total_return numeric(20,2),
  capital_gain numeric(20,2),net_return numeric(20,2),direct_expense numeric(20,2),
  allocated_expense numeric(20,2),total_expense numeric(20,2),positive_profit numeric(20,2),
  negative_profit numeric(20,2),performance_status text,calculation_version text,calculated_at timestamptz
)
language sql stable security definer set search_path=public as $$
with all_rows as (select * from public.canonical_performance_snapshot_for_user(p_user_id,p_as_of_date)),
rows as (select * from all_rows where subject_type='asset'),
all_income as (select coalesce(sum(passive_income),0)::numeric(20,2) passive_income from all_rows), totals as (
  select coalesce(sum(purchase_value),0)::numeric(20,2) purchase_value,
    coalesce(sum(current_value),0)::numeric(20,2) current_value,coalesce(sum(raw_profit),0)::numeric(20,2) profit,
    coalesce(sum(raw_loss),0)::numeric(20,2) loss,coalesce(sum(passive_income),0)::numeric(20,2) income,
    coalesce(sum(dividend_income),0)::numeric(20,2) dividends,
    case when count(*) filter(where realized_gain is null)>0 then null else coalesce(sum(realized_gain),0)::numeric(20,2) end realized,
    case when count(*) filter(where unrealized_gain is null)>0 then null else coalesce(sum(unrealized_gain),0)::numeric(20,2) end unrealized,
    coalesce(sum(total_return),0)::numeric(20,2) total_ret,
    coalesce(sum(capital_gain),0)::numeric(20,2) capital,coalesce(sum(net_return),0)::numeric(20,2) net,
    coalesce(sum(direct_expense),0)::numeric(20,2) direct_exp,coalesce(sum(allocated_expense),0)::numeric(20,2) allocated_exp,
    coalesce(sum(total_expense),0)::numeric(20,2) expenses,
    coalesce(sum(raw_profit) filter(where raw_profit>0),0)::numeric(20,2) positive,
    coalesce(sum(raw_profit) filter(where raw_profit<0),0)::numeric(20,2) negative from rows
)
select t.purchase_value,t.current_value,t.profit,t.loss,
  case when t.purchase_value>0 then (t.profit/t.purchase_value*100)::numeric(20,4) end,
  ai.passive_income,t.dividends,t.realized,t.unrealized,t.total_ret,t.capital,t.net,t.direct_exp,t.allocated_exp,t.expenses,
  t.positive,t.negative,case when t.profit>0 then 'positive' when t.profit<0 then 'negative' else 'flat' end,
  'performance-v1',now() from totals t cross join all_income ai;
$$;

create or replace function public.canonical_portfolio_performance(p_as_of_date date default current_date)
returns table (
  total_purchase_value numeric(20,2),total_current_value numeric(20,2),raw_profit numeric(20,2),
  raw_loss numeric(20,2),raw_roi numeric(20,4),passive_income numeric(20,2),dividend_income numeric(20,2),
  realized_gain numeric(20,2),unrealized_gain numeric(20,2),total_return numeric(20,2),
  capital_gain numeric(20,2),net_return numeric(20,2),direct_expense numeric(20,2),
  allocated_expense numeric(20,2),total_expense numeric(20,2),positive_profit numeric(20,2),
  negative_profit numeric(20,2),performance_status text,calculation_version text,calculated_at timestamptz
)
language sql stable security definer set search_path=public as $$
  select * from public.canonical_portfolio_performance_for_user(
    public.performance_app_user_id(),
    p_as_of_date
  );
$$;

comment on function public.canonical_performance_snapshot(date) is
  'Canonical versioned performance output for the authenticated application user at an effective date.';
comment on function public.canonical_portfolio_performance(date) is
  'Canonical portfolio-level performance aggregate for the authenticated application user.';

create or replace function public.canonical_income_ranking_for_user(
  p_user_id uuid,
  p_from_date date,
  p_to_date date
)
returns table (subject_type text,subject_id uuid,asset_id uuid,financial_account_id uuid,subject_name text,product_type text,passive_income numeric(20,2),direct_expense numeric(20,2),allocated_expense numeric(20,2),total_expense numeric(20,2),net_income numeric(20,2),portfolio_passive_income numeric(20,2),income_rank bigint)
language sql stable security definer set search_path=public as $$
with params as (select p_user_id user_id,coalesce(p_from_date,current_date) from_date,coalesce(p_to_date,current_date) to_date),
asset_income as (select a.id asset_id,a.name subject_name,coalesce(at.code,'future_product') product_type,
  coalesce(sum(case when t.transaction_type in ('dividend','interest','profit') then t.amount else 0 end),0)::numeric(20,2) passive_income
  from public.assets a cross join params x left join public.asset_types at on at.id=a.asset_type_id
  left join public.transactions t on t.asset_id=a.id and t.user_id=a.user_id and t.transaction_date between x.from_date and x.to_date
  where a.user_id=x.user_id group by a.id,a.name,at.code),
expense as (select l.asset_id,coalesce(sum(l.amount) filter(where l.charge_type='direct'),0)::numeric(20,2) direct_expense,
  coalesce(sum(l.amount) filter(where l.charge_type='allocated'),0)::numeric(20,2) allocated_expense
  from public.asset_expense_charge_lines() l cross join params x where l.expense_date between x.from_date and x.to_date group by l.asset_id),
asset_prepared as (select 'asset'::text subject_type,i.asset_id subject_id,i.asset_id,null::uuid financial_account_id,
  i.subject_name,i.product_type,i.passive_income,coalesce(e.direct_expense,0)::numeric(20,2) direct_expense,
  coalesce(e.allocated_expense,0)::numeric(20,2) allocated_expense from asset_income i left join expense e on e.asset_id=i.asset_id),
account_prepared as (select 'financial_account'::text,fa.id,null::uuid,fa.id,fa.name,fat.code,
  coalesce(sum(case when t.transaction_type in ('dividend','interest','profit') then t.amount else 0 end),0)::numeric(20,2),
  coalesce(sum(case when t.transaction_type='maintenance_fee' then t.amount+t.fee+t.tax else 0 end),0)::numeric(20,2),0::numeric(20,2)
  from public.financial_accounts fa join public.financial_account_types fat on fat.id=fa.account_type_id cross join params x
  left join public.transactions t on t.wallet_id=fa.legacy_wallet_id and t.user_id=fa.user_id and t.asset_id is null
    and t.transaction_date between x.from_date and x.to_date
  where fa.user_id=x.user_id group by fa.id,fa.name,fat.code),
prepared as (select * from asset_prepared union all select * from account_prepared),
calculated as (select p.*,(p.direct_expense+p.allocated_expense)::numeric(20,2) total_expense,
  (p.passive_income-p.direct_expense-p.allocated_expense)::numeric(20,2) net_income from prepared p)
select c.subject_type,c.subject_id,c.asset_id,c.financial_account_id,c.subject_name,c.product_type,c.passive_income,
  c.direct_expense,c.allocated_expense,c.total_expense,c.net_income,
  sum(c.passive_income) over()::numeric(20,2),row_number() over(order by c.net_income desc,c.subject_id)
from calculated c order by c.net_income desc,c.subject_id;
$$;

create or replace function public.canonical_income_ranking(p_from_date date,p_to_date date)
returns table (subject_type text,subject_id uuid,asset_id uuid,financial_account_id uuid,subject_name text,product_type text,passive_income numeric(20,2),direct_expense numeric(20,2),allocated_expense numeric(20,2),total_expense numeric(20,2),net_income numeric(20,2),portfolio_passive_income numeric(20,2),income_rank bigint)
language sql stable security definer set search_path=public as $$
  select * from public.canonical_income_ranking_for_user(
    public.performance_app_user_id(),
    p_from_date,
    p_to_date
  );
$$;

comment on function public.canonical_income_ranking(date,date) is
  'Canonical deterministic income ranking for assets and Financial Accounts over an inclusive date range.';

-- Compatibility RPC now delegates to the only approved calculation source.
create or replace function public.asset_profitability_snapshot()
returns table (
  asset_id uuid,asset_name text,asset_type_id uuid,purchase_value numeric(18,2),current_value numeric(18,2),
  returned_capital numeric(18,2),passive_income numeric(18,2),direct_expense numeric(18,2),
  allocated_expense numeric(18,2),total_expense numeric(18,2),profit numeric(18,2),roi numeric(18,2)
)
language sql stable security definer set search_path=public as $$
select p.asset_id,p.subject_name,a.asset_type_id,p.purchase_value::numeric(18,2),p.current_value::numeric(18,2),
  p.returned_capital::numeric(18,2),p.passive_income::numeric(18,2),p.direct_expense::numeric(18,2),
  p.allocated_expense::numeric(18,2),p.total_expense::numeric(18,2),p.raw_profit::numeric(18,2),
  coalesce(p.raw_roi,0)::numeric(18,2)
from public.canonical_performance_snapshot(current_date) p join public.assets a on a.id=p.asset_id
where p.subject_type='asset';
$$;

-- Preserve the Sprint 4 valuation view shape while delegating gain fields to
-- the canonical Performance Engine instead of calculating them in the view.
create or replace view public.canonical_asset_valuations with (security_invoker=true) as
select a.id asset_id,a.user_id,a.name asset_name,a.asset_type_id,at.code asset_type_code,
  coalesce(v.valuation_method,public.default_asset_valuation_method(a.asset_type_id)) valuation_method,
  coalesce(v.valuation_source,'system_generated') valuation_source,
  coalesce(v.value,a.current_value)::numeric(20,2) current_value,
  coalesce(a.total_cost_basis,a.purchase_value,0)::numeric(20,2) purchase_value,
  coalesce(a.total_cost_basis,a.purchase_value,0)::numeric(20,2) book_value,
  v.effective_date,v.recorded_at,v.confidence,coalesce(v.verification_status,'unverified') verification_status,
  coalesce(vs.is_automated,true) is_automated,
  case when v.id is null then null else current_date-v.effective_date end freshness_days,
  case when v.id is null then 'missing' when v.effective_date>current_date then 'future'
    when v.effective_date=current_date then 'current' else 'historical' end freshness,
  (v.id is null) missing_data,
  p.realized_gain::numeric(20,2) realized_gain,
  p.unrealized_gain::numeric(20,2) unrealized_gain,
  case when at.code='loan_taken' then 'liability' else 'asset' end balance_nature,a.status
from public.assets a left join public.asset_types at on at.id=a.asset_type_id
left join public.current_valuation_selections s on s.asset_id=a.id
left join public.valuations v on v.id=s.valuation_id left join public.valuation_sources vs on vs.code=v.valuation_source
left join public.canonical_performance_snapshot(current_date) p on p.asset_id=a.id and p.subject_type='asset';

create or replace view public.canonical_asset_performance_inputs with (security_invoker=true) as
select p.asset_id,p.subject_name asset_name,a.asset_type_id,
  p.purchase_value::numeric purchase_value,p.current_value::numeric current_value,
  coalesce(a.total_cost_basis,a.purchase_value,0)::numeric(20,2) book_value,
  p.raw_profit::numeric profit,p.unrealized_gain::numeric(20,2) unrealized_gain,
  p.realized_gain::numeric(20,2) realized_gain,p.purchase_value::numeric roi_input,
  p.raw_roi::numeric roi,
  v.valuation_method,v.valuation_source,p.valuation_effective_date effective_date,
  v.confidence,coalesce(v.verification_status,'unverified') verification_status,
  (p.data_quality_status='missing_valuation') missing_data
from public.canonical_performance_snapshot(current_date) p
join public.assets a on a.id=p.asset_id left join public.current_valuation_selections s on s.asset_id=a.id
left join public.valuations v on v.id=s.valuation_id
where p.subject_type='asset';

create or replace view public.contract_performance_hooks with (security_invoker=true) as
select c.id contract_id,c.user_id,c.legacy_asset_id,
  'canonical_performance_snapshot'::text performance_source,
  (c.legacy_asset_id is not null) performance_link_ready
from public.contracts c;

-- Position read model delegates profit, ROI, and gains to canonical performance.
create or replace view public.position_snapshot with (security_invoker=true) as
with perf as (select * from public.canonical_performance_snapshot(current_date) where subject_type='asset'),
totals as (select user_id,sum(market_value) filter(where status='open') portfolio_market_value from public.positions group by user_id)
select p.id position_id,p.user_id,p.instrument_id,p.legacy_asset_id,p.financial_account_id,
  i.instrument_type_code,i.name instrument_name,i.symbol,i.exchange_code,i.currency_code,
  p.cost_basis_method,p.quantity,p.cost_basis,p.total_invested_cost,p.average_cost,p.market_price,
  cp.current_value::numeric(20,2) market_value,cp.unrealized_gain::numeric(20,2) current_profit,
  cp.raw_roi::numeric current_roi,cp.realized_gain::numeric(20,2) realized_gain,
  cp.raw_profit::numeric(20,2) total_profit,
  case when t.portfolio_market_value>0 then (cp.current_value/t.portfolio_market_value*100)::numeric end allocation_percent,
  p.status,p.data_quality_status,p.opened_on,p.closed_on,p.created_at,p.updated_at,
  cp.performance_status,cp.calculation_version,cp.calculated_at
from public.positions p join public.instruments i on i.id=p.instrument_id join totals t on t.user_id=p.user_id
join perf cp on cp.asset_id=p.legacy_asset_id;

alter table public.performance_metric_definitions enable row level security;
drop policy if exists performance_metric_definitions_read on public.performance_metric_definitions;
create policy performance_metric_definitions_read on public.performance_metric_definitions for select to authenticated using(true);

revoke all on function public.canonical_performance_snapshot(date) from public;
revoke all on function public.canonical_performance_snapshot_for_user(uuid,date) from public;
revoke all on function public.canonical_performance_snapshot_for_user(uuid,date) from anon;
revoke all on function public.canonical_performance_snapshot_for_user(uuid,date) from authenticated;
revoke all on function public.performance_app_user_id() from public;
revoke all on function public.canonical_portfolio_performance(date) from public;
revoke all on function public.canonical_portfolio_performance_for_user(uuid,date) from public;
revoke all on function public.canonical_portfolio_performance_for_user(uuid,date) from anon;
revoke all on function public.canonical_portfolio_performance_for_user(uuid,date) from authenticated;
revoke all on function public.canonical_income_ranking(date,date) from public;
revoke all on function public.canonical_income_ranking_for_user(uuid,date,date) from public;
revoke all on function public.canonical_income_ranking_for_user(uuid,date,date) from anon;
revoke all on function public.canonical_income_ranking_for_user(uuid,date,date) from authenticated;
grant execute on function public.canonical_performance_snapshot(date) to authenticated;
grant execute on function public.canonical_portfolio_performance(date) to authenticated;
grant execute on function public.canonical_income_ranking(date,date) to authenticated;
grant execute on function public.asset_profitability_snapshot() to authenticated;
grant select on public.performance_metric_definitions,public.position_snapshot to authenticated;

do $$
declare
  v_baseline sprint_5_accounting_baseline%rowtype;
  v_after sprint_5_accounting_baseline%rowtype;
begin
  select * into v_baseline from sprint_5_accounting_baseline;
  select (select count(*) from public.assets),(select coalesce(sum(purchase_value),0) from public.assets),
    (select coalesce(sum(current_value),0) from public.assets),(select count(*) from public.transactions),
    (select coalesce(sum(amount),0) from public.transactions),(select count(*) from public.valuations),
    (select coalesce(sum(value),0) from public.valuations) into v_after;
  if v_baseline is distinct from v_after then raise exception 'Sprint 5 changed an accounting or valuation input; transaction rolled back'; end if;
end;
$$;

commit;
