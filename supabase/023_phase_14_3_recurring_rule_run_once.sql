begin;

-- ============================================================================
-- Phase 14.3: Recurring Rule Run Once Engine
-- Scope:
--   - generates one real transaction from one active recurring rule
--   - supports direct transactions and allocated expenses
--   - uses recurring_rule_runs as the idempotency ledger
--   - advances last_run_date and next_run_date
--   - does not add frontend behavior or scheduled automation
-- ============================================================================

do $$
begin
  if to_regclass('public.recurring_rules') is null then
    raise exception 'Phase 14.3 requires public.recurring_rules';
  end if;

  if to_regclass('public.recurring_rule_runs') is null then
    raise exception 'Phase 14.3 requires public.recurring_rule_runs';
  end if;
end $$;

drop function if exists public.run_recurring_rule_once(uuid, date);
create function public.run_recurring_rule_once(
  p_rule_id uuid,
  p_scheduled_for date
)
returns table (
  transaction_id uuid,
  allocation_id uuid,
  next_run_date date,
  run_status text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_rule public.recurring_rules%rowtype;
  v_scheduled_for date := coalesce(p_scheduled_for, current_date);
  v_run_id uuid;
  v_existing_run public.recurring_rule_runs%rowtype;
  v_transaction_id uuid;
  v_allocation_id uuid;
  v_next_run_date date;
  v_reference_no text;
  v_description text;
  v_allocated record;
begin
  v_user_id := public.current_app_user_id();
  if v_user_id is null then
    raise exception 'Authenticated application user is required';
  end if;

  select *
    into v_rule
  from public.recurring_rules r
  where r.id = p_rule_id
    and r.user_id = v_user_id
  for update;

  if v_rule.id is null then
    raise exception 'recurring rule % was not found for current user', p_rule_id;
  end if;

  if lower(coalesce(v_rule.status, '')) <> 'active' then
    raise exception 'recurring rule % must be active to run once', p_rule_id;
  end if;

  if v_rule.end_date is not null and v_scheduled_for > v_rule.end_date then
    raise exception 'scheduled_for % is after recurring rule end_date %', v_scheduled_for, v_rule.end_date;
  end if;

  if v_rule.wallet_id is not null and not exists (
    select 1 from public.wallets w where w.id = v_rule.wallet_id and w.user_id = v_user_id
  ) then
    raise exception 'wallet_id % does not belong to current user', v_rule.wallet_id;
  end if;

  if v_rule.to_wallet_id is not null and not exists (
    select 1 from public.wallets w where w.id = v_rule.to_wallet_id and w.user_id = v_user_id
  ) then
    raise exception 'to_wallet_id % does not belong to current user', v_rule.to_wallet_id;
  end if;

  if v_rule.asset_id is not null and not exists (
    select 1 from public.assets a where a.id = v_rule.asset_id and a.user_id = v_user_id
  ) then
    raise exception 'asset_id % does not belong to current user', v_rule.asset_id;
  end if;

  if v_rule.transaction_type = 'transfer' and (v_rule.wallet_id is null or v_rule.to_wallet_id is null) then
    raise exception 'Transfer recurring rules require wallet_id and to_wallet_id';
  end if;

  if v_rule.transaction_type = 'transfer' and v_rule.wallet_id = v_rule.to_wallet_id then
    raise exception 'Transfer recurring rules require different source and destination wallets';
  end if;

  if v_rule.transaction_type in ('asset_purchase', 'asset_sale') and (v_rule.wallet_id is null or v_rule.asset_id is null) then
    raise exception '% recurring rules require wallet_id and asset_id', v_rule.transaction_type;
  end if;

  if coalesce(v_rule.amount, 0) < 0 or coalesce(v_rule.fee, 0) < 0 or coalesce(v_rule.tax, 0) < 0 then
    raise exception 'Recurring rule amount, fee, and tax must be greater than or equal to zero';
  end if;

  insert into public.recurring_rule_runs (
    user_id,
    rule_id,
    scheduled_for,
    run_mode,
    run_status
  )
  values (
    v_user_id,
    v_rule.id,
    v_scheduled_for,
    'manual',
    'skipped'
  )
  on conflict (rule_id, scheduled_for) do nothing
  returning id into v_run_id;

  if v_run_id is null then
    select *
      into v_existing_run
    from public.recurring_rule_runs rrr
    where rrr.rule_id = v_rule.id
      and rrr.scheduled_for = v_scheduled_for
      and rrr.user_id = v_user_id;

    if v_existing_run.id is null then
      raise exception 'A recurring run already exists for rule % on %, but it is not visible to current user', v_rule.id, v_scheduled_for;
    end if;

    transaction_id := v_existing_run.transaction_id;
    allocation_id := v_existing_run.allocation_id;
    next_run_date := v_rule.next_run_date;
    run_status := v_existing_run.run_status;
    return next;
    return;
  end if;

  v_reference_no := nullif(trim(coalesce(v_rule.reference_prefix, '')), '');
  if v_reference_no is not null then
    v_reference_no := v_reference_no || '-' || to_char(v_scheduled_for, 'YYYYMMDD');
  end if;

  v_description := coalesce(
    nullif(trim(v_rule.description_template), ''),
    'Recurring: ' || v_rule.name
  );

  if coalesce(v_rule.allocation_enabled, false) then
    if coalesce(v_rule.rule_type, '') not in ('monthly_feed_cost', 'monthly_maintenance_fee', 'monthly_brokerage_charge', 'generic_expense') then
      raise exception 'Allocated recurring runs are supported only for feed cost, maintenance fee, brokerage charge, and generic expense rules';
    end if;

    if v_rule.transaction_type not in ('expense', 'maintenance_fee') then
      raise exception 'Allocated recurring runs require transaction_type expense or maintenance_fee. Income, transfer, and capital injection rules are not supported.';
    end if;

    if v_rule.wallet_id is null then
      raise exception 'Allocated recurring runs require wallet_id';
    end if;

    if v_rule.allocation_method is null or trim(v_rule.allocation_method) = '' then
      raise exception 'Allocated recurring runs require allocation_method';
    end if;

    if v_rule.allocation_target_scope <> 'asset_type'
      or v_rule.allocation_target_asset_type_id is null then
      raise exception 'Allocated recurring runs require allocation_target_scope asset_type and allocation_target_asset_type_id';
    end if;

    select *
      into v_allocated
    from public.create_allocated_expense(
      p_asset_type_id := v_rule.allocation_target_asset_type_id,
      p_wallet_id := v_rule.wallet_id,
      p_transaction_date := v_scheduled_for,
      p_amount := coalesce(v_rule.amount, 0),
      p_fee := coalesce(v_rule.fee, 0),
      p_tax := coalesce(v_rule.tax, 0),
      p_description := v_description,
      p_reference_no := coalesce(v_reference_no, ''),
      p_allocation_method := v_rule.allocation_method,
      p_source_transaction_type := v_rule.transaction_type::text
    );

    v_transaction_id := v_allocated.source_transaction_id;
    v_allocation_id := v_allocated.allocation_id;
  else
    insert into public.transactions (
      user_id,
      wallet_id,
      to_wallet_id,
      asset_id,
      transaction_date,
      transaction_type,
      amount,
      fee,
      tax,
      description,
      reference_no
    )
    values (
      v_user_id,
      v_rule.wallet_id,
      case when v_rule.transaction_type = 'transfer' then v_rule.to_wallet_id else null end,
      v_rule.asset_id,
      v_scheduled_for,
      v_rule.transaction_type,
      coalesce(v_rule.amount, 0),
      coalesce(v_rule.fee, 0),
      coalesce(v_rule.tax, 0),
      v_description,
      v_reference_no
    )
    returning id into v_transaction_id;
  end if;

  v_next_run_date := public.calculate_recurring_next_run_date(
    coalesce(v_rule.next_run_date, v_rule.next_run, v_scheduled_for),
    v_rule.frequency,
    coalesce(v_rule.interval_count, 1),
    v_scheduled_for + 1
  );

  update public.recurring_rules rr
  set
    last_run_date = v_scheduled_for,
    next_run = v_next_run_date,
    next_run_date = v_next_run_date
  where rr.id = v_rule.id
    and rr.user_id = v_user_id;

  update public.recurring_rule_runs rrr
  set
    run_status = 'generated',
    transaction_id = v_transaction_id,
    allocation_id = v_allocation_id,
    error_message = null
  where rrr.id = v_run_id
    and rrr.user_id = v_user_id;

  transaction_id := v_transaction_id;
  allocation_id := v_allocation_id;
  next_run_date := v_next_run_date;
  run_status := 'generated';
  return next;
end;
$$;

comment on function public.run_recurring_rule_once(uuid, date) is
  'Generates one transaction or allocated expense from one active recurring rule using recurring_rule_runs for idempotency.';

revoke all on function public.run_recurring_rule_once(uuid, date) from public;
grant execute on function public.run_recurring_rule_once(uuid, date) to authenticated;

commit;
