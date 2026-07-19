begin;

-- Qualify three confirmed PL/pgSQL conflict targets/columns. Function
-- signatures, validation, calculations, and returned payloads are unchanged.
do $$
declare
  v_signature regprocedure;
  v_definition text;
  v_repaired text;
begin
  v_signature := 'public.run_due_recurring_rules(date)'::regprocedure;
  select pg_get_functiondef(v_signature::oid) into v_definition;
  v_repaired := replace(v_definition,
    'on conflict (rule_id, scheduled_for) do update',
    'on conflict on constraint recurring_rule_runs_unique_rule_date do update');
  if v_repaired = v_definition then raise exception 'run_due_recurring_rules ambiguity target not found'; end if;
  execute v_repaired;

  v_signature := 'public.create_budget_period(jsonb)'::regprocedure;
  select pg_get_functiondef(v_signature::oid) into v_definition;
  v_repaired := replace(v_definition,
    'on conflict (user_id, period_type, period_start) do update',
    'on conflict on constraint budget_periods_user_type_start_unique do update');
  if v_repaired = v_definition then raise exception 'create_budget_period ambiguity target not found'; end if;
  execute v_repaired;

  v_signature := 'public.create_financial_account(jsonb)'::regprocedure;
  select pg_get_functiondef(v_signature::oid) into v_definition;
  v_repaired := replace(v_definition,
    'where legacy_wallet_id = v_wallet_id',
    'where public.financial_accounts.legacy_wallet_id = v_wallet_id');
  if v_repaired = v_definition then raise exception 'create_financial_account ambiguity target not found'; end if;
  execute v_repaired;
end;
$$;

commit;
