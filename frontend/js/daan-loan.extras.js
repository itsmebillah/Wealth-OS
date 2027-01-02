/* Daan rules with dues, and loan opening balances. */
(function () {
  const db = () => window.wealthSupabase.client;
  const me = async () => (await window.wealthSupabase.getCurrentProfile()).id;
  const money = (n) => '৳' + Number(n || 0).toLocaleString('en-IN');
  function panel(id, page, html) {
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement('section');
      el.id = id; el.className = 'budget-section'; el.style.marginBottom = '18px';
      const host = document.getElementById(page);
      host.insertBefore(el, host.children[1]);
    }
    el.innerHTML = html;
    return el;
  }
  const field = (name, label, type, value) =>
    `<div class="form-group"><label>${label}</label><input class="form-input" name="${name}" type="${type}" ${type === 'number' ? 'min="0" step="0.01"' : ''} value="${value}" required></div>`;
  function onSave(el, work, reload) {
    el.querySelector('form').onsubmit = async (ev) => {
      ev.preventDefault();
      const r = await work(Object.fromEntries(new FormData(ev.target)));
      if (r.error) return toast('Could not save. Please try again.', 'error');
      toast('Saved', 'success');
      reload();
    };
  }
  const daan = window.loadDaanPage;
  window.loadDaanPage = async function () {
    await daan();
    const [rule, due] = await Promise.all([db().from('daan_rules').select('*').maybeSingle(), db().rpc('daan_due')]);
    if (rule.error || due.error) {
      console.warn('daan rules', rule.error || due.error);
      toast('Daan due could not be loaded.', 'error');
    }
    const r = rule.data || { income_percent: 0, daily_amount: 0, start_date: new Date().toLocaleDateString('en-CA') };
    const d = (due.data || [])[0] || {};
    const el = panel('daan-rules', 'page-daan', `
      <p class="settings-copy">Due from income: <b>${money(d.percent_due)}</b> · Daily daan due: <b>${money(d.daily_due)}</b></p>
      <form>${field('income_percent', 'Percent of income', 'number', Number(r.income_percent))}
        ${field('daily_amount', 'Daily amount', 'number', Number(r.daily_amount))}
        ${field('start_date', 'Start date', 'date', r.start_date)}
        <button class="btn-secondary btn-sm">Save rule</button>
        <button type="button" class="btn-primary btn-sm" id="pay-daily">Record today’s daily daan</button></form>`);
    onSave(el, async (v) => db().from('daan_rules').upsert({ user_id: await me(), ...v }), window.loadDaanPage);
    el.querySelector('#pay-daily').onclick = async (ev) => {
      if (!(Number(r.daily_amount) > 0)) return toast('Save a daily amount first.', 'info');
      ev.target.disabled = true;
      const res = await db().from('daan_fund_entries').insert({ user_id: await me(), entry_type: 'donation', section: 'Daily',
        amount: r.daily_amount, entry_date: new Date().toLocaleDateString('en-CA') });
      if (res.error) return toast('Could not record it.', 'error');
      window.loadDaanPage();
    };
  };
  const loans = window.loadLoansPage;
  window.loadLoansPage = async function () {
    await loans();
    const el = panel('loan-opening', 'page-loans', `<details><summary class="settings-copy">Set a person’s opening balance</summary>
      <form>${field('name', 'Person', 'text', '')}${field('oty', 'They owe you', 'number', 0)}${field('oyo', 'You owe them', 'number', 0)}
        <button class="btn-secondary btn-sm">Save opening balance</button></form></details>`);
    onSave(el, async (v) => {
      const all = await db().from('loan_people').select('id,name');
      if (all.error) return all;
      const name = v.name.trim();
      const found = all.data.find((p) => p.name.trim().toLowerCase() === name.toLowerCase());
      const values = { opening_owed_to_you: v.oty, opening_you_owe: v.oyo };
      return found ? db().from('loan_people').update(values).eq('id', found.id)
        : db().from('loan_people').insert({ user_id: await me(), name, ...values });
    }, window.loadLoansPage);
  };
})();
