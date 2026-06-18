begin;

-- ============================================================================
-- Phase 14.2: Recurring Rule CRUD RPC Layer
-- Scope:
--   - creates rule management RPCs only
--   - validates ownership for wallet/asset references
--   - calculates next_run_date
--   - preserves legacy recurring_rules.next_run/is_active compatibility
--   - does not generate transactions
--   - does not run automation
-- ============================================================================

do $$
begin
  if to_regclass('public.recurring_rules') is null then
    raise exception 'Phase 14.2 requires public.recurring_rules';
  end if;

  if to_regclass('public.recurring_rule_runs') is null then
    raise exception 'Phase 14.2 requires public.recurring_rule_runs';
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public'
      and t.typname = 'transaction_type'
  ) then
    raise exception 'Phase 14.2 requires public.transaction_type';
  end if;

  alter type public.transaction_type add value if not exists 'deposit';
  alter type public.transaction_type add value if not exists 'withdrawal';
  alter type public.transaction_type add value if not exists 'transfer';
  alter type public.transaction_type add value if not exists 'buy';
  alter type public.transaction_type add value if not exists 'sell';
  alter type public.transaction_type add value if not exists 'dividend';
  alter type public.transaction_type add value if not exists 'interest';
  alter type public.transaction_type add value if not exists 'expense';
  alter type public.transaction_type add value if not exists 'income';
  alter type public.transaction_type add value if not exists 'maintenance_fee';
  alter type public.transaction_type add value if not exists 'profit';
  alter type public.transaction_type add value if not exists 'adjustment';
  alter type public.transaction_type add value if not exists 'valuation_update';
  alter type public.transaction_type add value if not exists 'bonus_share';
  alter type public.transaction_type add value if not exists 'rights_share';
  alter type public.transaction_type add value if not exists 'asset_purchase';
  alter type public.transaction_type add value if not exists 'asset_sale';
end $$;

