-- Use stored values when an asset or account has no valuation record.
begin;
create or replace function public.canonical_legacy_portfolio_holdings_for_user(
  p_user_id uuid,
  p_as_of_date date default current_date
)
returns table (
  subject_type text,subject_id uuid,asset_id uuid,financial_account_id uuid,
  position_id uuid,contract_id uuid,custody_financial_account_id uuid,
  subject_name text,product_type text,asset_class text,institution text,currency_code text,
  risk_class text,liquidity_class text,investment_type text,sector text,balance_nature text,
  current_value numeric(20,2),net_worth_value numeric(20,2),allocation_value numeric(20,2),
  allocation_percent numeric(20,4),projected_value numeric(20,2),projected_net_worth_value numeric(20,2),
  raw_profit numeric(20,2),raw_roi numeric(20,4),performance_status text,
  valuation_effective_date date,data_quality_status text,subject_status text,calculation_version text
)
language sql stable security definer set search_path=public as $$
with params as (
  select p_user_id user_id,least(coalesce(p_as_of_date,current_date),current_date) as as_of_date
), asset_values as (
  select a.id asset_id,coalesce(v.value,a.current_value)::numeric(20,2) current_value,v.effective_date,v.verification_status,
    row_number() over(partition by a.id order by v.effective_date desc,v.recorded_at desc,v.id desc) rn
  from public.assets a cross join params x
  left join public.valuations v on v.asset_id=a.id and v.is_current_candidate
    and v.verification_status<>'rejected' and v.effective_date<=x.as_of_date
  where a.user_id=x.user_id
), account_values as (
  select fa.id financial_account_id,coalesce(v.value,wb.current_balance)::numeric(20,2) current_value,v.effective_date,v.verification_status,
    row_number() over(partition by fa.id order by v.effective_date desc,v.recorded_at desc,v.id desc) rn
  from public.financial_accounts fa cross join params x
  left join public.wallet_balances wb on wb.wallet_id=fa.legacy_wallet_id
  left join public.valuations v on v.financial_account_id=fa.id and v.is_current_candidate
    and v.verification_status<>'rejected' and v.effective_date<=x.as_of_date
  where fa.user_id=x.user_id
), perf as (
  select * from public.canonical_performance_snapshot_for_user(p_user_id,p_as_of_date)
), asset_rows as (
  select 'asset'::text subject_type,a.id subject_id,a.id asset_id,null::uuid financial_account_id,
    p.id position_id,c.id contract_id,cfa.id custody_financial_account_id,a.name subject_name,
    coalesce(at.code,'future_product') product_type,
    coalesce(r.asset_class,initcap(replace(coalesce(at.classification_category::text,'unclassified'),'_',' '))) asset_class,
    coalesce(nullif(trim(i.metadata->>'institution'),''),'Unspecified') institution,
    coalesce(i.currency_code,c.currency_code,'BDT') currency_code,
    coalesce(a.risk_level::text,r.default_risk,'medium') risk_class,
    coalesce(r.liquidity_class,'illiquid') liquidity_class,
    coalesce(r.investment_type,initcap(replace(coalesce(at.code,'future_product'),'_',' '))) investment_type,
    coalesce(nullif(trim(i.metadata->>'sector'),''),'Unspecified') sector,
    case when at.code='loan_taken' then 'liability' else 'asset' end balance_nature,
    av.current_value,
    case when at.code='loan_taken' then -abs(av.current_value) else av.current_value end::numeric(20,2) net_worth_value,
    case when at.code='loan_taken' then 0 else greatest(coalesce(av.current_value,0),0) end::numeric(20,2) allocation_value,
    case when c.status in ('active','matured') then coalesce(d.expected_maturity_amount,f.expected_maturity_amount,av.current_value)
      else av.current_value end::numeric(20,2) projected_value,
    case when at.code='loan_taken' then -abs(av.current_value)
      when c.status in ('active','matured') then coalesce(d.expected_maturity_amount,f.expected_maturity_amount,av.current_value)
      else av.current_value end::numeric(20,2) projected_net_worth_value,
    pf.raw_profit,pf.raw_roi,pf.performance_status,av.effective_date valuation_effective_date,
    case when av.current_value is null then 'missing_valuation'
      when av.verification_status='verified' then 'verified' else 'unverified' end data_quality_status,
    a.status::text subject_status
  from public.assets a cross join params x
  left join public.asset_types at on at.id=a.asset_type_id
  left join asset_values av on av.asset_id=a.id and av.rn=1
  left join public.positions p on p.legacy_asset_id=a.id and p.data_quality_status='complete'
  left join public.instruments i on i.id=p.instrument_id
  left join public.contracts c on c.legacy_asset_id=a.id and c.status<>'archived'
  left join public.dps_contract_terms d on d.contract_id=c.id
  left join public.fixed_deposit_contract_terms f on f.contract_id=c.id
  left join public.financial_accounts cfa on cfa.legacy_wallet_id=a.custody_wallet_id
  left join public.portfolio_classification_rules r on r.subject_type='asset' and r.product_type=at.code
  left join perf pf on pf.asset_id=a.id and pf.subject_type='asset'
  where a.user_id=x.user_id and a.status::text not in ('archived','sold','closed')
    and coalesce(a.purchase_date,a.created_at::date)<=x.as_of_date
), account_rows as (
  select 'financial_account'::text,fa.id,null::uuid,fa.id,null::uuid,null::uuid,fa.id,
    fa.name,fat.code,coalesce(r.asset_class,case when fat.balance_nature='liability' then 'Liabilities' else 'Cash and Equivalents' end),
    'Unspecified',fa.currency_code,coalesce(r.default_risk,case when fat.balance_nature='liability' then 'medium' else 'low' end),
    coalesce(r.liquidity_class,'liquid'),coalesce(r.investment_type,fat.name),'Unspecified',fat.balance_nature,
    av.current_value,
    case when fat.balance_nature='liability' then -abs(av.current_value) else av.current_value end::numeric(20,2),
    case when fat.balance_nature='liability' then 0 else greatest(coalesce(av.current_value,0),0) end::numeric(20,2),
    av.current_value,
    case when fat.balance_nature='liability' then -abs(av.current_value) else av.current_value end::numeric(20,2),
    pf.raw_profit,pf.raw_roi,pf.performance_status,av.effective_date,
    case when av.current_value is null then 'missing_valuation'
      when av.verification_status='verified' then 'verified' else 'unverified' end,
    fa.status
  from public.financial_accounts fa join public.financial_account_types fat on fat.id=fa.account_type_id
  cross join params x left join account_values av on av.financial_account_id=fa.id and av.rn=1
  left join public.portfolio_classification_rules r on r.subject_type='financial_account' and r.product_type=fat.code
  left join perf pf on pf.financial_account_id=fa.id and pf.subject_type='financial_account'
  where fa.user_id=x.user_id and fa.status<>'archived' and fa.created_at::date<=x.as_of_date
), combined as (
  select * from asset_rows union all select * from account_rows
), valued as (
  select c.*,case when sum(c.allocation_value) over()>0
    then (c.allocation_value/sum(c.allocation_value) over()*100)::numeric(20,4) end allocation_percent
  from combined c
)
select subject_type,subject_id,asset_id,financial_account_id,position_id,contract_id,custody_financial_account_id,
  subject_name,product_type,asset_class,institution,currency_code,risk_class,liquidity_class,investment_type,
  sector,balance_nature,current_value,net_worth_value,allocation_value,allocation_percent,projected_value,
  projected_net_worth_value,raw_profit,raw_roi,performance_status,valuation_effective_date,data_quality_status,
  subject_status,'portfolio-v1'::text
from valued;
$$;
commit;
