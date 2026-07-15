(function (root, factory) {
  var api = factory();

  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.wealthAssetRanking = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var EXCLUDED_STATUSES = {
    archived: true,
    deleted: true,
    inactive: true
  };

  function finiteNumberOrNull(value) {
    if (value === null || value === undefined || value === "") return null;
    var number = Number(value);
    return Number.isFinite(number) ? number : null;
  }

  function normalizedStatus(asset) {
    return String(asset && asset.status != null ? asset.status : "")
      .trim()
      .toLowerCase();
  }

  function isHidden(asset) {
    if (!asset) return false;
    return asset.hidden === true
      || asset.isHidden === true
      || asset.is_hidden === true
      || String(asset.visibility || "").toLowerCase() === "hidden";
  }

  function isEligibleAsset(asset) {
    if (!asset || asset.id === null || asset.id === undefined || asset.id === "") return false;
    if (asset.rankingEligible === false) return false;
    if (EXCLUDED_STATUSES[normalizedStatus(asset)]) return false;
    return !isHidden(asset);
  }

  function rawROIFor(asset) {
    if (!asset) return null;
    return finiteNumberOrNull(asset.rawROI);
  }

  function profitFor(asset) {
    return finiteNumberOrNull(asset && asset.profit);
  }

  function compareNullableNumberDesc(a, b) {
    var aAvailable = a !== null;
    var bAvailable = b !== null;
    if (aAvailable !== bAvailable) return aAvailable ? -1 : 1;
    if (!aAvailable) return 0;
    if (a !== b) return b - a;
    return 0;
  }

  function explainComparison(a, b) {
    var roiOrder = compareNullableNumberDesc(a.rawROI, b.rawROI);
    if (roiOrder !== 0) {
      return {
        order: roiOrder,
        decidedBy: "ROI",
        reason: a.rawROI === null || b.rawROI === null
          ? "ROI availability decided ordering"
          : "Raw ROI decided ordering"
      };
    }

    var profitOrder = compareNullableNumberDesc(a.profit, b.profit);
    if (profitOrder !== 0) {
      return {
        order: profitOrder,
        decidedBy: "Profit",
        reason: a.rawROI === null && b.rawROI === null
          ? "ROI unavailable → Profit fallback"
          : "Raw ROI tied → Profit tie-break"
      };
    }

    var aId = String(a.id);
    var bId = String(b.id);
    var idOrder = aId < bId ? -1 : (aId > bId ? 1 : 0);
    return {
      order: idOrder,
      decidedBy: "Asset ID",
      reason: a.rawROI === null && b.rawROI === null
        ? "ROI unavailable → Profit fallback → Asset ID tie-break"
        : "Raw ROI and profit tied → Asset ID tie-break"
    };
  }

  function compareRankedAssets(a, b) {
    return explainComparison(a, b).order;
  }

  function explainRankPosition(ranked, index) {
    var rows = Array.isArray(ranked) ? ranked : [];
    var asset = rows[index];
    if (!asset) return { decidedBy: "Asset ID", reason: "No ranked asset" };

    if (index === 0) {
      if (asset.rawROI !== null) {
        return { decidedBy: "ROI", reason: "Highest available raw ROI" };
      }
      if (asset.profit !== null) {
        return { decidedBy: "Profit", reason: "ROI unavailable → Profit fallback" };
      }
      return { decidedBy: "Asset ID", reason: "ROI and profit unavailable → Asset ID fallback" };
    }

    var explanation = explainComparison(rows[index - 1], asset);
    return {
      decidedBy: explanation.decidedBy,
      reason: explanation.reason
    };
  }

  function normalizeForRanking(asset) {
    return Object.assign({}, asset, {
      rawROI: rawROIFor(asset),
      profit: profitFor(asset)
    });
  }

  function toLimit(value, fallback) {
    var number = Number(value);
    if (!Number.isFinite(number) || number < 0) return fallback;
    return Math.floor(number);
  }

  function rankAssets(assets, options) {
    var settings = options || {};
    var topLimit = toLimit(settings.topLimit, 3);
    var bottomLimit = toLimit(settings.bottomLimit, 3);
    var source = Array.isArray(assets) ? assets : [];

    var ranked = source
      .filter(isEligibleAsset)
      .map(normalizeForRanking)
      .sort(compareRankedAssets);

    var best = ranked.length ? ranked[0] : null;
    var worst = ranked.length > 1 ? ranked[ranked.length - 1] : null;
    var top = ranked.slice(0, topLimit);
    var topIds = top.reduce(function (ids, asset) {
      ids[String(asset.id)] = true;
      return ids;
    }, {});
    var bottom = [];

    for (var index = ranked.length - 1; index >= 0 && bottom.length < bottomLimit; index -= 1) {
      var candidate = ranked[index];
      if (!topIds[String(candidate.id)]) bottom.push(candidate);
    }

    return {
      ranked: ranked,
      best: best,
      worst: worst,
      top: top,
      bottom: bottom,
      eligibleCount: ranked.length
    };
  }

  return {
    rankAssets: rankAssets,
    isEligibleAsset: isEligibleAsset,
    compareRankedAssets: compareRankedAssets,
    explainComparison: explainComparison,
    explainRankPosition: explainRankPosition,
    finiteNumberOrNull: finiteNumberOrNull
  };
});