create or replace function public.is_supported_recurring_transaction_type(p_transaction_type text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select lower(trim(coalesce(p_transaction_type, ''))) in (
    'deposit',
    'withdrawal',
    'transfer',
    'buy',
    'sell',
    'dividend',
    'interest',
    'expense',
    'income',
    'maintenance_fee',
    'profit',
    'adjustment',
    'valuation_update',
    'bonus_share',
    'rights_share',
    'asset_purchase',
    'asset_sale'
  );
$$;

comment on function public.is_supported_recurring_transaction_type(text) is
  'Canonical recurring rule transaction type allow-list aligned with Wealth OS transaction workflows.';

create or replace function public.calculate_recurring_next_run_date(
  p_start_date date,
  p_frequency text,
  p_interval_count integer default 1,
  p_after_date date default current_date
)
returns date
language plpgsql
stable
set search_path = public
as $$
declare
  v_frequency text := lower(trim(coalesce(p_frequency, 'monthly')));
  v_interval integer := greatest(coalesce(p_interval_count, 1), 1);
  v_next date := coalesce(p_start_date, p_after_date, current_date);
  v_after date := coalesce(p_after_date, current_date);
  v_guard integer := 0;
begin
  if v_frequency not in ('daily', 'weekly', 'monthly', 'quarterly', 'yearly') then
    raise exception 'Unsupported recurring frequency %. Supported values: daily, weekly, monthly, quarterly, yearly', p_frequency;
  end if;

  while v_next < v_after loop
    v_guard := v_guard + 1;
    if v_guard > 10000 then
      raise exception 'Unable to calculate next_run_date safely for start_date %, frequency %, interval %', p_start_date, p_frequency, p_interval_count;
    end if;

    if v_frequency = 'daily' then
      v_next := v_next + v_interval;
    elsif v_frequency = 'weekly' then
      v_next := v_next + (v_interval * 7);
    elsif v_frequency = 'monthly' then
      v_next := (v_next + make_interval(months => v_interval))::date;
    elsif v_frequency = 'quarterly' then
      v_next := (v_next + make_interval(months => v_interval * 3))::date;
    elsif v_frequency = 'yearly' then
      v_next := (v_next + make_interval(years => v_interval))::date;
    end if;
  end loop;

  return v_next;
end;
$$;

comment on function public.calculate_recurring_next_run_date(date, text, integer, date) is
  'Calculates the next due date for a recurring rule without generating transactions.';

drop function if exists public.preview_recurring_rule(jsonb);
create function public.preview_recurring_rule(payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_rule_type text;
  v_transaction_type text;
  v_frequency text;
  v_interval_count integer;
  v_start_date date;
  v_next_run_date date;
  v_amount numeric(18,2);
  v_fee numeric(18,2);
  v_tax numeric(18,2);
  v_allocation_enabled boolean;
  v_allocation_method text;
  v_allocation_scope text;
  v_allocation_asset_type_id uuid;
  v_asset_type_name text;
  v_asset_count integer := 0;
  v_total_basis numeric(20,8) := 0;
  v_allocation_preview jsonb := null;
begin
  v_user_id := public.current_app_user_id();
  if v_user_id is null then
    raise exception 'Authenticated application user is required';
  end if;

  v_rule_type := lower(trim(coalesce(payload->>'rule_type', payload->>'ruleType', 'generic_expense')));
  v_transaction_type := lower(trim(coalesce(payload->>'transaction_type', payload->>'transactionType', 'expense')));
  if not public.is_supported_recurring_transaction_type(v_transaction_type) then
    raise exception 'Unsupported transaction_type %', v_transaction_type;
  end if;

  v_frequency := lower(trim(coalesce(payload->>'frequency', 'monthly')));
  if v_frequency not in ('daily', 'weekly', 'monthly', 'quarterly', 'yearly') then
    raise exception 'Unsupported frequency %', v_frequency;
  end if;

  v_interval_count := greatest(coalesce(nullif(payload->>'interval_count', '')::integer, nullif(payload->>'intervalCount', '')::integer, 1), 1);
  v_start_date := coalesce(nullif(payload->>'start_date', '')::date, nullif(payload->>'startDate', '')::date, current_date);
  v_next_run_date := coalesce(
    nullif(payload->>'next_run_date', '')::date,
    nullif(payload->>'nextRunDate', '')::date,
    public.calculate_recurring_next_run_date(v_start_date, v_frequency, v_interval_count, current_date)
  );
  v_amount := coalesce(nullif(payload->>'amount', '')::numeric, 0)::numeric(18,2);
  v_fee := coalesce(nullif(payload->>'fee', '')::numeric, 0)::numeric(18,2);
  v_tax := coalesce(nullif(payload->>'tax', '')::numeric, 0)::numeric(18,2);

  if v_amount < 0 or v_fee < 0 or v_tax < 0 then
    raise exception 'Amount, fee, and tax must be greater than or equal to zero';
  end if;

  v_allocation_enabled := coalesce(nullif(payload->>'allocation_enabled', '')::boolean, nullif(payload->>'allocationEnabled', '')::boolean, false);
  if v_allocation_enabled then
    v_allocation_method := lower(trim(coalesce(payload->>'allocation_method', payload->>'allocationMethod', '')));
    v_allocation_scope := lower(trim(coalesce(payload->>'allocation_target_scope', payload->>'allocationTargetScope', 'asset_type')));
    v_allocation_asset_type_id := coalesce(nullif(payload->>'allocation_target_asset_type_id', '')::uuid, nullif(payload->>'allocationTargetAssetTypeId', '')::uuid);

    if v_rule_type not in ('monthly_feed_cost', 'monthly_maintenance_fee', 'monthly_brokerage_charge', 'generic_expense') then
      raise exception 'allocation_enabled is supported only for feed cost, maintenance fee, brokerage charge, and generic expense recurring rules';
    end if;

    if v_transaction_type not in ('expense', 'maintenance_fee') then
      raise exception 'Allocated recurring rules require transaction_type expense or maintenance_fee. Income, transfer, and capital injection rules are not supported.';
    end if;

    if v_allocation_method is null or v_allocation_method = '' then
      raise exception 'allocation_method is required when allocation_enabled is true';
    end if;

    if v_allocation_method not in ('equal', 'value_based') then
      raise exception 'Unsupported allocation_method %', v_allocation_method;
    end if;

    if v_allocation_scope <> 'asset_type' then
      raise exception 'Phase 14.2 supports allocation_target_scope asset_type only';
    end if;

    if v_allocation_asset_type_id is null then
      raise exception 'allocation_target_asset_type_id is required when allocation_enabled is true';
    end if;

    select at.name
      into v_asset_type_name
    from public.asset_types at
    where at.id = v_allocation_asset_type_id;

    if v_asset_type_name is null then
      raise exception 'allocation_target_asset_type_id % does not exist', v_allocation_asset_type_id;
    end if;

    select
      count(*)::integer,
      coalesce(sum(
        case
          when coalesce(a.current_value, 0) > 0 then coalesce(a.current_value, 0)
          else coalesce(a.total_cost_basis, a.purchase_value, 0)
        end
      ), 0)::numeric(20,8)
    into v_asset_count, v_total_basis
    from public.assets a
    where a.user_id = v_user_id
      and a.asset_type_id = v_allocation_asset_type_id
      and lower(coalesce(a.status::text, '')) = 'active';

    v_allocation_preview := jsonb_build_object(
      'enabled', true,
      'method', v_allocation_method,
      'target_scope', v_allocation_scope,
      'target_asset_type_id', v_allocation_asset_type_id,
      'target_asset_type_name', v_asset_type_name,
      'active_asset_count', v_asset_count,
      'total_basis', v_total_basis,
      'estimated_total', (v_amount + v_fee + v_tax)::numeric(18,2)
    );
  end if;

  return jsonb_build_object(
    'next_run_date', v_next_run_date,
    'amount', v_amount,
    'fee', v_fee,
    'tax', v_tax,
    'transaction_type', v_transaction_type,
    'frequency', v_frequency,
    'interval_count', v_interval_count,
    'allocation_preview', v_allocation_preview
  );
end;
$$;

drop function if exists public.create_recurring_rule(jsonb);
create function public.create_recurring_rule(payload jsonb)
returns table (
  rule_id uuid,
  next_run_date date,
  status text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_name text;
  v_rule_type text;
  v_transaction_type text;
  v_amount numeric(18,2);
  v_fee numeric(18,2);
  v_tax numeric(18,2);
  v_wallet_id uuid;
  v_to_wallet_id uuid;
  v_asset_id uuid;
  v_frequency text;
  v_interval_count integer;
  v_start_date date;
  v_end_date date;
  v_next_run_date date;
  v_status text;
  v_description_template text;
  v_reference_prefix text;
  v_allocation_enabled boolean;
  v_allocation_method text;
  v_allocation_scope text;
  v_allocation_asset_type_id uuid;
  v_preview jsonb;
  v_rule_id uuid;
begin
  v_user_id := public.current_app_user_id();
  if v_user_id is null then
    raise exception 'Authenticated application user is required';
  end if;

  v_preview := public.preview_recurring_rule(payload);

  v_name := nullif(trim(coalesce(payload->>'name', '')), '');
  if v_name is null then
    raise exception 'name is required';
  end if;

  v_rule_type := lower(trim(coalesce(payload->>'rule_type', payload->>'ruleType', 'generic_expense')));
  v_transaction_type := v_preview->>'transaction_type';
  v_amount := (v_preview->>'amount')::numeric(18,2);
  v_fee := (v_preview->>'fee')::numeric(18,2);
  v_tax := (v_preview->>'tax')::numeric(18,2);
  v_frequency := v_preview->>'frequency';
  v_interval_count := (v_preview->>'interval_count')::integer;
  v_start_date := coalesce(nullif(payload->>'start_date', '')::date, nullif(payload->>'startDate', '')::date, current_date);
  v_end_date := coalesce(nullif(payload->>'end_date', '')::date, nullif(payload->>'endDate', '')::date);
  v_next_run_date := (v_preview->>'next_run_date')::date;
  v_status := lower(trim(coalesce(payload->>'status', 'active')));
  v_description_template := nullif(trim(coalesce(payload->>'description_template', payload->>'descriptionTemplate', '')), '');
  v_reference_prefix := nullif(trim(coalesce(payload->>'reference_prefix', payload->>'referencePrefix', '')), '');
  v_wallet_id := coalesce(nullif(payload->>'wallet_id', '')::uuid, nullif(payload->>'walletId', '')::uuid);
  v_to_wallet_id := coalesce(nullif(payload->>'to_wallet_id', '')::uuid, nullif(payload->>'toWalletId', '')::uuid);
  v_asset_id := coalesce(nullif(payload->>'asset_id', '')::uuid, nullif(payload->>'assetId', '')::uuid);
  v_allocation_enabled := coalesce(nullif(payload->>'allocation_enabled', '')::boolean, nullif(payload->>'allocationEnabled', '')::boolean, false);
  v_allocation_method := case when v_allocation_enabled then lower(trim(coalesce(payload->>'allocation_method', payload->>'allocationMethod', ''))) else null end;
  v_allocation_scope := case when v_allocation_enabled then lower(trim(coalesce(payload->>'allocation_target_scope', payload->>'allocationTargetScope', 'asset_type'))) else null end;
  v_allocation_asset_type_id := case when v_allocation_enabled then coalesce(nullif(payload->>'allocation_target_asset_type_id', '')::uuid, nullif(payload->>'allocationTargetAssetTypeId', '')::uuid) else null end;

  if v_status not in ('active', 'paused', 'archived') then
    raise exception 'Unsupported status %. Supported values: active, paused, archived', v_status;
  end if;

  if v_wallet_id is not null and not exists (select 1 from public.wallets w where w.id = v_wallet_id and w.user_id = v_user_id) then
    raise exception 'wallet_id % does not belong to current user', v_wallet_id;
  end if;

  if v_to_wallet_id is not null and not exists (select 1 from public.wallets w where w.id = v_to_wallet_id and w.user_id = v_user_id) then
    raise exception 'to_wallet_id % does not belong to current user', v_to_wallet_id;
  end if;

  if v_asset_id is not null and not exists (select 1 from public.assets a where a.id = v_asset_id and a.user_id = v_user_id) then
    raise exception 'asset_id % does not belong to current user', v_asset_id;
  end if;

  if v_transaction_type = 'transfer' and (v_wallet_id is null or v_to_wallet_id is null) then
    raise exception 'Transfer recurring rules require wallet_id and to_wallet_id';
  end if;

  if v_transaction_type = 'transfer' and v_wallet_id = v_to_wallet_id then
    raise exception 'Transfer recurring rules require different source and destination wallets';
  end if;

  if v_transaction_type in ('asset_purchase', 'asset_sale') and (v_wallet_id is null or v_asset_id is null) then
    raise exception '% recurring rules require wallet_id and asset_id', v_transaction_type;
  end if;

  insert into public.recurring_rules (
    user_id,
    name,
    rule_type,
    transaction_type,
    amount,
    fee,
    tax,
    wallet_id,
    to_wallet_id,
    asset_id,
    frequency,
    interval_count,
    start_date,
    end_date,
    next_run,
    next_run_date,
    status,
    is_active,
    description_template,
    reference_prefix,
    allocation_enabled,
    allocation_method,
    allocation_target_scope,
    allocation_target_asset_type_id
  )
  values (
    v_user_id,
    v_name,
    v_rule_type,
    v_transaction_type::public.transaction_type,
    v_amount,
    v_fee,
    v_tax,
    v_wallet_id,
    v_to_wallet_id,
    v_asset_id,
    v_frequency,
    v_interval_count,
    v_start_date,
    v_end_date,
    v_next_run_date,
    v_next_run_date,
    v_status,
    v_status = 'active',
    v_description_template,
    v_reference_prefix,
    v_allocation_enabled,
    v_allocation_method,
    v_allocation_scope,
    v_allocation_asset_type_id
  )
  returning id into v_rule_id;

  return query select v_rule_id, v_next_run_date, v_status;
end;
$$;

drop function if exists public.update_recurring_rule(uuid, jsonb);
create function public.update_recurring_rule(rule_id uuid, payload jsonb)
returns table (
  updated_rule_id uuid,
  next_run_date date,
  status text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_existing public.recurring_rules%rowtype;
  v_payload jsonb;
  v_preview jsonb;
  v_name text;
  v_rule_type text;
  v_transaction_type text;
  v_amount numeric(18,2);
  v_fee numeric(18,2);
  v_tax numeric(18,2);
  v_wallet_id uuid;
  v_to_wallet_id uuid;
  v_asset_id uuid;
  v_frequency text;
  v_interval_count integer;
  v_start_date date;
  v_end_date date;
  v_next_run_date date;
  v_status text;
  v_description_template text;
  v_reference_prefix text;
  v_allocation_enabled boolean;
  v_allocation_method text;
  v_allocation_scope text;
  v_allocation_asset_type_id uuid;
  v_schedule_changed boolean;
begin
  v_user_id := public.current_app_user_id();
  if v_user_id is null then
    raise exception 'Authenticated application user is required';
  end if;

  select *
    into v_existing
  from public.recurring_rules r
  where r.id = rule_id
    and r.user_id = v_user_id
  for update;

  if v_existing.id is null then
    raise exception 'recurring rule % was not found for current user', rule_id;
  end if;

  v_payload := jsonb_strip_nulls(jsonb_build_object(
    'name', coalesce(payload->>'name', v_existing.name),
    'rule_type', coalesce(payload->>'rule_type', payload->>'ruleType', v_existing.rule_type),
    'transaction_type', coalesce(payload->>'transaction_type', payload->>'transactionType', v_existing.transaction_type::text),
    'amount', coalesce(payload->>'amount', v_existing.amount::text),
    'fee', coalesce(payload->>'fee', v_existing.fee::text),
    'tax', coalesce(payload->>'tax', v_existing.tax::text),
    'wallet_id', coalesce(payload->>'wallet_id', payload->>'walletId', v_existing.wallet_id::text),
    'to_wallet_id', coalesce(payload->>'to_wallet_id', payload->>'toWalletId', v_existing.to_wallet_id::text),
    'asset_id', coalesce(payload->>'asset_id', payload->>'assetId', v_existing.asset_id::text),
    'frequency', coalesce(payload->>'frequency', v_existing.frequency),
    'interval_count', coalesce(payload->>'interval_count', payload->>'intervalCount', v_existing.interval_count::text),
    'start_date', coalesce(payload->>'start_date', payload->>'startDate', v_existing.start_date::text),
    'end_date', coalesce(payload->>'end_date', payload->>'endDate', v_existing.end_date::text),
    'allocation_enabled', coalesce(payload->>'allocation_enabled', payload->>'allocationEnabled', v_existing.allocation_enabled::text),
    'allocation_method', coalesce(payload->>'allocation_method', payload->>'allocationMethod', v_existing.allocation_method),
    'allocation_target_scope', coalesce(payload->>'allocation_target_scope', payload->>'allocationTargetScope', v_existing.allocation_target_scope),
    'allocation_target_asset_type_id', coalesce(payload->>'allocation_target_asset_type_id', payload->>'allocationTargetAssetTypeId', v_existing.allocation_target_asset_type_id::text)
  ));

  v_schedule_changed := payload ? 'frequency'
    or payload ? 'interval_count'
    or payload ? 'intervalCount'
    or payload ? 'start_date'
    or payload ? 'startDate';

  if payload ? 'next_run_date' or payload ? 'nextRunDate' then
    v_payload := v_payload || jsonb_build_object('next_run_date', coalesce(payload->>'next_run_date', payload->>'nextRunDate'));
  elsif not v_schedule_changed and v_existing.next_run_date is not null then
    v_payload := v_payload || jsonb_build_object('next_run_date', v_existing.next_run_date::text);
  end if;

  v_preview := public.preview_recurring_rule(v_payload);

  v_name := nullif(trim(coalesce(payload->>'name', v_existing.name)), '');
  if v_name is null then
    raise exception 'name is required';
  end if;

  v_rule_type := lower(trim(coalesce(payload->>'rule_type', payload->>'ruleType', v_existing.rule_type, 'generic_expense')));
  v_transaction_type := v_preview->>'transaction_type';
  v_amount := (v_preview->>'amount')::numeric(18,2);
  v_fee := (v_preview->>'fee')::numeric(18,2);
  v_tax := (v_preview->>'tax')::numeric(18,2);
  v_frequency := v_preview->>'frequency';
  v_interval_count := (v_preview->>'interval_count')::integer;
  v_start_date := coalesce(nullif(payload->>'start_date', '')::date, nullif(payload->>'startDate', '')::date, v_existing.start_date, current_date);
  v_end_date := coalesce(nullif(payload->>'end_date', '')::date, nullif(payload->>'endDate', '')::date, v_existing.end_date);
  v_next_run_date := (v_preview->>'next_run_date')::date;
  v_status := lower(trim(coalesce(payload->>'status', v_existing.status, 'active')));
  v_description_template := coalesce(nullif(trim(coalesce(payload->>'description_template', payload->>'descriptionTemplate', '')), ''), v_existing.description_template);
  v_reference_prefix := coalesce(nullif(trim(coalesce(payload->>'reference_prefix', payload->>'referencePrefix', '')), ''), v_existing.reference_prefix);
  v_wallet_id := coalesce(nullif(payload->>'wallet_id', '')::uuid, nullif(payload->>'walletId', '')::uuid, v_existing.wallet_id);
  v_to_wallet_id := coalesce(nullif(payload->>'to_wallet_id', '')::uuid, nullif(payload->>'toWalletId', '')::uuid, v_existing.to_wallet_id);
  v_asset_id := coalesce(nullif(payload->>'asset_id', '')::uuid, nullif(payload->>'assetId', '')::uuid, v_existing.asset_id);
  v_allocation_enabled := coalesce(nullif(payload->>'allocation_enabled', '')::boolean, nullif(payload->>'allocationEnabled', '')::boolean, v_existing.allocation_enabled, false);
  v_allocation_method := case when v_allocation_enabled then lower(trim(coalesce(payload->>'allocation_method', payload->>'allocationMethod', v_existing.allocation_method, ''))) else null end;
  v_allocation_scope := case when v_allocation_enabled then lower(trim(coalesce(payload->>'allocation_target_scope', payload->>'allocationTargetScope', v_existing.allocation_target_scope, 'asset_type'))) else null end;
  v_allocation_asset_type_id := case when v_allocation_enabled then coalesce(nullif(payload->>'allocation_target_asset_type_id', '')::uuid, nullif(payload->>'allocationTargetAssetTypeId', '')::uuid, v_existing.allocation_target_asset_type_id) else null end;

  if v_status not in ('active', 'paused', 'archived') then
    raise exception 'Unsupported status %. Supported values: active, paused, archived', v_status;
  end if;

  if v_wallet_id is not null and not exists (select 1 from public.wallets w where w.id = v_wallet_id and w.user_id = v_user_id) then
    raise exception 'wallet_id % does not belong to current user', v_wallet_id;
  end if;

  if v_to_wallet_id is not null and not exists (select 1 from public.wallets w where w.id = v_to_wallet_id and w.user_id = v_user_id) then
    raise exception 'to_wallet_id % does not belong to current user', v_to_wallet_id;
  end if;

  if v_asset_id is not null and not exists (select 1 from public.assets a where a.id = v_asset_id and a.user_id = v_user_id) then
    raise exception 'asset_id % does not belong to current user', v_asset_id;
  end if;

  if v_transaction_type = 'transfer' and (v_wallet_id is null or v_to_wallet_id is null) then
    raise exception 'Transfer recurring rules require wallet_id and to_wallet_id';
  end if;

  if v_transaction_type = 'transfer' and v_wallet_id = v_to_wallet_id then
    raise exception 'Transfer recurring rules require different source and destination wallets';
  end if;

  if v_transaction_type in ('asset_purchase', 'asset_sale') and (v_wallet_id is null or v_asset_id is null) then
    raise exception '% recurring rules require wallet_id and asset_id', v_transaction_type;
  end if;

  update public.recurring_rules
  set
    name = v_name,
    rule_type = v_rule_type,
    transaction_type = v_transaction_type::public.transaction_type,
    amount = v_amount,
    fee = v_fee,
    tax = v_tax,
    wallet_id = v_wallet_id,
    to_wallet_id = v_to_wallet_id,
    asset_id = v_asset_id,
    frequency = v_frequency,
    interval_count = v_interval_count,
    start_date = v_start_date,
    end_date = v_end_date,
    next_run = v_next_run_date,
    next_run_date = v_next_run_date,
    status = v_status,
    is_active = v_status = 'active',
    description_template = v_description_template,
    reference_prefix = v_reference_prefix,
    allocation_enabled = v_allocation_enabled,
    allocation_method = v_allocation_method,
    allocation_target_scope = v_allocation_scope,
    allocation_target_asset_type_id = v_allocation_asset_type_id
  where recurring_rules.id = rule_id
    and recurring_rules.user_id = v_user_id;

  return query select rule_id, v_next_run_date, v_status;
end;
$$;

drop function if exists public.toggle_recurring_rule(uuid, text);
create function public.toggle_recurring_rule(rule_id uuid, status text)
returns table (
  updated_rule_id uuid,
  updated_status text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_status text := lower(trim(coalesce(status, '')));
begin
  v_user_id := public.current_app_user_id();
  if v_user_id is null then
    raise exception 'Authenticated application user is required';
  end if;

  if v_status not in ('active', 'paused', 'archived') then
    raise exception 'Unsupported status %. Supported values: active, paused, archived', status;
  end if;

  update public.recurring_rules r
  set
    status = v_status,
    is_active = v_status = 'active'
  where r.id = rule_id
    and r.user_id = v_user_id
  returning r.id into updated_rule_id;

  if updated_rule_id is null then
    raise exception 'recurring rule % was not found for current user', rule_id;
  end if;

  updated_status := v_status;
  return next;
end;
$$;

drop function if exists public.archive_recurring_rule(uuid);
create function public.archive_recurring_rule(rule_id uuid)
returns table (
  archived_rule_id uuid,
  status text
)
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  select t.updated_rule_id, t.updated_status
  from public.toggle_recurring_rule(rule_id, 'archived') t;
end;
$$;

comment on function public.preview_recurring_rule(jsonb) is
  'Validates a recurring rule payload and returns schedule/allocation preview without writing data.';
comment on function public.create_recurring_rule(jsonb) is
  'Creates a recurring rule template after validating ownership and schedule inputs. Does not generate transactions.';
comment on function public.update_recurring_rule(uuid, jsonb) is
  'Updates editable recurring rule template fields for the current user. Does not generate transactions.';
comment on function public.toggle_recurring_rule(uuid, text) is
  'Sets a recurring rule status to active, paused, or archived for the current user.';
comment on function public.archive_recurring_rule(uuid) is
  'Soft-archives a recurring rule for the current user.';

revoke all on function public.calculate_recurring_next_run_date(date, text, integer, date) from public;
revoke all on function public.is_supported_recurring_transaction_type(text) from public;
revoke all on function public.preview_recurring_rule(jsonb) from public;
revoke all on function public.create_recurring_rule(jsonb) from public;
revoke all on function public.update_recurring_rule(uuid, jsonb) from public;
revoke all on function public.toggle_recurring_rule(uuid, text) from public;
revoke all on function public.archive_recurring_rule(uuid) from public;

grant execute on function public.calculate_recurring_next_run_date(date, text, integer, date) to authenticated;
grant execute on function public.is_supported_recurring_transaction_type(text) to authenticated;
grant execute on function public.preview_recurring_rule(jsonb) to authenticated;
grant execute on function public.create_recurring_rule(jsonb) to authenticated;
grant execute on function public.update_recurring_rule(uuid, jsonb) to authenticated;
grant execute on function public.toggle_recurring_rule(uuid, text) to authenticated;
grant execute on function public.archive_recurring_rule(uuid) to authenticated;

commit;
