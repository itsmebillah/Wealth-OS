begin;

-- Sprint 6: canonical Portfolio and Net Worth Engine.
-- One economic subject is counted once: Financial Accounts are account values;
-- Contracts and Positions enrich their linked Asset projection without adding value.

do $$
begin
  if to_regclass('public.canonical_wealth_valuations') is null
     or to_regprocedure('public.canonical_performance_snapshot(date)') is null
     or to_regclass('public.contracts') is null
     or to_regclass('public.positions') is null then
    raise exception 'Sprint 6 requires Financial Account, Contract, Investment, Valuation, and Performance foundations';
  end if;
end;
$$;

create temporary table sprint_6_value_baseline on commit drop as
select u.id user_id,
  coalesce((select sum(case when c.balance_nature='liability' then -abs(c.current_value) else c.current_value end)
    from public.canonical_financial_account_valuations c where c.user_id=u.id and c.status <> 'archived'),0)::numeric(20,2) account_value,
  coalesce((select sum(case when at.code='loan_taken' then -abs(coalesce(v.value,a.current_value)) else coalesce(v.value,a.current_value) end)
    from public.assets a left join public.asset_types at on at.id=a.asset_type_id
    left join public.current_valuation_selections s on s.asset_id=a.id left join public.valuations v on v.id=s.valuation_id
    where a.user_id=u.id and a.status::text not in ('archived','sold','closed')),0)::numeric(20,2) asset_value
from public.users u;

create table if not exists public.portfolio_classification_rules (
  subject_type text not null,
  product_type text not null,
  asset_class text not null,
  investment_type text not null,
  liquidity_class text not null,
  default_risk text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc',now()),
  updated_at timestamptz not null default timezone('utc',now()),
  primary key(subject_type,product_type),
  constraint portfolio_rule_subject_type check(subject_type in ('asset','financial_account')),
  constraint portfolio_rule_product_type check(product_type ~ '^[a-z][a-z0-9_]*$'),
  constraint portfolio_rule_liquidity check(liquidity_class in ('liquid','illiquid')),
  constraint portfolio_rule_risk check(default_risk in ('low','medium','high'))
);

insert into public.portfolio_classification_rules
  (subject_type,product_type,asset_class,investment_type,liquidity_class,default_risk,sort_order)
values
  ('financial_account','cash','Cash and Equivalents','Cash','liquid','low',10),
  ('financial_account','savings_account','Cash and Equivalents','Savings Account','liquid','low',20),
  ('financial_account','broker_account','Cash and Equivalents','Broker Cash','liquid','low',30),
  ('financial_account','mobile_financial_service','Cash and Equivalents','Mobile Financial Service','liquid','low',40),
  ('financial_account','credit_card','Liabilities','Credit Card','liquid','medium',50),
  ('asset','cash_savings','Cash and Equivalents','Legacy Cash Savings','liquid','low',100),
  ('asset','stock','Equity','Stock','liquid','medium',110),
  ('asset','dividend_stock','Equity','Dividend Stock','liquid','medium',120),
  ('asset','mutual_fund','Funds','Mutual Fund','liquid','medium',130),
  ('asset','etf','Funds','ETF','liquid','medium',140),
  ('asset','bond','Fixed Income','Bond','liquid','low',150),
  ('asset','gold','Commodities','Gold','liquid','medium',160),
  ('asset','crypto','Digital Assets','Crypto','liquid','high',170),
  ('asset','fixed_deposit','Fixed Income','Fixed Deposit','illiquid','low',180),
  ('asset','dps','Fixed Income','DPS','illiquid','low',190),
  ('asset','savings_certificate','Fixed Income','Savings Certificate','illiquid','low',200),
  ('asset','land','Real Estate','Land','illiquid','medium',210),
  ('asset','rental_property','Real Estate','Rental Property','illiquid','medium',220),
  ('asset','real_estate','Real Estate','Real Estate','illiquid','medium',230),
  ('asset','business_investment','Business','Business Investment','illiquid','high',240),
  ('asset','profit_sharing_investment','Business','Profit Sharing Investment','illiquid','high',250),
  ('asset','dairy_farm','Agriculture','Dairy Farm','illiquid','high',260),
  ('asset','fish_farm','Agriculture','Fish Farm','illiquid','high',270),
  ('asset','loan_given','Receivables','Loan Given','illiquid','medium',280),
  ('asset','loan_taken','Liabilities','Loan Taken','liquid','medium',290)
