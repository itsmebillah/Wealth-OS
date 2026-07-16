-- Read-only Projection vs Reality Engine verification.
select to_regclass('public.financial_product_assumption_versions') assumptions,
       to_regclass('public.financial_product_events') events,
       to_regclass('public.financial_product_projection_snapshots') snapshots,
       to_regclass('public.current_financial_product_projection') current_projection;

select contract_id,count(*) snapshot_count,min(calculated_at) first_calculation,max(calculated_at) latest_calculation
from public.financial_product_projection_snapshots group by contract_id order by contract_id;

select * from public.current_financial_product_projection order by calculated_at desc;
