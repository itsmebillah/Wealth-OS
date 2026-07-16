begin;

alter table public.contract_deposit_events
  drop constraint if exists contract_deposit_events_schedule_entry_id_key;

create index if not exists idx_contract_deposit_events_schedule
  on public.contract_deposit_events(schedule_entry_id, deposited_on, created_at);

create or replace function public.capture_financial_product_deposit_event()
returns trigger language plpgsql security definer set search_path=public as $$
declare
  v_event_id uuid;
  v_planned numeric(18,2);
  v_total numeric(18,2);
  v_event_type text;
  v_settlement_status text;
begin
  select deposit_amount into v_planned from public.contract_schedule_entries where id=new.schedule_entry_id;
  select coalesce(sum(amount),0) into v_total from public.contract_deposit_events where schedule_entry_id=new.schedule_entry_id;
  v_event_type := case
    when v_total < coalesce(v_planned,v_total) then 'deposit_partial'
    when new.status='late' then 'deposit_late'
    else 'deposit_paid' end;
  v_settlement_status := case
    when v_total < coalesce(v_planned,v_total) then 'pending'
    when new.status='late' then 'late'
    else 'paid' end;

  update public.contract_schedule_entries
  set settlement_status=v_settlement_status,
      status=case when v_settlement_status='pending' then 'planned' else 'settled' end,
      settled_amount=v_total,
      settled_on=case when v_settlement_status='pending' then null else new.deposited_on end
  where id=new.schedule_entry_id;

  insert into public.financial_product_events(
    contract_id,user_id,schedule_entry_id,transaction_id,event_type,effective_date,amount,metadata,notes
  ) values (
    new.contract_id,new.user_id,new.schedule_entry_id,new.transaction_id,v_event_type,
    new.deposited_on,new.amount,jsonb_build_object('recordedStatus',new.status,
      'plannedAmount',v_planned,'cumulativeAmount',v_total,'remainingAmount',greatest(0,coalesce(v_planned,0)-v_total)),new.notes
  ) returning id into v_event_id;
  return new;
end;
$$;

create or replace function public.snapshot_financial_product_deposit_event()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_event_id uuid;
begin
  select id into v_event_id from public.financial_product_events
  where transaction_id=new.transaction_id order by created_at desc limit 1;
  perform public.append_financial_product_projection_snapshot(new.contract_id,v_event_id,new.deposited_on);
  return null;
end;
$$;

drop trigger if exists trg_snapshot_financial_product_deposit_event on public.contract_deposit_events;
create constraint trigger trg_snapshot_financial_product_deposit_event
after insert on public.contract_deposit_events deferrable initially deferred
for each row execute function public.snapshot_financial_product_deposit_event();

create or replace function public.capture_financial_product_closure_event()
returns trigger language plpgsql security definer set search_path=public as $$
declare
  v_user_id uuid; v_event_id uuid; v_assumption_id uuid; v_expected numeric(18,2);
  v_health numeric(7,4):=100; v_missed integer:=0; v_accuracy numeric(7,4);
begin
  if new.valuation_type<>'closure_value' then return new; end if;
  select user_id,expected_maturity_amount into v_user_id,v_expected from public.contracts where id=new.contract_id;
  select id into v_assumption_id from public.financial_product_assumption_versions
  where contract_id=new.contract_id order by version_number desc limit 1;
  if v_assumption_id is null then
    insert into public.financial_product_assumption_versions(
      contract_id,user_id,version_number,effective_from,assumptions,reason
    ) select id,user_id,1,start_date,jsonb_build_object('expectedMaturityValue',expected_maturity_amount,
      'maturityDate',maturity_date),'Original contract assumptions'
      from public.contracts where id=new.contract_id returning id into v_assumption_id;
  end if;
  select deposit_health_score,missed_deposit_count into v_health,v_missed
  from public.financial_product_projection_snapshots where contract_id=new.contract_id
  order by calculated_at desc,id desc limit 1;
  insert into public.financial_product_events(
    contract_id,user_id,event_type,effective_date,amount,metadata,notes
  ) values (
    new.contract_id,v_user_id,'early_closure',new.valuation_date,new.carrying_value,
    jsonb_build_object('valuationId',new.id,'source',new.source),new.notes
  ) returning id into v_event_id;
  v_accuracy:=case when coalesce(v_expected,0)=0 then 100 else greatest(0,least(100,
    100-abs(new.carrying_value-v_expected)/v_expected*100)) end;
  insert into public.financial_product_projection_snapshots(
    contract_id,user_id,assumption_version_id,source_event_id,as_of_date,
    expected_maturity_value,current_projection,actual_projection,difference_amount,
    projection_accuracy,deposit_health_score,missed_deposit_count,early_closure_impact,
    future_wealth_impact,projected_components,actual_components
  ) values (
    new.contract_id,v_user_id,v_assumption_id,v_event_id,new.valuation_date,
    coalesce(v_expected,0),new.carrying_value,new.carrying_value,new.carrying_value-coalesce(v_expected,0),
    v_accuracy,coalesce(v_health,100),coalesce(v_missed,0),new.carrying_value-coalesce(v_expected,0),
    0,jsonb_build_object('expectedMaturityValue',v_expected),
    jsonb_build_object('closureValue',new.carrying_value,'closureDate',new.valuation_date)
  );
  return new;
end;
$$;

drop trigger if exists trg_capture_financial_product_closure_event on public.contract_valuations;
create trigger trg_capture_financial_product_closure_event after insert on public.contract_valuations
for each row execute function public.capture_financial_product_closure_event();

revoke all on function public.capture_financial_product_deposit_event() from public;
revoke all on function public.snapshot_financial_product_deposit_event() from public;
revoke all on function public.capture_financial_product_closure_event() from public;

commit;