on conflict(subject_type,product_type) do update set
  asset_class=excluded.asset_class,investment_type=excluded.investment_type,
  liquidity_class=excluded.liquidity_class,default_risk=excluded.default_risk,
  sort_order=excluded.sort_order,updated_at=timezone('utc',now());

drop trigger if exists trg_portfolio_classification_rules_updated_at on public.portfolio_classification_rules;
create trigger trg_portfolio_classification_rules_updated_at before update on public.portfolio_classification_rules
for each row execute function public.set_updated_at();

comment on table public.portfolio_classification_rules is
  'Governed Portfolio Engine classifications. Unknown future products retain explicit schema-derived fallbacks.';

create or replace function public.canonical_portfolio_holdings_for_user(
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
  select a.id asset_id,v.value::numeric(20,2) current_value,v.effective_date,v.verification_status,
    row_number() over(partition by a.id order by v.effective_date desc,v.recorded_at desc,v.id desc) rn
  from public.assets a cross join params x
  left join public.valuations v on v.asset_id=a.id and v.is_current_candidate
    and v.verification_status<>'rejected' and v.effective_date<=x.as_of_date
  where a.user_id=x.user_id
), account_values as (
  select fa.id financial_account_id,v.value::numeric(20,2) current_value,v.effective_date,v.verification_status,
    row_number() over(partition by fa.id order by v.effective_date desc,v.recorded_at desc,v.id desc) rn
  from public.financial_accounts fa cross join params x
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

create or replace function public.canonical_portfolio_holdings(p_as_of_date date default current_date)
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
  select * from public.canonical_portfolio_holdings_for_user(
    public.performance_app_user_id(),
    p_as_of_date
  );
$$;

comment on function public.canonical_portfolio_holdings(date) is
  'Canonical deduplicated holdings, signed net-worth values, classifications, projections, and allocation weights.';

create or replace function public.canonical_portfolio_engine_for_user(
  p_user_id uuid,
  p_as_of_date date default current_date
)
returns jsonb language sql stable security definer set search_path=public as $$
with holdings as materialized (select * from public.canonical_portfolio_holdings_for_user(p_user_id,p_as_of_date)),
totals as (
  select coalesce(sum(allocation_value),0)::numeric(20,2) portfolio_value,
    coalesce(sum(current_value) filter(where subject_type='asset' and balance_nature='asset'),0)::numeric(20,2) asset_record_value,
    coalesce(sum(current_value) filter(where subject_type='financial_account' and balance_nature='asset'),0)::numeric(20,2) financial_account_value,
    coalesce(sum(current_value) filter(where balance_nature='asset'),0)::numeric(20,2) total_assets,
    coalesce(sum(abs(current_value)) filter(where balance_nature='liability'),0)::numeric(20,2) total_liabilities,
    coalesce(sum(net_worth_value),0)::numeric(20,2) net_worth,
    coalesce(sum(allocation_value) filter(where liquidity_class='liquid'),0)::numeric(20,2) liquid_assets,
    coalesce(sum(allocation_value) filter(where liquidity_class='illiquid'),0)::numeric(20,2) illiquid_assets,
    coalesce(sum(projected_net_worth_value),0)::numeric(20,2) projected_net_worth,
    count(*)::integer holding_count,count(*) filter(where balance_nature='asset')::integer asset_count,
    count(*) filter(where balance_nature='liability')::integer liability_count,
    count(distinct asset_class) filter(where allocation_value>0)::integer asset_class_count,
    count(*) filter(where data_quality_status='missing_valuation')::integer missing_valuation_count
  from holdings
), concentration as (
  select case when t.portfolio_value>0 then
    coalesce((select sum(power(h.allocation_value/t.portfolio_value,2))*100 from holdings h),0)::numeric(20,4) end concentration_index
  from totals t
), allocation_rows as (
  select 'asset_class' dimension,asset_class bucket,sum(allocation_value)::numeric(20,2) value,
    sum(allocation_percent)::numeric(20,4) percentage,count(*)::integer holding_count from holdings where allocation_value>0 group by asset_class
  union all select 'institution',institution,sum(allocation_value)::numeric(20,2),sum(allocation_percent)::numeric(20,4),count(*)::integer from holdings where allocation_value>0 group by institution
  union all select 'currency',currency_code,sum(allocation_value)::numeric(20,2),sum(allocation_percent)::numeric(20,4),count(*)::integer from holdings where allocation_value>0 group by currency_code
  union all select 'risk',risk_class,sum(allocation_value)::numeric(20,2),sum(allocation_percent)::numeric(20,4),count(*)::integer from holdings where allocation_value>0 group by risk_class
  union all select 'liquidity',liquidity_class,sum(allocation_value)::numeric(20,2),sum(allocation_percent)::numeric(20,4),count(*)::integer from holdings where allocation_value>0 group by liquidity_class
  union all select 'investment_type',investment_type,sum(allocation_value)::numeric(20,2),sum(allocation_percent)::numeric(20,4),count(*)::integer from holdings where allocation_value>0 group by investment_type
  union all select 'sector',sector,sum(allocation_value)::numeric(20,2),sum(allocation_percent)::numeric(20,4),count(*)::integer from holdings where allocation_value>0 group by sector
), allocation_json as (
  select dimension,jsonb_agg(jsonb_build_object('bucket',bucket,'value',value,'percentage',percentage,'holdingCount',holding_count)
    order by value desc,bucket) rows from allocation_rows group by dimension
), largest as (
  select to_jsonb(h) value from holdings h where allocation_value>0 order by allocation_value desc,subject_id limit 1
), smallest as (
  select to_jsonb(h) value from holdings h where allocation_value>0 order by allocation_value,subject_id limit 1
), account_exposure as (
  select fa.subject_id financial_account_id,account.legacy_wallet_id,fa.subject_name,
    fa.net_worth_value::numeric(20,2) account_value,
    coalesce(sum(a.allocation_value),0)::numeric(20,2) held_asset_value,
    (fa.net_worth_value+coalesce(sum(a.allocation_value),0))::numeric(20,2) total_exposure,
    count(a.subject_id)::integer held_asset_count
  from holdings fa join public.financial_accounts account on account.id=fa.subject_id
  left join holdings a on a.subject_type='asset' and a.custody_financial_account_id=fa.subject_id
  where fa.subject_type='financial_account'
  group by fa.subject_id,account.legacy_wallet_id,fa.subject_name,fa.net_worth_value
)
select jsonb_build_object(
  'summary',jsonb_build_object(
    'asOfDate',least(coalesce(p_as_of_date,current_date),current_date),'portfolioValue',t.portfolio_value,
    'assetRecordValue',t.asset_record_value,'financialAccountValue',t.financial_account_value,
    'totalAssets',t.total_assets,'totalLiabilities',t.total_liabilities,'netWorth',t.net_worth,
    'liquidAssets',t.liquid_assets,'illiquidAssets',t.illiquid_assets,'projectedNetWorth',t.projected_net_worth,
    'liquidityPercent',case when t.portfolio_value>0 then (t.liquid_assets/t.portfolio_value*100)::numeric(20,4) end,
    'concentrationIndex',c.concentration_index,
    'diversificationScore',case when c.concentration_index is null then null else (100-c.concentration_index)::numeric(20,4) end,
    'holdingCount',t.holding_count,'assetCount',t.asset_count,'liabilityCount',t.liability_count,
    'assetClassCount',t.asset_class_count,'missingValuationCount',t.missing_valuation_count,
    'largestHolding',(select value from largest),'smallestHolding',(select value from smallest),
    'calculationVersion','portfolio-v1','calculatedAt',now()
  ),
  'holdings',coalesce((select jsonb_agg(to_jsonb(h) order by h.allocation_value desc,h.subject_id) from holdings h),'[]'::jsonb),
  'allocations',jsonb_build_object(
    'assetClass',coalesce((select rows from allocation_json where dimension='asset_class'),'[]'::jsonb),
    'institution',coalesce((select rows from allocation_json where dimension='institution'),'[]'::jsonb),
    'currency',coalesce((select rows from allocation_json where dimension='currency'),'[]'::jsonb),
    'risk',coalesce((select rows from allocation_json where dimension='risk'),'[]'::jsonb),
    'liquidity',coalesce((select rows from allocation_json where dimension='liquidity'),'[]'::jsonb),
    'investmentType',coalesce((select rows from allocation_json where dimension='investment_type'),'[]'::jsonb),
    'sector',coalesce((select rows from allocation_json where dimension='sector'),'[]'::jsonb)
  ),
  'accountExposures',coalesce((select jsonb_agg(to_jsonb(e) order by e.total_exposure desc,e.financial_account_id) from account_exposure e),'[]'::jsonb)
)
from totals t cross join concentration c;
$$;

create or replace function public.canonical_portfolio_engine(p_as_of_date date default current_date)
returns jsonb language sql stable security definer set search_path=public as $$
  select public.canonical_portfolio_engine_for_user(
    public.performance_app_user_id(),
    p_as_of_date
  );
$$;

comment on function public.canonical_portfolio_engine(date) is
  'Single Portfolio and Net Worth API response with holdings, exposures, allocation dimensions, liquidity, and diversification.';

create table if not exists public.portfolio_daily_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  snapshot_date date not null,
  portfolio_value numeric(20,2) not null,
  total_assets numeric(20,2) not null,
  total_liabilities numeric(20,2) not null,
  net_worth numeric(20,2) not null,
  liquid_assets numeric(20,2) not null,
  illiquid_assets numeric(20,2) not null,
  projected_net_worth numeric(20,2) not null,
  diversification_score numeric(20,4),
  allocations jsonb not null,
  asset_mix jsonb not null,
  snapshot_hash text not null,
  calculation_version text not null default 'portfolio-v1',
  recorded_at timestamptz not null default timezone('utc',now()),
  constraint portfolio_snapshot_values_non_negative check(portfolio_value>=0 and total_assets>=0 and total_liabilities>=0 and liquid_assets>=0 and illiquid_assets>=0),
  constraint portfolio_snapshot_json_objects check(jsonb_typeof(allocations)='object' and jsonb_typeof(asset_mix)='array'),
  unique(user_id,snapshot_date,snapshot_hash)
);

