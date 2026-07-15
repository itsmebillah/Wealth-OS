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

  function compareRankedAssets(a, b) {
    var roiOrder = compareNullableNumberDesc(a.rawROI, b.rawROI);
    if (roiOrder !== 0) return roiOrder;

    var profitOrder = compareNullableNumberDesc(a.profit, b.profit);
    if (profitOrder !== 0) return profitOrder;

    var aId = String(a.id);
    var bId = String(b.id);
    if (aId < bId) return -1;
    if (aId > bId) return 1;
    return 0;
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
    finiteNumberOrNull: finiteNumberOrNull
  };
});
