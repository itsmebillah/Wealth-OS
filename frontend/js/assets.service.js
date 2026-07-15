(function () {
  var ctx = window.wealthServiceContext || {};
  var ensureClient = ctx.ensureClient;
  var toIsoDate = ctx.toIsoDate;
  var formatDisplayDate = ctx.formatDisplayDate;
  var parseTags = ctx.parseTags;
  var deriveMarketAssetValues = ctx.deriveMarketAssetValues;
  var displayStatus = ctx.displayStatus;
  var displayRisk = ctx.displayRisk;
  var displayTransactionType = ctx.displayTransactionType;
  var isMarketAssetType = ctx.isMarketAssetType;
  var normalizeAssetPayload = ctx.normalizeAssetPayload;
  var validateCustodyWalletSelection = ctx.validateCustodyWalletSelection;
  var getCurrentProfile = ctx.getCurrentProfile;
  var getCategories = ctx.getCategories;
  var getWalletRows = ctx.getWalletRows;
  var getAssetRows = ctx.getAssetRows;
  var getTransactionRows = ctx.getTransactionRows;
  var computeWalletStats = ctx.computeWalletStats;
  async function getAssetProfitabilityRows() {
    var sb = ensureClient();
    var profile = await getCurrentProfile();
    if (!profile) return [];
    var response = await sb.rpc("asset_profitability_snapshot");
    if (response.error) throw response.error;
    return response.data || [];
  }

  async function getAssetExpenseChargeRows() {
    var sb = ensureClient();
    var profile = await getCurrentProfile();
    if (!profile) return [];
    var response = await sb.rpc("asset_expense_charge_lines");
    if (response.error) throw response.error;
    return response.data || [];
  }

  function mergeAssetProfitability(asset, profitabilityRow) {
    if (!profitabilityRow) {
      asset.returnedCapital = Number(asset.returnedCapital || 0);
      asset.passiveIncome = Number(asset.passiveIncome || 0);
      asset.directExpense = Number(asset.directExpense || 0);
      asset.allocatedExpense = Number(asset.allocatedExpense || 0);
      asset.totalExpense = Number(asset.totalExpense || 0);
      asset.profit = Number(asset.profit || 0);
      asset.rawROI = window.wealthAssetRanking.finiteNumberOrNull(asset.rawROI);
      asset.roi = asset.rawROI;
      return asset;
    }

    asset.purchaseValue = Number(profitabilityRow.purchase_value || 0);
    asset.currentValue = Number(profitabilityRow.current_value || 0);
    asset.totalCostBasis = asset.purchaseValue;
    asset.returnedCapital = Number(profitabilityRow.returned_capital || 0);
    asset.passiveIncome = Number(profitabilityRow.passive_income || 0);
    asset.directExpense = Number(profitabilityRow.direct_expense || 0);
    asset.allocatedExpense = Number(profitabilityRow.allocated_expense || 0);
    asset.totalExpense = Number(profitabilityRow.total_expense || 0);
    asset.profit = Number(profitabilityRow.profit || 0);
    asset.rawROI = asset.purchaseValue > 0 && profitabilityRow.roi != null
      ? window.wealthAssetRanking.finiteNumberOrNull(profitabilityRow.roi)
      : null;
    asset.roi = asset.rawROI;
    return asset;
  }

  async function getAssets() {
    var categories = await getCategories();
    var txnRows = await getTransactionRows();
    var profitabilityRows = await getAssetProfitabilityRows();
    var categoryMap = categories.reduce(function (acc, row) {
      acc[row.id] = row;
      return acc;
    }, {});
    var profitabilityMap = profitabilityRows.reduce(function (acc, row) {
      acc[row.asset_id] = row;
      return acc;
    }, {});

    return (await getAssetRows()).map(function (assetRow) {
      return mergeAssetProfitability(
        computeAssetMetrics(assetRow, txnRows, categoryMap),
        profitabilityMap[assetRow.id]
      );
    });
  }

  async function toggleFavorite(assetId) {
    var sb = ensureClient();
    var response = await sb
      .from("assets")
      .select("id, is_favorite")
      .eq("id", assetId)
      .single();
    if (response.error) throw response.error;

    var updateResponse = await sb
      .from("assets")
      .update({ is_favorite: !response.data.is_favorite })
      .eq("id", assetId)
      .select("id, is_favorite")
      .single();
    if (updateResponse.error) throw updateResponse.error;
    return { success: true, favorite: !!updateResponse.data.is_favorite };
  }

  async function addAsset(payload) {
    var sb = ensureClient();
    var profile = await getCurrentProfile();
    if (!profile) throw new Error("You must be signed in.");
    var categories = await getCategories();
    var assetType = categories.find(function (item) { return item.id === payload.assetTypeId; }) || null;
    payload = normalizeAssetPayload(payload, assetType);
    if ((payload.acquisitionMode || "imported") === "wallet_funded" && !payload.fundingWalletId) {
      throw new Error("Wallet-funded assets require funding wallet.");
    }
    if (payload.requiresCustodyWallet && !payload.custodyWalletId) {
      throw new Error("Selected asset type requires custody wallet.");
    }
    await validateCustodyWalletSelection(payload);

    if ((payload.acquisitionMode || "imported") === "wallet_funded") {
      if (Number(payload.totalCostBasis || 0) <= 0) {
        throw new Error("Wallet-funded assets require total cost basis greater than zero.");
      }

      var walletRows = await getWalletRows();
      var txnRows = await getTransactionRows();
      var walletStats = computeWalletStats(walletRows, txnRows);
      var fundingWalletStats = walletStats[payload.fundingWalletId];
      var availableBalance = Number(fundingWalletStats ? fundingWalletStats.balance : 0);
      var requiredAmount = Number(payload.totalCostBasis || 0);

      if (requiredAmount > availableBalance) {
        throw new Error("Insufficient funds in the selected funding wallet. Available: " + availableBalance.toFixed(2) + ", required: " + requiredAmount.toFixed(2) + ".");
      }

      var rpcResponse = await sb.rpc("create_asset_with_funding", {
        p_asset_type_id: payload.assetTypeId || null,
        p_name: payload.name,
        p_purchase_date: payload.purchaseDate || null,
        p_purchase_price: Number(payload.purchasePrice || 0),
        p_acquisition_costs: Number(payload.acquisitionCosts || 0),
        p_current_value: Number(payload.currentValue || 0),
        p_quantity: payload.quantity,
        p_unit_cost: payload.unitCost,
        p_market_price: payload.marketPrice,
        p_status: String(payload.status || "Active").toLowerCase(),
        p_risk_level: String(payload.riskLevel || "Medium").toLowerCase(),
        p_notes: payload.notes || "",
        p_tags: parseTags(payload.tags),
        p_funding_wallet_id: payload.fundingWalletId || null,
        p_custody_wallet_id: payload.custodyWalletId || null
      });
      if (rpcResponse.error) throw rpcResponse.error;
      return { success: true, id: rpcResponse.data };
    }

    var insertResponse = await sb
      .from("assets")
      .insert({
        user_id: profile.id,
        asset_type_id: payload.assetTypeId || null,
        acquisition_mode: payload.acquisitionMode || "imported",
        custody_wallet_id: payload.custodyWalletId || null,
        name: payload.name,
        purchase_date: payload.purchaseDate || null,
        purchase_price: Number(payload.purchasePrice || 0),
        acquisition_costs: Number(payload.acquisitionCosts || 0),
        purchase_value: Number(payload.totalCostBasis || 0),
        current_value: Number(payload.currentValue || 0),
        quantity: payload.quantity,
        unit_cost: payload.unitCost,
        market_price: payload.marketPrice,
        status: (payload.status || "Active").toLowerCase(),
        risk_level: (payload.riskLevel || "Medium").toLowerCase(),
        notes: payload.notes || "",
        tags: parseTags(payload.tags),
        is_favorite: false
      })
      .select("id")
      .single();
    if (insertResponse.error) throw insertResponse.error;

    return { success: true, id: insertResponse.data.id };
  }

  async function updateAsset(payload) {
    if (payload.originalAcquisitionMode && payload.acquisitionMode !== payload.originalAcquisitionMode) {
      throw new Error("Changing acquisition mode on an existing asset is not supported in Phase 9.");
    }
    var sb = ensureClient();
    var existingResponse = await sb
      .from("assets")
      .select("id, acquisition_mode")
      .eq("id", payload.id)
      .single();
    if (existingResponse.error) throw existingResponse.error;
    await validateCustodyWalletSelection(payload);

    var isWalletFunded = (existingResponse.data.acquisition_mode || "") === "wallet_funded";
    var categories = await getCategories();
    var assetType = categories.find(function (item) { return item.id === payload.assetTypeId; }) || null;
    payload = normalizeAssetPayload(payload, assetType, { isWalletFundedEdit: isWalletFunded });
    var updatePayload = isWalletFunded
      ? {
          custody_wallet_id: payload.custodyWalletId || null,
          current_value: Number(payload.currentValue || 0),
          market_price: payload.marketPrice,
          status: (payload.status || "Active").toLowerCase(),
          notes: payload.notes || "",
          tags: parseTags(payload.tags)
        }
      : {
          name: payload.name,
          asset_type_id: payload.assetTypeId || null,
          acquisition_mode: payload.acquisitionMode || "imported",
          custody_wallet_id: payload.custodyWalletId || null,
          purchase_date: payload.purchaseDate || null,
          purchase_price: Number(payload.purchasePrice || 0),
          acquisition_costs: Number(payload.acquisitionCosts || 0),
          purchase_value: Number(payload.totalCostBasis || 0),
          current_value: Number(payload.currentValue || 0),
          quantity: payload.quantity,
          unit_cost: payload.unitCost,
          market_price: payload.marketPrice,
          status: (payload.status || "Active").toLowerCase(),
          risk_level: (payload.riskLevel || "Medium").toLowerCase(),
          notes: payload.notes || "",
          tags: parseTags(payload.tags)
        };

    var response = await sb
      .from("assets")
      .update(updatePayload)
      .eq("id", payload.id)
      .select("id")
      .single();
    if (response.error) throw response.error;
    return { success: true, id: response.data.id };
  }

  async function getAssetDetail(assetId) {
    var walletRows = await getWalletRows();
    var txnRows = await getTransactionRows();
    var walletMap = walletRows.reduce(function (acc, row) {
      acc[row.id] = row.name;
      return acc;
    }, {});
    var assets = await getAssets();
    var asset = assets.find(function (row) { return row.id === assetId; });

    if (!asset) {
      return { error: "Asset not found" };
    }

    asset.directExpense = Number(asset.directExpense || 0);
    asset.allocatedExpense = Number(asset.allocatedExpense || 0);
    asset.totalExpense = Number(asset.totalExpense || 0);
    asset.profit = Number(asset.profit || 0);
    asset.rawROI = window.wealthAssetRanking.finiteNumberOrNull(asset.rawROI);
    asset.roi = asset.rawROI;
    asset.fundingWalletName = asset.fundingWalletId ? (walletMap[asset.fundingWalletId] || "") : "";
    asset.custodyWalletName = asset.custodyWalletId ? (walletMap[asset.custodyWalletId] || "") : "";
    var transactions = txnRows
      .filter(function (txn) { return txn.asset_id === assetId; })
      .map(function (txn) {
        return {
          id: txn.id,
          date: formatDisplayDate(txn.transaction_date, false),
          type: displayTransactionType(txn.transaction_type),
          amount: Number(txn.amount || 0),
          fee: Number(txn.fee || 0),
          description: txn.description || ""
        };
      });

    return {
      asset: asset,
      transactions: transactions,
      notes: [],
      valuations: []
    };
  }

  function computeAssetMetrics(assetRow, txnRows, categoryMap) {
    var invested = 0;
    var returned = 0;
    var income = 0;
    var expense = 0;
    var purchaseTxns = txnRows
      .filter(function (txn) {
        return txn.asset_id === assetRow.id
          && txn.transaction_type === "asset_purchase"
          && !!txn.wallet_id;
      })
      .slice()
      .sort(function (a, b) {
        var aDate = a.transaction_date || "";
        var bDate = b.transaction_date || "";
        if (aDate < bDate) return -1;
        if (aDate > bDate) return 1;
        var aCreated = a.created_at || "";
        var bCreated = b.created_at || "";
        if (aCreated < bCreated) return -1;
        if (aCreated > bCreated) return 1;
        return String(a.id || "").localeCompare(String(b.id || ""));
      });

    txnRows
      .filter(function (txn) { return txn.asset_id === assetRow.id; })
      .forEach(function (txn) {
        var amount = Number(txn.amount || 0);
        var fee = Number(txn.fee || 0);

        if (txn.transaction_type === "buy" || txn.transaction_type === "asset_purchase") {
          invested += amount + fee;
        }
        if (txn.transaction_type === "sell" || txn.transaction_type === "asset_sale") {
          returned += amount - fee;
        }
        if (txn.transaction_type === "dividend" || txn.transaction_type === "interest" || txn.transaction_type === "profit") {
          income += amount;
        }
        if (txn.transaction_type === "expense" || txn.transaction_type === "maintenance_fee") {
          expense += amount;
        }
      });

    var classificationId = assetRow.asset_type_id || assetRow.category_id || "";
    var category = categoryMap[classificationId] || { name: "Other", icon: "Package", code: "" };
    var isMarket = isMarketAssetType(category);
    var quantity = assetRow.quantity == null ? null : Number(assetRow.quantity);
    var unitCost = assetRow.unit_cost == null ? null : Number(assetRow.unit_cost);
    var marketPrice = assetRow.market_price == null ? null : Number(assetRow.market_price);
    var derivedValues = deriveMarketAssetValues(quantity, unitCost, marketPrice);
    var currentValue = isMarket ? derivedValues.currentValue : Number(assetRow.current_value || 0);
    var purchaseValue = isMarket
      ? derivedValues.purchaseValue
      : (invested || Number(assetRow.total_cost_basis || assetRow.purchase_value || 0));
    var profit = (currentValue + returned + income) - (purchaseValue + expense);
    var roi = purchaseValue > 0 ? (profit / purchaseValue) * 100 : 0;
    var rawROI = purchaseValue > 0 ? roi : null;
    var initialFundingWalletId = purchaseTxns.length ? (purchaseTxns[0].wallet_id || "") : "";

    return {
      id: assetRow.id,
      name: assetRow.name,
      categoryId: classificationId,
      assetTypeId: assetRow.asset_type_id || "",
      acquisitionMode: assetRow.acquisition_mode || "imported",
      fundingWalletId: initialFundingWalletId,
      custodyWalletId: assetRow.custody_wallet_id || "",
      requiresCustodyWallet: !!category.requiresCustodyWallet,
      legacyCategoryId: assetRow.category_id || "",
      categoryName: category.name,
      categoryIcon: category.icon,
      purchaseDate: toIsoDate(assetRow.purchase_date),
      purchasePrice: Number(assetRow.purchase_price || assetRow.purchase_value || 0),
      acquisitionCosts: Number(assetRow.acquisition_costs || 0),
      totalCostBasis: isMarket ? purchaseValue : Number(assetRow.total_cost_basis || assetRow.purchase_value || 0),
      purchaseValue: purchaseValue,
      currentValue: currentValue,
      quantity: quantity == null ? "" : quantity,
      unitCost: unitCost == null ? "" : unitCost,
      marketPrice: marketPrice == null ? "" : marketPrice,
      isMarketAsset: isMarket,
      status: displayStatus(assetRow.status),
      riskLevel: displayRisk(assetRow.risk_level),
      notes: assetRow.notes || "",
      tags: parseTags(assetRow.tags).join(", "),
      favorite: !!assetRow.is_favorite,
      returnedCapital: returned,
      passiveIncome: income,
      directExpense: expense,
      allocatedExpense: 0,
      totalExpense: expense,
      profit: profit,
      rawROI: rawROI,
      roi: rawROI
    };
  }

  Object.assign(window.wealthData, {
    getAssetExpenseChargeRows: getAssetExpenseChargeRows,
    getAssets: getAssets,
    toggleFavorite: toggleFavorite,
    addAsset: addAsset,
    updateAsset: updateAsset,
    getAssetDetail: getAssetDetail
  });
})();