create index if not exists idx_portfolio_daily_snapshots_history
  on public.portfolio_daily_snapshots(user_id,snapshot_date desc,recorded_at desc,id desc);

comment on table public.portfolio_daily_snapshots is
  'Immutable daily Portfolio, Net Worth, allocation, and Asset Mix observations; history selects the latest recorded observation per day.';

create or replace function public.protect_portfolio_daily_snapshot()
returns trigger language plpgsql set search_path=public as $$
begin
  if tg_op='DELETE' and current_setting('wealth_os.account_deletion',true)='on' then return old; end if;
  raise exception 'Portfolio daily snapshots are immutable';
end;
$$;

drop trigger if exists trg_portfolio_daily_snapshots_immutable on public.portfolio_daily_snapshots;
create trigger trg_portfolio_daily_snapshots_immutable before update or delete on public.portfolio_daily_snapshots
for each row execute function public.protect_portfolio_daily_snapshot();

create or replace function public.capture_daily_portfolio_snapshot(p_snapshot_date date default current_date)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_user uuid:=public.performance_app_user_id();v_date date:=least(coalesce(p_snapshot_date,current_date),current_date);
  v_engine jsonb;v_summary jsonb;v_hash text;v_id uuid;
begin
  v_engine:=public.canonical_portfolio_engine(v_date);v_summary:=v_engine->'summary';
  v_hash:=md5((v_summary-'calculatedAt')::text||(v_engine->'allocations')::text||(v_engine->'holdings')::text);
  insert into public.portfolio_daily_snapshots(user_id,snapshot_date,portfolio_value,total_assets,total_liabilities,
    net_worth,liquid_assets,illiquid_assets,projected_net_worth,diversification_score,allocations,asset_mix,snapshot_hash)
  values(v_user,v_date,(v_summary->>'portfolioValue')::numeric,(v_summary->>'totalAssets')::numeric,
    (v_summary->>'totalLiabilities')::numeric,(v_summary->>'netWorth')::numeric,(v_summary->>'liquidAssets')::numeric,
    (v_summary->>'illiquidAssets')::numeric,(v_summary->>'projectedNetWorth')::numeric,
    nullif(v_summary->>'diversificationScore','')::numeric,v_engine->'allocations',v_engine->'holdings',v_hash)
  on conflict(user_id,snapshot_date,snapshot_hash) do nothing returning id into v_id;
  if v_id is null then select id into v_id from public.portfolio_daily_snapshots
    where user_id=v_user and snapshot_date=v_date and snapshot_hash=v_hash limit 1; end if;
  return v_id;
