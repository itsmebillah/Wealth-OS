(function () {
  var ctx = window.wealthServiceContext || {};
  var ensureClient = ctx.ensureClient;
  function mapGlobalSearchRow(row) {
    row = row || {};
    return {
      id: (row.result_type || "result") + "-" + (row.result_id || row.target_id || ""),
      resultType: row.result_type || "",
      resultId: row.result_id || "",
      title: row.title || "",
      subtitle: row.subtitle || "",
      description: row.description || "",
      actionType: row.action_type || "",
      targetId: row.target_id || row.result_id || "",
      route: row.route || "",
      createdAtRaw: row.created_at || "",
      searchRank: Number(row.search_rank || 0)
    };
  }

  async function globalSearch(query, limit) {
    var normalized = String(query || "").trim();
    if (normalized.length < 2) return [];
    var sb = ensureClient();
    var response = await sb.rpc("global_search", {
      p_query: normalized,
      p_limit: Math.max(1, Math.min(Number(limit || 50), 100))
    });
    if (response.error) throw response.error;
    return (response.data || []).map(mapGlobalSearchRow);
  }


  Object.assign(window.wealthData, {
    globalSearch: globalSearch
  });
})();