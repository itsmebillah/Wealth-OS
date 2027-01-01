(function () {
  var ctx = window.wealthServiceContext || {};
  var ensureClient = ctx.ensureClient;

  // Per-user AI token (Settings > Profile). Raw token ekbar-i dekhay,
  // DB-te hash thake. Scope: entry | share | read.
  var LABELS = {
    en: { aiToken: "AI Token", create: "Create AI Token", revoke: "Revoke" },
    bn: { aiToken: "AI টোকেন", create: "AI টোকেন তৈরি করুন", revoke: "বাতিল করুন" }
  };
  function labels(lang) { return LABELS[lang === "bn" ? "bn" : "en"]; }

  async function listTokens() {
    var r = await ensureClient().from("ai_access_tokens")
      .select("id,label,token_prefix,scopes,is_active,expires_at,last_used_at,created_at")
      .order("created_at", { ascending: false });
    if (r.error) throw r.error;
    return r.data || [];
  }
  async function createToken(label, scopes, expiresDays) {
    var r = await ensureClient().rpc("create_ai_token", {
      p_label: label || "",
      p_scopes: scopes && scopes.length ? scopes : ["entry", "share"],
      p_expires_days: expiresDays == null ? 90 : expiresDays
    });
    if (r.error) throw r.error;
    return r.data; // raw token, shown once
  }
  async function revokeToken(id) {
    var r = await ensureClient().rpc("revoke_ai_token", { p_id: id });
    if (r.error) throw r.error;
  }

  window.wealthAiToken = {
    labels: labels,
    listTokens: listTokens,
    createToken: createToken,
    revokeToken: revokeToken
  };
})();