end;
$$;

create or replace function public.canonical_net_worth_history(p_from_date date,p_to_date date)
returns table(snapshot_date date,portfolio_value numeric(20,2),total_assets numeric(20,2),total_liabilities numeric(20,2),
  net_worth numeric(20,2),liquid_assets numeric(20,2),illiquid_assets numeric(20,2),projected_net_worth numeric(20,2),
  diversification_score numeric(20,4),allocations jsonb,asset_mix jsonb,calculation_version text,recorded_at timestamptz)
language sql stable security definer set search_path=public as $$
select distinct on(s.snapshot_date) s.snapshot_date,s.portfolio_value,s.total_assets,s.total_liabilities,s.net_worth,
  s.liquid_assets,s.illiquid_assets,s.projected_net_worth,s.diversification_score,s.allocations,s.asset_mix,
  s.calculation_version,s.recorded_at
from public.portfolio_daily_snapshots s
where s.user_id=public.performance_app_user_id()
  and s.snapshot_date between least(coalesce(p_from_date,current_date),coalesce(p_to_date,current_date))
    and greatest(coalesce(p_from_date,current_date),coalesce(p_to_date,current_date))
order by s.snapshot_date,s.recorded_at desc,s.id desc;
$$;

-- Compatibility RPC delegates existing response fields to the new engine.
create or replace function public.current_net_worth()
returns table(current_cash numeric(18,2),current_asset_value numeric(18,2),current_net_worth numeric(18,2))
language sql stable security definer set search_path=public as $$
with h as (select * from public.canonical_portfolio_holdings(current_date))
select coalesce(sum(net_worth_value) filter(where subject_type='financial_account'),0)::numeric(18,2),
  coalesce(sum(net_worth_value) filter(where subject_type='asset'),0)::numeric(18,2),
  coalesce(sum(net_worth_value),0)::numeric(18,2) from h;
