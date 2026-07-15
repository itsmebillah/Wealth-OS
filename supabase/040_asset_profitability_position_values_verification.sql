-- Inspect the exact values returned to assets.service.js for every eligible
-- asset in the current authenticated account.
select
  asset_name,
  purchase_value,
  current_value,
  returned_capital,
  passive_income,
  direct_expense,
  allocated_expense,
  profit as calculated_profit,
  roi as calculated_roi
from public.asset_profitability_snapshot()
order by asset_name, asset_id;

-- Profit and ROI must be arithmetically consistent with the exposed inputs.
select
  asset_id,
  asset_name,
  profit,
  (
    current_value
    + returned_capital
    + passive_income
    - purchase_value
    - direct_expense
    - allocated_expense
  )::numeric(18,2) as expected_profit,
  roi,
  case
    when purchase_value > 0 then (
      (
        current_value
        + returned_capital
        + passive_income
        - purchase_value
        - direct_expense
        - allocated_expense
      ) / purchase_value * 100
    )::numeric(18,2)
    else 0::numeric(18,2)
  end as expected_roi
from public.asset_profitability_snapshot()
where profit is distinct from (
    current_value
    + returned_capital
    + passive_income
    - purchase_value
    - direct_expense
    - allocated_expense
  )::numeric(18,2)
   or roi is distinct from case
    when purchase_value > 0 then (
      (
        current_value
        + returned_capital
        + passive_income
        - purchase_value
        - direct_expense
        - allocated_expense
      ) / purchase_value * 100
    )::numeric(18,2)
    else 0::numeric(18,2)
  end;
