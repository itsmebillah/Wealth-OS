begin;

do $$
begin
  if pg_get_functiondef('public.run_due_recurring_rules(date)'::regprocedure::oid)
       not like '%on conflict on constraint recurring_rule_runs_unique_rule_date%' then
    raise exception 'Recurring runner conflict target is not qualified';
  end if;
  if pg_get_functiondef('public.create_budget_period(jsonb)'::regprocedure::oid)
       not like '%on conflict on constraint budget_periods_user_type_start_unique%' then
    raise exception 'Budget period conflict target is not qualified';
  end if;
  if pg_get_functiondef('public.create_financial_account(jsonb)'::regprocedure::oid)
       not like '%public.financial_accounts.legacy_wallet_id = v_wallet_id%' then
    raise exception 'Financial account compatibility update is not qualified';
  end if;
end;
$$;

rollback;
