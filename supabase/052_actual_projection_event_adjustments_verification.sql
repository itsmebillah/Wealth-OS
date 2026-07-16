-- Read-only verification of event-adjusted actual projection components.
select contract_id,as_of_date,expected_maturity_value,actual_projection,difference_amount,
  actual_components->>'actualInterestRate' actual_interest_rate,
  actual_components->>'deductions' deductions,
  actual_components->>'closureValue' closure_value
from public.current_financial_product_projection order by calculated_at desc;
