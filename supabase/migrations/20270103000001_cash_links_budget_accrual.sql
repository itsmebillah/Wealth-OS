-- Loan/daan cash link, budget double count, unearned interest, existing FDR.
begin;

alter table public.transactions add column if not exists cash_link text;
alter table public.daan_fund_entries add column if not exists transaction_id uuid references public.transactions(id) on delete set null;
alter table public.loan_entries add column if not exists transaction_id uuid references public.transactions(id) on delete set null;

-- A loan or daan entry with an account moves that account's cash.
-- Daan deposit leaves net worth; donations are paid from the fund, not again from cash.
create or replace function public.link_entry_cash() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_type text; v_balance numeric;
begin
  if tg_op = 'DELETE' then
    delete from public.transactions where id = old.transaction_id and user_id = old.user_id;
    return old;
  end if;
  if new.wallet_id is null then return new; end if;
  if tg_table_name = 'daan_fund_entries' then
    v_type := case when new.entry_type = 'deposit' then 'withdrawal' end;
  else
    v_type := case when new.entry_type in ('lent','repaid') then 'withdrawal' else 'deposit' end;
  end if;
  if v_type is null then return new; end if;
  select current_balance into v_balance from public.wallet_balances
   where wallet_id = new.wallet_id and user_id = new.user_id;
  if not found then raise exception 'Account not found'; end if;
  if v_type = 'withdrawal' and v_balance < new.amount then
    raise exception 'Insufficient account balance';
  end if;
  insert into public.transactions(user_id, wallet_id, transaction_date, transaction_type, amount, description, cash_link)
  values (new.user_id, new.wallet_id, new.entry_date, v_type, new.amount,
    case when tg_table_name = 'daan_fund_entries' then 'Daan fund deposit' else 'Loan: ' || new.entry_type end,
    case when tg_table_name = 'daan_fund_entries' then 'daan' else 'loan' end)
  returning id into new.transaction_id;
  return new;
end $$;
revoke all on function public.link_entry_cash() from public, anon, authenticated;

drop trigger if exists trg_daan_cash_in on public.daan_fund_entries;
create trigger trg_daan_cash_in before insert on public.daan_fund_entries for each row execute function public.link_entry_cash();
drop trigger if exists trg_daan_cash_out on public.daan_fund_entries;
create trigger trg_daan_cash_out after delete on public.daan_fund_entries for each row execute function public.link_entry_cash();
drop trigger if exists trg_loan_cash_in on public.loan_entries;
create trigger trg_loan_cash_in before insert on public.loan_entries for each row execute function public.link_entry_cash();
drop trigger if exists trg_loan_cash_out on public.loan_entries;
create trigger trg_loan_cash_out after delete on public.loan_entries for each row execute function public.link_entry_cash();

-- Savings deposits, loans and daan are not budget spending.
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
      and t.contract_id is null and t.cash_link is null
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

-- An overall budget already contains its category lines: do not add them twice.
create or replace function public.budget_tracking_summary(p_budget_period_id uuid)
returns table (
  budget_period_id uuid,
  period_type text,
  period_start date,
  period_end date,
  total_budget_amount numeric(18,2),
  total_actual_amount numeric(18,2),
  total_remaining_amount numeric(18,2),
  average_utilization_percent numeric(18,2),
  budget_status text,
  exceeded_count integer,
  warning_count integer,
  healthy_count integer
)
language sql
stable
security definer
set search_path = public
as $$
  with owned_period as (
    select
      bp.id,
      bp.period_type,
      bp.period_start,
      bp.period_end
    from public.budget_periods bp
    where bp.id = p_budget_period_id
      and bp.user_id = public.current_app_user_id()
  ),
  tracking_rows as (
    select *
    from public.budget_tracking(p_budget_period_id)
  )
  select
    op.id as budget_period_id,
    op.period_type,
    op.period_start,
    op.period_end,
    coalesce(sum(tr.budget_amount), 0)::numeric(18,2) as total_budget_amount,
    coalesce(sum(tr.actual_amount), 0)::numeric(18,2) as total_actual_amount,
    coalesce(sum(tr.remaining_amount), 0)::numeric(18,2) as total_remaining_amount,
    coalesce(avg(tr.utilization_percent), 0)::numeric(18,2) as average_utilization_percent,
    case
      when count(*) filter (where tr.budget_status = 'exceeded') > 0 then 'exceeded'
      when count(*) filter (where tr.budget_status = 'warning') > 0 then 'warning'
      else 'healthy'
    end as budget_status,
    count(*) filter (where tr.budget_status = 'exceeded')::integer as exceeded_count,
    count(*) filter (where tr.budget_status = 'warning')::integer as warning_count,
    count(*) filter (where tr.budget_status = 'healthy')::integer as healthy_count
  from owned_period op
  left join tracking_rows tr
    on tr.budget_period_id = op.id
   and (
     tr.scope_type = 'overall'
     or not exists (select 1 from tracking_rows o
                    where o.scope_type = 'overall' and o.direction = tr.direction)
   )
  group by op.id, op.period_type, op.period_start, op.period_end;
$$;

-- A new FDR/DPS deposit cannot overdraw the account (the cause of negative balances).
-- An already-open FDR must not deduct cash again.
create or replace function public.guard_product_cash() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_balance numeric;
begin
  if new.contract_id is null or new.transaction_type::text <> 'withdrawal' then return new; end if;
  if current_setting('wealthos.existing_product', true) = '1' then return null; end if;
  select current_balance into v_balance from public.wallet_balances
   where wallet_id = new.wallet_id and user_id = new.user_id;
  if coalesce(v_balance, 0) < new.amount + coalesce(new.fee, 0) then
    raise exception 'Insufficient account balance';
  end if;
  return new;
end $$;
revoke all on function public.guard_product_cash() from public, anon, authenticated;
drop trigger if exists trg_transactions_product_cash on public.transactions;
create trigger trg_transactions_product_cash before insert on public.transactions
for each row execute function public.guard_product_cash();

create or replace function public.create_existing_financial_product(p_product jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform set_config('wealthos.existing_product', '1', true);
  v_id := public.create_financial_product(p_product);
  perform set_config('wealthos.existing_product', '', true);
  return v_id;
end $$;
revoke all on function public.create_existing_financial_product(jsonb) from public, anon;
grant execute on function public.create_existing_financial_product(jsonb) to authenticated;

-- "Actual" means money already there, never future deposits or unearned interest.
create or replace view public.current_financial_product_projection with (security_invoker = true) as
select distinct on (s.contract_id)
  s.id, s.contract_id, s.user_id, s.assumption_version_id, s.source_event_id, s.calculated_at, s.as_of_date,
  s.expected_maturity_value, s.current_projection,
  coalesce(nullif(s.actual_components->>'closureValue','')::numeric, c.native_current_value, 0)::numeric(18,2) as actual_projection,
  (coalesce(nullif(s.actual_components->>'closureValue','')::numeric, c.native_current_value, 0)
     - s.expected_maturity_value)::numeric(18,2) as difference_amount,
  s.projection_accuracy, s.deposit_health_score, s.missed_deposit_count, s.early_closure_impact,
  s.future_wealth_impact, s.projected_components,
  s.actual_components || jsonb_build_object('actualProfit',
    case when nullif(s.actual_components->>'closureValue','') is null then 0
         else (s.actual_components->>'closureValue')::numeric - c.native_current_value end) as actual_components
from public.financial_product_projection_snapshots s
join public.contracts c on c.id = s.contract_id
order by s.contract_id, s.calculated_at desc, s.id desc;

commit;
