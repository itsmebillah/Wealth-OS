-- Give every active, postable financial account its compatibility wallet.
-- Accounts sharing a name with an existing wallet are left for manual review.
begin;
alter table public.wallets disable trigger trg_wallets_sync_financial_account;
do $$
declare r record; v_wallet uuid;
begin
  for r in
    select fa.id, fa.user_id, fa.name, fa.currency_code, fa.notes, t.legacy_wallet_type
    from public.financial_accounts fa
    join public.financial_account_types t on t.id = fa.account_type_id
    where fa.legacy_wallet_id is null and fa.status = 'active'
      and t.legacy_wallet_type is not null
      and not exists (select 1 from public.wallets w
        where w.user_id = fa.user_id and lower(w.name) = lower(fa.name))
  loop
    insert into public.wallets (user_id, name, wallet_type, opening_balance, currency_code, notes, status)
    values (r.user_id, r.name, r.legacy_wallet_type::public.wallet_type, 0, r.currency_code, r.notes, 'active')
    returning id into v_wallet;
    update public.financial_accounts set legacy_wallet_id = v_wallet where id = r.id;
  end loop;
end $$;
alter table public.wallets enable trigger trg_wallets_sync_financial_account;
commit;
