(function () {
  var ctx = window.wealthServiceContext || {};
  var ensureClient = ctx.ensureClient;
  var getCurrentProfile = ctx.getCurrentProfile;

  // EN/BN labels. Daan = charity fund (separate from net worth).
  var LABELS = {
    en: { daan: "Daan Fund", loan: "Loans", receivable: "Owed to you",
          payable: "You owe", balance: "Balance", monthlyBudget: "Monthly Budget" },
    bn: { daan: "দান ফান্ড", loan: "লোন", receivable: "পাওনা",
          payable: "দেনা", balance: "ব্যালান্স", monthlyBudget: "মাসিক বাজেট" }
  };
  function labels(lang) { return LABELS[lang === "bn" ? "bn" : "en"]; }

  async function uid() {
    var profile = await getCurrentProfile();
    if (!profile || !profile.id) throw new Error("not signed in");
    return profile.id;
  }

  async function listDaan(limit) {
    var r = await ensureClient().from("daan_fund_entries")
      .select("*").order("entry_date", { ascending: false }).limit(limit || 100);
    if (r.error) throw r.error;
    return r.data || [];
  }
  async function addDaan(entry) {
    var r = await ensureClient().from("daan_fund_entries").insert({
      user_id: await uid(), entry_date: entry.date, entry_type: entry.type,
      amount: Number(entry.amount), section: entry.section || "", note: entry.note || ""
    }).select().single();
    if (r.error) throw r.error;
    return r.data;
  }
  async function listLoans(limit) {
    var r = await ensureClient().from("loan_entries")
      .select("*").order("entry_date", { ascending: false }).limit(limit || 100);
    if (r.error) throw r.error;
    return r.data || [];
  }
  async function addLoan(entry) {
    var r = await ensureClient().from("loan_entries").insert({
      user_id: await uid(), person_name: entry.person, entry_date: entry.date,
      entry_type: entry.type, amount: Number(entry.amount), note: entry.note || ""
    }).select().single();
    if (r.error) throw r.error;
    return r.data;
  }
  async function loanBalances() {
    var r = await ensureClient().rpc("loan_balances");
    if (r.error) throw r.error;
    return r.data || [];
  }
  async function summary() {
    var r = await ensureClient().rpc("daan_loan_summary");
    if (r.error) throw r.error;
    return Array.isArray(r.data) ? r.data[0] : r.data;
  }
  async function netWorthWithLoans() {
    var r = await ensureClient().rpc("current_net_worth_with_loans");
    if (r.error) throw r.error;
    return Array.isArray(r.data) ? r.data[0] : r.data;
  }
  async function createApiKey(label) {
    var r = await ensureClient().rpc("create_api_entry_key", { p_label: label || "" });
    if (r.error) throw r.error;
    return r.data; // raw key, shown once
  }
  async function listApiKeys() {
    var r = await ensureClient().from("api_entry_keys")
      .select("id,label,is_active,last_used_at,created_at")
      .order("created_at", { ascending: false });
    if (r.error) throw r.error;
    return r.data || [];
  }
  async function revokeApiKey(id) {
    var r = await ensureClient().rpc("revoke_api_entry_key", { p_id: id });
    if (r.error) throw r.error;
  }

  window.wealthDaanLoanService = {
    labels: labels, listDaan: listDaan, addDaan: addDaan,
    listLoans: listLoans, addLoan: addLoan, loanBalances: loanBalances,
    summary: summary, netWorthWithLoans: netWorthWithLoans,
    createApiKey: createApiKey, listApiKeys: listApiKeys, revokeApiKey: revokeApiKey
  };
})();
