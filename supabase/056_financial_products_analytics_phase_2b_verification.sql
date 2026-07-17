-- Read-only Phase 2B Financial Products Analytics verification.
begin;
select set_config('request.jwt.claim.sub',(select auth_user_id::text from public.users where auth_user_id is not null order by created_at limit 1),true);
set local role authenticated;

select routine_name,security_type from information_schema.routines
where routine_schema='public' and routine_name='financial_products_analytics_phase_2b';

select public.financial_products_analytics_phase_2b(current_date) ?& array[
  'products','expectedVsActual','monthlyDepositTrend','institutionDistribution','interestEarned',
  'cashCommitment','productAllocation','maturityTimeline','roiTrend','wealthContribution'
] as complete_analytics_payload;

-- Projection history remains append-only.
select count(*) snapshots,count(distinct contract_id) products
from public.financial_product_projection_snapshots;

rollback;
