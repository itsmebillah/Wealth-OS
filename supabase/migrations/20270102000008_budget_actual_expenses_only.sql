-- Transfers and asset or investment purchases are not budget spending.
begin;
create or replace function public.calculate_budget_line_actual(
  p_user_id uuid,
  p_period_start date,
  p_period_end date,
  p_scope_type text,
  p_direction text,
  p_scope_key text default null,
  p_asset_type_id uuid default null,
  p_wallet_id uuid default null
)
returns numeric
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_income_types text[] := array[
    'deposit',
    'income',
    'dividend',
    'interest',
    'profit',
    'asset_sale',
    'sell',
    'bonus_share'
  ];
  v_expense_types text[] := array[
    'withdrawal',
    'expense',
    'maintenance_fee'
  ];
  v_income numeric(18,2) := 0;
  v_expense numeric(18,2) := 0;
begin
  if p_user_id is null or p_period_start is null or p_period_end is null then
    raise exception 'User and budget period are required';
  end if;

  if p_scope_type = 'asset_type' then
    select coalesce(sum(t.amount), 0)::numeric(18,2)
      into v_income
    from public.transactions t
    join public.assets a
      on a.id = t.asset_id
     and a.user_id = t.user_id
    where t.user_id = p_user_id
      and t.transaction_date between p_period_start and p_period_end
      and t.transaction_type::text = any(v_income_types)
      and a.asset_type_id = p_asset_type_id
      and (p_scope_key is null or t.transaction_type::text = p_scope_key);

    select coalesce(sum(l.amount), 0)::numeric(18,2)
      into v_expense
    from public.asset_expense_charge_lines() l
    join public.assets a
      on a.id = l.asset_id
     and a.user_id = l.user_id
    where l.user_id = p_user_id
      and l.expense_date between p_period_start and p_period_end
      and a.asset_type_id = p_asset_type_id;
  else
    select coalesce(sum(t.amount), 0)::numeric(18,2)
      into v_income
    from public.transactions t
    where t.user_id = p_user_id
      and t.transaction_date between p_period_start and p_period_end
      and (
        (
          t.transaction_type::text = any(v_income_types)
          and (
            p_scope_type <> 'wallet'
            or t.wallet_id = p_wallet_id
          )
        )
        or (
          p_scope_type = 'wallet'
          and t.transaction_type = 'transfer'
          and t.to_wallet_id = p_wallet_id
        )
      )
      and (
        p_scope_type <> 'category'
        or t.transaction_type::text = p_scope_key
      );

    select coalesce(sum(coalesce(t.amount, 0) + coalesce(t.fee, 0) + coalesce(t.tax, 0)), 0)::numeric(18,2)
      into v_expense
    from public.transactions t
    where t.user_id = p_user_id
      and t.transaction_date between p_period_start and p_period_end
      and t.transaction_type::text = any(v_expense_types)
      and (
        p_scope_type <> 'category'
        or t.transaction_type::text = p_scope_key
      )
      and (
        p_scope_type <> 'wallet'
        or t.wallet_id = p_wallet_id
      );
  end if;

  if p_direction = 'income' then
    return coalesce(v_income, 0)::numeric(18,2);
  elsif p_direction = 'expense' then
    return coalesce(v_expense, 0)::numeric(18,2);
  elsif p_direction = 'net' then
    return (coalesce(v_income, 0) - coalesce(v_expense, 0))::numeric(18,2);
  end if;

  raise exception 'Unsupported budget direction: %', p_direction;
end;
$$;
commit;
