(function (root) {
  "use strict";

  var PANEL_ID = "ranking-debug-panel";

  function isEnabled() {
    try {
      return new URLSearchParams(root.location.search).get("debugRanking") === "true";
    } catch (error) {
      return false;
    }
  }

  function displayNumber(value) {
    if (value === null || value === undefined || value === "") return "Unavailable";
    var number = Number(value);
    return Number.isFinite(number) ? number.toLocaleString(undefined, { maximumFractionDigits: 8 }) : "Unavailable";
  }

  function appendCell(row, value) {
    var cell = document.createElement("td");
    cell.textContent = String(value);
    row.appendChild(cell);
  }

  function removePanel() {
    var existing = document.getElementById(PANEL_ID);
    if (existing) existing.remove();
  }

  function render(dashboard) {
    removePanel();
    if (!isEnabled()) return;

    var ranked = Array.isArray(dashboard && dashboard.rankedAssets)
      ? dashboard.rankedAssets
      : [];
    var bestId = dashboard && dashboard.bestAsset ? String(dashboard.bestAsset.id) : "";
    var worstId = dashboard && dashboard.worstAsset ? String(dashboard.worstAsset.id) : "";
    var panel = document.createElement("section");
    panel.id = PANEL_ID;
    panel.className = "card-panel";
    panel.style.marginBottom = "20px";
    panel.dataset.developerOnly = "true";

    var header = document.createElement("div");
    header.className = "panel-header";
    var title = document.createElement("span");
    title.className = "panel-title";
    title.textContent = "Ranking Debug (Developer Only)";
    header.appendChild(title);
    panel.appendChild(header);

    var note = document.createElement("p");
    note.textContent = "Exact post-accounting values supplied to the canonical ranking engine. Remove ranking-debug.js and its dashboard hook after diagnosis.";
    note.style.color = "var(--text-muted)";
    note.style.marginBottom = "14px";
    panel.appendChild(note);

    var wrap = document.createElement("div");
    wrap.className = "table-wrap";
    var table = document.createElement("table");
    table.className = "data-table";
    var head = document.createElement("thead");
    var headRow = document.createElement("tr");
    [
      "Asset Name",
      "Asset Type",
      "Purchase Value",
      "Current Value",
      "Profit",
      "Raw ROI",
      "Final Rank",
      "Best",
      "Worst",
      "Decision Field",
      "Ranking Reason"
    ].forEach(function (label) {
      var th = document.createElement("th");
      th.textContent = label;
      headRow.appendChild(th);
    });
    head.appendChild(headRow);
    table.appendChild(head);

    var body = document.createElement("tbody");
    ranked.forEach(function (asset, index) {
      var explanation = root.wealthAssetRanking.explainRankPosition(ranked, index);
      var row = document.createElement("tr");
      row.dataset.assetId = String(asset.id);
      appendCell(row, asset.name || "Unnamed asset");
      appendCell(row, asset.categoryName || asset.assetTypeName || asset.assetTypeId || "Unknown");
      appendCell(row, displayNumber(asset.purchaseValue));
      appendCell(row, displayNumber(asset.currentValue));
      appendCell(row, displayNumber(asset.profit));
      appendCell(row, asset.rawROI === null ? "Unavailable" : displayNumber(asset.rawROI));
      appendCell(row, index + 1);
      appendCell(row, String(asset.id) === bestId ? "Yes" : "No");
      appendCell(row, String(asset.id) === worstId ? "Yes" : "No");
      appendCell(row, explanation.decidedBy);
      appendCell(row, explanation.reason);
      body.appendChild(row);
    });

    if (!ranked.length) {
      var emptyRow = document.createElement("tr");
      var emptyCell = document.createElement("td");
      emptyCell.colSpan = 11;
      emptyCell.textContent = "No eligible ranked assets.";
      emptyRow.appendChild(emptyCell);
      body.appendChild(emptyRow);
    }

    table.appendChild(body);
    wrap.appendChild(table);
    panel.appendChild(wrap);

    var anchor = document.getElementById("worst-assets-list");
    var rowContainer = anchor ? anchor.closest(".dash-row") : null;
    if (rowContainer && rowContainer.parentNode) {
      rowContainer.insertAdjacentElement("afterend", panel);
    }
  }

  root.wealthRankingDebug = {
    isEnabled: isEnabled,
    render: render,
    remove: removePanel
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
