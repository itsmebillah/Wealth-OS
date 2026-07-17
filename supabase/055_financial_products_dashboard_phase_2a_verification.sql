-- Read-only Phase 2A Financial Products Dashboard verification.
select routine_name,security_type from information_schema.routines
where routine_schema='public' and routine_name='financial_products_dashboard_metrics';

select public.financial_products_dashboard_metrics(current_date) ?& array[
  'totalDpsValue','totalFdrValue','totalMonthlyCommitment','currentProjectedValue','currentActualValue',
  'totalExpectedProfit','upcomingDeposit','upcomingMaturity','depositProgress','maturityProgress',
  'remainingDepositCount','remainingDays','todaysDueDeposits','missedDeposits','depositHealthScore'
] as complete_dashboard_payload;
