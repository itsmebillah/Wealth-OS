-- Read-only Premium Banking Experience verification.
select routine_name,security_type from information_schema.routines
where routine_schema='public' and routine_name='financial_products_banking_experience';

select public.financial_products_banking_experience(current_date) ?& array[
  'summary','products','depositCalendar','upcomingDeposits','upcomingMaturities',
  'monthlySchedule','yearlySchedule','activityFeed'
] as complete_banking_payload;
