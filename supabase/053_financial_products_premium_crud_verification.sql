-- Read-only Premium CRUD verification.
select to_regclass('public.financial_product_drafts') drafts,to_regclass('public.financial_product_timeline') timeline,
  to_regclass('public.financial_product_audit_log') audit_log,to_regclass('public.financial_product_premium_detail') premium_detail;
select routine_name,security_type from information_schema.routines where routine_schema='public'
and routine_name in ('save_financial_product_draft','finalize_financial_product_draft','duplicate_financial_product','archive_financial_product','attach_financial_product_document') order by routine_name;
select contract_id,status,wizard_step,jsonb_array_length(timeline) timeline_items,jsonb_array_length(audit_log) audit_items,jsonb_array_length(attachments) attachments
from public.financial_product_premium_detail order by contract_id;
