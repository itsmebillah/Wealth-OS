-- Read-only final Financial Products reports and notifications verification.
select routine_name,security_type from information_schema.routines where routine_schema='public'
and routine_name in ('financial_products_reports','financial_products_notifications') order by routine_name;

select public.financial_products_reports(extract(year from current_date)::integer,extract(month from current_date)::integer) ?&
  array['dpsStatements','fdrStatements','depositHistory','interestSummary','upcomingMaturities'] reports_complete;
select jsonb_array_length(public.financial_products_notifications(current_date)) generated_reminders;
