begin;

-- ============================================================================
-- Phase 17.0: Global Search
-- Scope:
--   - canonical search RPC across persisted Wealth OS entities
--   - assets, wallets, transactions, goals, recurring rules, and budgets
--   - notification and activity-log search are merged in the frontend because
--     those experiences are currently generated from existing data, not tables
--   - no document search
-- ============================================================================

do $$
begin
  if to_regclass('public.assets') is null then
    raise exception 'Phase 17.0 requires public.assets';
  end if;

  if to_regclass('public.wallets') is null then
    raise exception 'Phase 17.0 requires public.wallets';
  end if;

  if to_regclass('public.transactions') is null then
    raise exception 'Phase 17.0 requires public.transactions';
  end if;

  if to_regclass('public.goals') is null then
    raise exception 'Phase 17.0 requires public.goals';
  end if;

  if to_regclass('public.recurring_rules') is null then
    raise exception 'Phase 17.0 requires public.recurring_rules';
  end if;

  if to_regclass('public.budget_periods') is null then
    raise exception 'Phase 17.0 requires public.budget_periods';
  end if;

  if to_regclass('public.budget_lines') is null then
    raise exception 'Phase 17.0 requires public.budget_lines';
  end if;
end $$;

create or replace function public.global_search(
  p_query text,
  p_limit integer default 50
)
returns table (
  result_type text,
  result_id uuid,
  title text,
  subtitle text,
  description text,
  action_type text,
  target_id uuid,
  route text,
  created_at timestamptz,
  search_rank integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_query text := lower(trim(coalesce(p_query, '')));
  v_pattern text;
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
begin
  v_user_id := public.current_app_user_id();
  if v_user_id is null then
    raise exception 'Authenticated application user is required';
  end if;

  if length(v_query) < 2 then
    return;
  end if;

  v_pattern := '%' || v_query || '%';

  return query
  select *
  from (
    select
      'asset'::text as result_type,
      a.id as result_id,
      a.name::text as title,
      concat_ws(' · ', coalesce(at.name, ac.name), initcap(a.status::text), 'Value ' || coalesce(a.current_value, 0)::text || ' BDT')::text as subtitle,
      coalesce(a.notes, '')::text as description,
      'asset'::text as action_type,
      a.id as target_id,
      'assets'::text as route,
      a.created_at,
      case
        when lower(coalesce(a.name, '')) = v_query then 100
        when lower(coalesce(a.name, '')) like v_pattern then 90
        when lower(array_to_string(coalesce(a.tags, '{}'::text[]), ' ')) like v_pattern then 80
        else 60
      end as search_rank
    from public.assets a
    left join (
      select id, name::text as name
      from public.asset_types
    ) at
      on at.id = a.asset_type_id
    left join (
      select id, name::text as name
      from public.asset_categories
    ) ac
      on ac.id = a.category_id
    where a.user_id = v_user_id
      and (
        lower(coalesce(a.name, '')) like v_pattern
        or lower(coalesce(a.notes, '')) like v_pattern
        or lower(array_to_string(coalesce(a.tags, '{}'::text[]), ' ')) like v_pattern
      )

    union all

    select
      'wallet'::text as result_type,
      w.id as result_id,
      w.name::text as title,
      concat_ws(' · ', initcap(w.wallet_type::text), initcap(w.status::text), w.currency_code)::text as subtitle,
      coalesce(w.notes, '')::text as description,
      'wallet'::text as action_type,
      w.id as target_id,
      'wallets'::text as route,
      w.created_at,
      case
        when lower(coalesce(w.name, '')) = v_query then 100
        when lower(coalesce(w.name, '')) like v_pattern then 90
        else 60
      end as search_rank
    from public.wallets w
    where w.user_id = v_user_id
      and (
        lower(coalesce(w.name, '')) like v_pattern
        or lower(coalesce(w.notes, '')) like v_pattern
        or lower(coalesce(w.wallet_type::text, '')) like v_pattern
      )

    union all

    select
      'transaction'::text as result_type,
      t.id as result_id,
      coalesce(nullif(t.description, ''), initcap(replace(t.transaction_type::text, '_', ' ')))::text as title,
      concat_ws(' · ', t.transaction_date::text, initcap(replace(t.transaction_type::text, '_', ' ')), coalesce(t.amount, 0)::text || ' BDT')::text as subtitle,
      concat_ws(' · ', coalesce(t.reference_no, ''), coalesce(a.name, ''), coalesce(w.name, ''))::text as description,
      'transaction'::text as action_type,
      t.id as target_id,
      'transactions'::text as route,
      t.created_at,
      case
        when lower(coalesce(t.reference_no, '')) = v_query then 100
        when lower(coalesce(t.description, '')) like v_pattern then 90
        when lower(coalesce(t.reference_no, '')) like v_pattern then 85
        else 65
      end as search_rank
    from public.transactions t
    left join public.assets a
      on a.id = t.asset_id
     and a.user_id = t.user_id
    left join public.wallets w
      on w.id = t.wallet_id
     and w.user_id = t.user_id
    where t.user_id = v_user_id
      and (
        lower(coalesce(t.description, '')) like v_pattern
        or lower(coalesce(t.reference_no, '')) like v_pattern
        or lower(t.transaction_type::text) like v_pattern
        or lower(coalesce(a.name, '')) like v_pattern
        or lower(coalesce(w.name, '')) like v_pattern
        or t.id::text = v_query
      )

    union all

    select
      'goal'::text as result_type,
      g.id as result_id,
      g.name::text as title,
      concat_ws(' · ', initcap(g.status::text), 'Target ' || coalesce(g.target_amount, 0)::text || ' BDT')::text as subtitle,
      coalesce(g.notes, '')::text as description,
      'goal'::text as action_type,
      g.id as target_id,
      'goals'::text as route,
      g.created_at,
      case
        when lower(coalesce(g.name, '')) = v_query then 100
        when lower(coalesce(g.name, '')) like v_pattern then 90
        else 60
      end as search_rank
    from public.goals g
    where g.user_id = v_user_id
      and (
        lower(coalesce(g.name, '')) like v_pattern
        or lower(coalesce(g.notes, '')) like v_pattern
        or lower(coalesce(g.priority::text, '')) like v_pattern
        or lower(g.status::text) like v_pattern
      )

    union all

    select
      'recurring_rule'::text as result_type,
      r.id as result_id,
      r.name::text as title,
      concat_ws(' · ', initcap(replace(coalesce(r.rule_type, ''), '_', ' ')), initcap(replace(r.transaction_type::text, '_', ' ')), coalesce(r.amount, 0)::text || ' BDT')::text as subtitle,
      concat_ws(' · ', coalesce(r.description_template, ''), coalesce(r.reference_prefix, ''), coalesce(r.frequency, ''))::text as description,
      'recurring_rule'::text as action_type,
      r.id as target_id,
      'recurring'::text as route,
      r.created_at,
      case
        when lower(coalesce(r.name, '')) = v_query then 100
        when lower(coalesce(r.name, '')) like v_pattern then 90
        when lower(coalesce(r.reference_prefix, '')) like v_pattern then 85
        else 60
      end as search_rank
    from public.recurring_rules r
    where r.user_id = v_user_id
      and (
        lower(coalesce(r.name, '')) like v_pattern
        or lower(coalesce(r.description_template, '')) like v_pattern
        or lower(coalesce(r.reference_prefix, '')) like v_pattern
        or lower(coalesce(r.rule_type, '')) like v_pattern
        or lower(coalesce(r.frequency, '')) like v_pattern
        or lower(r.transaction_type::text) like v_pattern
      )

    union all

    select
      'budget'::text as result_type,
      bl.id as result_id,
      case
        when bl.scope_type = 'overall' then 'Overall Budget'
        when bl.scope_type = 'category' then initcap(replace(coalesce(bl.scope_key, 'Category'), '_', ' '))
        when bl.scope_type = 'asset_type' then coalesce(at.name, 'Asset Type Budget')
        when bl.scope_type = 'wallet' then coalesce(w.name, 'Wallet Budget')
        else 'Budget'
      end::text as title,
      concat_ws(' · ', initcap(bp.period_type), bp.period_start::text, coalesce(bl.budget_amount, 0)::text || ' BDT')::text as subtitle,
      concat_ws(' · ', coalesce(bp.name, ''), coalesce(bl.notes, ''), coalesce(bl.scope_key, ''), coalesce(at.name, ''), coalesce(w.name, ''))::text as description,
      'budget'::text as action_type,
      bl.id as target_id,
      ('budget:' || bp.period_type)::text as route,
      bl.created_at,
      case
        when lower(coalesce(bp.name, '')) = v_query then 100
        when lower(coalesce(bp.name, '')) like v_pattern then 85
        when lower(coalesce(bl.scope_key, '')) like v_pattern then 80
        else 60
      end as search_rank
    from public.budget_lines bl
    join public.budget_periods bp
      on bp.id = bl.budget_period_id
     and bp.user_id = bl.user_id
    left join (
      select id, name::text as name
      from public.asset_types
    ) at
      on at.id = bl.asset_type_id
    left join public.wallets w
      on w.id = bl.wallet_id
     and w.user_id = bl.user_id
    where bl.user_id = v_user_id
      and bl.status <> 'archived'
      and (
        lower(coalesce(bp.name, '')) like v_pattern
        or lower(coalesce(bl.notes, '')) like v_pattern
        or lower(coalesce(bl.scope_key, '')) like v_pattern
        or lower(coalesce(at.name, '')) like v_pattern
        or lower(coalesce(w.name, '')) like v_pattern
        or lower(bl.scope_type) like v_pattern
        or lower(bl.direction) like v_pattern
      )
  ) search_rows
  order by search_rank desc, created_at desc nulls last
  limit v_limit;
end;
$$;

comment on function public.global_search(text, integer) is
  'Canonical Wealth OS search RPC for assets, wallets, transactions, goals, recurring rules, and budgets.';

revoke all on function public.global_search(text, integer) from public;
grant execute on function public.global_search(text, integer) to authenticated;

commit;
