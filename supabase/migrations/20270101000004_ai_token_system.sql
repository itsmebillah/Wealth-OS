-- Wealth OS: per-user AI token system.
-- Prottek user-er alada token (Profile theke banano jay). Raw token ekbar
-- dekhay, DB-te shudhu SHA-256 hash. Scope: entry | share | read.
-- AI diye sob entry: expense/income/deposit/withdrawal/transfer/profit/
-- interest/fee/adjustment, daan, loan, share buy/sell/dividend/price.
-- Share entry canonical record_investment_buy / execute_investment_sell
-- RPC diyei jay (duplicate accounting logic na). Visual/UI style bodlano na.
begin;

create table if not exists public.ai_access_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  label text not null default '',
  token_prefix text not null default '',
  token_hash text not null unique,
  scopes text[] not null default array['entry','share'],
  is_active boolean not null default true,
  expires_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  constraint ai_tokens_scopes_valid check (
    cardinality(scopes) between 1 and 3
    and scopes <@ array['entry','share','read']::text[]
  )
);
create index if not exists idx_ai_tokens_user
  on public.ai_access_tokens(user_id) where is_active;

create table if not exists public.ai_token_audit (
  id uuid primary key default gen_random_uuid(),
  token_id uuid not null references public.ai_access_tokens(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  action text not null,
  idempotency_key text,
  result_id text,
  created_at timestamptz not null default timezone('utc', now())
);
create unique index if not exists uq_ai_audit_idempotency
  on public.ai_token_audit(token_id, idempotency_key)
  where idempotency_key is not null;
create index if not exists idx_ai_audit_user_date
  on public.ai_token_audit(user_id, created_at desc);

alter table public.ai_access_tokens enable row level security;
alter table public.ai_token_audit enable row level security;
drop policy if exists ai_tokens_own_meta on public.ai_access_tokens;
create policy ai_tokens_own_meta on public.ai_access_tokens
  for select to authenticated
  using (user_id = public.current_app_user_id());
drop policy if exists ai_audit_own on public.ai_token_audit;
create policy ai_audit_own on public.ai_token_audit
  for select to authenticated
  using (user_id = public.current_app_user_id());
revoke all on public.ai_access_tokens, public.ai_token_audit from anon, authenticated;
-- token_hash kokhono client-e jabe na.
grant select (id, label, token_prefix, scopes, is_active, expires_at,
              last_used_at, created_at)
  on public.ai_access_tokens to authenticated;
grant select on public.ai_token_audit to authenticated;

create or replace function public.create_ai_token(
  p_label text default '',
  p_scopes text[] default array['entry','share'],
  p_expires_days integer default 90
) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare v_user uuid := public.current_app_user_id(); v_token text;
begin
  if v_user is null then raise exception 'not signed in'; end if;
  if p_scopes is null or cardinality(p_scopes) = 0
     or not (p_scopes <@ array['entry','share','read']::text[]) then
    raise exception 'scopes: entry, share, read';
  end if;
  if p_expires_days is not null and p_expires_days not between 1 and 365 then
    raise exception 'expires_days: 1-365 or null';
  end if;
  if (select count(*) from public.ai_access_tokens
      where user_id = v_user and is_active) >= 10 then
    raise exception 'max 10 active AI tokens; revoke one first';
  end if;
  v_token := 'wos_ai_' || encode(gen_random_bytes(24), 'hex');
  insert into public.ai_access_tokens
    (user_id, label, token_prefix, token_hash, scopes, expires_at)
  values (v_user, coalesce(p_label,''), left(v_token, 14),
          encode(sha256(v_token::bytea), 'hex'),
          (select array_agg(distinct s) from unnest(p_scopes) s),
          case when p_expires_days is null then null
               else now() + make_interval(days => p_expires_days) end);
  return v_token;
end $$;

create or replace function public.revoke_ai_token(p_id uuid)
returns void language sql security definer set search_path = public, extensions as $$
  update public.ai_access_tokens set is_active = false
  where id = p_id and user_id = public.current_app_user_id();
$$;

-- Internal: token hash diye verify. Shudhu service_role (edge function).
create or replace function public.ai_token_verify(p_token_hash text, p_scope text)
returns public.ai_access_tokens
language plpgsql security definer set search_path = public, extensions as $$
declare v_tok public.ai_access_tokens%rowtype;
begin
  select * into v_tok from public.ai_access_tokens
  where token_hash = p_token_hash and is_active
    and (expires_at is null or expires_at > now());
  if not found then raise exception 'invalid or expired AI token'; end if;
  if not (p_scope = any(v_tok.scopes)) then
    raise exception 'AI token scope missing: %', p_scope;
  end if;
  return v_tok;
end $$;

create or replace function public.ai_token_read(p_token_hash text, p_action text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_tok public.ai_access_tokens%rowtype; v_out jsonb;
begin
  v_tok := public.ai_token_verify(p_token_hash, 'read');
  if p_action = 'profile' then
    select jsonb_build_object('id', id, 'full_name', full_name, 'email', email)
      into v_out from public.users where id = v_tok.user_id;
  elsif p_action = 'accounts' then
    select jsonb_build_object(
      'wallets', coalesce((select jsonb_agg(jsonb_build_object(
          'id', id, 'name', name, 'type', wallet_type) order by name)
        from public.wallets where user_id = v_tok.user_id), '[]'::jsonb),
      'financial_accounts', coalesce((select jsonb_agg(jsonb_build_object(
          'id', id, 'name', name, 'status', status) order by name)
        from public.financial_accounts
        where user_id = v_tok.user_id and status = 'active'), '[]'::jsonb))
      into v_out;
  elsif p_action = 'positions' then
    select coalesce(jsonb_agg(jsonb_build_object(
        'position_id', p.id, 'symbol', i.symbol, 'name', i.name,
        'quantity', p.quantity, 'average_cost', p.average_cost,
        'market_price', p.market_price, 'market_value', p.market_value)
        order by i.symbol), '[]'::jsonb)
      into v_out
      from public.positions p join public.instruments i on i.id = p.instrument_id
      where p.user_id = v_tok.user_id and p.status = 'open';
    v_out := jsonb_build_object('positions', v_out);
  else
    raise exception 'action: profile|accounts|positions';
  end if;
  update public.ai_access_tokens set last_used_at = now() where id = v_tok.id;
  insert into public.ai_token_audit(token_id, user_id, action)
  values (v_tok.id, v_tok.user_id, 'read:' || p_action);
  return v_out;
end $$;

create or replace function public.ai_token_entry(p_token_hash text, p jsonb)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_type text := lower(coalesce(p->>'type',''));
  v_scope text;
  v_tok public.ai_access_tokens%rowtype;
  v_user uuid; v_auth uuid;
  v_date date; v_amount numeric(18,2); v_note text := coalesce(p->>'note', p->>'details','');
  v_wallet uuid; v_to_wallet uuid; v_account uuid; v_position uuid;
  v_result text; v_idem text := nullif(trim(coalesce(p->>'idempotency_key','')),'');
  v_existing text; v_buy jsonb; v_sell jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'payload must be a JSON object';
  end if;
  v_scope := case when v_type like 'share%' then 'share' else 'entry' end;
  v_tok := public.ai_token_verify(p_token_hash, v_scope);
  v_user := v_tok.user_id;

  if v_idem is not null then
    perform pg_advisory_xact_lock(hashtext(v_tok.id::text || ':' || v_idem));
    select result_id into v_existing from public.ai_token_audit
    where token_id = v_tok.id and idempotency_key = v_idem;
    if found then
      return jsonb_build_object('ok', true, 'duplicate', true,
                                'id', v_existing, 'type', v_type);
    end if;
  end if;

  begin v_date := coalesce(nullif(p->>'date',''), nullif(p->>'tradeDate',''))::date;
  exception when others then raise exception 'date (YYYY-MM-DD) required'; end;
  if v_date is null then raise exception 'date (YYYY-MM-DD) required'; end if;
  v_amount := nullif(p->>'amount','')::numeric;

  -- wallet resolve: wallet_id ba wallet name (nijer account-er moddhei)
  if nullif(p->>'wallet_id','') is not null then
    select id into v_wallet from public.wallets
    where id = (p->>'wallet_id')::uuid and user_id = v_user;
  elsif nullif(trim(coalesce(p->>'wallet','')),'') is not null then
    select id into v_wallet from public.wallets
    where user_id = v_user and lower(name) = lower(trim(p->>'wallet'));
  end if;
  if nullif(p->>'to_wallet_id','') is not null then
    select id into v_to_wallet from public.wallets
    where id = (p->>'to_wallet_id')::uuid and user_id = v_user;
  elsif nullif(trim(coalesce(p->>'to_wallet','')),'') is not null then
    select id into v_to_wallet from public.wallets
    where user_id = v_user and lower(name) = lower(trim(p->>'to_wallet'));
  end if;

  if v_type in ('expense','income','deposit','withdrawal','profit',
                'interest','maintenance_fee','adjustment') then
    if v_amount is null or v_amount <= 0 then raise exception 'amount > 0 required'; end if;
    insert into public.transactions
      (user_id, wallet_id, transaction_date, transaction_type, amount, description)
    values (v_user, v_wallet, v_date, v_type, v_amount,
            nullif(coalesce(nullif(v_note,''), p->>'category',''),''))
    returning id::text into v_result;

  elsif v_type = 'transfer' then
    if v_amount is null or v_amount <= 0 then raise exception 'amount > 0 required'; end if;
    if v_wallet is null or v_to_wallet is null or v_wallet = v_to_wallet then
      raise exception 'transfer: wallet and to_wallet (different, own) required';
    end if;
    insert into public.transactions
      (user_id, wallet_id, to_wallet_id, transaction_date, transaction_type,
       amount, description)
    values (v_user, v_wallet, v_to_wallet, v_date, 'transfer', v_amount,
            nullif(v_note,''))
    returning id::text into v_result;

  elsif v_type = 'daan' then
    if v_amount is null or v_amount <= 0 then raise exception 'amount > 0 required'; end if;
    if coalesce(p->>'daan_type','deposit')
       not in ('deposit','donation','fee','adjustment') then
      raise exception 'daan_type: deposit|donation|fee|adjustment';
    end if;
    insert into public.daan_fund_entries
      (user_id, entry_date, entry_type, amount, section, note, wallet_id)
    values (v_user, v_date, coalesce(p->>'daan_type','deposit'), v_amount,
            coalesce(p->>'section',''), v_note, v_wallet)
    returning id::text into v_result;

  elsif v_type = 'loan' then
    if v_amount is null or v_amount <= 0 then raise exception 'amount > 0 required'; end if;
    if coalesce(p->>'loan_type','')
       not in ('lent','repayment','borrowed','repaid')
       or nullif(trim(coalesce(p->>'person','')),'') is null then
      raise exception 'loan_type: lent|repayment|borrowed|repaid and person required';
    end if;
    insert into public.loan_entries
      (user_id, person_name, entry_date, entry_type, amount, wallet_id, note)
    values (v_user, trim(p->>'person'), v_date, p->>'loan_type', v_amount,
            v_wallet, v_note)
    returning id::text into v_result;

  elsif v_type in ('share_buy','share_sell','share_dividend','share_price') then
    -- Canonical share RPC current_app_user_id() (auth) diye chole; token
    -- owner-er auth id transaction-local bosiye sei RPC-i call kori.
    select auth_user_id into v_auth from public.users where id = v_user;
    if v_auth is null then
      raise exception 'share entry needs an auth-linked profile';
    end if;
    perform set_config('request.jwt.claim.sub', v_auth::text, true);
    perform set_config('request.jwt.claims',
      jsonb_build_object('sub', v_auth::text, 'role', 'authenticated')::text, true);

    -- financial account resolve: id ba name
    if nullif(coalesce(p->>'fundingAccountId', p->>'destinationAccountId',''),'') is not null then
      select id into v_account from public.financial_accounts
      where id = coalesce(p->>'fundingAccountId', p->>'destinationAccountId')::uuid
        and user_id = v_user and status = 'active';
    elsif nullif(trim(coalesce(p->>'account','')),'') is not null then
      select id into v_account from public.financial_accounts
      where user_id = v_user and status = 'active'
        and lower(name) = lower(trim(p->>'account'));
    end if;
    -- position resolve: id ba symbol
    if nullif(p->>'positionId','') is not null then
      select id into v_position from public.positions
      where id = (p->>'positionId')::uuid and user_id = v_user and status = 'open';
    elsif nullif(trim(coalesce(p->>'symbol','')),'') is not null then
      select pos.id into v_position
      from public.positions pos
      join public.instruments i on i.id = pos.instrument_id
      where pos.user_id = v_user and pos.status = 'open'
        and upper(i.symbol) = upper(trim(p->>'symbol'))
      order by pos.opened_on desc nulls last limit 1;
    end if;

    if v_type = 'share_buy' then
      if v_account is null then
        raise exception 'share_buy: account (financial account name or fundingAccountId) required';
      end if;
      v_buy := jsonb_build_object(
        'positionId', coalesce(v_position::text, ''),
        'instrumentType', lower(coalesce(p->>'instrumentType','stock')),
        'name', coalesce(p->>'name', p->>'symbol',''),
        'symbol', upper(coalesce(p->>'symbol','')),
        'exchangeCode', upper(coalesce(p->>'exchangeCode','')),
        'fundingAccountId', v_account::text,
        'custodyAccountId', coalesce(nullif(p->>'custodyAccountId',''), v_account::text),
        'tradeDate', v_date::text,
        'quantity', nullif(p->>'quantity','')::numeric,
        'unitPrice', nullif(p->>'unitPrice','')::numeric,
        'fees', coalesce(nullif(p->>'fees','')::numeric, 0),
        'taxes', coalesce(nullif(p->>'taxes','')::numeric, 0),
        'marketPrice', coalesce(nullif(p->>'marketPrice','')::numeric,
                                 nullif(p->>'unitPrice','')::numeric),
        'costBasisMethod', lower(coalesce(p->>'costBasisMethod','average_cost')),
        'notes', v_note);
      v_result := public.record_investment_buy(v_buy)::text;

    elsif v_type = 'share_sell' then
      if v_position is null then
        raise exception 'share_sell: open position (positionId or symbol) not found';
      end if;
      if v_account is null then
        raise exception 'share_sell: account (destination) required';
      end if;
      v_sell := jsonb_build_object(
        'positionId', v_position::text,
        'destinationAccountId', v_account::text,
        'tradeDate', v_date::text,
        'quantity', nullif(p->>'quantity','')::numeric,
        'unitPrice', nullif(p->>'unitPrice','')::numeric,
        'fees', coalesce(nullif(p->>'fees','')::numeric, 0),
        'taxes', coalesce(nullif(p->>'taxes','')::numeric, 0));
      v_result := public.execute_investment_sell(v_sell)::text;

    elsif v_type = 'share_dividend' then
      if v_amount is null or v_amount <= 0 then raise exception 'amount > 0 required'; end if;
      if v_position is null then
        raise exception 'share_dividend: open position (positionId or symbol) not found';
      end if;
      insert into public.transactions
        (user_id, wallet_id, asset_id, transaction_date, transaction_type,
         amount, description)
      select v_user, v_wallet, legacy_asset_id, v_date, 'dividend', v_amount,
             nullif(coalesce(nullif(v_note,''), 'Dividend'),'')
      from public.positions where id = v_position
      returning id::text into v_result;

    else -- share_price
      if v_position is null then
        raise exception 'share_price: open position (positionId or symbol) not found';
      end if;
      v_result := public.update_position_market_price(
        v_position,
        coalesce(nullif(p->>'marketPrice','')::numeric,
                 nullif(p->>'unitPrice','')::numeric),
        v_date)::text;
    end if;

  else
    raise exception 'type: expense|income|deposit|withdrawal|transfer|profit|interest|maintenance_fee|adjustment|daan|loan|share_buy|share_sell|share_dividend|share_price';
  end if;

  update public.ai_access_tokens set last_used_at = now() where id = v_tok.id;
  insert into public.ai_token_audit(token_id, user_id, action, idempotency_key, result_id)
  values (v_tok.id, v_user, v_type, v_idem, v_result);
  return jsonb_build_object('ok', true, 'id', v_result, 'type', v_type);
end $$;

revoke all on function public.create_ai_token(text, text[], integer),
  public.revoke_ai_token(uuid) from public, anon;
grant execute on function public.create_ai_token(text, text[], integer),
  public.revoke_ai_token(uuid) to authenticated;
-- Verify/entry/read shudhu edge function (service_role) call korte parbe;
-- client token hash diye direct RPC call korte parbe na.
revoke all on function public.ai_token_verify(text, text),
  public.ai_token_entry(text, jsonb), public.ai_token_read(text, text)
  from public, anon, authenticated;
grant execute on function public.ai_token_verify(text, text),
  public.ai_token_entry(text, jsonb), public.ai_token_read(text, text)
  to service_role;

commit;
