-- Read-only Financial Products Dashboard & Analytics verification.
select routine_name,security_type from information_schema.routines
where routine_schema='public' and routine_name='financial_products_dashboard_analytics';

select public.financial_products_dashboard_analytics(current_date) ?& array[
  'summary','expectedVsActual','institutionDistribution','monthlyDepositTrend','maturityTimeline',
  'cashCommitment','productAllocation','interestEarned','roiSummary','timeline'
] as complete_payload;
