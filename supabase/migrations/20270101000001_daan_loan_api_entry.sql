-- Wealth OS: Daan fund, loan ledger, per-user API entry keys.
-- Ported concepts from masum-finance (daan_fund, loans/loan_people, add-entry API).
-- Multi-user: every row carries user_id -> public.users(id); RLS own-rows only
-- via public.current_app_user_id(). No personal data in this migration.
-- Net worth: loan receivable counts as asset, loan payable as liability,
-- daan fund stays fully separate (excluded), matching masum-finance rule.
begin;

create table if not exists public.daan_fund_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  entry_date date not null,
  entry_type text not null check (entry_type in ('deposit','donation','fee','adjustment')),
  amount numeric(18,2) not null check (amount > 0),
  section text not null default '',
  note text not null default '',
  wallet_id uuid references public.wallets(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);
create index if not exists idx_daan_user_date on public.daan_fund_entries(user_id, entry_date desc);

create table if not exists public.loan_people (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  opening_owed_to_you numeric(18,2) not null default 0 check (opening_owed_to_you >= 0),
  opening_you_owe numeric(18,2) not null default 0 check (opening_you_owe >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);
create unique index if not exists uq_loan_people_user_name on public.loan_people(user_id, lower(name));

create table if not exists public.loan_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  person_id uuid references public.loan_people(id) on delete set null,
  person_name text not null check (length(trim(person_name)) > 0),
  entry_date date not null,
  -- lent: you lent; repayment: got back; borrowed: you borrowed; repaid: you paid back
  entry_type text not null check (entry_type in ('lent','repayment','borrowed','repaid')),
  amount numeric(18,2) not null check (amount > 0),
  wallet_id uuid references public.wallets(id) on delete set null,
  note text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);
create index if not exists idx_loan_user_date on public.loan_entries(user_id, entry_date desc);
create index if not exists idx_loan_user_person on public.loan_entries(user_id, lower(person_name));

-- API entry keys: only SHA-256 hash stored, raw key shown once at creation.
create table if not exists public.api_entry_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  label text not null default '',
  key_hash text not null unique,
  is_active boolean not null default true,
  last_used_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);
create index if not exists idx_api_keys_user on public.api_entry_keys(user_id) where is_active;

drop trigger if exists trg_daan_updated_at on public.daan_fund_entries;
create trigger trg_daan_updated_at before update on public.daan_fund_entries
  for each row execute function public.set_updated_at();
drop trigger if exists trg_loan_people_updated_at on public.loan_people;
create trigger trg_loan_people_updated_at before update on public.loan_people
  for each row execute function public.set_updated_at();
drop trigger if exists trg_loan_entries_updated_at on public.loan_entries;
create trigger trg_loan_entries_updated_at before update on public.loan_entries
  for each row execute function public.set_updated_at();

alter table public.daan_fund_entries enable row level security;
alter table public.loan_people enable row level security;
alter table public.loan_entries enable row level security;
alter table public.api_entry_keys enable row level security;

drop policy if exists daan_own on public.daan_fund_entries;
create policy daan_own on public.daan_fund_entries for all to authenticated
  using (user_id = public.current_app_user_id())
  with check (user_id = public.current_app_user_id());
drop policy if exists loan_people_own on public.loan_people;
create policy loan_people_own on public.loan_people for all to authenticated
  using (user_id = public.current_app_user_id())
  with check (user_id = public.current_app_user_id());
drop policy if exists loan_entries_own on public.loan_entries;
create policy loan_entries_own on public.loan_entries for all to authenticated
  using (user_id = public.current_app_user_id())
  with check (user_id = public.current_app_user_id());
-- key_hash never readable by clients: manage via RPCs below only.
drop policy if exists api_keys_own_meta on public.api_entry_keys;
create policy api_keys_own_meta on public.api_entry_keys for select to authenticated
  using (user_id = public.current_app_user_id());

revoke all on public.daan_fund_entries, public.loan_people, public.loan_entries from anon;
revoke all on public.api_entry_keys from anon, authenticated;
grant select, insert, update, delete on public.daan_fund_entries, public.loan_people, public.loan_entries to authenticated;
grant select (id, label, is_active, last_used_at, created_at) on public.api_entry_keys to authenticated;

