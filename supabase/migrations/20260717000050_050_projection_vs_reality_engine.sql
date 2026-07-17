begin;

create table if not exists public.financial_product_assumption_versions (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.contracts(id) on delete restrict,
  user_id uuid not null references public.users(id) on delete restrict,
  version_number integer not null check (version_number > 0),
  effective_from date not null,
  assumptions jsonb not null check (jsonb_typeof(assumptions) = 'object'),
  reason text not null,
  created_at timestamptz not null default timezone('utc', now()),
  unique(contract_id, version_number)
);

create table if not exists public.financial_product_events (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.contracts(id) on delete restrict,
  user_id uuid not null references public.users(id) on delete restrict,
  schedule_entry_id uuid references public.contract_schedule_entries(id) on delete restrict,
  transaction_id uuid references public.transactions(id) on delete restrict,
  event_type text not null check (event_type in (
    'deposit_paid','deposit_partial','deposit_missed','deposit_late','penalty',
    'interest_change','tax','fee','early_closure','maturity','assumption_change'
  )),
  effective_date date not null,
  amount numeric(18,2),
  rate numeric(9,4),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  notes text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_financial_product_events_contract
  on public.financial_product_events(contract_id, effective_date, created_at);

create table if not exists public.financial_product_projection_snapshots (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.contracts(id) on delete restrict,
  user_id uuid not null references public.users(id) on delete restrict,
  assumption_version_id uuid not null references public.financial_product_assumption_versions(id) on delete restrict,
  source_event_id uuid references public.financial_product_events(id) on delete restrict,
  calculated_at timestamptz not null default timezone('utc', now()),
  as_of_date date not null,
  expected_maturity_value numeric(18,2) not null,
  current_projection numeric(18,2) not null,
  actual_projection numeric(18,2) not null,
  difference_amount numeric(18,2) not null,
  projection_accuracy numeric(7,4) not null check (projection_accuracy between 0 and 100),
  deposit_health_score numeric(7,4) not null check (deposit_health_score between 0 and 100),
  missed_deposit_count integer not null check (missed_deposit_count >= 0),
  early_closure_impact numeric(18,2) not null default 0,
  future_wealth_impact numeric(18,2) not null default 0,
  projected_components jsonb not null default '{}'::jsonb,
  actual_components jsonb not null default '{}'::jsonb
);

create index if not exists idx_product_projection_snapshots_latest
  on public.financial_product_projection_snapshots(contract_id, calculated_at desc, id desc);

create or replace function public.prevent_financial_product_history_mutation()
returns trigger language plpgsql set search_path = public as $$
begin
  raise exception '% is immutable; append a new history row', tg_table_name;
end;
$$;

drop trigger if exists trg_assumption_versions_immutable on public.financial_product_assumption_versions;
create trigger trg_assumption_versions_immutable before update or delete on public.financial_product_assumption_versions
for each row execute function public.prevent_financial_product_history_mutation();
drop trigger if exists trg_product_events_immutable on public.financial_product_events;
create trigger trg_product_events_immutable before update or delete on public.financial_product_events
for each row execute function public.prevent_financial_product_history_mutation();
drop trigger if exists trg_projection_snapshots_immutable on public.financial_product_projection_snapshots;
create trigger trg_projection_snapshots_immutable before update or delete on public.financial_product_projection_snapshots
for each row execute function public.prevent_financial_product_history_mutation();

alter table public.financial_product_assumption_versions enable row level security;
alter table public.financial_product_events enable row level security;
alter table public.financial_product_projection_snapshots enable row level security;

create policy assumption_versions_select_own on public.financial_product_assumption_versions
for select to authenticated using (user_id = public.current_app_user_id());
create policy product_events_select_own on public.financial_product_events
for select to authenticated using (user_id = public.current_app_user_id());
create policy projection_snapshots_select_own on public.financial_product_projection_snapshots
for select to authenticated using (user_id = public.current_app_user_id());

create or replace function public.append_financial_product_projection_snapshot(
  p_contract_id uuid, p_source_event_id uuid default null, p_as_of_date date default current_date
)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_user_id uuid := public.current_app_user_id();
  v_contract public.contracts%rowtype;
  v_type text;
  v_assumption_id uuid;
  v_expected numeric(18,2);
  v_current numeric(18,2);
  v_actual numeric(18,2);
  v_difference numeric(18,2);
  v_accuracy numeric(7,4);
  v_health numeric(7,4);
  v_missed integer;
  v_due integer;
  v_healthy integer;
  v_remaining numeric(18,2);
  v_penalties numeric(18,2);
  v_closure_impact numeric(18,2);
  v_snapshot_id uuid;
begin
  select c.* into v_contract from public.contracts c
  join public.contract_types ct on ct.id=c.contract_type_id
  where c.id=p_contract_id and c.user_id=v_user_id and ct.code in ('dps','fixed_deposit');
  if not found then raise exception 'Financial product not found'; end if;

  select ct.code into v_type
  from public.contract_types ct
  where ct.id=v_contract.contract_type_id;

  select id into v_assumption_id from public.financial_product_assumption_versions
  where contract_id=p_contract_id order by version_number desc limit 1;
  if v_assumption_id is null then
    insert into public.financial_product_assumption_versions(
      contract_id,user_id,version_number,effective_from,assumptions,reason
    ) values (
      p_contract_id,v_user_id,1,v_contract.start_date,
      jsonb_build_object('expectedMaturityValue',v_contract.expected_maturity_amount,
        'expectedProfitAmount',v_contract.expected_profit_amount,'maturityDate',v_contract.maturity_date,
        'productType',v_type),'Original contract assumptions'
    ) returning id into v_assumption_id;
  end if;

  v_expected := coalesce(v_contract.expected_maturity_amount,0);
  select count(*) filter(where due_date<=p_as_of_date),
         count(*) filter(where due_date<=p_as_of_date and settlement_status in ('paid','late','assumed_paid')),
         count(*) filter(where due_date<p_as_of_date and settlement_status in ('pending','missed')),
         coalesce(sum(deposit_amount) filter(where due_date>p_as_of_date and settlement_status not in ('cancelled','waived')),0)
  into v_due,v_healthy,v_missed,v_remaining
  from public.contract_schedule_entries where contract_id=p_contract_id and cash_flow_type='installment';
  select coalesce(sum(amount) filter(where event_type in ('penalty','tax','fee')),0),
         coalesce(sum(amount-v_expected) filter(where event_type='early_closure'),0)
  into v_penalties,v_closure_impact from public.financial_product_events where contract_id=p_contract_id;

  v_health := case when v_due=0 then 100 else greatest(0,least(100,100.0*v_healthy/v_due)) end;
  v_current := case when v_contract.maturity_date<=v_contract.start_date then v_expected else
    round(v_expected * greatest(0,least(1,(p_as_of_date-v_contract.start_date)::numeric/(v_contract.maturity_date-v_contract.start_date))),2) end;
  v_actual := greatest(0,round(coalesce(v_contract.native_current_value,0)+v_remaining+
    coalesce(v_contract.expected_profit_amount,0)*(v_health/100)-v_penalties,2));
  if v_type='fixed_deposit' then v_actual := greatest(0,v_expected-v_penalties); end if;
  v_difference := v_actual-v_expected;
  v_accuracy := case when v_expected=0 then 100 else greatest(0,least(100,100-(abs(v_difference)/v_expected*100))) end;

  insert into public.financial_product_projection_snapshots(
    contract_id,user_id,assumption_version_id,source_event_id,as_of_date,
    expected_maturity_value,current_projection,actual_projection,difference_amount,
    projection_accuracy,deposit_health_score,missed_deposit_count,early_closure_impact,
    future_wealth_impact,projected_components,actual_components
  ) values (
    p_contract_id,v_user_id,v_assumption_id,p_source_event_id,p_as_of_date,
    v_expected,v_current,v_actual,v_difference,v_accuracy,v_health,v_missed,v_closure_impact,
    v_actual-coalesce(v_contract.native_current_value,0),
    jsonb_build_object('expectedProfit',v_contract.expected_profit_amount,'maturityDate',v_contract.maturity_date),
    jsonb_build_object('currentValue',v_contract.native_current_value,'remainingDeposits',v_remaining,'deductions',v_penalties)
  ) returning id into v_snapshot_id;
  return v_snapshot_id;
end;
$$;

create or replace function public.record_financial_product_event(p_event jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_user_id uuid:=public.current_app_user_id(); v_event_id uuid; v_contract_id uuid;
begin
  v_contract_id := (p_event->>'contractId')::uuid;
  if not exists(select 1 from public.contracts where id=v_contract_id and user_id=v_user_id) then raise exception 'Financial product not found'; end if;
  insert into public.financial_product_events(contract_id,user_id,schedule_entry_id,transaction_id,event_type,effective_date,amount,rate,metadata,notes)
  values(v_contract_id,v_user_id,nullif(p_event->>'scheduleEntryId','')::uuid,nullif(p_event->>'transactionId','')::uuid,
    p_event->>'eventType',(p_event->>'effectiveDate')::date,nullif(p_event->>'amount','')::numeric,
    nullif(p_event->>'rate','')::numeric,coalesce(p_event->'metadata','{}'::jsonb),nullif(trim(p_event->>'notes'),''))
  returning id into v_event_id;
  if p_event->>'eventType'='assumption_change' then
    insert into public.financial_product_assumption_versions(contract_id,user_id,version_number,effective_from,assumptions,reason)
    select v_contract_id,v_user_id,coalesce(max(version_number),0)+1,(p_event->>'effectiveDate')::date,
      coalesce(p_event->'metadata','{}'::jsonb),coalesce(nullif(trim(p_event->>'notes'),''),'Assumptions changed')
    from public.financial_product_assumption_versions where contract_id=v_contract_id;
  end if;
  perform public.append_financial_product_projection_snapshot(v_contract_id,v_event_id,(p_event->>'effectiveDate')::date);
  return v_event_id;
end;
$$;

create or replace function public.capture_financial_product_deposit_event()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_event_id uuid; v_planned numeric(18,2);
begin
  select deposit_amount into v_planned from public.contract_schedule_entries where id=new.schedule_entry_id;
  insert into public.financial_product_events(
    contract_id,user_id,schedule_entry_id,transaction_id,event_type,effective_date,amount,metadata,notes
  ) values (
    new.contract_id,new.user_id,new.schedule_entry_id,new.transaction_id,
    case when new.status='late' then 'deposit_late' when new.amount<coalesce(v_planned,new.amount) then 'deposit_partial' else 'deposit_paid' end,
    new.deposited_on,new.amount,jsonb_build_object('recordedStatus',new.status,'plannedAmount',v_planned),new.notes
  ) returning id into v_event_id;
  perform public.append_financial_product_projection_snapshot(new.contract_id,v_event_id,new.deposited_on);
  return new;
end;
$$;
drop trigger if exists trg_capture_financial_product_deposit_event on public.contract_deposit_events;
create trigger trg_capture_financial_product_deposit_event after insert on public.contract_deposit_events
for each row execute function public.capture_financial_product_deposit_event();

create or replace function public.snapshot_new_financial_product()
returns trigger language plpgsql security definer set search_path=public as $$
begin perform public.append_financial_product_projection_snapshot(new.id,null,new.start_date); return null; end;
$$;
drop trigger if exists trg_snapshot_new_financial_product on public.contracts;
create constraint trigger trg_snapshot_new_financial_product after insert on public.contracts
deferrable initially deferred for each row execute function public.snapshot_new_financial_product();

create or replace view public.current_financial_product_projection with (security_invoker=true) as
select distinct on (s.contract_id) s.* from public.financial_product_projection_snapshots s
order by s.contract_id,s.calculated_at desc,s.id desc;

revoke all on function public.append_financial_product_projection_snapshot(uuid,uuid,date) from public;
revoke all on function public.record_financial_product_event(jsonb) from public;
revoke all on function public.capture_financial_product_deposit_event() from public;
revoke all on function public.snapshot_new_financial_product() from public;
grant execute on function public.append_financial_product_projection_snapshot(uuid,uuid,date) to authenticated;
grant execute on function public.record_financial_product_event(jsonb) to authenticated;
grant execute on function public.append_financial_product_projection_snapshot(uuid,uuid,date) to service_role;
grant execute on function public.record_financial_product_event(jsonb) to service_role;
grant select on public.financial_product_assumption_versions,public.financial_product_events,
  public.financial_product_projection_snapshots,public.current_financial_product_projection to authenticated;

commit;
