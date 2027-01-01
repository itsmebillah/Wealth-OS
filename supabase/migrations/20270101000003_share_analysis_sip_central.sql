-- Wealth OS: share analysis + SIP + central server price update.
-- 1) central_market_prices: ONE central price list for every user. Users can
--    only read it; prices are written centrally (service_role / admin job),
--    never by a normal user account.
-- 2) apply_central_market_prices(): copies central prices into the caller's
--    own open positions (symbol + exchange + currency match) through the
--    existing canonical update_position_market_price() accounting path.
-- 3) user_analysis_settings: the analysis profile each user selects
--    (conservative / balanced / growth / income). Own row only.
-- 4) sip_plans + sip_installments: per-user SIP (systematic investment plan)
--    schedules and their recorded installments. Own rows only.
-- The analysis feature itself is turned on/off in Settings > Feature
-- Management (user_feature_preferences key 'shareAnalysis' / 'sip');
-- turning it off only hides it, no data is deleted.
begin;

create table if not exists public.central_market_prices (
  id uuid primary key default gen_random_uuid(),
  symbol text not null check (length(trim(symbol)) between 1 and 40),
  exchange_code text not null default '',
  instrument_type_code text not null default 'stock',
  currency_code text not null default 'BDT' check (currency_code ~ '^[A-Z]{3}$'),
  price numeric(28,12) not null check (price > 0),
  as_of date not null default current_date,
  source text not null default 'central',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);
create unique index if not exists uq_central_market_prices_identity
  on public.central_market_prices
  (upper(symbol), exchange_code, instrument_type_code, currency_code);
create index if not exists idx_central_market_prices_symbol
  on public.central_market_prices(upper(symbol));

create table if not exists public.user_analysis_settings (
  user_id uuid primary key references public.users(id) on delete cascade,
  profile_key text not null default 'balanced'
    check (profile_key in ('conservative','balanced','growth','income')),
  target_equity_percent numeric(5,2)
    check (target_equity_percent is null
           or target_equity_percent between 0 and 100),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.sip_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  position_id uuid references public.positions(id) on delete set null,
  symbol text not null check (length(trim(symbol)) between 1 and 40),
  name text not null default '',
  instrument_type_code text not null default 'stock',
  amount numeric(20,2) not null check (amount > 0),
  frequency text not null default 'monthly'
    check (frequency in ('weekly','monthly','quarterly')),
  start_date date not null default current_date,
  end_date date,
  next_due_date date not null default current_date,
  status text not null default 'active'
    check (status in ('active','paused','completed','cancelled')),
  note text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint sip_plans_date_order check (end_date is null or end_date >= start_date)
);
create index if not exists idx_sip_plans_user_due
  on public.sip_plans(user_id, status, next_due_date);

create table if not exists public.sip_installments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  plan_id uuid not null references public.sip_plans(id) on delete cascade,
  due_date date not null,
  paid_date date,
  amount numeric(20,2) not null check (amount > 0),
  price numeric(28,12) check (price is null or price > 0),
  quantity numeric(28,12) check (quantity is null or quantity >= 0),
  status text not null default 'recorded'
    check (status in ('recorded','skipped')),
  note text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  unique (plan_id, due_date)
);
create index if not exists idx_sip_installments_user
  on public.sip_installments(user_id, due_date desc);

drop trigger if exists trg_central_prices_updated_at on public.central_market_prices;
create trigger trg_central_prices_updated_at before update on public.central_market_prices
  for each row execute function public.set_updated_at();
drop trigger if exists trg_analysis_settings_updated_at on public.user_analysis_settings;
create trigger trg_analysis_settings_updated_at before update on public.user_analysis_settings
  for each row execute function public.set_updated_at();
drop trigger if exists trg_sip_plans_updated_at on public.sip_plans;
create trigger trg_sip_plans_updated_at before update on public.sip_plans
  for each row execute function public.set_updated_at();

alter table public.central_market_prices enable row level security;
alter table public.user_analysis_settings enable row level security;
alter table public.sip_plans enable row level security;
alter table public.sip_installments enable row level security;

-- Central prices: every signed-in user reads the same list; no user writes.
drop policy if exists central_prices_read on public.central_market_prices;
create policy central_prices_read on public.central_market_prices
  for select to authenticated using (true);

drop policy if exists analysis_settings_own on public.user_analysis_settings;
create policy analysis_settings_own on public.user_analysis_settings
  for all to authenticated
  using (user_id = public.current_app_user_id())
  with check (user_id = public.current_app_user_id());

drop policy if exists sip_plans_own on public.sip_plans;
create policy sip_plans_own on public.sip_plans
  for all to authenticated
  using (user_id = public.current_app_user_id())
  with check (user_id = public.current_app_user_id());