-- Per-person loan balances for the signed-in user.
create or replace function public.loan_balances()
returns table(person_name text, owed_to_you numeric(18,2), you_owe numeric(18,2), net numeric(18,2))
language sql stable security definer set search_path = public as $$
  with people as (
    select lower(name) as k, name,
      opening_owed_to_you as oty, opening_you_owe as oyo
    from public.loan_people where user_id = public.current_app_user_id()
  ), entries as (
    select lower(person_name) as k, max(person_name) as name,
      sum(amount) filter (where entry_type = 'lent') as lent,
      sum(amount) filter (where entry_type = 'repayment') as repaid_back,
      sum(amount) filter (where entry_type = 'borrowed') as borrowed,
      sum(amount) filter (where entry_type = 'repaid') as repaid_out
    from public.loan_entries where user_id = public.current_app_user_id()
    group by lower(person_name)
  ), keys as (select k from people union select k from entries)
  select coalesce(p.name, e.name),
    (coalesce(p.oty,0) + coalesce(e.lent,0) - coalesce(e.repaid_back,0))::numeric(18,2),
    (coalesce(p.oyo,0) + coalesce(e.borrowed,0) - coalesce(e.repaid_out,0))::numeric(18,2),
    ((coalesce(p.oty,0) + coalesce(e.lent,0) - coalesce(e.repaid_back,0))
     - (coalesce(p.oyo,0) + coalesce(e.borrowed,0) - coalesce(e.repaid_out,0)))::numeric(18,2)
  from keys left join people p on p.k = keys.k left join entries e on e.k = keys.k
  order by 1;
$$;

-- Daan + loan summary aligned with net worth / asset ranking:
-- receivable = asset side, payable = liability side, daan separate.
create or replace function public.daan_loan_summary()
returns table(daan_balance numeric(18,2), daan_deposited numeric(18,2),
  daan_donated numeric(18,2), loan_receivable numeric(18,2),
  loan_payable numeric(18,2), loan_net numeric(18,2))
language sql stable security definer set search_path = public as $$
  select
    coalesce((select sum(case entry_type when 'deposit' then amount
        when 'adjustment' then amount else -amount end)
      from public.daan_fund_entries where user_id = public.current_app_user_id()),0)::numeric(18,2),
    coalesce((select sum(amount) from public.daan_fund_entries
      where user_id = public.current_app_user_id() and entry_type='deposit'),0)::numeric(18,2),
    coalesce((select sum(amount) from public.daan_fund_entries
      where user_id = public.current_app_user_id() and entry_type='donation'),0)::numeric(18,2),
    coalesce((select sum(greatest(owed_to_you,0)) from public.loan_balances()),0)::numeric(18,2),
    coalesce((select sum(greatest(you_owe,0)) from public.loan_balances()),0)::numeric(18,2),
    coalesce((select sum(net) from public.loan_balances()),0)::numeric(18,2);
$$;

-- Net worth including loans (daan excluded). Wraps canonical current_net_worth().
create or replace function public.current_net_worth_with_loans()
returns table(current_cash numeric(18,2), current_asset_value numeric(18,2),
  loan_receivable numeric(18,2), loan_payable numeric(18,2),
  current_net_worth numeric(18,2), daan_balance_separate numeric(18,2))
language sql stable security definer set search_path = public as $$
  select n.current_cash, n.current_asset_value, s.loan_receivable, s.loan_payable,
    (n.current_net_worth + s.loan_receivable - s.loan_payable)::numeric(18,2),
    s.daan_balance
  from public.current_net_worth() n cross join public.daan_loan_summary() s;
$$;

-- Create an API key: returns raw key once, stores only its SHA-256 hash.
create or replace function public.create_api_entry_key(p_label text default '')
returns text language plpgsql security definer set search_path = public as $$
declare v_user uuid := public.current_app_user_id(); v_key text;
begin
  if v_user is null then raise exception 'not signed in'; end if;
  v_key := 'wos_' || encode(gen_random_bytes(24), 'hex');
  insert into public.api_entry_keys(user_id, label, key_hash)
  values (v_user, coalesce(p_label,''), encode(sha256(v_key::bytea), 'hex'));
  return v_key;
end $$;

create or replace function public.revoke_api_entry_key(p_id uuid)
returns void language sql security definer set search_path = public as $$
  update public.api_entry_keys set is_active = false
  where id = p_id and user_id = public.current_app_user_id();
$$;

revoke all on function public.loan_balances(), public.daan_loan_summary(),
  public.current_net_worth_with_loans(), public.create_api_entry_key(text),
  public.revoke_api_entry_key(uuid) from public, anon;
grant execute on function public.loan_balances(), public.daan_loan_summary(),
  public.current_net_worth_with_loans(), public.create_api_entry_key(text),
  public.revoke_api_entry_key(uuid) to authenticated;

commit;
