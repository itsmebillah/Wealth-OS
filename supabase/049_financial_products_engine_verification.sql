-- Wealth OS v1.1 Financial Products Engine verification (read-only).
select to_regclass('public.contract_deposit_events') deposit_events,
       to_regclass('public.contract_documents') contract_documents,
       to_regclass('public.financial_product_snapshot') product_snapshot;

select routine_name, security_type
from information_schema.routines
where routine_schema = 'public'
  and routine_name in ('create_financial_product', 'record_dps_deposit')
order by routine_name;

select column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'contracts'
  and column_name in ('legacy_asset_id', 'institution_name', 'native_current_value', 'expected_maturity_amount')
order by column_name;

-- New product-native records must have no Asset projection.
select count(*) product_native_asset_violations
from public.contracts c
join public.contract_types ct on ct.id = c.contract_type_id
where c.created_at >= timestamp with time zone '2026-07-17 00:00:00+00'
  and ct.code in ('dps', 'fixed_deposit')
  and c.legacy_asset_id is not null;
