(function () {
  var ctx = window.wealthServiceContext || {};
  var ensureClient = ctx.ensureClient;
  var toIsoDate = ctx.toIsoDate;
  var formatDisplayDate = ctx.formatDisplayDate;
  var displayTransactionType = ctx.displayTransactionType;
  var getCurrentProfile = ctx.getCurrentProfile;
  var getWalletRows = ctx.getWalletRows;
  var getAssetRows = ctx.getAssetRows;
  var getTransactionRows = ctx.getTransactionRows;
  var TRANSACTION_TYPE_LOOKUP = ctx.TRANSACTION_TYPE_LOOKUP;
  var TRANSACTION_TYPES = ctx.TRANSACTION_TYPES;
  async function getTransactionTypes() {
    return TRANSACTION_TYPES.map(displayTransactionType);
  }

  async function getTransactions(filters) {
    var txnRows = await getTransactionRows();
    var walletRows = await getWalletRows();
    var assetRows = await getAssetRows();
    var walletMap = walletRows.reduce(function (acc, row) {
      acc[row.id] = row.name;
      return acc;
    }, {});
    var assetMap = assetRows.reduce(function (acc, row) {
      acc[row.id] = row.name;
      return acc;
    }, {});

    var list = txnRows.map(function (txn) {
      return {
        id: txn.id,
        dateDisplay: formatDisplayDate(txn.transaction_date, false),
        type: displayTransactionType(txn.transaction_type),
        assetName: txn.asset_id ? (assetMap[txn.asset_id] || "—") : "—",
        walletName: (txn.wallet_id ? (walletMap[txn.wallet_id] || "—") : "—")
          + (txn.to_wallet_id ? " → " + (walletMap[txn.to_wallet_id] || "—") : ""),
        description: txn.description || "",
        amount: Number(txn.amount || 0),
        fee: Number(txn.fee || 0)
      };
    });

    if (filters && filters.type) {
      list = list.filter(function (txn) { return txn.type === filters.type; });
    }

    if (filters && filters.search) {
      var search = String(filters.search).toLowerCase();
      list = list.filter(function (txn) {
        return String(txn.id || "").toLowerCase().indexOf(search) >= 0
          || txn.type.toLowerCase().indexOf(search) >= 0
          || txn.assetName.toLowerCase().indexOf(search) >= 0
          || txn.walletName.toLowerCase().indexOf(search) >= 0
          || txn.description.toLowerCase().indexOf(search) >= 0;
      });
    }

    return list;
  }

  async function addTransaction(payload) {
    var sb = ensureClient();
    var profile = await getCurrentProfile();
    if (!profile) throw new Error("You must be signed in.");

    var type = TRANSACTION_TYPE_LOOKUP[payload.transactionType] || String(payload.transactionType || "").toLowerCase();
    if (type === "transfer" && (!payload.walletId || !payload.toWalletId)) {
      throw new Error("Transfer transactions require both source and destination wallets.");
    }
    if (type === "transfer" && payload.walletId === payload.toWalletId) {
      throw new Error("Transfer source and destination wallets must differ.");
    }
    if ((type === "asset_purchase" || type === "asset_sale") && (!payload.walletId || !payload.assetId)) {
      throw new Error(type + " transactions require both wallet and asset.");
    }
    var response = await sb
      .from("transactions")
      .insert({
        user_id: profile.id,
        asset_id: payload.assetId || null,
        wallet_id: payload.walletId || null,
        to_wallet_id: type === "transfer" ? (payload.toWalletId || null) : null,
        transaction_date: payload.transactionDate || toIsoDate(new Date()),
        transaction_type: type,
        amount: Number(payload.amount || 0),
        fee: Number(payload.fee || 0),
        tax: Number(payload.tax || 0),
        description: payload.description || ""
      })
      .select("id")
      .single();
    if (response.error) throw response.error;
    return { success: true, id: response.data.id };
  }

  async function createAllocatedExpense(payload) {
    var sb = ensureClient();
    var profile = await getCurrentProfile();
    if (!profile) throw new Error("You must be signed in.");
    if (!payload) throw new Error("Allocated expense payload is required.");

    var targetScope = String(payload.targetScope || "asset_type").toLowerCase();
    if (targetScope !== "asset_type") {
      throw new Error("Phase 12.1 supports asset_type target scope only.");
    }

    var allocationMethod = String(payload.allocationMethod || "equal").toLowerCase();
    if (allocationMethod !== "equal" && allocationMethod !== "value_based") {
      throw new Error("Supported allocation methods are equal and value_based.");
    }

    if (!payload.assetTypeId) {
      throw new Error("Allocated expense workflow requires asset type.");
    }

    if (!payload.walletId) {
      throw new Error("Allocated expense workflow requires source wallet.");
    }

    var transactionType = TRANSACTION_TYPE_LOOKUP[payload.transactionType] || String(payload.transactionType || "expense").toLowerCase();
    if (transactionType !== "expense" && transactionType !== "maintenance_fee") {
      throw new Error("Allocated expense source transaction type must be expense or maintenance_fee.");
    }

    var amount = Number(payload.amount || 0);
    var fee = Number(payload.fee || 0);
    var tax = Number(payload.tax || 0);
    if (amount < 0 || fee < 0 || tax < 0) {
      throw new Error("Amount, fee, and tax must be greater than or equal to zero.");
    }

    var response = await sb.rpc("create_allocated_expense", {
      p_asset_type_id: payload.assetTypeId,
      p_wallet_id: payload.walletId,
      p_transaction_date: payload.transactionDate || toIsoDate(new Date()),
      p_amount: amount,
      p_fee: fee,
      p_tax: tax,
      p_description: payload.description || "",
      p_allocation_method: allocationMethod,
      p_source_transaction_type: transactionType
    });
    if (response.error) throw response.error;

    var row = Array.isArray(response.data) ? response.data[0] : response.data;
    return {
      success: true,
      transactionId: row ? row.source_transaction_id : null,
      allocationId: row ? row.allocation_id : null,
      allocatedAssetCount: row ? Number(row.allocated_asset_count || 0) : 0,
      allocatedTotalAmount: row ? Number(row.allocated_total_amount || 0) : 0
    };
  }

  async function getAllocatedExpenseHistory(limit) {
    var sb = ensureClient();
    var profile = await getCurrentProfile();
    if (!profile) return [];

    var normalizedLimit = Math.max(1, Number(limit || 12));
    var allocationResponse = await sb
      .from("expense_allocations")
      .select("id, source_transaction_id, allocation_date, allocation_method, target_scope, target_scope_label, source_total_amount, source_transaction_type, created_at")
      .eq("user_id", profile.id)
      .order("allocation_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(normalizedLimit);
    if (allocationResponse.error) throw allocationResponse.error;

    var allocations = allocationResponse.data || [];
    if (!allocations.length) return [];

    var allocationIds = allocations.map(function (row) { return row.id; });
    var sourceTransactionIds = allocations
      .map(function (row) { return row.source_transaction_id; })
      .filter(Boolean);
    var lineResponse = await sb
      .from("expense_allocation_lines")
      .select("allocation_id, asset_name_snapshot, allocated_amount")
      .in("allocation_id", allocationIds);
    if (lineResponse.error) throw lineResponse.error;

    var transactionResponse = await sb
      .from("transactions")
      .select("id, wallet_id, description")
      .in("id", sourceTransactionIds);
    if (transactionResponse.error) throw transactionResponse.error;

    var walletRows = await getWalletRows();
    var walletMap = walletRows.reduce(function (acc, row) {
      acc[row.id] = row.name;
      return acc;
    }, {});
    var transactionMap = (transactionResponse.data || []).reduce(function (acc, row) {
      acc[row.id] = row;
      return acc;
    }, {});
    var lineMap = (lineResponse.data || []).reduce(function (acc, row) {
      if (!acc[row.allocation_id]) acc[row.allocation_id] = [];
      acc[row.allocation_id].push(row);
      return acc;
    }, {});

    return allocations.map(function (row) {
      var sourceTransaction = transactionMap[row.source_transaction_id] || null;
      var lines = lineMap[row.id] || [];
      return {
        id: row.id,
        sourceTransactionId: row.source_transaction_id,
        dateDisplay: formatDisplayDate(row.allocation_date, false),
        allocationDate: row.allocation_date || "",
        createdAt: formatDisplayDate(row.created_at, true),
        createdAtRaw: row.created_at || row.allocation_date || "",
        allocationMethod: row.allocation_method || "",
        targetScope: row.target_scope || "",
        targetLabel: row.target_scope_label || "Asset Type",
        transactionType: displayTransactionType(row.source_transaction_type || "expense"),
        walletName: sourceTransaction && sourceTransaction.wallet_id ? (walletMap[sourceTransaction.wallet_id] || "—") : "—",
        description: sourceTransaction && sourceTransaction.description ? sourceTransaction.description : "",
        totalAmount: Number(row.source_total_amount || 0),
        lineCount: lines.length,
        assetNamesPreview: lines.slice(0, 3).map(function (line) { return line.asset_name_snapshot; }),
        lineTotal: lines.reduce(function (sum, line) {
          return sum + Number(line.allocated_amount || 0);
        }, 0)
      };
    });
  }

  async function deleteTransaction(id) {
    var sb = ensureClient();
    var response = await sb.from("transactions").delete().eq("id", id);
    if (response.error) throw response.error;
    return { success: true };
  }


  Object.assign(window.wealthData, {
    getTransactionTypes: getTransactionTypes,
    getTransactions: getTransactions,
    addTransaction: addTransaction,
    createAllocatedExpense: createAllocatedExpense,
    getAllocatedExpenseHistory: getAllocatedExpenseHistory,
    deleteTransaction: deleteTransaction
  });
})();