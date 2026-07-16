begin;

create table if not exists public.financial_product_drafts (
  contract_id uuid primary key references public.contracts(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  wizard_step integer not null default 1 check (wizard_step between 1 and 5),
  draft_payload jsonb not null default '{}'::jsonb check (jsonb_typeof(draft_payload)='object'),
  created_at timestamptz not null default timezone('utc',now()),
  updated_at timestamptz not null default timezone('utc',now())
);
create trigger trg_financial_product_drafts_updated_at before update on public.financial_product_drafts
for each row execute function public.set_updated_at();

create table if not exists public.financial_product_timeline (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.contracts(id) on delete restrict,
  user_id uuid not null references public.users(id) on delete restrict,
  actor_auth_user_id uuid,
  activity_type text not null check(activity_type in ('created','edited','deposit','interest','renewal','matured','closed','archived','attachment')),
  effective_at timestamptz not null default timezone('utc',now()),
  title text not null,
  details jsonb not null default '{}'::jsonb check(jsonb_typeof(details)='object'),
  created_at timestamptz not null default timezone('utc',now())
);
create index if not exists idx_product_timeline_contract on public.financial_product_timeline(contract_id,effective_at desc,id desc);

create table if not exists public.financial_product_audit_log (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.contracts(id) on delete restrict,
  user_id uuid not null references public.users(id) on delete restrict,
  actor_auth_user_id uuid,
  action text not null check(action in ('create','edit','draft_save','duplicate','archive','attach','event')),
  occurred_at timestamptz not null default timezone('utc',now()),
  changed_fields text[] not null default '{}',
  before_state jsonb,
  after_state jsonb,
  metadata jsonb not null default '{}'::jsonb
);
create index if not exists idx_product_audit_contract on public.financial_product_audit_log(contract_id,occurred_at desc,id desc);

alter table public.contract_documents add column if not exists document_type text not null default 'receipt';
alter table public.contract_documents drop constraint if exists contract_documents_type_valid;
alter table public.contract_documents add constraint contract_documents_type_valid
check(document_type in ('pdf','image','certificate','nominee_document','receipt'));

alter table public.financial_product_drafts enable row level security;
alter table public.financial_product_timeline enable row level security;
alter table public.financial_product_audit_log enable row level security;
create policy product_drafts_select_own on public.financial_product_drafts for select to authenticated using(user_id=public.current_app_user_id());
create policy product_timeline_select_own on public.financial_product_timeline for select to authenticated using(user_id=public.current_app_user_id());
create policy product_audit_select_own on public.financial_product_audit_log for select to authenticated using(user_id=public.current_app_user_id());

create or replace function public.prevent_financial_product_crud_history_mutation()
returns trigger language plpgsql set search_path=public as $$ begin raise exception '% is immutable',tg_table_name; end; $$;
create trigger trg_product_timeline_immutable before update or delete on public.financial_product_timeline
for each row execute function public.prevent_financial_product_crud_history_mutation();
create trigger trg_product_audit_immutable before update or delete on public.financial_product_audit_log
for each row execute function public.prevent_financial_product_crud_history_mutation();

create or replace function public.capture_contract_create_audit()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if exists(select 1 from public.contract_types where id=new.contract_type_id and code in ('dps','fixed_deposit')) then
    insert into public.financial_product_timeline(contract_id,user_id,actor_auth_user_id,activity_type,title,details)
    values(new.id,new.user_id,auth.uid(),'created',case when new.status='draft' then 'Draft created' else 'Product created' end,'{}');
    insert into public.financial_product_audit_log(contract_id,user_id,actor_auth_user_id,action,changed_fields,after_state)
    values(new.id,new.user_id,auth.uid(),'create',array['contract'],to_jsonb(new));
  end if;
  return new;
end; $$;
create trigger trg_contract_create_audit after insert on public.contracts for each row execute function public.capture_contract_create_audit();

create or replace function public.save_financial_product_draft(p_product jsonb,p_contract_id uuid default null,p_wizard_step integer default 1)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_user_id uuid:=public.current_app_user_id(); v_contract_id uuid:=p_contract_id; v_type_id uuid; v_name text;
begin
  if v_user_id is null then raise exception 'Authenticated application user is required'; end if;
  if p_wizard_step not between 1 and 5 then raise exception 'Wizard step is invalid'; end if;
  select id into v_type_id from public.contract_types where code=lower(coalesce(p_product->>'contractType','')) and code in ('dps','fixed_deposit');
  if v_type_id is null then raise exception 'DPS or Fixed Deposit type is required'; end if;
  v_name:=coalesce(nullif(trim(p_product->>'name'),''),'Untitled '||case when p_product->>'contractType'='dps' then 'DPS' else 'Fixed Deposit' end||' Draft');
  if v_contract_id is null then
    insert into public.contracts(user_id,contract_type_id,name,status,data_quality_status,institution_name,notes)
    values(v_user_id,v_type_id,v_name,'draft','complete',nullif(trim(p_product->>'institutionName'),''),nullif(trim(p_product->>'notes'),''))
    returning id into v_contract_id;
  else
    if not exists(select 1 from public.contracts where id=v_contract_id and user_id=v_user_id and status='draft') then raise exception 'Draft not found'; end if;
    update public.contracts set name=v_name,institution_name=nullif(trim(p_product->>'institutionName'),''),notes=nullif(trim(p_product->>'notes'),'') where id=v_contract_id;
  end if;
  insert into public.financial_product_drafts(contract_id,user_id,wizard_step,draft_payload)
  values(v_contract_id,v_user_id,p_wizard_step,p_product)
  on conflict(contract_id) do update set wizard_step=excluded.wizard_step,draft_payload=excluded.draft_payload;
  insert into public.financial_product_audit_log(contract_id,user_id,actor_auth_user_id,action,changed_fields,after_state,metadata)
  values(v_contract_id,v_user_id,auth.uid(),'draft_save',array['draft_payload','wizard_step'],p_product,jsonb_build_object('wizardStep',p_wizard_step));
  return v_contract_id;
end; $$;

create or replace function public.finalize_financial_product_draft(p_contract_id uuid,p_product jsonb)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_user_id uuid:=public.current_app_user_id(); v_new_id uuid;
begin
  if not exists(select 1 from public.contracts where id=p_contract_id and user_id=v_user_id and status='draft') then raise exception 'Draft not found'; end if;
  v_new_id:=public.create_financial_product(p_product);
  update public.contracts set status='archived',archived_at=timezone('utc',now()) where id=p_contract_id;
  insert into public.financial_product_audit_log(contract_id,user_id,actor_auth_user_id,action,changed_fields,metadata)
  values(v_new_id,v_user_id,auth.uid(),'draft_save',array['status'],jsonb_build_object('finalizedFromDraftId',p_contract_id));
  return v_new_id;
end; $$;

create or replace function public.duplicate_financial_product(p_source_id uuid,p_product jsonb)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_user_id uuid:=public.current_app_user_id(); v_new_id uuid;
begin
  if not exists(select 1 from public.contracts c join public.contract_types ct on ct.id=c.contract_type_id where c.id=p_source_id and c.user_id=v_user_id and ct.code in ('dps','fixed_deposit')) then raise exception 'Source product not found'; end if;
  v_new_id:=public.create_financial_product(p_product);
  insert into public.financial_product_audit_log(contract_id,user_id,actor_auth_user_id,action,changed_fields,metadata)
  values(v_new_id,v_user_id,auth.uid(),'duplicate',array['contract'],jsonb_build_object('sourceContractId',p_source_id));
  return v_new_id;
end; $$;

create or replace function public.archive_financial_product(p_contract_id uuid,p_reason text default null)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_user_id uuid:=public.current_app_user_id(); v_before jsonb;
begin
  select to_jsonb(c) into v_before from public.contracts c where id=p_contract_id and user_id=v_user_id and status not in ('archived');
  if v_before is null then raise exception 'Financial product not found'; end if;
  update public.contracts set status='archived',archived_at=timezone('utc',now()) where id=p_contract_id;
  insert into public.financial_product_timeline(contract_id,user_id,actor_auth_user_id,activity_type,title,details)
  values(p_contract_id,v_user_id,auth.uid(),'archived','Product archived',jsonb_build_object('reason',coalesce(p_reason,'')));
  insert into public.financial_product_audit_log(contract_id,user_id,actor_auth_user_id,action,changed_fields,before_state,after_state,metadata)
  select p_contract_id,v_user_id,auth.uid(),'archive',array['status','archived_at'],v_before,to_jsonb(c),jsonb_build_object('reason',coalesce(p_reason,''))
  from public.contracts c where c.id=p_contract_id;
  return p_contract_id;
end; $$;

create or replace function public.attach_financial_product_document(p_contract_id uuid,p_document_id uuid,p_document_type text)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_user_id uuid:=public.current_app_user_id();
begin
  if p_document_type not in ('pdf','image','certificate','nominee_document','receipt') then raise exception 'Unsupported document type'; end if;
  if not exists(select 1 from public.contracts where id=p_contract_id and user_id=v_user_id) then raise exception 'Financial product not found'; end if;
  if not exists(select 1 from public.documents where id=p_document_id and user_id=v_user_id) then raise exception 'Document not found'; end if;
  insert into public.contract_documents(contract_id,document_id,user_id,document_type) values(p_contract_id,p_document_id,v_user_id,p_document_type)
  on conflict(contract_id,document_id) do update set document_type=excluded.document_type;
  insert into public.financial_product_timeline(contract_id,user_id,actor_auth_user_id,activity_type,title,details)
  values(p_contract_id,v_user_id,auth.uid(),'attachment','Document attached',jsonb_build_object('documentId',p_document_id,'documentType',p_document_type));
  insert into public.financial_product_audit_log(contract_id,user_id,actor_auth_user_id,action,changed_fields,metadata)
  values(p_contract_id,v_user_id,auth.uid(),'attach',array['document'],jsonb_build_object('documentId',p_document_id,'documentType',p_document_type));
  return p_document_id;
end; $$;

create or replace function public.capture_contract_edit_audit()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_fields text[];
begin
  if to_jsonb(old)=to_jsonb(new) then return new; end if;
  select coalesce(array_agg(key order by key),'{}') into v_fields from jsonb_each(to_jsonb(new)) n
  where (to_jsonb(old)->n.key) is distinct from n.value and n.key not in ('updated_at');
  insert into public.financial_product_audit_log(contract_id,user_id,actor_auth_user_id,action,changed_fields,before_state,after_state)
  values(new.id,new.user_id,auth.uid(),'edit',v_fields,to_jsonb(old),to_jsonb(new));
  if old.status is distinct from new.status and new.status in ('matured','closed','closed_early') then
    insert into public.financial_product_timeline(contract_id,user_id,actor_auth_user_id,activity_type,title,details)
    values(new.id,new.user_id,auth.uid(),case when new.status='matured' then 'matured' else 'closed' end,
      case when new.status='matured' then 'Product matured' else 'Product closed' end,jsonb_build_object('status',new.status));
  elsif v_fields<>array['native_current_value']::text[] then
    insert into public.financial_product_timeline(contract_id,user_id,actor_auth_user_id,activity_type,title,details)
    values(new.id,new.user_id,auth.uid(),'edited','Product edited',jsonb_build_object('changedFields',v_fields));
  end if;
  return new;
end; $$;
create trigger trg_contract_edit_audit after update on public.contracts for each row execute function public.capture_contract_edit_audit();

create or replace function public.capture_product_event_timeline()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_activity text; v_title text;
begin
  v_activity:=case when new.event_type like 'deposit_%' then 'deposit' when new.event_type='interest_change' then 'interest'
    when new.event_type='maturity' then 'matured' when new.event_type='early_closure' then 'closed' else 'edited' end;
  v_title:=replace(initcap(replace(new.event_type,'_',' ')),'Dps','DPS');
  insert into public.financial_product_timeline(contract_id,user_id,actor_auth_user_id,activity_type,effective_at,title,details)
  values(new.contract_id,new.user_id,auth.uid(),v_activity,new.effective_date::timestamptz,v_title,
    jsonb_build_object('eventId',new.id,'amount',new.amount,'rate',new.rate));
  return new;
end; $$;
create trigger trg_product_event_timeline after insert on public.financial_product_events for each row execute function public.capture_product_event_timeline();

create or replace view public.financial_product_premium_detail with(security_invoker=true) as
select c.id contract_id,c.user_id,c.status,c.name,c.institution_name,c.account_number,c.branch_name,d.wizard_step,d.draft_payload,
  coalesce((select jsonb_agg(to_jsonb(t) order by t.effective_at desc,t.id desc) from public.financial_product_timeline t where t.contract_id=c.id),'[]'::jsonb) timeline,
  coalesce((select jsonb_agg(to_jsonb(a) order by a.occurred_at desc,a.id desc) from public.financial_product_audit_log a where a.contract_id=c.id),'[]'::jsonb) audit_log,
  coalesce((select jsonb_agg(jsonb_build_object('documentId',cd.document_id,'documentType',cd.document_type,'createdAt',cd.created_at,'title',doc.title,'fileName',doc.file_name,'mimeType',doc.mime_type) order by cd.created_at desc) from public.contract_documents cd join public.documents doc on doc.id=cd.document_id where cd.contract_id=c.id),'[]'::jsonb) attachments
from public.contracts c left join public.financial_product_drafts d on d.contract_id=c.id;

revoke all on function public.save_financial_product_draft(jsonb,uuid,integer) from public;
revoke all on function public.prevent_financial_product_crud_history_mutation() from public;
revoke all on function public.capture_contract_create_audit() from public;
revoke all on function public.finalize_financial_product_draft(uuid,jsonb) from public;
revoke all on function public.duplicate_financial_product(uuid,jsonb) from public;
revoke all on function public.archive_financial_product(uuid,text) from public;
revoke all on function public.attach_financial_product_document(uuid,uuid,text) from public;
revoke all on function public.capture_contract_edit_audit() from public;
revoke all on function public.capture_product_event_timeline() from public;
grant execute on function public.save_financial_product_draft(jsonb,uuid,integer) to authenticated,service_role;
grant execute on function public.finalize_financial_product_draft(uuid,jsonb) to authenticated,service_role;
grant execute on function public.duplicate_financial_product(uuid,jsonb) to authenticated,service_role;
grant execute on function public.archive_financial_product(uuid,text) to authenticated,service_role;
grant execute on function public.attach_financial_product_document(uuid,uuid,text) to authenticated,service_role;
grant select on public.financial_product_drafts,public.financial_product_timeline,public.financial_product_audit_log,public.financial_product_premium_detail to authenticated;

commit;
