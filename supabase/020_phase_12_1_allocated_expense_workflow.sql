begin;

-- ============================================================================
-- Phase 12.1: Allocated expense creation workflow
-- Scope:
--   - creates one real source expense transaction
--   - creates one expense allocation master
--   - creates immutable allocation lines
--   - supports asset_type scope only
--   - supports equal and value_based methods only
--   - commits atomically inside one database function call
-- ============================================================================

drop function if exists public.create_allocated_expense(uuid, uuid, date, numeric, numeric, numeric, text, text, text, text);
create function public.create_allocated_expense(
  p_asset_type_id uuid,
  p_wallet_id uuid,
  p_transaction_date date,
  p_amount numeric,
  p_fee numeric,
  p_tax numeric,
  p_description text,
  p_reference_no text,
  p_allocation_method text,
  p_source_transaction_type text
)
returns table (
  source_transaction_id uuid,
  allocation_id uuid,
  allocated_asset_count integer,
  allocated_total_amount numeric(18,2)
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_wallet_owner uuid;
  v_asset_type_code text := '';
  v_asset_type_name text := '';
  v_source_transaction_id uuid;
  v_allocation_id uuid;
  v_allocation_method text := lower(coalesce(trim(p_allocation_method), 'equal'));
  v_source_transaction_type text := lower(coalesce(trim(p_source_transaction_type), 'expense'));
  v_amount numeric(18,2) := coalesce(p_amount, 0)::numeric(18,2);
  v_fee numeric(18,2) := coalesce(p_fee, 0)::numeric(18,2);
  v_tax numeric(18,2) := coalesce(p_tax, 0)::numeric(18,2);
  v_source_total numeric(18,2);
  v_asset_count integer := 0;
  v_total_basis numeric(20,8) := 0;
  v_target_snapshot jsonb := '{}'::jsonb;
  v_inserted_line_count integer := 0;
begin
  v_user_id := public.current_app_user_id();

  if v_user_id is null then
    raise exception 'Authenticated application user is required';
  end if;

  if p_asset_type_id is null then
    raise exception 'asset_type_id is required for allocated expense workflow';
  end if;

  if p_wallet_id is null then
    raise exception 'wallet_id is required for allocated expense workflow';
  end if;

  if p_transaction_date is null then
    raise exception 'transaction_date is required for allocated expense workflow';
  end if;

  if v_allocation_method not in ('equal', 'value_based') then
    raise exception 'Unsupported allocation_method %. Supported methods: equal, value_based', p_allocation_method;
  end if;

  if v_source_transaction_type not in ('expense', 'maintenance_fee') then
    raise exception 'Unsupported source transaction type %. Supported types: expense, maintenance_fee', p_source_transaction_type;
  end if;

  if v_amount < 0 or v_fee < 0 or v_tax < 0 then
    raise exception 'amount, fee, and tax must be greater than or equal to zero';
  end if;

  v_source_total := (v_amount + v_fee + v_tax)::numeric(18,2);

  if v_source_total <= 0 then
    raise exception 'Allocated expense workflow requires a positive source total amount';
  end if;

  select w.user_id
    into v_wallet_owner
  from public.wallets w
  where w.id = p_wallet_id;

  if v_wallet_owner is null then
    raise exception 'wallet_id % does not exist', p_wallet_id;
  end if;

  if v_wallet_owner <> v_user_id then
    raise exception 'wallet_id % does not belong to current user', p_wallet_id;
  end if;

  select
    coalesce(at.code, ''),
    coalesce(at.name, '')
  into
    v_asset_type_code,
    v_asset_type_name
  from public.asset_types at
  where at.id = p_asset_type_id;

  if v_asset_type_name = '' then
    raise exception 'asset_type_id % does not exist', p_asset_type_id;
  end if;

  select
    count(*)::integer,
    coalesce(sum(
      case
        when coalesce(a.current_value, 0) > 0 then coalesce(a.current_value, 0)
        else coalesce(a.total_cost_basis, a.purchase_value, 0)
      end
    ), 0)::numeric(20,8)
  into
    v_asset_count,
    v_total_basis
  from public.assets a
  where a.user_id = v_user_id
    and a.asset_type_id = p_asset_type_id
    and lower(coalesce(a.status::text, '')) = 'active';

  if v_asset_count = 0 then
    raise exception 'No active assets found for asset type %', v_asset_type_name;
  end if;

  if round(v_source_total * 100) < v_asset_count then
    raise exception 'Source total amount % is too small to allocate across % assets while preserving immutable positive lines', v_source_total, v_asset_count;
  end if;

  if v_allocation_method = 'value_based' and v_total_basis <= 0 then
    raise exception 'Value-based allocation requires positive total basis across target assets';
  end if;

  select jsonb_build_object(
    'target_scope', 'asset_type',
    'allocation_method', v_allocation_method,
    'selection_basis', case when v_allocation_method = 'equal' then 'equal_cents' else 'effective_asset_value' end,
    'asset_type_id', p_asset_type_id,
    'asset_type_code', v_asset_type_code,
    'asset_type_name', v_asset_type_name,
    'asset_count', v_asset_count,
    'source_total_amount', v_source_total,
    'assets', coalesce(jsonb_agg(
      jsonb_build_object(
        'asset_id', a.id,
        'asset_name', a.name,
        'status', a.status::text,
        'current_value', coalesce(a.current_value, 0),
        'purchase_value', coalesce(a.purchase_value, 0),
        'effective_basis_value', case
          when coalesce(a.current_value, 0) > 0 then coalesce(a.current_value, 0)
          else coalesce(a.total_cost_basis, a.purchase_value, 0)
        end
      )
      order by a.name, a.id
    ), '[]'::jsonb)
  )
  into v_target_snapshot
  from public.assets a
  where a.user_id = v_user_id
    and a.asset_type_id = p_asset_type_id
    and lower(coalesce(a.status::text, '')) = 'active';

  insert into public.transactions (
    user_id,
    wallet_id,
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
    p_wallet_id,
    null,
    p_transaction_date,
    v_source_transaction_type::public.transaction_type,
    v_amount,
    v_fee,
    v_tax,
    coalesce(p_description, ''),
    nullif(trim(coalesce(p_reference_no, '')), '')
  )
  returning id into v_source_transaction_id;

  insert into public.expense_allocations (
    user_id,
    source_transaction_id,
    allocation_date,
    allocation_method,
    target_scope,
    target_asset_type_id,
    target_scope_key,
    target_scope_label,
    target_snapshot,
    notes
  )
  values (
    v_user_id,
    v_source_transaction_id,
    p_transaction_date,
    v_allocation_method,
    'asset_type',
    p_asset_type_id,
    null,
    v_asset_type_name,
    v_target_snapshot,
    coalesce(p_description, '')
  )
  returning id into v_allocation_id;

  if v_allocation_method = 'equal' then
    insert into public.expense_allocation_lines (
      allocation_id,
      user_id,
      asset_id,
      asset_name_snapshot,
      asset_type_id_snapshot,
      asset_type_code_snapshot,
      asset_type_name_snapshot,
      asset_tags_snapshot,
      basis_value,
      basis_weight,
      allocated_amount
    )
    with candidates as (
      select
        a.id as asset_id,
        a.name as asset_name,
        a.asset_type_id,
        coalesce(at.code, '') as asset_type_code,
        coalesce(at.name, '') as asset_type_name,
        coalesce(a.tags, '{}'::text[]) as asset_tags,
        row_number() over (order by a.name, a.id) as rn,
        count(*) over () as line_count,
        round(v_source_total * 100)::bigint as total_cents
      from public.assets a
      left join public.asset_types at
        on at.id = a.asset_type_id
      where a.user_id = v_user_id
        and a.asset_type_id = p_asset_type_id
        and lower(coalesce(a.status::text, '')) = 'active'
    ),
    finalized as (
      select
        asset_id,
        asset_name,
        asset_type_id,
        asset_type_code,
        asset_type_name,
        asset_tags,
        1::numeric(20,8) as basis_value,
        (1::numeric(20,8) / line_count::numeric(20,8)) as basis_weight,
        (
          (total_cents / line_count)
          + case when rn <= (total_cents % line_count) then 1 else 0 end
        )::bigint as allocated_cents
      from candidates
    )
    select
      v_allocation_id,
      v_user_id,
      asset_id,
      asset_name,
      asset_type_id,
      nullif(asset_type_code, ''),
      nullif(asset_type_name, ''),
      asset_tags,
      basis_value,
      basis_weight,
      (allocated_cents::numeric / 100)::numeric(18,2) as allocated_amount
    from finalized
    order by asset_name, asset_id;
  else
    insert into public.expense_allocation_lines (
      allocation_id,
      user_id,
      asset_id,
      asset_name_snapshot,
      asset_type_id_snapshot,
      asset_type_code_snapshot,
      asset_type_name_snapshot,
      asset_tags_snapshot,
      basis_value,
      basis_weight,
      allocated_amount
    )
    with candidates as (
      select
        a.id as asset_id,
        a.name as asset_name,
        a.asset_type_id,
        coalesce(at.code, '') as asset_type_code,
        coalesce(at.name, '') as asset_type_name,
        coalesce(a.tags, '{}'::text[]) as asset_tags,
        case
          when coalesce(a.current_value, 0) > 0 then coalesce(a.current_value, 0)::numeric(20,8)
          else coalesce(a.total_cost_basis, a.purchase_value, 0)::numeric(20,8)
        end as basis_value
      from public.assets a
      left join public.asset_types at
        on at.id = a.asset_type_id
      where a.user_id = v_user_id
        and a.asset_type_id = p_asset_type_id
        and lower(coalesce(a.status::text, '')) = 'active'
    ),
    prepared as (
      select
        asset_id,
        asset_name,
        asset_type_id,
        asset_type_code,
        asset_type_name,
        asset_tags,
        basis_value,
        row_number() over (order by asset_name, asset_id) as rn,
        count(*) over () as line_count,
        sum(basis_value) over () as total_basis,
        round(v_source_total * 100)::bigint as total_cents
      from candidates
    ),
    weighted as (
      select
        *,
        (basis_value / nullif(total_basis, 0))::numeric(20,8) as basis_weight,
        greatest(total_cents - line_count, 0)::bigint as remaining_cents
      from prepared
    ),
    floors as (
      select
        *,
        floor(remaining_cents::numeric * basis_weight)::bigint as floor_extra_cents,
        ((remaining_cents::numeric * basis_weight) - floor(remaining_cents::numeric * basis_weight)) as remainder_fraction
      from weighted
    ),
    ranked as (
      select
        *,
        sum(floor_extra_cents) over () as floor_extra_total,
        row_number() over (order by remainder_fraction desc, asset_name, asset_id) as remainder_rank
      from floors
    ),
    finalized as (
      select
        asset_id,
        asset_name,
        asset_type_id,
        asset_type_code,
        asset_type_name,
        asset_tags,
        basis_value,
        basis_weight,
        (
          1
          + floor_extra_cents
          + case
              when remainder_rank <= (remaining_cents - floor_extra_total) then 1
              else 0
            end
        )::bigint as allocated_cents
      from ranked
    )
    select
      v_allocation_id,
      v_user_id,
      asset_id,
      asset_name,
      asset_type_id,
      nullif(asset_type_code, ''),
      nullif(asset_type_name, ''),
      asset_tags,
      basis_value,
      basis_weight,
      (allocated_cents::numeric / 100)::numeric(18,2) as allocated_amount
    from finalized
    order by asset_name, asset_id;
  end if;

  select count(*)::integer
    into v_inserted_line_count
  from public.expense_allocation_lines l
  where l.allocation_id = v_allocation_id;

  return query
  select
    v_source_transaction_id,
    v_allocation_id,
    v_inserted_line_count,
    v_source_total;
end;
$$;

comment on function public.create_allocated_expense(uuid, uuid, date, numeric, numeric, numeric, text, text, text, text) is
  'Atomically creates one source expense transaction, one asset_type expense allocation master, and immutable allocation lines using equal or value_based allocation.';

revoke all on function public.create_allocated_expense(uuid, uuid, date, numeric, numeric, numeric, text, text, text, text) from public;
grant execute on function public.create_allocated_expense(uuid, uuid, date, numeric, numeric, numeric, text, text, text, text) to authenticated;

commit;

-- Verification SQL
-- 1. Confirm RPC exists
-- select routine_name
-- from information_schema.routines
-- where routine_schema = 'public'
--   and routine_name = 'create_allocated_expense';
--
-- 2. Smoke test inside rollback
-- begin;
--   select *
--   from public.create_allocated_expense(
--     p_asset_type_id := '00000000-0000-0000-0000-000000000000',
--     p_wallet_id := '00000000-0000-0000-0000-000000000000',
--     p_transaction_date := current_date,
--     p_amount := 100,
--     p_fee := 0,
--     p_tax := 0,
--     p_description := 'Allocated expense smoke test',
--     p_reference_no := 'ALLOC-TEST',
--     p_allocation_method := 'equal',
--     p_source_transaction_type := 'expense'
--   );
-- rollback;
--
-- 3. Inspect created allocation integrity
-- select
--   ea.id as allocation_id,
--   ea.source_transaction_id,
--   ea.allocation_method,
--   ea.target_scope,
--   ea.source_total_amount,
--   count(l.id) as line_count,
--   coalesce(sum(l.allocated_amount), 0)::numeric(18,2) as allocated_total
-- from public.expense_allocations ea
-- left join public.expense_allocation_lines l
--   on l.allocation_id = ea.id
-- group by ea.id
-- order by ea.created_at desc
-- limit 20;