$$;

-- Position allocation now uses the complete Portfolio Engine denominator.
create or replace view public.position_snapshot with (security_invoker=true) as
with perf as (select * from public.canonical_performance_snapshot(current_date) where subject_type='asset'),
portfolio as (select * from public.canonical_portfolio_holdings(current_date) where position_id is not null)
select p.id position_id,p.user_id,p.instrument_id,p.legacy_asset_id,p.financial_account_id,
  i.instrument_type_code,i.name instrument_name,i.symbol,i.exchange_code,i.currency_code,
  p.cost_basis_method,p.quantity,p.cost_basis,p.total_invested_cost,p.average_cost,p.market_price,
  cp.current_value::numeric(20,2) market_value,cp.unrealized_gain::numeric(20,2) current_profit,
  cp.raw_roi::numeric current_roi,cp.realized_gain::numeric(20,2) realized_gain,
  cp.raw_profit::numeric(20,2) total_profit,ph.allocation_percent::numeric allocation_percent,
  p.status,p.data_quality_status,p.opened_on,p.closed_on,p.created_at,p.updated_at,
  cp.performance_status,cp.calculation_version,cp.calculated_at
from public.positions p join public.instruments i on i.id=p.instrument_id
join perf cp on cp.asset_id=p.legacy_asset_id left join portfolio ph on ph.position_id=p.id;

