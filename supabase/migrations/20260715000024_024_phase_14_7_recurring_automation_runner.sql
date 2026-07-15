begin;

-- ============================================================================
-- Phase 14.7: Recurring Automation Runner
-- Scope:
--   - executes active recurring rules due on or before a run date
--   - delegates generation to public.run_recurring_rule_once()
--   - continues when an individual rule fails
--   - records failed attempts in recurring_rule_runs for notification/activity
--   - does not add frontend behavior or scheduler wiring
-- ============================================================================

do $$
begin
  if to_regclass('public.recurring_rules') is null then
    raise exception 'Phase 14.7 requires public.recurring_rules';
  end if;

  if to_regclass('public.recurring_rule_runs') is null then
    raise exception 'Phase 14.7 requires public.recurring_rule_runs';
  end if;
end $$;

drop function if exists public.run_due_recurring_rules(date);
create function public.run_due_recurring_rules(run_date date default current_date)
returns table (
  rule_id uuid,
  transaction_id uuid,
  allocation_id uuid,
  next_run_date date,
  run_status text,
  error_message text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_run_date date := coalesce(run_date, current_date);
  v_rule record;
  v_result record;
  v_error text;
begin
  v_user_id := public.current_app_user_id();
  if v_user_id is null then
    raise exception 'Authenticated application user is required';
  end if;

  for v_rule in
    select
      r.id,
      r.next_run_date
    from public.recurring_rules r
    where r.user_id = v_user_id
      and lower(coalesce(r.status, '')) = 'active'
      and r.next_run_date is not null
      and r.next_run_date <= v_run_date
    order by r.next_run_date asc, r.created_at asc, r.id asc
  loop
    begin
      select *
        into v_result
      from public.run_recurring_rule_once(v_rule.id, v_rule.next_run_date);

      update public.recurring_rule_runs rrr
      set run_mode = 'scheduled'
      where rrr.user_id = v_user_id
        and rrr.rule_id = v_rule.id
        and rrr.scheduled_for = v_rule.next_run_date
        and rrr.run_status = 'generated';

      rule_id := v_rule.id;
      transaction_id := v_result.transaction_id;
      allocation_id := v_result.allocation_id;
      next_run_date := v_result.next_run_date;
      run_status := v_result.run_status;
      error_message := null;
      return next;
    exception when others then
      v_error := sqlerrm;

      insert into public.recurring_rule_runs (
        user_id,
        rule_id,
        scheduled_for,
        run_mode,
        run_status,
        error_message
      )
      values (
        v_user_id,
        v_rule.id,
        v_rule.next_run_date,
        'scheduled',
        'failed',
        v_error
      )
      on conflict (rule_id, scheduled_for) do update
      set
        run_status = case
          when public.recurring_rule_runs.run_status = 'generated' then public.recurring_rule_runs.run_status
          else 'failed'
        end,
        error_message = case
          when public.recurring_rule_runs.run_status = 'generated' then public.recurring_rule_runs.error_message
          else excluded.error_message
        end
      where public.recurring_rule_runs.user_id = v_user_id;

      rule_id := v_rule.id;
      transaction_id := null;
      allocation_id := null;
      next_run_date := v_rule.next_run_date;
      run_status := 'failed';
      error_message := v_error;
      return next;
    end;
  end loop;
end;
$$;

comment on function public.run_due_recurring_rules(date) is
  'Runs active recurring rules due on or before the supplied date for the current user, recording per-rule generated or failed results.';

revoke all on function public.run_due_recurring_rules(date) from public;
grant execute on function public.run_due_recurring_rules(date) to authenticated;

commit;
