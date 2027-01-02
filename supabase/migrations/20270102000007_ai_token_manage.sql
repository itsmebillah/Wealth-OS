-- AI token: create accounts/categories, edit entries, SIP, reports. No delete path.
begin;
create or replace function public.ai_token_manage(p_token_hash text, p jsonb)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  v_type text := lower(coalesce(p->>'type',''));
  v_idem text := nullif(p->>'idempotency_key','');
  v_tok public.ai_access_tokens%rowtype;
  v_user uuid; v_auth uuid; v_id text; v_wallet uuid; v_plan uuid; v_rows int;
  v_from date;
begin
  v_tok := public.ai_token_verify(p_token_hash,
    case when v_type in ('report','transactions') then 'read'
         when v_type like 'sip%' then 'share' else 'entry' end);
  v_user := v_tok.user_id;
  select auth_user_id into v_auth from public.users where id = v_user;
  -- Act as the token owner so the app's own ownership checks apply.
  perform set_config('request.jwt.claims', json_build_object('sub', v_auth, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_auth::text, true);

  if v_type = 'transactions' then
    v_from := coalesce(nullif(p->>'from','')::date, current_date - 60);
    return jsonb_build_object('ok', true,
      'transactions', (select coalesce(jsonb_agg(x), '[]') from (
        select t.id, t.transaction_date as date, t.transaction_type as type, t.amount, t.description as note, w.name as wallet
        from public.transactions t left join public.wallets w on w.id = t.wallet_id
        where t.user_id = v_user and t.transaction_date >= v_from
        order by t.transaction_date desc limit 100) x),
      'daan', (select coalesce(jsonb_agg(x), '[]') from (
        select id, entry_date as date, entry_type, amount, section from public.daan_fund_entries
        where user_id = v_user and entry_date >= v_from order by entry_date desc limit 50) x),
      'loan', (select coalesce(jsonb_agg(x), '[]') from (
        select id, entry_date as date, entry_type, amount from public.loan_entries
        where user_id = v_user and entry_date >= v_from order by entry_date desc limit 50) x));
  elsif v_type = 'report' then
    v_from := date_trunc('month', coalesce(nullif(p->>'month','') || '-01', current_date::text)::date)::date;
    return jsonb_build_object('ok', true, 'month', to_char(v_from, 'YYYY-MM'),
      'totals_by_type', (select coalesce(jsonb_object_agg(transaction_type, total), '{}') from (
        select transaction_type, sum(amount) as total from public.transactions
        where user_id = v_user and transaction_date >= v_from and transaction_date < v_from + interval '1 month'
        group by transaction_type) x),
      'balances', (select coalesce(jsonb_agg(jsonb_build_object('wallet', w.name, 'balance', b.current_balance)), '[]')
        from public.wallets w join public.wallet_balances b on b.wallet_id = w.id where w.user_id = v_user),
      'loans', (select coalesce(jsonb_agg(to_jsonb(l)), '[]') from public.loan_balances() l),
      'daan', (select to_jsonb(d) from public.daan_loan_summary() d),
      'sip_plans', (select coalesce(jsonb_agg(jsonb_build_object('symbol', symbol, 'amount', amount, 'frequency', frequency)), '[]')
        from public.sip_plans where user_id = v_user));
  end if;

  if v_idem is not null then
    perform pg_advisory_xact_lock(hashtext(v_tok.id::text || ':' || v_idem));
    select result_id into v_id from public.ai_token_audit where token_id = v_tok.id and idempotency_key = v_idem;
    if found then return jsonb_build_object('ok', true, 'duplicate', true, 'id', v_id, 'type', v_type); end if;
  end if;

  if v_type = 'new_account' then
    select a.financial_account_id::text into v_id from public.create_financial_account(jsonb_build_object(
      'name', p->>'name', 'accountType', p->>'account_type',
      'openingBalance', coalesce(nullif(p->>'opening_balance',''), '0'))) a;
  elsif v_type = 'new_category' then
    insert into public.user_custom_categories (user_id, kind, name)
    values (v_user, coalesce(nullif(p->>'kind',''), 'transaction'), trim(p->>'name')) returning id::text into v_id;
  elsif v_type = 'edit' then
    v_id := p->>'id';
    if coalesce(p->>'record','transaction') = 'transaction' then
      if nullif(trim(p->>'wallet'),'') is not null then
        select id into v_wallet from public.wallets where user_id = v_user and lower(name) = lower(trim(p->>'wallet'));
        if v_wallet is null then raise exception 'wallet not found: use an exact account name'; end if;
      end if;
      update public.transactions set
        amount = coalesce(nullif(p->>'amount','')::numeric, amount),
        transaction_date = coalesce(nullif(p->>'date_new','')::date, transaction_date),
        description = coalesce(p->>'note', description),
        wallet_id = coalesce(v_wallet, wallet_id)
      where id = v_id::uuid and user_id = v_user and investment_trade_id is null;
    elsif p->>'record' = 'daan' then
      update public.daan_fund_entries set amount = coalesce(nullif(p->>'amount','')::numeric, amount),
        entry_date = coalesce(nullif(p->>'date_new','')::date, entry_date),
        section = coalesce(p->>'section', section)
      where id = v_id::uuid and user_id = v_user;
    elsif p->>'record' = 'loan' then
      update public.loan_entries set amount = coalesce(nullif(p->>'amount','')::numeric, amount),
        entry_date = coalesce(nullif(p->>'date_new','')::date, entry_date)
      where id = v_id::uuid and user_id = v_user;
    else raise exception 'record: transaction|daan|loan';
    end if;
    get diagnostics v_rows = row_count;
    if v_rows = 0 then raise exception 'entry not found or cannot be edited here'; end if;
  elsif v_type = 'sip_new' then
    insert into public.sip_plans (user_id, symbol, amount, frequency, start_date)
    values (v_user, upper(trim(p->>'symbol')), (p->>'amount')::numeric,
      coalesce(nullif(p->>'frequency',''), 'monthly'), (p->>'date')::date) returning id::text into v_id;
  elsif v_type = 'sip_pay' then
    select id into v_plan from public.sip_plans where user_id = v_user and upper(symbol) = upper(trim(p->>'symbol')) limit 1;
    if v_plan is null then raise exception 'SIP plan not found'; end if;
    perform public.record_sip_installment(v_plan, nullif(p->>'price','')::numeric, (p->>'date')::date, false);
    v_id := v_plan::text;
  else raise exception 'unknown type';
  end if;

  update public.ai_access_tokens set last_used_at = now() where id = v_tok.id;
  insert into public.ai_token_audit (token_id, user_id, action, idempotency_key, result_id)
  values (v_tok.id, v_user, v_type, v_idem, v_id);
  return jsonb_build_object('ok', true, 'id', v_id, 'type', v_type);
end $$;
revoke all on function public.ai_token_manage(text, jsonb) from public, anon, authenticated;
grant execute on function public.ai_token_manage(text, jsonb) to service_role;
commit;