alter table public.portfolio_classification_rules enable row level security;
alter table public.portfolio_daily_snapshots enable row level security;
drop policy if exists portfolio_classification_rules_read on public.portfolio_classification_rules;
drop policy if exists portfolio_daily_snapshots_read_own on public.portfolio_daily_snapshots;
create policy portfolio_classification_rules_read on public.portfolio_classification_rules for select to authenticated using(true);
create policy portfolio_daily_snapshots_read_own on public.portfolio_daily_snapshots for select to authenticated
  using(user_id=public.current_app_user_id());

revoke all on function public.canonical_portfolio_holdings(date) from public;
revoke all on function public.canonical_portfolio_holdings_for_user(uuid,date) from public;
revoke all on function public.canonical_portfolio_holdings_for_user(uuid,date) from anon;
revoke all on function public.canonical_portfolio_holdings_for_user(uuid,date) from authenticated;
revoke all on function public.canonical_portfolio_engine(date) from public;
revoke all on function public.canonical_portfolio_engine_for_user(uuid,date) from public;
revoke all on function public.canonical_portfolio_engine_for_user(uuid,date) from anon;
revoke all on function public.canonical_portfolio_engine_for_user(uuid,date) from authenticated;
revoke all on function public.capture_daily_portfolio_snapshot(date) from public;
revoke all on function public.canonical_net_worth_history(date,date) from public;
revoke all on function public.protect_portfolio_daily_snapshot() from public;
revoke all on function public.current_net_worth() from public;
grant execute on function public.canonical_portfolio_holdings(date) to authenticated;
grant execute on function public.canonical_portfolio_engine(date) to authenticated;
grant execute on function public.capture_daily_portfolio_snapshot(date) to authenticated;
grant execute on function public.canonical_net_worth_history(date,date) to authenticated;
grant execute on function public.current_net_worth() to authenticated;
grant select on public.portfolio_classification_rules,public.portfolio_daily_snapshots,public.position_snapshot to authenticated;

do $$
begin
  if exists(
    (select user_id,account_value,asset_value from sprint_6_value_baseline
     except
     select u.id,
       coalesce((select sum(case when c.balance_nature='liability' then -abs(c.current_value) else c.current_value end)
         from public.canonical_financial_account_valuations c where c.user_id=u.id and c.status<>'archived'),0)::numeric(20,2),
       coalesce((select sum(case when at.code='loan_taken' then -abs(coalesce(v.value,a.current_value)) else coalesce(v.value,a.current_value) end)
         from public.assets a left join public.asset_types at on at.id=a.asset_type_id
         left join public.current_valuation_selections s on s.asset_id=a.id left join public.valuations v on v.id=s.valuation_id
         where a.user_id=u.id and a.status::text not in ('archived','sold','closed')),0)::numeric(20,2)
     from public.users u)
    union all
    (select u.id,
       coalesce((select sum(case when c.balance_nature='liability' then -abs(c.current_value) else c.current_value end)
         from public.canonical_financial_account_valuations c where c.user_id=u.id and c.status<>'archived'),0)::numeric(20,2),
       coalesce((select sum(case when at.code='loan_taken' then -abs(coalesce(v.value,a.current_value)) else coalesce(v.value,a.current_value) end)
         from public.assets a left join public.asset_types at on at.id=a.asset_type_id
         left join public.current_valuation_selections s on s.asset_id=a.id left join public.valuations v on v.id=s.valuation_id
         where a.user_id=u.id and a.status::text not in ('archived','sold','closed')),0)::numeric(20,2)
     from public.users u
     except select user_id,account_value,asset_value from sprint_6_value_baseline)
  ) then raise exception 'Sprint 6 changed an existing Portfolio or Net Worth value; transaction rolled back'; end if;
end;
$$;

commit;
