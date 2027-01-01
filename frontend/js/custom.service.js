(function () {
  var ctx = window.wealthServiceContext || {};
  var ensureClient = ctx.ensureClient;
  var getCurrentProfile = ctx.getCurrentProfile;

  // EN/BN labels for the custom system (Settings > Feature Management).
  var LABELS = {
    en: { customCategories: "My Categories", addCategory: "Add Category",
          categoryName: "Category name", kind: "Type" },
    bn: { customCategories: "আমার ক্যাটাগরি", addCategory: "ক্যাটাগরি যোগ করুন",
          categoryName: "ক্যাটাগরির নাম", kind: "ধরন" }
  };
  function labels(lang) { return LABELS[lang === "bn" ? "bn" : "en"]; }

  async function uid() {
    var profile = await getCurrentProfile();
    if (!profile || !profile.id) throw new Error("not signed in");
    return profile.id;
  }

  // Feature on/off prefs, synced to the user's own account row.
  // Returns null when no row exists yet (first device wins via save).
  async function loadFeaturePrefs() {
    var r = await ensureClient().from("user_feature_preferences")
      .select("prefs").maybeSingle();
    if (r.error) throw r.error;
    return r.data ? (r.data.prefs || {}) : null;
  }
  async function saveFeaturePrefs(prefs) {
    var r = await ensureClient().from("user_feature_preferences").upsert({
      user_id: await uid(), prefs: prefs || {}
    }, { onConflict: "user_id" }).select().single();
    if (r.error) throw r.error;
    return r.data.prefs || {};
  }

  // Per-user custom categories. kind: transaction | asset | budget | daan_section
  async function listCategories(kind) {
    var q = ensureClient().from("user_custom_categories")
      .select("*").eq("is_active", true)
      .order("sort_order", { ascending: true }).order("name", { ascending: true });
    if (kind) q = q.eq("kind", kind);
    var r = await q;
    if (r.error) throw r.error;
    return r.data || [];
  }
  async function addCategory(kind, name, icon, color) {
    var clean = String(name || "").trim();
    if (!clean) throw new Error("Category name is required");
    var r = await ensureClient().from("user_custom_categories").insert({
      user_id: await uid(), kind: kind, name: clean,
      icon: icon || "", color: color || ""
    }).select().single();
    if (r.error) throw r.error;
    return r.data;
  }
  async function renameCategory(id, name) {
    var clean = String(name || "").trim();
    if (!clean) throw new Error("Category name is required");
    var r = await ensureClient().from("user_custom_categories")
      .update({ name: clean }).eq("id", id).select().single();
    if (r.error) throw r.error;
    return r.data;
  }
  // Soft-hide: records that used the category keep their history.
  async function hideCategory(id) {
    var r = await ensureClient().from("user_custom_categories")
      .update({ is_active: false }).eq("id", id).select().single();
    if (r.error) throw r.error;
    return r.data;
  }

  window.wealthCustom = {
    labels: labels,
    loadFeaturePrefs: loadFeaturePrefs,
    saveFeaturePrefs: saveFeaturePrefs,
    listCategories: listCategories,
    addCategory: addCategory,
    renameCategory: renameCategory,
    hideCategory: hideCategory
  };
})();
