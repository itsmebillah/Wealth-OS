-- Very short holding periods annualize to astronomically large numbers.
-- Return null instead of overflowing numeric(20,4).
begin;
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
      then (case when (1+(i.net_return/i.purchase_value))::double precision<=0 then -100 when ln((1+(i.net_return/i.purchase_value))::double precision)*365.0/(x.as_of_date-i.investment_date)>25 then null else (exp(greatest(ln((1+(i.net_return/i.purchase_value))::double precision)*365.0/(x.as_of_date-i.investment_date),-25))-1)*100 end)::numeric(20,4) end annualized_return,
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
commit;
