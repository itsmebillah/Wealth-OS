begin;
create table if not exists public.daan_rules (
  user_id uuid primary key references public.users(id) on delete cascade,
  income_percent numeric(5,2) not null default 0 check (income_percent between 0 and 100),
  daily_amount numeric(18,2) not null default 0 check (daily_amount >= 0),
  start_date date not null default current_date
);
alter table public.daan_rules enable row level security;
revoke all on public.daan_rules from anon, authenticated;
grant select, insert, update on public.daan_rules to authenticated;
drop policy if exists daan_rules_own on public.daan_rules;
create policy daan_rules_own on public.daan_rules for all to authenticated
  using (user_id = public.current_app_user_id()) with check (user_id = public.current_app_user_id());

-- Dues are derived, never stored, and never touch wallet balances.
create or replace function public.daan_due()
returns table(percent_due numeric, daily_due numeric)
language sql stable security invoker set search_path = public as $$
  select
    greatest(0, round(r.income_percent / 100 * coalesce((select sum(t.amount) from public.transactions t
        where t.user_id = r.user_id and t.transaction_type = 'income' and t.transaction_date >= r.start_date), 0), 2)
      - coalesce((select sum(e.amount) from public.daan_fund_entries e
        where e.user_id = r.user_id and e.entry_type = 'deposit' and e.entry_date >= r.start_date), 0)),
    greatest(0, r.daily_amount * greatest(0, (now() at time zone 'Asia/Dhaka')::date - r.start_date + 1)
      - coalesce((select sum(e.amount) from public.daan_fund_entries e
        where e.user_id = r.user_id and e.entry_type = 'donation' and e.section = 'Daily' and e.entry_date >= r.start_date), 0))
  from public.daan_rules r where r.user_id = public.current_app_user_id();
$$;
revoke all on function public.daan_due() from public, anon;
grant execute on function public.daan_due() to authenticated;
commit;
