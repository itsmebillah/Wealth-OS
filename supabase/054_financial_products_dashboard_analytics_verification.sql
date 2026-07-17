-- Read-only Financial Products Dashboard & Analytics verification.
begin;
select set_config('request.jwt.claim.sub',(select auth_user_id::text from public.users where auth_user_id is not null order by created_at limit 1),true);
set local role authenticated;

select routine_name,security_type from information_schema.routines
where routine_schema='public' and routine_name='financial_products_dashboard_analytics';

select public.financial_products_dashboard_analytics(current_date) ?& array[
  'summary','expectedVsActual','institutionDistribution','monthlyDepositTrend','maturityTimeline',
  'cashCommitment','productAllocation','interestEarned','roiSummary','timeline'
] as complete_payload;

rollback;
