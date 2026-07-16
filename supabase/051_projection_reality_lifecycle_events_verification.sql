-- Read-only verification for partial deposits and closure projection events.
select tgname, tgrelid::regclass as table_name, tgenabled
from pg_trigger where not tgisinternal
  and tgname in ('trg_capture_financial_product_deposit_event','trg_capture_financial_product_closure_event')
order by tgname;

select contract_id,schedule_entry_id,count(*) deposit_parts,sum(amount) deposited_total
from public.contract_deposit_events group by contract_id,schedule_entry_id having count(*)>1;

select contract_id,event_type,effective_date,amount,created_at
from public.financial_product_events
where event_type in ('deposit_partial','early_closure')
order by created_at desc;
