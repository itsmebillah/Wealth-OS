(function () {
  var ctx = window.wealthServiceContext || {};
  var ensureClient = ctx.ensureClient;
  var getCurrentProfile = ctx.getCurrentProfile;

  // Analysis profiles the user selects. equityTarget = suggested share of
  // stock/ETF/mutual-fund value inside the investment portfolio (%);
  // maxSingle = single-holding concentration warning level (%).
  var PROFILES = {
    conservative: { label: "Conservative", labelBn: "রক্ষণশীল", equityTarget: 30, maxSingle: 15 },
    balanced:     { label: "Balanced",     labelBn: "ভারসাম্যপূর্ণ", equityTarget: 50, maxSingle: 20 },
    growth:       { label: "Growth",       labelBn: "প্রবৃদ্ধি", equityTarget: 70, maxSingle: 25 },
    income:       { label: "Income",       labelBn: "আয়", equityTarget: 40, maxSingle: 20 }
  };
  var EQUITY_TYPES = { stock: true, etf: true, mutual_fund: true };

  function profile(key) { return PROFILES[key] || PROFILES.balanced; }

  async function uid() {
    var p = await getCurrentProfile();
    if (!p || !p.id) throw new Error("not signed in");
    return p.id;
  }

  // ---- selected analysis profile (own account row) ----
  async function getSettings() {
    var r = await ensureClient().from("user_analysis_settings")
      .select("profile_key,target_equity_percent").maybeSingle();
    if (r.error) throw r.error;
    if (!r.data) return { profileKey: "balanced", targetEquityPercent: null };
    return {
      profileKey: PROFILES[r.data.profile_key] ? r.data.profile_key : "balanced",
      targetEquityPercent: r.data.target_equity_percent == null
        ? null : Number(r.data.target_equity_percent)
    };
  }
  async function saveProfile(profileKey) {
    if (!PROFILES[profileKey]) throw new Error("Unknown analysis profile");
    var r = await ensureClient().from("user_analysis_settings").upsert({
      user_id: await uid(), profile_key: profileKey
    }, { onConflict: "user_id" }).select().single();
    if (r.error) throw r.error;
    return r.data.profile_key;
  }

  // ---- central server prices (read-only for users) ----
  async function centralStatus() {
    var r = await ensureClient().from("central_market_prices")
      .select("symbol,price,as_of,source")
      .order("symbol", { ascending: true }).limit(100);
    if (r.error) throw r.error;
    var count = await ensureClient().from("central_market_prices")
      .select("id", { count: "exact", head: true });
    if (count.error) throw count.error;
    var list = r.data || [];
    return {
      total: count.count || 0,
      latestAsOf: list.reduce(function(m,x){return x.as_of>m?x.as_of:m;},''),
      list: list
    };
  }
  // Copy central prices into my own open positions (server-side RPC).
  async function applyCentralPrices() {
    var r = await ensureClient().rpc("apply_central_market_prices");
    if (r.error) throw r.error;
    return r.data || { updated: 0, skipped: 0, centralAsOf: null };
  }

  // ---- SIP plans ----
  async function listSipPlans() {
    var r = await ensureClient().from("sip_plans").select("*")
      .order("next_due_date", { ascending: true });
    if (r.error) throw r.error;
    return r.data || [];
  }
  async function addSipPlan(plan) {
    var amount = Number(plan.amount);
    if (!(amount > 0)) throw new Error("SIP amount must be greater than zero");
    if (!String(plan.symbol || "").trim()) throw new Error("Symbol is required");
    var start = plan.startDate || new Date().toISOString().slice(0, 10);
    var r = await ensureClient().from("sip_plans").insert({
      user_id: await uid(),
      position_id: plan.positionId || null,
      symbol: String(plan.symbol).trim().toUpperCase(),
      name: plan.name || "",
      instrument_type_code: plan.instrumentType || "stock",
      amount: amount,
      frequency: plan.frequency || "monthly",
      start_date: start,
      end_date: plan.endDate || null,
      next_due_date: plan.nextDueDate || start,
      note: plan.note || ""
    }).select().single();
    if (r.error) throw r.error;
    return r.data;
  }
  async function setSipStatus(id, status) {
    var r = await ensureClient().from("sip_plans")
      .update({ status: status }).eq("id", id).select().single();
    if (r.error) throw r.error;
    return r.data;
  }
  async function recordSipInstallment(planId, price, skip) {
    var r = await ensureClient().rpc("record_sip_installment", {
      p_plan_id: planId,
      p_price: price == null || price === "" ? null : Number(price),
      p_skip: !!skip
    });
    if (r.error) throw r.error;
    return r.data;
  }
  async function listSipInstallments(limit) {
    var r = await ensureClient().from("sip_installments").select("*")
      .order("due_date", { ascending: false }).limit(limit || 50);
    if (r.error) throw r.error;
    return r.data || [];
  }

  // ---- share analysis (pure calculation over loaded positions) ----
  function analyze(positions, profileKey, targetEquityPercent) {
    var prof = profile(profileKey);
    var target = targetEquityPercent == null
      ? prof.equityTarget : Number(targetEquityPercent);
    var open = (positions || []).filter(function (p) { return p.status === "open"; });
    var totalValue = 0, totalCost = 0, equityValue = 0, winners = 0, losers = 0;
    var byType = {};
    open.forEach(function (p) {
      var value = Number(p.marketValue || 0);
      totalValue += value;
      totalCost += Number(p.costBasis || 0);
      if (EQUITY_TYPES[String(p.instrumentType || "").toLowerCase()]) equityValue += value;
      if (Number(p.currentProfit || 0) > 0) winners += 1;
      if (Number(p.currentProfit || 0) < 0) losers += 1;
      var type = String(p.instrumentType || "other").toLowerCase();
      byType[type] = (byType[type] || 0) + value;
    });
    var holdings = open.map(function (p) {
      return {
        symbol: p.symbol || "", name: p.name || "",
        instrumentType: p.instrumentType || "",
        value: Number(p.marketValue || 0),
        profit: Number(p.currentProfit || 0),
        roi: p.currentROI == null ? null : Number(p.currentROI),
        allocation: totalValue > 0 ? Number(p.marketValue || 0) / totalValue * 100 : 0
      };
    }).sort(function (a, b) { return b.value - a.value; });
    var equityPercent = totalValue > 0 ? equityValue / totalValue * 100 : 0;
    var top = holdings[0] || null;
    var notes = [];
    if (!open.length) notes.push("No open positions yet. Record a buy to start analysis.");
    if (top && top.allocation > prof.maxSingle) {
      notes.push(top.symbol + " is " + top.allocation.toFixed(1) +
        "% of the portfolio, above the " + prof.label + " profile single-holding level of " +
        prof.maxSingle + "%.");
    }
    if (open.length && Math.abs(equityPercent - target) >= 10) {
      notes.push("Equity share is " + equityPercent.toFixed(1) + "% against the " +
        prof.label + " profile target of " + target + "%.");
    }
    if (open.length && !notes.length) {
      notes.push("Allocation is inside the " + prof.label + " profile levels.");
    }
    return {
      profileKey: PROFILES[profileKey] ? profileKey : "balanced",
      profile: prof, targetEquityPercent: target,
      positionCount: open.length,
      totalValue: totalValue, totalCost: totalCost,
      unrealizedProfit: totalValue - totalCost,
      roiPercent: totalCost > 0 ? (totalValue - totalCost) / totalCost * 100 : null,
      equityPercent: equityPercent,
      winners: winners, losers: losers,
      topHolding: top, holdings: holdings,
      byType: Object.keys(byType).map(function (type) {
        return { type: type, value: byType[type],
                 allocation: totalValue > 0 ? byType[type] / totalValue * 100 : 0 };
      }).sort(function (a, b) { return b.value - a.value; }),
      notes: notes
    };
  }

  window.wealthShareAnalysis = {
    PROFILES: PROFILES,
    profile: profile,
    analyze: analyze,
    getSettings: getSettings,
    saveProfile: saveProfile,
    centralStatus: centralStatus,
    applyCentralPrices: applyCentralPrices,
    listSipPlans: listSipPlans,
    addSipPlan: addSipPlan,
    setSipStatus: setSipStatus,
    recordSipInstallment: recordSipInstallment,
    listSipInstallments: listSipInstallments
  };
})();