drop policy if exists sip_installments_own on public.sip_installments;
create policy sip_installments_own on public.sip_installments
  for all to authenticated
  using (user_id = public.current_app_user_id())
  with check (user_id = public.current_app_user_id());

revoke all on public.central_market_prices, public.user_analysis_settings,
  public.sip_plans, public.sip_installments from anon;
grant select on public.central_market_prices to authenticated;
grant select, insert, update, delete
  on public.central_market_prices to service_role;
grant select, insert, update, delete
  on public.user_analysis_settings, public.sip_plans, public.sip_installments
  to authenticated;

-- Copy central prices into the caller's own open positions. A position is
-- skipped (not failed) when the central price is unchanged, older than the
-- latest recorded valuation, or has no central match.
create or replace function public.apply_central_market_prices()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := public.current_app_user_id();
  v_updated integer := 0;
  v_skipped integer := 0;
  v_as_of date;
  r record;
begin
  if v_user_id is null then
    raise exception 'Authenticated application user is required';
  end if;
  select max(as_of) into v_as_of from public.central_market_prices;
  for r in
    select p.id as position_id, c.price, c.as_of,
           (select max(v.valuation_date) from public.position_valuations v
             where v.position_id = p.id) as latest_valuation
    from public.positions p
    join public.instruments i on i.id = p.instrument_id
    join public.central_market_prices c
      on upper(c.symbol) = upper(i.symbol)
     and c.currency_code = i.currency_code
     and (c.exchange_code = '' or coalesce(i.exchange_code,'') = ''
          or upper(c.exchange_code) = upper(i.exchange_code))
    where p.user_id = v_user_id
      and p.status = 'open'
      and p.data_quality_status = 'complete'
  loop
    if r.latest_valuation is not null and r.as_of < r.latest_valuation then
      v_skipped := v_skipped + 1;
      continue;
    end if;
    perform public.update_position_market_price(
      r.position_id, r.price, greatest(r.as_of, coalesce(r.latest_valuation, r.as_of)));
    update public.position_valuations
       set source_label = 'Central server'
     where id = (select v.id from public.position_valuations v
                  where v.position_id = r.position_id and v.user_id = v_user_id
                  order by v.created_at desc limit 1);
    v_updated := v_updated + 1;
  end loop;
  return jsonb_build_object(
    'updated', v_updated, 'skipped', v_skipped, 'centralAsOf', v_as_of);
end;
$$;

-- Record (or skip) the next due SIP installment and advance the schedule.
-- Quantity is amount / price when a price is given. This records the SIP
-- installment; the share purchase itself stays in the normal Buy flow.
create or replace function public.record_sip_installment(
  p_plan_id uuid,
  p_price numeric default null,
  p_paid_date date default current_date,
  p_skip boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := public.current_app_user_id();
  v_plan public.sip_plans%rowtype;
  v_next date;
  v_status text;
begin
  if v_user_id is null then
    raise exception 'Authenticated application user is required';
  end if;
  if p_price is not null and p_price <= 0 then
    raise exception 'Price must be greater than zero';
  end if;
  select * into v_plan from public.sip_plans
   where id = p_plan_id and user_id = v_user_id and status = 'active'
   for update;
  if not found then raise exception 'Active SIP plan not found'; end if;

  insert into public.sip_installments
    (user_id, plan_id, due_date, paid_date, amount, price, quantity, status)
  values (
    v_user_id, v_plan.id, v_plan.next_due_date,
    case when p_skip then null else coalesce(p_paid_date, current_date) end,
    v_plan.amount, p_price,
    case when p_price is null or p_skip then null
         else round(v_plan.amount / p_price, 12) end,
    case when p_skip then 'skipped' else 'recorded' end)
  on conflict (plan_id, due_date) do nothing;
  if not found then
    raise exception 'This SIP installment is already recorded';
  end if;

  v_next := (v_plan.next_due_date + case v_plan.frequency
    when 'weekly' then interval '7 days'
    when 'quarterly' then interval '3 months'
    else interval '1 month' end)::date;
  v_status := case when v_plan.end_date is not null and v_next > v_plan.end_date
                   then 'completed' else 'active' end;
  update public.sip_plans
     set next_due_date = v_next, status = v_status
   where id = v_plan.id;
  return jsonb_build_object(
    'planId', v_plan.id, 'dueDate', v_plan.next_due_date,
    'nextDueDate', v_next, 'status', v_status);
end;
$$;

revoke all on function public.apply_central_market_prices() from public, anon;
revoke all on function public.record_sip_installment(uuid, numeric, date, boolean)
  from public, anon;
grant execute on function public.apply_central_market_prices() to authenticated;
grant execute on function public.record_sip_installment(uuid, numeric, date, boolean)
  to authenticated;

commit;
