(function () {
  var config = window.WEALTH_OS_CONFIG || {};
  var supabaseUrl = typeof config.supabaseUrl === "string" ? config.supabaseUrl.trim() : "";
  var supabaseAnonKey = typeof config.supabaseAnonKey === "string" ? config.supabaseAnonKey.trim() : "";
  var client = null;
  var cachedProfile = null;

  var WALLET_TYPE_LABELS = { bank: "Bank", mfs: "MFS", cash: "Cash", broker: "Broker" };
  var STATUS_LABELS = { active: "Active", archived: "Archived", inactive: "Inactive", matured: "Matured", sold: "Sold", closed: "Closed", completed: "Completed", cancelled: "Cancelled" };
  var PRIORITY_LABELS = { low: "Low", medium: "Medium", high: "High" };
  var RISK_LABELS = { low: "Low", medium: "Medium", high: "High" };
  var CUSTODY_WALLET_RULES = {
    stock: ["broker"],
    dividend_stock: ["broker"],
    mutual_fund: ["broker"],
    bond: ["broker", "bank"],
    crypto: ["broker"],
    fixed_deposit: ["bank"]
  };
  var MARKET_ASSET_CODES = {
    stock: true,
    dividend_stock: true,
    mutual_fund: true,
    bond: true,
    crypto: true
  };
  var TRANSACTION_LABELS = {
    deposit: "Deposit",
    withdrawal: "Withdrawal",
    transfer: "Transfer",
    buy: "Buy",
    sell: "Sell",
    dividend: "Dividend",
    interest: "Interest",
    expense: "Expense",
    income: "Income",
    maintenance_fee: "Maintenance Fee",
    profit: "Profit",
    adjustment: "Adjustment",
    valuation_update: "Valuation Update",
    bonus_share: "Bonus Share",
    rights_share: "Rights Share",
    asset_purchase: "Asset Purchase",
    asset_sale: "Asset Sale"
  };
  var TRANSACTION_TYPES = Object.keys(TRANSACTION_LABELS);
  var DOCUMENT_BUCKET = "wealth-documents";
  var TRANSACTION_TYPE_LOOKUP = Object.keys(TRANSACTION_LABELS).reduce(function (acc, key) {
    acc[TRANSACTION_LABELS[key]] = key;
    return acc;
  }, {});
  var INCOME_TYPES = {
    deposit: true,
    income: true,
    dividend: true,
    interest: true,
    profit: true,
    asset_sale: true,
    sell: true,
    bonus_share: true
  };
  var EXPENSE_TYPES = {
    withdrawal: true,
    expense: true,
    buy: true,
    asset_purchase: true,
    maintenance_fee: true,
    transfer: true
  };

  if (window.supabase && supabaseUrl && supabaseAnonKey) {
    client = window.supabase.createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    });
  }

  function ensureClient() {
    if (!client) {
      throw new Error("Supabase is not configured. Add WEALTH_OS_CONFIG.supabaseAnonKey in frontend/js/config.js or at runtime.");
    }
    return client;
  }

  function pendingResult(message) {
    return Promise.resolve({ success: false, message: message || "Migration pending." });
  }

  function toIsoDate(value) {
    if (!value) return "";
    var date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toISOString().split("T")[0];
  }

  function formatDisplayDate(value, withTime) {
    if (!value) return "";
    var date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleDateString("en-GB", withTime ? {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    } : {
      day: "2-digit",
      month: "short",
      year: "numeric"
    });
  }

  function addDays(date, days) {
    var next = new Date(date);
    next.setDate(next.getDate() + Number(days || 0));
    return next;
  }

  function daysBetween(from, to) {
    var start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
    var end = new Date(to.getFullYear(), to.getMonth(), to.getDate());
    return Math.ceil((end - start) / (24 * 60 * 60 * 1000));
  }

  function notificationStateKey(profile) {
    return "wealthos_notifications_state_" + (profile && profile.id ? profile.id : "anonymous");
  }

  function readNotificationState(profile) {
    try {
      return JSON.parse(localStorage.getItem(notificationStateKey(profile)) || "{}") || {};
    } catch (error) {
      return {};
    }
  }

  function writeNotificationState(profile, state) {
    localStorage.setItem(notificationStateKey(profile), JSON.stringify(state || {}));
  }

  function normalizeNotificationState(profile, id, patch) {
    var state = readNotificationState(profile);
    state[id] = Object.assign({}, state[id] || {}, patch || {});
    writeNotificationState(profile, state);
    return state[id];
  }

  function titleCase(value) {
    if (!value) return "";
    return String(value)
      .split("_")
      .map(function (part) { return part.charAt(0).toUpperCase() + part.slice(1); })
      .join(" ");
  }

  function compactDateTime() {
    return new Date().toISOString().replace(/[:.]/g, "-");
  }

  function csvEscape(value) {
    if (value == null) return "";
    var text = Array.isArray(value) ? value.join(", ") : String(value);
    if (/[",\r\n]/.test(text)) return '"' + text.replace(/"/g, '""') + '"';
    return text;
  }

  function rowsToCSV(rows, columns) {
    rows = rows || [];
    columns = columns || [];
    var header = columns.map(function (column) { return csvEscape(column.label); }).join(",");
    var body = rows.map(function (row) {
      return columns.map(function (column) {
        return csvEscape(typeof column.value === "function" ? column.value(row) : row[column.key]);
      }).join(",");
    });
    return [header].concat(body).join("\r\n");
  }

  function exportFile(filename, content, mimeType) {
    return {
      filename: filename,
      content: content,
      mimeType: mimeType || "text/plain;charset=utf-8"
    };
  }

  function displayStatus(value) {
    return STATUS_LABELS[value] || titleCase(value);
  }

  function displayPriority(value) {
    return PRIORITY_LABELS[value] || titleCase(value);
  }

  function displayRisk(value) {
    return RISK_LABELS[value] || titleCase(value);
  }

  function displayWalletType(value) {
    return WALLET_TYPE_LABELS[value] || titleCase(value);
  }

  function getAllowedCustodyWalletTypes(assetType) {
    var code = assetType && assetType.code ? String(assetType.code) : "";
    return CUSTODY_WALLET_RULES[code] ? CUSTODY_WALLET_RULES[code].slice() : [];
  }

  function isCustodyWalletTypeAllowed(assetType, walletType) {
    var allowedTypes = getAllowedCustodyWalletTypes(assetType);
    if (!allowedTypes.length) return true;
    return allowedTypes.indexOf(String(walletType || "")) >= 0;
  }

  function isMarketAssetType(assetType) {
    var code = assetType && assetType.code ? String(assetType.code) : "";
    return !!MARKET_ASSET_CODES[code];
  }

  function roundMoney(value) {
    return Math.round(Number(value || 0) * 100) / 100;
  }

  function deriveMarketAssetValues(quantity, unitCost, marketPrice) {
    var normalizedQuantity = quantity == null || quantity === "" ? null : Number(quantity);
    var normalizedUnitCost = unitCost == null || unitCost === "" ? null : Number(unitCost);
    var normalizedMarketPrice = marketPrice == null || marketPrice === "" ? null : Number(marketPrice);
    return {
      quantity: normalizedQuantity,
      unitCost: normalizedUnitCost,
      marketPrice: normalizedMarketPrice,
      purchaseValue: normalizedQuantity == null || normalizedUnitCost == null ? 0 : roundMoney(normalizedQuantity * normalizedUnitCost),
      currentValue: normalizedQuantity == null || normalizedMarketPrice == null ? 0 : roundMoney(normalizedQuantity * normalizedMarketPrice)
    };
  }

  function normalizeAssetPayload(payload, assetType, options) {
    var normalized = Object.assign({}, payload || {});
    var isMarket = isMarketAssetType(assetType);
    normalized.isMarketAsset = isMarket;

    if (isMarket) {
      var derived = deriveMarketAssetValues(normalized.quantity, normalized.unitCost, normalized.marketPrice);
      normalized.quantity = derived.quantity;
      normalized.unitCost = derived.unitCost;
      normalized.marketPrice = derived.marketPrice;
      normalized.purchasePrice = derived.purchaseValue;
      normalized.acquisitionCosts = 0;
      normalized.totalCostBasis = derived.purchaseValue;
      normalized.currentValue = derived.currentValue;
    } else {
      normalized.purchasePrice = Number(normalized.purchasePrice || 0);
      normalized.acquisitionCosts = Number(normalized.acquisitionCosts || 0);
      normalized.totalCostBasis = Number(normalized.totalCostBasis || 0);
      normalized.currentValue = Number(normalized.currentValue || 0);
      normalized.quantity = normalized.quantity === "" || normalized.quantity == null ? null : Number(normalized.quantity);
      normalized.unitCost = normalized.unitCost === "" || normalized.unitCost == null ? null : Number(normalized.unitCost);
      normalized.marketPrice = normalized.marketPrice === "" || normalized.marketPrice == null ? null : Number(normalized.marketPrice);
    }

    if (options && options.isWalletFundedEdit && isMarket) {
      normalized.purchasePrice = Number(payload.purchasePrice || 0);
      normalized.acquisitionCosts = Number(payload.acquisitionCosts || 0);
      normalized.totalCostBasis = Number(payload.totalCostBasis || 0);
    }

    return normalized;
  }

  function displayTransactionType(value) {
    return TRANSACTION_LABELS[value] || titleCase(value);
  }

  function parseTags(value) {
    if (Array.isArray(value)) return value;
    if (typeof value !== "string" || !value.trim()) return [];
    return value.split(",").map(function (tag) { return tag.trim(); }).filter(Boolean);
  }

  function deriveFullName(user, fallbackName) {
    if (fallbackName) return fallbackName.trim();
    if (user && user.user_metadata && typeof user.user_metadata.full_name === "string" && user.user_metadata.full_name.trim()) {
      return user.user_metadata.full_name.trim();
    }
    if (user && typeof user.email === "string" && user.email.indexOf("@") > 0) {
      return user.email.split("@")[0];
    }
    return "User";
  }

  async function getSession() {
    var sb = ensureClient();
    var response = await sb.auth.getSession();
    if (response.error) throw response.error;
    return response.data.session;
  }

  async function getUser() {
    var session = await getSession();
    return session ? session.user : null;
  }

  async function ensureProfile(user, options) {
    var sb = ensureClient();
    var fullName = deriveFullName(user, options && options.fullName);
    var profileResponse = await sb
      .from("users")
      .select("id, auth_user_id, full_name, email, theme, status")
      .eq("auth_user_id", user.id)
      .maybeSingle();

    if (profileResponse.error) throw profileResponse.error;

    if (profileResponse.data) {
      cachedProfile = profileResponse.data;
      return cachedProfile;
    }

    var insertResponse = await sb
      .from("users")
      .insert({
        auth_user_id: user.id,
        full_name: fullName,
        email: user.email,
        theme: "dark",
        status: "active"
      })
      .select("id, auth_user_id, full_name, email, theme, status")
      .single();

    if (insertResponse.error) throw insertResponse.error;
    cachedProfile = insertResponse.data;
    return cachedProfile;
  }

  async function getCurrentProfile(forceReload) {
    if (!forceReload && cachedProfile) return cachedProfile;

    var user = await getUser();
    if (!user) return null;

    return ensureProfile(user);
  }

  async function signIn(email, password) {
    var sb = ensureClient();
    var response = await sb.auth.signInWithPassword({ email: email, password: password });
    if (response.error) throw response.error;
    await ensureProfile(response.data.user);
    return response.data;
  }

  async function signUp(email, password, fullName) {
    var sb = ensureClient();
    var response = await sb.auth.signUp({
      email: email,
      password: password,
      options: {
        data: {
          full_name: fullName
        }
      }
    });

    if (response.error) throw response.error;

    // With RLS enabled, profile creation must happen from an authenticated session.
    // If email confirmation is required, we defer profile creation until first sign-in.
    if (response.data.user && response.data.session) {
      await ensureProfile(response.data.user, { fullName: fullName });
    }

    return response.data;
  }

  async function signOut() {
    var sb = ensureClient();
    cachedProfile = null;
    var response = await sb.auth.signOut();
    if (response.error) throw response.error;
  }

  function onAuthStateChange(callback) {
    var sb = ensureClient();
    return sb.auth.onAuthStateChange(callback);
  }

  async function saveTheme(theme) {
    var sb = ensureClient();
    var profile = await getCurrentProfile();
    if (!profile) throw new Error("No user profile found.");
    var response = await sb
      .from("users")
      .update({ theme: theme })
      .eq("id", profile.id)
      .select("id, auth_user_id, full_name, email, theme, status")
      .single();
    if (response.error) throw response.error;
    cachedProfile = response.data;
    return { success: true };
  }

  function iconForAssetType(row) {
    var code = row && row.code ? String(row.code) : "";
    var classification = row && row.classification_category ? String(row.classification_category) : "";

    if (code.indexOf("stock") >= 0) return "📈";
    if (code.indexOf("crypto") >= 0) return "₿";
    if (code.indexOf("gold") >= 0) return "🥇";
    if (code.indexOf("property") >= 0 || code.indexOf("land") >= 0) return "🏠";
    if (code.indexOf("farm") >= 0) return "🌾";
    if (code.indexOf("bond") >= 0 || code.indexOf("deposit") >= 0) return "💵";
    if (code.indexOf("business") >= 0 || code.indexOf("profit_sharing") >= 0) return "🏢";

    if (classification === "investment") return "📈";
    if (classification === "property") return "🏠";
    if (classification === "agriculture") return "🌾";
    if (classification === "fixed_income") return "💵";
    if (classification === "commodity") return "🥇";
    if (classification === "digital_asset") return "₿";
    if (classification === "business") return "🏢";
    if (classification === "cash_equivalent") return "💰";

    return "📦";
  }

  async function getCategories() {
    var sb = ensureClient();
    var typeResponse = await sb
      .from("asset_types")
      .select("id, code, name, classification_category, income_profile, requires_custody_wallet, sort_order, status")
      .eq("status", "active")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });
    if (!typeResponse.error) {
      return (typeResponse.data || []).map(function (row) {
        return {
          id: row.id,
          name: row.name,
          icon: iconForAssetType(row),
          code: row.code || "",
          classificationCategory: row.classification_category || "",
          incomeProfile: row.income_profile || "appreciation_only",
          requiresCustodyWallet: !!row.requires_custody_wallet,
          source: "asset_types"
        };
      });
    }

    var legacyResponse = await sb
      .from("asset_categories")
      .select("id, name, icon, sort_order, status")
      .eq("status", "active")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });
    if (legacyResponse.error) throw typeResponse.error;
    return (legacyResponse.data || []).map(function (row) {
      return {
        id: row.id,
        name: row.name,
        icon: row.icon || "📦",
        requiresCustodyWallet: false
      };
    });
  }

  async function getWalletRows() {
    var sb = ensureClient();
    var profile = await getCurrentProfile();
    if (!profile) return [];
    var response = await sb
      .from("wallets")
      .select("id, name, wallet_type, opening_balance, currency_code, notes, status, created_at")
      .eq("user_id", profile.id)
      .order("created_at", { ascending: true });
    if (response.error) throw response.error;
    return response.data || [];
  }

  async function getAssetRows() {
    var sb = ensureClient();
    var profile = await getCurrentProfile();
    if (!profile) return [];
    var response = await sb
      .from("assets")
      .select("id, category_id, asset_type_id, acquisition_mode, custody_wallet_id, name, purchase_date, purchase_price, acquisition_costs, total_cost_basis, purchase_value, current_value, quantity, unit_cost, market_price, status, risk_level, notes, tags, is_favorite, created_at")
      .eq("user_id", profile.id)
      .order("created_at", { ascending: false });
    if (response.error) throw response.error;
    return response.data || [];
  }

  async function getGoalRows() {
    var sb = ensureClient();
    var profile = await getCurrentProfile();
    if (!profile) return [];
    var response = await sb
      .from("goals")
      .select("id, name, target_amount, current_amount, target_date, priority, notes, status, created_at")
      .eq("user_id", profile.id)
      .order("created_at", { ascending: false });
    if (response.error) throw response.error;
    return response.data || [];
  }

  async function getTransactionRows() {
    var sb = ensureClient();
    var profile = await getCurrentProfile();
    if (!profile) return [];
    var response = await sb
      .from("transactions")
      .select("id, wallet_id, to_wallet_id, asset_id, transaction_date, transaction_type, amount, fee, tax, description, created_at")
      .eq("user_id", profile.id)
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false });
    if (response.error) throw response.error;
    return response.data || [];
  }

  function custodyWalletTypeErrorMessage(assetType, allowedTypes) {
    var assetName = assetType && assetType.name ? assetType.name : "Selected asset type";
    if (!allowedTypes || !allowedTypes.length) return assetName + " cannot be assigned to that custody wallet.";
    var typeLabels = allowedTypes.map(displayWalletType);
    return assetName + " requires a " + (typeLabels.length > 1 ? typeLabels.slice(0, -1).join(" or ") + " or " + typeLabels[typeLabels.length - 1] : typeLabels[0]) + " custody wallet.";
  }

  async function validateCustodyWalletSelection(payload) {
    if (!payload || !payload.custodyWalletId || !payload.assetTypeId) return;
    var categories = await getCategories();
    var walletRows = await getWalletRows();
    var assetType = categories.find(function (item) { return item.id === payload.assetTypeId; });
    var wallet = walletRows.find(function (item) { return item.id === payload.custodyWalletId; });
    var allowedTypes = getAllowedCustodyWalletTypes(assetType);
    if (!wallet || !allowedTypes.length) return;
    if (!isCustodyWalletTypeAllowed(assetType, wallet.wallet_type)) {
      throw new Error(custodyWalletTypeErrorMessage(assetType, allowedTypes));
    }
  }

  function computeWalletStats(walletRows, txnRows) {
    var now = new Date();
    var last30 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    var stats = {};

    walletRows.forEach(function (wallet) {
      stats[wallet.id] = {
        balance: Number(wallet.opening_balance || 0),
        inFlow: 0,
        outFlow: 0
      };
    });

    txnRows.forEach(function (txn) {
      var amount = Number(txn.amount || 0);
      var fee = Number(txn.fee || 0);
      var type = txn.transaction_type;
      var isRecent = txn.transaction_date && new Date(txn.transaction_date) >= last30;

      if (txn.wallet_id && stats[txn.wallet_id]) {
        if (INCOME_TYPES[type]) {
          stats[txn.wallet_id].balance += amount - fee;
          if (isRecent) stats[txn.wallet_id].inFlow += amount;
        } else if (EXPENSE_TYPES[type]) {
          stats[txn.wallet_id].balance -= amount + fee;
          if (isRecent) stats[txn.wallet_id].outFlow += amount;
        }
      }

      if (type === "transfer" && txn.to_wallet_id && stats[txn.to_wallet_id]) {
        stats[txn.to_wallet_id].balance += amount;
        if (isRecent) stats[txn.to_wallet_id].inFlow += amount;
      }
    });

    return stats;
  }

  function isActiveWallet(row) {
    return row && row.status === "active";
  }

  function isActiveHolding(asset) {
    var status = String(asset && asset.status ? asset.status : "").toLowerCase();
    return status === "active";
  }

  function computeWalletExposure(walletRows, walletStats, assets) {
    var exposure = {};

    walletRows
      .filter(isActiveWallet)
      .forEach(function (wallet) {
        var stats = walletStats[wallet.id] || { balance: 0, inFlow: 0, outFlow: 0 };
        exposure[wallet.id] = {
          id: wallet.id,
          name: wallet.name,
          type: displayWalletType(wallet.wallet_type),
          walletTypeKey: wallet.wallet_type || "",
          currency: wallet.currency_code || "BDT",
          cashBalance: Number(stats.balance || 0),
          inFlow: Number(stats.inFlow || 0),
          outFlow: Number(stats.outFlow || 0),
          custodyAssetCount: 0,
          custodyCostBasis: 0,
          custodyCurrentValue: 0,
          custodyEffectiveValue: 0,
          heldAssets: []
        };
      });

    (assets || []).forEach(function (asset) {
      var custodyWalletId = asset.custodyWalletId || "";
      var costBasis = Number(asset.totalCostBasis || asset.purchaseValue || 0);
      var currentValue = Number(asset.currentValue || 0);
      var effectiveValue = currentValue > 0 ? currentValue : costBasis;
      if (!custodyWalletId || !exposure[custodyWalletId] || !isActiveHolding(asset)) return;

      exposure[custodyWalletId].custodyAssetCount += 1;
      exposure[custodyWalletId].custodyCostBasis += costBasis;
      exposure[custodyWalletId].custodyCurrentValue += currentValue;
      exposure[custodyWalletId].custodyEffectiveValue += effectiveValue;
      exposure[custodyWalletId].heldAssets.push({
        id: asset.id,
        name: asset.name,
        categoryName: asset.categoryName,
        currentValue: currentValue,
        investedAmount: Number(asset.purchaseValue || 0),
        totalCostBasis: costBasis,
        effectiveExposure: effectiveValue,
        acquisitionMode: asset.acquisitionMode || "imported"
      });
    });

    return Object.keys(exposure)
      .map(function (walletId) {
        var item = exposure[walletId];
        item.totalEconomicValue = item.cashBalance + item.custodyEffectiveValue;
        return item;
      })
      .sort(function (a, b) {
        return Number(b.totalEconomicValue || 0) - Number(a.totalEconomicValue || 0);
      });
  }

  function computeCustodyExceptions(assets) {
    return (assets || [])
      .filter(function (asset) {
        return !!asset.requiresCustodyWallet
          && !asset.custodyWalletId
          && isActiveHolding(asset);
      })
      .map(function (asset) {
        return {
          id: asset.id,
          name: asset.name,
          categoryName: asset.categoryName,
          currentValue: Number(asset.currentValue || 0),
          investedAmount: Number(asset.purchaseValue || 0)
        };
      })
      .sort(function (a, b) {
        return Number((b.currentValue > 0 ? b.currentValue : b.investedAmount) || 0) - Number((a.currentValue > 0 ? a.currentValue : a.investedAmount) || 0);
      });
  }

  async function getWallets() {
    var walletRows = await getWalletRows();
    var txnRows = await getTransactionRows();
    var walletStats = computeWalletStats(walletRows, txnRows);
    return walletRows
      .filter(isActiveWallet)
      .map(function (row) {
        var stats = walletStats[row.id] || { balance: 0 };
        return {
          id: row.id,
          name: row.name,
          type: displayWalletType(row.wallet_type),
          typeKey: row.wallet_type || "",
          walletTypeKey: row.wallet_type || "",
          balance: Number(stats.balance || 0),
          currency: row.currency_code || "BDT"
        };
      });
  }

  async function getWalletsDetailed() {
    var walletRows = await getWalletRows();
    var txnRows = await getTransactionRows();
    var assets = await getAssets();
    var walletStats = computeWalletStats(walletRows, txnRows);
    var walletExposure = computeWalletExposure(walletRows, walletStats, assets);
    var exposureMap = walletExposure.reduce(function (acc, item) {
      acc[item.id] = item;
      return acc;
    }, {});

    return walletRows
      .filter(isActiveWallet)
      .map(function (row) {
        var stats = exposureMap[row.id] || {
          cashBalance: 0,
          inFlow: 0,
          outFlow: 0,
          custodyAssetCount: 0,
          custodyCostBasis: 0,
          custodyCurrentValue: 0,
          custodyEffectiveValue: 0,
          totalEconomicValue: 0,
          walletTypeKey: row.wallet_type || ""
        };
        return {
          id: row.id,
          name: row.name,
          type: displayWalletType(row.wallet_type),
          typeKey: stats.walletTypeKey || row.wallet_type || "",
          balance: stats.cashBalance,
          cashBalance: stats.cashBalance,
          custodyAssetCount: stats.custodyAssetCount,
          custodyCostBasis: stats.custodyCostBasis,
          custodyCurrentValue: stats.custodyCurrentValue,
          custodyEffectiveValue: stats.custodyEffectiveValue,
          totalEconomicValue: stats.totalEconomicValue,
          currency: row.currency_code || "BDT",
          notes: row.notes || "",
          inFlow: stats.inFlow,
          outFlow: stats.outFlow
        };
      });
  }

  async function getWalletDetail(walletId) {
    var walletRows = await getWalletRows();
    var txnRows = await getTransactionRows();
    var assets = await getAssets();
    var walletStats = computeWalletStats(walletRows, txnRows);
    var walletExposure = computeWalletExposure(walletRows, walletStats, assets);
    var walletRow = walletRows.find(function (row) { return row.id === walletId; });
    var exposure = walletExposure.find(function (row) { return row.id === walletId; });

    if (!walletRow || !isActiveWallet(walletRow)) {
      return { error: "Wallet not found" };
    }

    var fundingActivity = txnRows
      .filter(function (txn) {
        var type = txn.transaction_type || "";
        if (["deposit", "withdrawal", "transfer", "asset_purchase", "asset_sale"].indexOf(type) < 0) {
          return false;
        }
        return txn.wallet_id === walletId || txn.to_wallet_id === walletId;
      })
      .sort(function (a, b) {
        var aDate = a.transaction_date || "";
        var bDate = b.transaction_date || "";
        if (aDate > bDate) return -1;
        if (aDate < bDate) return 1;
        var aCreated = a.created_at || "";
        var bCreated = b.created_at || "";
        if (aCreated > bCreated) return -1;
        if (aCreated < bCreated) return 1;
        return String(b.id || "").localeCompare(String(a.id || ""));
      })
      .slice(0, 12)
      .map(function (txn) {
        var relatedAsset = assets.find(function (asset) { return asset.id === txn.asset_id; });
        var counterpartyWallet = walletRows.find(function (row) {
          if (txn.transaction_type !== "transfer") return false;
          return txn.wallet_id === walletId ? row.id === txn.to_wallet_id : row.id === txn.wallet_id;
        });
        var direction = "source";
        if (txn.transaction_type === "transfer") {
          direction = txn.to_wallet_id === walletId ? "incoming" : "outgoing";
        } else if (txn.wallet_id === walletId) {
          direction = ["deposit", "asset_sale"].indexOf(txn.transaction_type) >= 0 ? "incoming" : "outgoing";
        }

        return {
          id: txn.id,
          date: formatDisplayDate(txn.transaction_date, false),
          type: displayTransactionType(txn.transaction_type),
          amount: Number(txn.amount || 0),
          fee: Number(txn.fee || 0),
          description: txn.description || "",
          assetName: relatedAsset ? relatedAsset.name : "",
          counterpartyWalletName: counterpartyWallet ? counterpartyWallet.name : "",
          direction: direction
        };
      });

    var safeExposure = exposure || {
      id: walletRow.id,
      name: walletRow.name,
      type: displayWalletType(walletRow.wallet_type),
      walletTypeKey: walletRow.wallet_type || "",
      currency: walletRow.currency_code || "BDT",
      cashBalance: Number((walletStats[walletId] || {}).balance || 0),
      custodyAssetCount: 0,
      custodyCostBasis: 0,
      custodyCurrentValue: 0,
      custodyEffectiveValue: 0,
      heldAssets: [],
      totalEconomicValue: Number((walletStats[walletId] || {}).balance || 0)
    };

    var heldAssets = (safeExposure.heldAssets || [])
      .slice()
      .sort(function (a, b) {
        return Number((b.effectiveExposure || 0)) - Number((a.effectiveExposure || 0));
      })
      .map(function (asset) {
        return {
          id: asset.id,
          name: asset.name,
          assetType: asset.categoryName,
          currentValue: Number(asset.currentValue || 0),
          purchaseValue: Number(asset.investedAmount || 0),
          totalCostBasis: Number(asset.totalCostBasis || 0),
          effectiveExposure: Number(asset.effectiveExposure || 0),
          acquisitionMode: asset.acquisitionMode || "imported"
        };
      });

    var totalInvestedAmount = Number(safeExposure.custodyCostBasis || 0);
    var currentMarketValue = Number(safeExposure.custodyCurrentValue || 0);

    return {
      summary: {
        id: safeExposure.id,
        name: safeExposure.name,
        type: safeExposure.type,
        typeKey: safeExposure.walletTypeKey,
        currency: safeExposure.currency,
        cashBalance: Number(safeExposure.cashBalance || 0),
        heldAssetValue: Number(safeExposure.custodyCurrentValue || 0),
        investedAmount: totalInvestedAmount,
        totalExposure: Number(safeExposure.totalEconomicValue || 0)
      },
      metrics: {
        heldAssetCount: Number(safeExposure.custodyAssetCount || heldAssets.length || 0),
        totalInvestedAmount: totalInvestedAmount,
        currentMarketValue: currentMarketValue,
        unrealizedProfitLoss: currentMarketValue - totalInvestedAmount
      },
      heldAssets: heldAssets,
      fundingActivity: fundingActivity
    };
  }

  function computeAssetMetricsLegacyUnused(assetRow, txnRows, categoryMap) {
    var invested = 0;
    var returned = 0;
    var income = 0;
    var expense = 0;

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

    var currentValue = Number(assetRow.current_value || 0);
    var purchaseValue = invested || Number(assetRow.total_cost_basis || assetRow.purchase_value || 0);
    var profit = (currentValue + returned + income) - (purchaseValue + expense);
    var roi = purchaseValue > 0 ? (profit / purchaseValue) * 100 : 0;
    var category = categoryMap[assetRow.category_id] || { name: "Other", icon: "📦" };

    return {
      id: assetRow.id,
      name: assetRow.name,
      categoryId: assetRow.category_id || "",
      categoryName: category.name,
      categoryIcon: category.icon,
      purchaseDate: toIsoDate(assetRow.purchase_date),
      purchasePrice: Number(assetRow.purchase_price || assetRow.purchase_value || 0),
      acquisitionCosts: Number(assetRow.acquisition_costs || 0),
      totalCostBasis: Number(assetRow.total_cost_basis || assetRow.purchase_value || 0),
      purchaseValue: purchaseValue,
      currentValue: currentValue,
      quantity: assetRow.quantity == null ? "" : Number(assetRow.quantity),
      unitCost: assetRow.unit_cost == null ? "" : Number(assetRow.unit_cost),
      marketPrice: assetRow.market_price == null ? "" : Number(assetRow.market_price),
      status: displayStatus(assetRow.status),
      riskLevel: displayRisk(assetRow.risk_level),
      notes: assetRow.notes || "",
      tags: parseTags(assetRow.tags).join(", "),
      favorite: !!assetRow.is_favorite,
      profit: profit,
      roi: roi.toFixed(1)
    };
  }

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
      asset.directExpense = Number(asset.directExpense || 0);
      asset.allocatedExpense = Number(asset.allocatedExpense || 0);
      asset.totalExpense = Number(asset.totalExpense || 0);
      asset.profit = Number(asset.profit || 0);
      asset.roi = typeof asset.roi === "string" ? asset.roi : Number(asset.roi || 0).toFixed(1);
      return asset;
    }

    asset.directExpense = Number(profitabilityRow.direct_expense || 0);
    asset.allocatedExpense = Number(profitabilityRow.allocated_expense || 0);
    asset.totalExpense = Number(profitabilityRow.total_expense || 0);
    asset.profit = Number(profitabilityRow.profit || 0);
    asset.roi = Number(profitabilityRow.roi || 0).toFixed(1);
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
    asset.roi = Number(asset.roi || 0).toFixed(1);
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
      profit: profit,
      roi: roi.toFixed(1)
    };
  }

  async function addAssetNote() {
    return pendingResult("Asset notes migration is still pending.");
  }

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
        walletName: txn.wallet_id ? (walletMap[txn.wallet_id] || "—") : "—",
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
      p_reference_no: payload.referenceNo || "",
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

  async function addWallet(payload) {
    var sb = ensureClient();
    var profile = await getCurrentProfile();
    if (!profile) throw new Error("You must be signed in.");

    var response = await sb
      .from("wallets")
      .insert({
        user_id: profile.id,
        name: payload.name,
        wallet_type: String(payload.type || "Cash").toLowerCase(),
        opening_balance: Number(payload.balance || 0),
        currency_code: payload.currency || "BDT",
        notes: payload.notes || "",
        status: "active"
      })
      .select("id")
      .single();
    if (response.error) throw response.error;
    return { success: true, id: response.data.id };
  }

  async function getGoals() {
    return (await getGoalRows()).map(function (goal) {
      var target = Number(goal.target_amount || 0);
      var current = Number(goal.current_amount || 0);
      var pct = target > 0 ? Math.min(100, Math.round((current / target) * 100)) : 0;
      return {
        id: goal.id,
        name: goal.name,
        target: target,
        current: current,
        pct: pct,
        priority: displayPriority(goal.priority),
        notes: goal.notes || "",
        targetDate: toIsoDate(goal.target_date),
        status: displayStatus(goal.status)
      };
    });
  }

  async function addGoal(payload) {
    var sb = ensureClient();
    var profile = await getCurrentProfile();
    if (!profile) throw new Error("You must be signed in.");
    var response = await sb
      .from("goals")
      .insert({
        user_id: profile.id,
        name: payload.name,
        target_amount: Number(payload.target || 0),
        current_amount: Number(payload.current || 0),
        target_date: payload.targetDate || null,
        priority: String(payload.priority || "Medium").toLowerCase(),
        notes: payload.notes || "",
        status: Number(payload.current || 0) >= Number(payload.target || 0) ? "completed" : "active"
      })
      .select("id")
      .single();
    if (response.error) throw response.error;
    return { success: true, id: response.data.id };
  }

  async function updateGoal(payload) {
    var sb = ensureClient();
    var status = Number(payload.current || 0) >= Number(payload.target || 0) ? "completed" : "active";
    var response = await sb
      .from("goals")
      .update({
        name: payload.name,
        target_amount: Number(payload.target || 0),
        current_amount: Number(payload.current || 0),
        target_date: payload.targetDate || null,
        priority: String(payload.priority || "Medium").toLowerCase(),
        notes: payload.notes || "",
        status: status
      })
      .eq("id", payload.id)
      .select("id")
      .single();
    if (response.error) throw response.error;
    return { success: true, id: response.data.id };
  }

  async function addToGoal(goalId, amount) {
    var sb = ensureClient();
    var currentResponse = await sb
      .from("goals")
      .select("id, current_amount, target_amount")
      .eq("id", goalId)
      .single();
    if (currentResponse.error) throw currentResponse.error;

    var nextCurrent = Number(currentResponse.data.current_amount || 0) + Number(amount || 0);
    var nextStatus = nextCurrent >= Number(currentResponse.data.target_amount || 0) ? "completed" : "active";

    var response = await sb
      .from("goals")
      .update({
        current_amount: nextCurrent,
        status: nextStatus
      })
      .eq("id", goalId)
      .select("id")
      .single();
    if (response.error) throw response.error;
    return { success: true, id: response.data.id };
  }

  function monthKey(date) {
    return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");
  }

  function monthLabel(date) {
    return date.toLocaleDateString("en-US", { month: "short" });
  }

  function buildDashboard(walletRows, walletStats, assets, txnRows, goals) {
    function toNumber(value) {
      var num = Number(value || 0);
      return Number.isFinite(num) ? num : 0;
    }

    function compareAssetPerformanceDesc(a, b) {
      var roiDiff = toNumber(b.roi) - toNumber(a.roi);
      if (roiDiff !== 0) return roiDiff;
      return toNumber(b.profit) - toNumber(a.profit);
    }

    function compareAssetPerformanceAsc(a, b) {
      var roiDiff = toNumber(a.roi) - toNumber(b.roi);
      if (roiDiff !== 0) return roiDiff;
      return toNumber(a.profit) - toNumber(b.profit);
    }

    var totalCash = walletRows.reduce(function (sum, wallet) {
      var stats = walletStats[wallet.id] || { balance: 0 };
      return sum + toNumber(stats.balance);
    }, 0);
    var totalPortfolio = assets.reduce(function (sum, asset) {
      return sum + toNumber(asset.currentValue);
    }, 0);
    var totalInvested = assets.reduce(function (sum, asset) {
      return sum + toNumber(asset.purchaseValue);
    }, 0);
    var totalProfit = assets.reduce(function (sum, asset) {
      return sum + toNumber(asset.profit);
    }, 0);
    var roiAssets = assets.filter(function (asset) {
      return Number.isFinite(Number(asset.roi));
    });
    var roi = roiAssets.length
      ? (
        roiAssets.reduce(function (sum, asset) {
          return sum + toNumber(asset.roi);
        }, 0) / roiAssets.length
      ).toFixed(1)
      : "0.0";
    var passiveIncome = txnRows.reduce(function (sum, txn) {
      if (txn.transaction_type === "dividend" || txn.transaction_type === "interest" || txn.transaction_type === "profit") {
        return sum + Number(txn.amount || 0);
      }
      return sum;
    }, 0);
    var totalWithdrawn = txnRows.reduce(function (sum, txn) {
      if (txn.transaction_type === "withdrawal" || txn.transaction_type === "expense") {
        return sum + Number(txn.amount || 0);
      }
      return sum;
    }, 0);

    var monthlySeries = [];
    var today = new Date();
    for (var i = 5; i >= 0; i--) {
      monthlySeries.push(new Date(today.getFullYear(), today.getMonth() - i, 1));
    }

    var netFlowByMonth = {};
    var incomeByMonth = {};
    var expenseByMonth = {};

    txnRows.forEach(function (txn) {
      if (!txn.transaction_date) return;
      var date = new Date(txn.transaction_date);
      if (Number.isNaN(date.getTime())) return;
      var key = monthKey(date);
      var amount = Number(txn.amount || 0);
      var fee = Number(txn.fee || 0);
      if (!netFlowByMonth[key]) netFlowByMonth[key] = 0;
      if (!incomeByMonth[key]) incomeByMonth[key] = 0;
      if (!expenseByMonth[key]) expenseByMonth[key] = 0;

      if (INCOME_TYPES[txn.transaction_type]) {
        netFlowByMonth[key] += amount - fee;
        incomeByMonth[key] += amount;
      } else if (EXPENSE_TYPES[txn.transaction_type]) {
        netFlowByMonth[key] -= amount + fee;
        expenseByMonth[key] += amount;
      }

      if (txn.transaction_type === "transfer" && txn.to_wallet_id) {
        netFlowByMonth[key] += amount;
        incomeByMonth[key] += amount;
      }
    });

    var currentNetWorth = totalCash + totalPortfolio;
    var trend = [];
    var runningNetWorth = currentNetWorth;
    for (var j = monthlySeries.length - 1; j >= 0; j--) {
      var currentKey = monthKey(monthlySeries[j]);
      trend.unshift({
        label: monthLabel(monthlySeries[j]),
        value: Math.max(0, runningNetWorth)
      });
      runningNetWorth -= Number(netFlowByMonth[currentKey] || 0);
    }

    var allocation = assets.reduce(function (acc, asset) {
      acc[asset.categoryName] = (acc[asset.categoryName] || 0) + toNumber(asset.currentValue);
      return acc;
    }, {});

    var topAssets = assets.slice().sort(compareAssetPerformanceDesc).slice(0, 3);
    var worstAssets = assets.slice().sort(compareAssetPerformanceAsc).slice(0, 3);
    var recentTxn = txnRows.slice(0, 5).map(function (txn) {
      return {
        id: txn.id,
        type: displayTransactionType(txn.transaction_type),
        date: formatDisplayDate(txn.transaction_date, false),
        amount: Number(txn.amount || 0),
        desc: txn.description || displayTransactionType(txn.transaction_type),
        assetName: ""
      };
    });

    var monthlyGrowth = trend.length > 1 && trend[0].value > 0
      ? (((trend[trend.length - 1].value - trend[0].value) / trend[0].value) * 100).toFixed(1)
      : "0.0";

    var walletExposure = computeWalletExposure(walletRows, walletStats, assets);
    var brokerExposure = walletExposure.filter(function (wallet) {
      return wallet.walletTypeKey === "broker" || wallet.custodyAssetCount > 0;
    });
    var custodyExceptions = computeCustodyExceptions(assets);
    var totalBrokerCash = brokerExposure.reduce(function (sum, wallet) {
      return sum + Number(wallet.cashBalance || 0);
    }, 0);
    var totalCustodiedValue = walletExposure.reduce(function (sum, wallet) {
      return sum + Number(wallet.custodyEffectiveValue || 0);
    }, 0);

    return {
      kpi: {
        netWorth: currentNetWorth,
        monthlyGrowth: monthlyGrowth,
        totalPortfolio: totalPortfolio,
        totalCash: totalCash,
        totalInvested: totalInvested,
        totalProfit: totalProfit,
        roi: roi,
        passiveIncome: passiveIncome,
        totalWithdrawn: totalWithdrawn,
        brokerCash: totalBrokerCash,
        custodiedValue: totalCustodiedValue
      },
      allocation: allocation,
      wallets: walletExposure.map(function (wallet) {
        return {
          id: wallet.id,
          name: wallet.name,
          type: wallet.type,
          typeKey: wallet.walletTypeKey,
          balance: wallet.cashBalance,
          cashBalance: wallet.cashBalance,
          custodyCurrentValue: wallet.custodyCurrentValue,
          custodyCostBasis: wallet.custodyCostBasis,
          custodyEffectiveValue: wallet.custodyEffectiveValue,
          custodyAssetCount: wallet.custodyAssetCount,
          totalEconomicValue: wallet.totalEconomicValue
        };
      }),
      walletExposure: walletExposure,
      brokerExposure: brokerExposure,
      custodyExceptions: custodyExceptions,
      trend: trend,
      incExpLabels: monthlySeries.map(monthLabel),
      incData: monthlySeries.map(function (date) { return Number(incomeByMonth[monthKey(date)] || 0); }),
      expData: monthlySeries.map(function (date) { return Number(expenseByMonth[monthKey(date)] || 0); }),
      recentTxn: recentTxn,
      topAssets: topAssets,
      worstAssets: worstAssets,
      goalsProgress: goals.slice(0, 4).map(function (goal) {
        return {
          name: goal.name,
          current: goal.current,
          target: goal.target,
          pct: goal.pct
        };
      }),
      unreadNotif: 0
    };
  }

  async function getDashboardData() {
    var walletRows = await getWalletRows();
    var txnRows = await getTransactionRows();
    var assets = await getAssets();
    var goals = await getGoals();
    var walletStats = computeWalletStats(walletRows, txnRows);
    var dashboard = buildDashboard(walletRows, walletStats, assets, txnRows, goals);
    var notifications = await buildFinancialNotifications();
    dashboard.unreadNotif = notifications.filter(function (item) { return item.readStatus === "Unread"; }).length;
    return dashboard;
  }

  async function getRecurringRules() {
    var sb = ensureClient();
    var profile = await getCurrentProfile();
    if (!profile) return [];
    var response = await sb
      .from("recurring_rules")
      .select("id, name, rule_type, transaction_type, amount, fee, tax, wallet_id, to_wallet_id, asset_id, frequency, interval_count, start_date, end_date, next_run_date, last_run_date, status, description_template, allocation_enabled, allocation_method, allocation_target_scope, allocation_target_asset_type_id, created_at")
      .eq("user_id", profile.id)
      .order("next_run_date", { ascending: true })
      .order("created_at", { ascending: false });
    if (response.error) throw response.error;
    return (response.data || []).map(function (row) {
      return {
        id: row.id,
        name: row.name || "",
        ruleType: row.rule_type || "",
        ruleTypeLabel: titleCase(String(row.rule_type || "").replace(/_/g, " ")),
        transactionType: displayTransactionType(row.transaction_type),
        transactionTypeValue: row.transaction_type || "",
        amount: Number(row.amount || 0),
        fee: Number(row.fee || 0),
        tax: Number(row.tax || 0),
        walletId: row.wallet_id || "",
        toWalletId: row.to_wallet_id || "",
        assetId: row.asset_id || "",
        frequency: row.frequency || "",
        frequencyLabel: titleCase(row.frequency || ""),
        intervalCount: Number(row.interval_count || 1),
        startDate: row.start_date || "",
        endDate: row.end_date || "",
        nextRunDate: row.next_run_date || "",
        nextRunDisplay: row.next_run_date ? formatDisplayDate(row.next_run_date, false) : "—",
        lastRunDate: row.last_run_date || "",
        status: row.status || "active",
        descriptionTemplate: row.description_template || "",
        allocationEnabled: !!row.allocation_enabled,
        allocationMethod: row.allocation_method || "",
        allocationTargetScope: row.allocation_target_scope || "",
        allocationTargetAssetTypeId: row.allocation_target_asset_type_id || "",
        createdAt: row.created_at || ""
      };
    });
  }

  async function previewRecurringRule(payload) {
    var sb = ensureClient();
    var response = await sb.rpc("preview_recurring_rule", { payload: normalizeRecurringRulePayload(payload) });
    if (response.error) throw response.error;
    return response.data || {};
  }

  function normalizeRecurringRulePayload(payload) {
    payload = payload || {};
    return {
      name: payload.name || "",
      rule_type: payload.ruleType || payload.rule_type || "generic_expense",
      transaction_type: TRANSACTION_TYPE_LOOKUP[payload.transactionType] || payload.transactionType || payload.transaction_type || "expense",
      wallet_id: payload.walletId || payload.wallet_id || null,
      to_wallet_id: payload.toWalletId || payload.to_wallet_id || null,
      asset_id: payload.assetId || payload.asset_id || null,
      amount: Number(payload.amount || 0),
      fee: Number(payload.fee || 0),
      tax: Number(payload.tax || 0),
      frequency: String(payload.frequency || "monthly").toLowerCase(),
      interval_count: Number(payload.intervalCount || payload.interval_count || 1),
      start_date: payload.startDate || payload.start_date || null,
      end_date: payload.endDate || payload.end_date || null,
      status: payload.status || "active",
      description_template: payload.descriptionTemplate || payload.description_template || "",
      allocation_enabled: !!(payload.allocationEnabled || payload.allocation_enabled),
      allocation_method: payload.allocationMethod || payload.allocation_method || null,
      allocation_target_scope: payload.allocationTargetScope || payload.allocation_target_scope || null,
      allocation_target_asset_type_id: payload.allocationTargetAssetTypeId || payload.allocation_target_asset_type_id || null
    };
  }

  async function addRecurringRule(payload) {
    var sb = ensureClient();
    var response = await sb.rpc("create_recurring_rule", { payload: normalizeRecurringRulePayload(payload) });
    if (response.error) throw response.error;
    var row = Array.isArray(response.data) ? response.data[0] : response.data;
    return { success: true, id: row ? row.rule_id : null, nextRunDate: row ? row.next_run_date : null, status: row ? row.status : "active" };
  }

  async function updateRecurringRule(id, payload) {
    var sb = ensureClient();
    var response = await sb.rpc("update_recurring_rule", { rule_id: id, payload: normalizeRecurringRulePayload(payload) });
    if (response.error) throw response.error;
    var row = Array.isArray(response.data) ? response.data[0] : response.data;
    return { success: true, id: row ? row.updated_rule_id : id, nextRunDate: row ? row.next_run_date : null, status: row ? row.status : "" };
  }

  async function toggleRuleStatus(id, status) {
    var sb = ensureClient();
    var response = await sb.rpc("toggle_recurring_rule", { rule_id: id, status: status });
    if (response.error) throw response.error;
    var row = Array.isArray(response.data) ? response.data[0] : response.data;
    return { success: true, id: row ? row.updated_rule_id : id, status: row ? row.updated_status : status };
  }

  async function deleteRecurringRule(id) {
    var sb = ensureClient();
    var response = await sb.rpc("archive_recurring_rule", { rule_id: id });
    if (response.error) throw response.error;
    return { success: true, id: id, status: "archived" };
  }

  async function runRecurringRuleOnce(id, scheduledFor) {
    var sb = ensureClient();
    var response = await sb.rpc("run_recurring_rule_once", { p_rule_id: id, p_scheduled_for: scheduledFor || toIsoDate(new Date()) });
    if (response.error) throw response.error;
    var row = Array.isArray(response.data) ? response.data[0] : response.data;
    return {
      success: true,
      transactionId: row ? row.transaction_id : null,
      allocationId: row ? row.allocation_id : null,
      nextRunDate: row ? row.next_run_date : null,
      runStatus: row ? row.run_status : ""
    };
  }

  async function runRecurringAutomation() {
    return pendingResult("Recurring scheduler is not implemented yet. Use Run Once on an individual rule.");
  }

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

  function normalizeBudgetPeriodType(value) {
    value = String(value || "monthly").toLowerCase();
    return value === "yearly" ? "yearly" : "monthly";
  }

  function normalizeBudgetScope(value) {
    value = String(value || "overall").toLowerCase();
    return ["overall", "category", "asset_type", "wallet"].indexOf(value) >= 0 ? value : "overall";
  }

  function normalizeBudgetPayload(payload) {
    payload = payload || {};
    var scopeType = normalizeBudgetScope(payload.scopeType || payload.scope_type);
    return {
      budget_period_id: payload.budgetPeriodId || payload.budget_period_id || null,
      scope_type: scopeType,
      scope_key: scopeType === "category" ? (payload.scopeKey || payload.scope_key || null) : null,
      asset_type_id: scopeType === "asset_type" ? (payload.assetTypeId || payload.asset_type_id || null) : null,
      wallet_id: scopeType === "wallet" ? (payload.walletId || payload.wallet_id || null) : null,
      direction: payload.direction || "expense",
      budget_amount: Number(payload.budgetAmount || payload.budget_amount || 0),
      alert_threshold_pct: Number(payload.alertThresholdPct || payload.alert_threshold_pct || 80),
      notes: payload.notes || ""
    };
  }

  function mapBudgetTrackingRow(row) {
    row = row || {};
    return {
      budgetLineId: row.budget_line_id || "",
      budgetPeriodId: row.budget_period_id || "",
      periodType: row.period_type || "",
      periodStart: row.period_start || "",
      periodEnd: row.period_end || "",
      scopeType: row.scope_type || "",
      scopeLabel: row.scope_label || "",
      direction: row.direction || "",
      budgetAmount: Number(row.budget_amount || 0),
      actualAmount: Number(row.actual_amount || 0),
      remainingAmount: Number(row.remaining_amount || 0),
      utilizationPercent: Number(row.utilization_percent || 0),
      budgetStatus: row.budget_status || "healthy"
    };
  }

  async function getBudgetTracking(periodType) {
    var sb = ensureClient();
    var response = await sb.rpc("current_budget_tracking", {
      p_period_type: normalizeBudgetPeriodType(periodType),
      p_as_of: toIsoDate(new Date())
    });
    if (response.error) throw response.error;
    return (response.data || []).map(mapBudgetTrackingRow);
  }

  async function getBudgetTrackingSummary(periodType) {
    var sb = ensureClient();
    var response = await sb.rpc("current_budget_tracking_summary", {
      p_period_type: normalizeBudgetPeriodType(periodType),
      p_as_of: toIsoDate(new Date())
    });
    if (response.error) throw response.error;
    var row = Array.isArray(response.data) ? response.data[0] : response.data;
    if (!row) return null;
    return {
      budgetPeriodId: row.budget_period_id || "",
      periodType: row.period_type || normalizeBudgetPeriodType(periodType),
      periodStart: row.period_start || "",
      periodEnd: row.period_end || "",
      totalBudgetAmount: Number(row.total_budget_amount || 0),
      totalActualAmount: Number(row.total_actual_amount || 0),
      totalRemainingAmount: Number(row.total_remaining_amount || 0),
      averageUtilizationPercent: Number(row.average_utilization_percent || 0),
      budgetStatus: row.budget_status || "healthy",
      exceededCount: Number(row.exceeded_count || 0),
      warningCount: Number(row.warning_count || 0),
      healthyCount: Number(row.healthy_count || 0)
    };
  }

  async function getBudgetMetadata(periodType) {
    var sb = ensureClient();
    var profile = await getCurrentProfile();
    if (!profile) return { periods: [], lines: [] };
    var normalizedType = normalizeBudgetPeriodType(periodType);
    var periodsResponse = await sb
      .from("budget_periods")
      .select("id, period_type, period_start, period_end, name, status, created_at")
      .eq("user_id", profile.id)
      .eq("period_type", normalizedType)
      .neq("status", "archived")
      .order("period_start", { ascending: false });
    if (periodsResponse.error) throw periodsResponse.error;
    var periods = periodsResponse.data || [];
    var periodIds = periods.map(function (period) { return period.id; });
    if (!periodIds.length) return { periods: periods, lines: [] };
    var linesResponse = await sb
      .from("budget_lines")
      .select("id, budget_period_id, scope_type, scope_key, asset_type_id, wallet_id, direction, budget_amount, alert_threshold_pct, status, notes, created_at")
      .eq("user_id", profile.id)
      .in("budget_period_id", periodIds)
      .neq("status", "archived")
      .order("created_at", { ascending: true });
    if (linesResponse.error) throw linesResponse.error;
    return { periods: periods, lines: linesResponse.data || [] };
  }

  async function getBudgetActivityRows() {
    var sb = ensureClient();
    var profile = await getCurrentProfile();
    if (!profile) return { periods: [], lines: [] };
    var periodsResponse = await sb
      .from("budget_periods")
      .select("id, period_type, period_start, period_end, name, status, created_at, updated_at")
      .eq("user_id", profile.id)
      .order("created_at", { ascending: false });
    if (periodsResponse.error) return { periods: [], lines: [] };
    var periods = periodsResponse.data || [];
    var periodIds = periods.map(function (period) { return period.id; });
    if (!periodIds.length) return { periods: periods, lines: [] };
    var linesResponse = await sb
      .from("budget_lines")
      .select("id, budget_period_id, scope_type, scope_key, asset_type_id, wallet_id, direction, budget_amount, alert_threshold_pct, status, notes, created_at, updated_at")
      .eq("user_id", profile.id)
      .in("budget_period_id", periodIds)
      .order("created_at", { ascending: false });
    if (linesResponse.error) return { periods: periods, lines: [] };
    return { periods: periods, lines: linesResponse.data || [] };
  }

  function budgetScopeLabel(scopeType, scopeLabel) {
    if (scopeLabel) return scopeLabel;
    var labels = {
      overall: "Overall Budget",
      category: "Category Budget",
      asset_type: "Asset Type Budget",
      wallet: "Wallet Budget"
    };
    return labels[scopeType] || "Budget";
  }

  function budgetPeriodLabel(row) {
    if (!row) return "Budget";
    return (row.period_type === "yearly" ? "Yearly" : "Monthly") + " budget"
      + (row.period_start ? " from " + formatDisplayDate(row.period_start, false) : "");
  }

  async function saveBudgetLine(payload) {
    var sb = ensureClient();
    payload = payload || {};
    var periodType = normalizeBudgetPeriodType(payload.periodType || payload.period_type);
    var periodResponse = await sb.rpc("create_budget_period", {
      payload: {
        period_type: periodType,
        period_start: payload.periodStart || payload.period_start || toIsoDate(new Date()),
        name: payload.name || "",
        status: "active"
      }
    });
    if (periodResponse.error) throw periodResponse.error;
    var periodRow = Array.isArray(periodResponse.data) ? periodResponse.data[0] : periodResponse.data;
    var periodId = periodRow ? periodRow.budget_period_id : null;
    if (!periodId) throw new Error("Budget period could not be created.");

    if (payload.replaceBudgetLineId) {
      var archiveResponse = await sb.rpc("archive_budget_line", { p_budget_line_id: payload.replaceBudgetLineId });
      if (archiveResponse.error) throw archiveResponse.error;
    }

    var linePayload = normalizeBudgetPayload(Object.assign({}, payload, { budgetPeriodId: periodId }));
    var lineResponse = await sb.rpc("upsert_budget_line", { payload: linePayload });
    if (lineResponse.error) throw lineResponse.error;
    var lineRow = Array.isArray(lineResponse.data) ? lineResponse.data[0] : lineResponse.data;
    return {
      success: true,
      budgetPeriodId: periodId,
      budgetLineId: lineRow ? lineRow.budget_line_id : "",
      periodStart: periodRow ? periodRow.period_start : "",
      periodEnd: periodRow ? periodRow.period_end : ""
    };
  }

  async function archiveBudgetLine(id) {
    var sb = ensureClient();
    var response = await sb.rpc("archive_budget_line", { p_budget_line_id: id });
    if (response.error) throw response.error;
    return { success: true, id: id, status: "archived" };
  }

  async function getRecurringRuleRows() {
    var sb = ensureClient();
    var profile = await getCurrentProfile();
    if (!profile) return [];
    try {
      var response = await sb
        .from("recurring_rules")
        .select("id, name, rule_type, transaction_type, amount, frequency, next_run_date, last_run_date, status, created_at, updated_at")
        .eq("user_id", profile.id)
        .order("next_run_date", { ascending: true });
      if (response.error) return [];
      return response.data || [];
    } catch (error) {
      return [];
    }
  }

  async function getRecurringRuleRunRows(limit) {
    var sb = ensureClient();
    var profile = await getCurrentProfile();
    if (!profile) return [];
    try {
      var response = await sb
        .from("recurring_rule_runs")
        .select("id, rule_id, scheduled_for, run_mode, run_status, transaction_id, allocation_id, error_message, created_at")
        .eq("user_id", profile.id)
        .order("created_at", { ascending: false })
        .limit(Math.max(1, Number(limit || 25)));
      if (response.error) return [];
      return response.data || [];
    } catch (error) {
      return [];
    }
  }

  function buildNotification(id, category, title, message, actionLabel, createdAt, dueDate, action) {
    action = action || {};
    return {
      id: id,
      type: category,
      category: category,
      title: title,
      message: message,
      actionLabel: actionLabel,
      actionType: action.type || "",
      targetId: action.targetId || "",
      fallbackPage: action.fallbackPage || "",
      periodType: action.periodType || "",
      dueDate: dueDate ? toIsoDate(dueDate) : "",
      createdAt: formatDisplayDate(createdAt || new Date(), false),
      createdAtRaw: createdAt ? new Date(createdAt).toISOString() : new Date().toISOString(),
      readStatus: "Unread"
    };
  }

  async function buildFinancialNotifications() {
    var profile = await getCurrentProfile();
    var walletRows = await getWalletRows();
    var txnRows = await getTransactionRows();
    var assets = await getAssets();
    var goals = await getGoals();
    var walletStats = computeWalletStats(walletRows, txnRows);
    var rules = await getRecurringRuleRows();
    var recurringRuns = await getRecurringRuleRunRows(25);
    var monthlyBudgets = [];
    var yearlyBudgets = [];
    try {
      monthlyBudgets = await getBudgetTracking("monthly");
      yearlyBudgets = await getBudgetTracking("yearly");
    } catch (error) {
      monthlyBudgets = [];
      yearlyBudgets = [];
    }
    var ruleMap = rules.reduce(function (acc, rule) {
      acc[rule.id] = rule;
      return acc;
    }, {});
    var now = new Date();
    var notifications = [];
    var totalCash = 0;

    walletRows.filter(isActiveWallet).forEach(function (wallet) {
      var balance = Number((walletStats[wallet.id] || {}).balance || 0);
      totalCash += balance;
      if (balance < 0) {
        notifications.push(buildNotification(
          "wallet-negative-" + wallet.id,
          "Critical",
          wallet.name + " has a negative balance",
          displayWalletType(wallet.wallet_type) + " wallet is at " + balance.toFixed(2) + " " + (wallet.currency_code || "BDT") + ".",
          "Open Wallet",
          now,
          null,
          { type: "page", targetId: "wallets" }
        ));
      }
    });

    if (walletRows.filter(isActiveWallet).length && totalCash >= 0 && totalCash < 10000) {
      notifications.push(buildNotification(
        "cash-low-total",
        "Due",
        "Cash balance is running low",
        "Available cash across active wallets is " + totalCash.toFixed(2) + " BDT.",
        "Open Wallet",
        now,
        null,
        { type: "page", targetId: "wallets" }
      ));
    }

    goals.forEach(function (goal) {
      var targetDate = goal.targetDate ? new Date(goal.targetDate) : null;
      if (goal.pct >= 100 || goal.status === "Completed") {
        notifications.push(buildNotification(
          "goal-complete-" + goal.id,
          "Milestone",
          goal.name + " goal completed",
          "Goal progress reached " + goal.pct + "% of the target.",
          "View Goal",
          targetDate || now,
          null,
          { type: "goal", targetId: goal.id, fallbackPage: "goals" }
        ));
        return;
      }
      if (!targetDate || Number.isNaN(targetDate.getTime())) return;
      var daysUntil = daysBetween(now, targetDate);
      if (daysUntil >= 0 && daysUntil <= 30) {
        notifications.push(buildNotification(
          "goal-deadline-" + goal.id,
          daysUntil <= 7 ? "Critical" : "Due",
          goal.name + " deadline is approaching",
          goal.pct + "% complete with " + daysUntil + " day" + (daysUntil === 1 ? "" : "s") + " remaining.",
          "View Goal",
          now,
          targetDate,
          { type: "goal", targetId: goal.id, fallbackPage: "goals" }
        ));
      }
    });

    assets.forEach(function (asset) {
      var name = String(asset.categoryName || "").toLowerCase();
      var isFixedDeposit = name.indexOf("fixed") >= 0 && name.indexOf("deposit") >= 0;
      if (!isFixedDeposit) return;

      if (asset.status === "Matured") {
        notifications.push(buildNotification(
          "fd-matured-" + asset.id,
          "Milestone",
          asset.name + " has matured",
          "Fixed deposit status is marked Matured.",
          "View Asset",
          now,
          null,
          { type: "asset", targetId: asset.id }
        ));
        return;
      }

      var maturityDate = asset.targetDate || asset.maturityDate || "";
      if (!maturityDate && asset.purchaseDate) {
        maturityDate = addDays(new Date(asset.purchaseDate), 365);
      }
      var maturity = maturityDate ? new Date(maturityDate) : null;
      if (!maturity || Number.isNaN(maturity.getTime())) return;
      var fdDays = daysBetween(now, maturity);
      if (fdDays >= 0 && fdDays <= 30) {
        notifications.push(buildNotification(
          "fd-maturity-" + asset.id,
          fdDays <= 7 ? "Due" : "Insight",
          asset.name + " maturity is approaching",
          "Estimated fixed deposit maturity is in " + fdDays + " day" + (fdDays === 1 ? "" : "s") + ".",
          "View Asset",
          now,
          maturity,
          { type: "asset", targetId: asset.id }
        ));
      }
    });

    rules.forEach(function (rule) {
      var ruleStatus = String(rule.status || "").toLowerCase();
      if (ruleStatus === "paused") {
        notifications.push(buildNotification(
          "recurring-paused-" + rule.id,
          "Insight",
          rule.name + " is paused",
          "Recurring rule is paused and will not generate transactions until resumed.",
          "View Rule",
          rule.updated_at || rule.created_at || now,
          null,
          { type: "recurring_rule", targetId: rule.id, fallbackPage: "recurring" }
        ));
        return;
      }
      if (ruleStatus === "active" && rule.updated_at && rule.created_at && new Date(rule.updated_at) > new Date(rule.created_at)) {
        notifications.push(buildNotification(
          "recurring-resumed-" + rule.id,
          "Insight",
          rule.name + " has been resumed",
          "Recurring rule is active and ready to generate transactions.",
          "View Rule",
          rule.updated_at,
          null,
          { type: "recurring_rule", targetId: rule.id, fallbackPage: "recurring" }
        ));
      }
      if (ruleStatus !== "active") return;
      var nextRun = rule.next_run_date ? new Date(rule.next_run_date) : null;
      if (!nextRun || Number.isNaN(nextRun.getTime())) return;
      var dueIn = daysBetween(now, nextRun);
      if (dueIn === 0) {
        notifications.push(buildNotification(
          "recurring-due-today-" + rule.id,
          "Due",
          rule.name + " is due today",
          "Recurring " + displayTransactionType(rule.transaction_type) + " of " + Number(rule.amount || 0).toFixed(2) + " BDT is due today.",
          "Run Now",
          now,
          nextRun,
          { type: "run_recurring", targetId: rule.id, dueDate: toIsoDate(nextRun), fallbackPage: "recurring" }
        ));
      } else if (dueIn === 1) {
        notifications.push(buildNotification(
          "recurring-due-tomorrow-" + rule.id,
          "Insight",
          rule.name + " is due tomorrow",
          "Recurring " + displayTransactionType(rule.transaction_type) + " of " + Number(rule.amount || 0).toFixed(2) + " BDT is due tomorrow.",
          "View Rule",
          now,
          nextRun,
          { type: "recurring_rule", targetId: rule.id, fallbackPage: "recurring" }
        ));
      }
    });

    recurringRuns.forEach(function (run) {
      var rule = ruleMap[run.rule_id] || {};
      var ruleName = rule.name || "Recurring rule";
      if (run.run_status === "generated") {
        notifications.push(buildNotification(
          "recurring-generated-" + run.id,
          "Milestone",
          ruleName + " generated a transaction",
          "Recurring run for " + formatDisplayDate(run.scheduled_for, false) + " completed successfully.",
          run.transaction_id ? "View Transaction" : "View Rule",
          run.created_at || now,
          run.scheduled_for,
          run.transaction_id
            ? { type: "transaction", targetId: run.transaction_id, fallbackPage: "transactions" }
            : { type: "recurring_rule", targetId: run.rule_id, fallbackPage: "recurring" }
        ));
      } else if (run.run_status === "failed") {
        notifications.push(buildNotification(
          "recurring-failed-" + run.id,
          "Critical",
          ruleName + " failed to generate",
          run.error_message || "Recurring run failed. Review the rule before running again.",
          "View Rule",
          run.created_at || now,
          run.scheduled_for,
          { type: "recurring_rule", targetId: run.rule_id, fallbackPage: "recurring" }
        ));
      }
    });

    monthlyBudgets.concat(yearlyBudgets).forEach(function (budget) {
      var utilization = Number(budget.utilizationPercent || 0);
      var remaining = Number(budget.remainingAmount || 0);
      var periodPrefix = budget.periodType === "yearly" ? "Yearly" : "Monthly";
      var label = budgetScopeLabel(budget.scopeType, budget.scopeLabel);
      if (utilization >= 100) {
        notifications.push(buildNotification(
          "budget-exceeded-" + budget.budgetLineId,
          "Critical",
          "Budget Exceeded",
          label + " has used " + utilization.toFixed(1) + "%. Exceeded by " + Math.abs(remaining).toFixed(2) + " BDT.",
          "Edit Budget",
          now,
          budget.periodEnd || null,
          { type: "edit_budget", targetId: budget.budgetLineId, fallbackPage: "budget", periodType: budget.periodType }
        ));
      } else if (utilization >= 80) {
        notifications.push(buildNotification(
          "budget-warning-" + budget.budgetLineId,
          "Due",
          "Budget Near Limit",
          periodPrefix + " " + label + " has used " + utilization.toFixed(1) + "%. Remaining: " + Math.max(remaining, 0).toFixed(2) + " BDT.",
          "View Budget",
          now,
          budget.periodEnd || null,
          { type: "budget", targetId: budget.budgetLineId, fallbackPage: "budget", periodType: budget.periodType }
        ));
      }
    });

    var state = readNotificationState(profile);
    return notifications
      .filter(function (item) { return !(state[item.id] && state[item.id].deleted); })
      .map(function (item) {
        item.readStatus = state[item.id] && state[item.id].read ? "Read" : "Unread";
        return item;
      })
      .sort(function (a, b) {
        var severity = { Critical: 0, Due: 1, Insight: 2, Milestone: 3 };
        var aRank = severity[a.category] == null ? 9 : severity[a.category];
        var bRank = severity[b.category] == null ? 9 : severity[b.category];
        if (aRank !== bRank) return aRank - bRank;
        return new Date(b.createdAtRaw) - new Date(a.createdAtRaw);
      });
  }

  async function getNotifications() {
    return buildFinancialNotifications();
  }

  async function markNotificationRead(id) {
    var profile = await getCurrentProfile();
    normalizeNotificationState(profile, id, { read: true });
    return { success: true };
  }

  async function markAllRead() {
    var profile = await getCurrentProfile();
    var list = await buildFinancialNotifications();
    var state = readNotificationState(profile);
    list.forEach(function (item) {
      state[item.id] = Object.assign({}, state[item.id] || {}, { read: true });
    });
    writeNotificationState(profile, state);
    return { success: true };
  }

  async function deleteNotification(id) {
    var profile = await getCurrentProfile();
    normalizeNotificationState(profile, id, { deleted: true });
    return { success: true };
  }

  async function generateSmartNotifications() {
    var list = await buildFinancialNotifications();
    return {
      success: true,
      created: list.filter(function (item) { return item.readStatus === "Unread"; }).length,
      scanned: true
    };
  }

  async function getActivityLog() {
    var walletRows = await getWalletRows();
    var assetRows = await getAssetRows();
    var txnRows = await getTransactionRows();
    var goalRows = await getGoalRows();
    var recurringRules = await getRecurringRuleRows();
    var recurringRuns = await getRecurringRuleRunRows(25);
    var budgetRows = await getBudgetActivityRows();
    var budgetTrackingRows = [];
    try {
      budgetTrackingRows = (await getBudgetTracking("monthly")).concat(await getBudgetTracking("yearly"));
    } catch (error) {
      budgetTrackingRows = [];
    }
    var recurringRuleMap = recurringRules.reduce(function (acc, rule) {
      acc[rule.id] = rule;
      return acc;
    }, {});
    var budgetPeriodMap = (budgetRows.periods || []).reduce(function (acc, period) {
      acc[period.id] = period;
      return acc;
    }, {});
    var allocations = [];
    try {
      allocations = await getAllocatedExpenseHistory(25);
    } catch (error) {
      allocations = [];
    }
    var items = [];

    assetRows.forEach(function (asset) {
      items.push({
        id: "asset-" + asset.id,
        type: "asset",
        title: "Asset created",
        message: asset.name,
        actionType: "asset",
        targetId: asset.id,
        createdAt: formatDisplayDate(asset.created_at, true),
        createdAtRaw: asset.created_at || ""
      });
    });
    walletRows.forEach(function (wallet) {
      items.push({
        id: "wallet-" + wallet.id,
        type: "wallet",
        title: "Wallet created",
        message: wallet.name + " (" + displayWalletType(wallet.wallet_type) + ")",
        actionType: "wallet",
        targetId: wallet.id,
        createdAt: formatDisplayDate(wallet.created_at, true),
        createdAtRaw: wallet.created_at || ""
      });
    });
    txnRows.forEach(function (txn) {
      items.push({
        id: "txn-" + txn.id,
        type: "transaction",
        title: "Transaction created",
        message: displayTransactionType(txn.transaction_type) + " - " + Number(txn.amount || 0).toFixed(2) + " BDT",
        actionType: "transaction",
        targetId: txn.id,
        createdAt: formatDisplayDate(txn.created_at || txn.transaction_date, true),
        createdAtRaw: txn.created_at || txn.transaction_date || ""
      });
    });
    allocations.forEach(function (allocation) {
      items.push({
        id: "allocation-" + allocation.id,
        type: "allocation",
        title: "Allocation created",
        message: allocation.targetLabel + " - " + Number(allocation.totalAmount || 0).toFixed(2) + " BDT",
        actionType: "allocation",
        targetId: allocation.id,
        sourceTransactionId: allocation.sourceTransactionId || "",
        createdAt: allocation.createdAt || allocation.allocationDate || "",
        createdAtRaw: allocation.createdAtRaw || allocation.allocationDate || ""
      });
    });
    goalRows.forEach(function (goal) {
      var updateTime = goal.created_at || "";
      items.push({
        id: "goal-" + goal.id,
        type: "goal",
        title: goal.status === "completed" ? "Goal completed" : "Goal updated",
        message: goal.name + " - " + Number(goal.current_amount || 0).toFixed(2) + " / " + Number(goal.target_amount || 0).toFixed(2) + " BDT",
        actionType: "goal",
        targetId: goal.id,
        fallbackPage: "goals",
        createdAt: formatDisplayDate(updateTime, true),
        createdAtRaw: updateTime
      });
    });
    (budgetRows.lines || []).forEach(function (line) {
      var period = budgetPeriodMap[line.budget_period_id] || {};
      var label = budgetScopeLabel(line.scope_type, line.scope_key ? titleCase(String(line.scope_key).replace(/_/g, " ")) : "");
      items.push({
        id: "budget-created-" + line.id,
        type: "budget",
        title: "Budget created",
        message: label + " - " + Number(line.budget_amount || 0).toFixed(2) + " BDT",
        actionType: "budget",
        targetId: line.id,
        periodType: period.period_type || "",
        createdAt: formatDisplayDate(line.created_at, true),
        createdAtRaw: line.created_at || ""
      });

      if (line.updated_at && line.created_at && new Date(line.updated_at) > new Date(line.created_at)) {
        items.push({
          id: "budget-updated-" + line.id,
          type: "budget",
          title: line.status === "archived" ? "Budget archived" : "Budget updated",
          message: budgetPeriodLabel(period) + " - " + label,
          actionType: line.status === "archived" ? "page" : "edit_budget",
          targetId: line.status === "archived" ? "budget" : line.id,
          periodType: period.period_type || "",
          createdAt: formatDisplayDate(line.updated_at, true),
          createdAtRaw: line.updated_at || ""
        });
      }
    });
    budgetTrackingRows.forEach(function (budget) {
      var utilization = Number(budget.utilizationPercent || 0);
      if (utilization < 80) return;
      var remaining = Number(budget.remainingAmount || 0);
      var exceeded = utilization >= 100;
      items.push({
        id: (exceeded ? "budget-exceeded-" : "budget-warning-") + budget.budgetLineId,
        type: "budget",
        title: exceeded ? "Budget exceeded" : "Budget warning triggered",
        message: budgetScopeLabel(budget.scopeType, budget.scopeLabel) + " - " + utilization.toFixed(1) + "% used"
          + (exceeded ? " · Exceeded by " + Math.abs(remaining).toFixed(2) + " BDT" : " · Remaining " + Math.max(remaining, 0).toFixed(2) + " BDT"),
        actionType: exceeded ? "edit_budget" : "budget",
        targetId: budget.budgetLineId,
        periodType: budget.periodType || "",
        createdAt: formatDisplayDate(new Date(), true),
        createdAtRaw: new Date().toISOString()
      });
    });
    recurringRules.forEach(function (rule) {
      var status = String(rule.status || "active").toLowerCase();
      items.push({
        id: "recurring-created-" + rule.id,
        type: "recurring",
        title: "Recurring rule created",
        message: rule.name + " - " + displayTransactionType(rule.transaction_type),
        actionType: "recurring_rule",
        targetId: rule.id,
        createdAt: formatDisplayDate(rule.created_at, true),
        createdAtRaw: rule.created_at || ""
      });

      if (rule.updated_at && rule.created_at && new Date(rule.updated_at) > new Date(rule.created_at)) {
        var title = "Recurring rule updated";
        if (status === "paused") title = "Recurring rule paused";
        if (status === "active") title = "Recurring rule resumed";
        if (status === "archived") title = "Recurring rule archived";
        items.push({
          id: "recurring-status-" + rule.id,
          type: "recurring",
          title: title,
          message: rule.name + " - " + displayTransactionType(rule.transaction_type),
          actionType: "recurring_rule",
          targetId: rule.id,
          createdAt: formatDisplayDate(rule.updated_at, true),
          createdAtRaw: rule.updated_at || ""
        });
      }
    });
    recurringRuns.forEach(function (run) {
      if (run.run_status !== "generated") return;
      var rule = recurringRuleMap[run.rule_id] || {};
      items.push({
        id: "recurring-run-" + run.id,
        type: "recurring",
        title: "Recurring transaction generated",
        message: (rule.name || "Recurring rule") + " - " + formatDisplayDate(run.scheduled_for, false),
        actionType: "recurring_rule",
        targetId: run.rule_id,
        sourceTransactionId: run.transaction_id || "",
        transactionId: run.transaction_id || "",
        allocationId: run.allocation_id || "",
        createdAt: formatDisplayDate(run.created_at, true),
        createdAtRaw: run.created_at || ""
      });
    });

    return items
      .filter(function (item) { return !!item.createdAtRaw; })
      .sort(function (a, b) { return new Date(b.createdAtRaw) - new Date(a.createdAtRaw); })
      .slice(0, 80);
  }

  async function getDocuments() {
    var sb = ensureClient();
    var profile = await getCurrentProfile();
    if (!profile) return [];

    var response = await sb
      .from("documents")
      .select("id, title, category, linked_entity_type, linked_entity_id, file_name, file_path, mime_type, file_size, notes, created_at, asset_id, document_type")
      .eq("user_id", profile.id)
      .order("created_at", { ascending: false });
    if (response.error) throw response.error;

    var rows = response.data || [];
    var assetRows = await getAssetRows();
    var walletRows = await getWalletRows();
    var goalRows = await getGoalRows();
    var assetMap = assetRows.reduce(function (acc, row) { acc[row.id] = row.name; return acc; }, {});
    var walletMap = walletRows.reduce(function (acc, row) { acc[row.id] = row.name; return acc; }, {});
    var goalMap = goalRows.reduce(function (acc, row) { acc[row.id] = row.name; return acc; }, {});

    return rows.map(function (row) {
      var linkedType = row.linked_entity_type || (row.asset_id ? "asset" : "general");
      var linkedId = row.linked_entity_id || row.asset_id || "";
      var linkedLabel = "";
      if (linkedType === "asset") linkedLabel = assetMap[linkedId] || "";
      if (linkedType === "wallet") linkedLabel = walletMap[linkedId] || "";
      if (linkedType === "goal") linkedLabel = goalMap[linkedId] || "";
      return {
        id: row.id,
        title: row.title || row.file_name || "Untitled Document",
        category: row.category || row.document_type || "General",
        linkedEntityType: linkedType,
        linkedEntityId: linkedId,
        linkedEntityLabel: linkedLabel,
        fileName: row.file_name || "",
        filePath: row.file_path || "",
        mimeType: row.mime_type || "",
        fileSize: Number(row.file_size || 0),
        notes: row.notes || "",
        uploadDate: formatDisplayDate(row.created_at, false),
        createdAtRaw: row.created_at || ""
      };
    });
  }

  function sanitizeStorageFileName(name) {
    return String(name || "document")
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 120) || "document";
  }

  async function uploadDocument(file, payload) {
    var sb = ensureClient();
    var profile = await getCurrentProfile();
    if (!profile) throw new Error("You must be signed in.");
    if (!file) throw new Error("Choose a file to upload.");

    payload = payload || {};
    var linkedType = ["asset", "wallet", "goal", "general"].indexOf(payload.linkedEntityType) >= 0
      ? payload.linkedEntityType
      : "general";
    var linkedId = linkedType === "general" ? null : (payload.linkedEntityId || null);
    var documentId = window.crypto && window.crypto.randomUUID ? window.crypto.randomUUID() : String(Date.now());
    var fileName = sanitizeStorageFileName(file.name);
    var filePath = profile.id + "/" + documentId + "-" + fileName;

    var uploadResponse = await sb.storage
      .from(DOCUMENT_BUCKET)
      .upload(filePath, file, {
        cacheControl: "3600",
        upsert: false,
        contentType: file.type || undefined
      });
    if (uploadResponse.error) throw uploadResponse.error;

    var insertResponse = await sb
      .from("documents")
      .insert({
        id: documentId.length === 36 ? documentId : undefined,
        user_id: profile.id,
        title: payload.title || file.name,
        category: payload.category || "General",
        linked_entity_type: linkedType,
        linked_entity_id: linkedId,
        asset_id: linkedType === "asset" ? linkedId : null,
        file_name: file.name,
        file_path: filePath,
        file_url: filePath,
        document_type: payload.category || "General",
        mime_type: file.type || "",
        file_size: file.size || 0,
        notes: payload.notes || ""
      })
      .select("id")
      .single();

    if (insertResponse.error) {
      await sb.storage.from(DOCUMENT_BUCKET).remove([filePath]).catch(function () { return null; });
      throw insertResponse.error;
    }

    return { success: true, id: insertResponse.data.id, filePath: filePath };
  }

  async function getDocumentUrl(id, download) {
    var sb = ensureClient();
    var profile = await getCurrentProfile();
    if (!profile) throw new Error("You must be signed in.");
    var response = await sb
      .from("documents")
      .select("id, file_path, file_name")
      .eq("user_id", profile.id)
      .eq("id", id)
      .single();
    if (response.error) throw response.error;
    var signed = await sb.storage
      .from(DOCUMENT_BUCKET)
      .createSignedUrl(
        response.data.file_path,
        60 * 5,
        download ? { download: response.data.file_name || undefined } : undefined
      );
    if (signed.error) throw signed.error;
    return { success: true, url: signed.data.signedUrl, fileName: response.data.file_name || "document" };
  }

  async function deleteDocument(id) {
    var sb = ensureClient();
    var profile = await getCurrentProfile();
    if (!profile) throw new Error("You must be signed in.");
    var response = await sb
      .from("documents")
      .select("id, file_path")
      .eq("user_id", profile.id)
      .eq("id", id)
      .single();
    if (response.error) throw response.error;

    var deleteResponse = await sb
      .from("documents")
      .delete()
      .eq("user_id", profile.id)
      .eq("id", id);
    if (deleteResponse.error) throw deleteResponse.error;

    if (response.data && response.data.file_path) {
      await sb.storage.from(DOCUMENT_BUCKET).remove([response.data.file_path]).catch(function () { return null; });
    }
    return { success: true, id: id };
  }

  async function generateMonthlyReport(year, month) {
    var walletRows = await getWalletRows();
    var txnRows = await getTransactionRows();
    var assets = await getAssets();
    var goals = await getGoals();
    var assetExpenseChargeRows = await getAssetExpenseChargeRows();
    var walletStats = computeWalletStats(walletRows, txnRows);
    var walletExposure = computeWalletExposure(walletRows, walletStats, assets);
    var brokerExposure = walletExposure.filter(function (wallet) {
      return wallet.walletTypeKey === "broker" || wallet.custodyAssetCount > 0;
    });
    var custodyExceptions = computeCustodyExceptions(assets);
    var reportYear = Number(year || 0);
    var reportMonth = Number(month || 0);
    var filteredTxnRows = txnRows.filter(function (txn) {
      if (!reportYear || !reportMonth || !txn.transaction_date) return true;
      var date = new Date(txn.transaction_date);
      return !Number.isNaN(date.getTime())
        && date.getFullYear() === reportYear
        && (date.getMonth() + 1) === reportMonth;
    });
    var filteredAssetExpenseChargeRows = assetExpenseChargeRows.filter(function (row) {
      if (!reportYear || !reportMonth || !row.expense_date) return true;
      var date = new Date(row.expense_date);
      return !Number.isNaN(date.getTime())
        && date.getFullYear() === reportYear
        && (date.getMonth() + 1) === reportMonth;
    });
    var totalCash = walletExposure.reduce(function (sum, wallet) {
      return sum + Number(wallet.cashBalance || 0);
    }, 0);
    var totalPortfolio = assets.reduce(function (sum, asset) {
      return sum + Number(asset.currentValue || 0);
    }, 0);
    var periodIncome = filteredTxnRows.reduce(function (sum, txn) {
      if (txn.transaction_type === "deposit" || txn.transaction_type === "income" || txn.transaction_type === "dividend" || txn.transaction_type === "interest" || txn.transaction_type === "profit" || txn.transaction_type === "asset_sale" || txn.transaction_type === "sell" || txn.transaction_type === "bonus_share") {
        return sum + Number(txn.amount || 0);
      }
      return sum;
    }, 0);
    var periodExpense = filteredTxnRows.reduce(function (sum, txn) {
      if (txn.transaction_type === "withdrawal" || txn.transaction_type === "expense" || txn.transaction_type === "buy" || txn.transaction_type === "asset_purchase" || txn.transaction_type === "maintenance_fee" || txn.transaction_type === "transfer") {
        return sum + Number(txn.amount || 0) + Number(txn.fee || 0);
      }
      return sum;
    }, 0);
    var passiveIncome = filteredTxnRows.reduce(function (sum, txn) {
      if (txn.transaction_type === "dividend" || txn.transaction_type === "interest" || txn.transaction_type === "profit") {
        return sum + Number(txn.amount || 0);
      }
      return sum;
    }, 0);
    var assetActivityById = {};
    assets.forEach(function (asset) {
      assetActivityById[asset.id] = {
        name: asset.name,
        net: 0
      };
    });
    filteredTxnRows.forEach(function (txn) {
      if (!txn.asset_id || !assetActivityById[txn.asset_id]) return;
      var amount = Number(txn.amount || 0);
      var fee = Number(txn.fee || 0);
      if (txn.transaction_type === "sell" || txn.transaction_type === "asset_sale") {
        assetActivityById[txn.asset_id].net += amount - fee;
      } else if (txn.transaction_type === "dividend" || txn.transaction_type === "interest" || txn.transaction_type === "profit") {
        assetActivityById[txn.asset_id].net += amount;
      }
    });
    filteredAssetExpenseChargeRows.forEach(function (row) {
      if (!row.asset_id || !assetActivityById[row.asset_id]) return;
      assetActivityById[row.asset_id].net -= Number(row.amount || 0);
    });
    var periodLabel = reportYear && reportMonth
      ? new Date(reportYear, reportMonth - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" })
      : "Current";

    return {
      period: periodLabel,
      netWorth: totalCash + totalPortfolio,
      income: periodIncome,
      expense: periodExpense,
      profit: periodIncome - periodExpense,
      passiveIncome: passiveIncome,
      transactionCount: filteredTxnRows.length,
      topAssets: Object.keys(assetActivityById)
        .map(function (assetId) { return assetActivityById[assetId]; })
        .filter(function (asset) { return Number(asset.net || 0) !== 0; })
        .sort(function (a, b) { return Number(b.net || 0) - Number(a.net || 0); })
        .slice(0, 5)
        .map(function (asset) {
          return {
            name: asset.name,
            net: Number(asset.net || 0)
          };
        }),
      goals: goals.slice(0, 5).map(function (goal) {
        return {
          name: goal.name,
          pct: goal.pct
        };
      }),
      brokerExposure: brokerExposure,
      custodyWallets: walletExposure.filter(function (wallet) { return wallet.custodyAssetCount > 0; }),
      custodyExceptions: custodyExceptions
    };
  }

  async function getAccountingDriftAudit() {
    var sb = ensureClient();
    var response = await sb.rpc("asset_accounting_drift_audit");
    if (response.error) throw response.error;
    return response.data || [];
  }

  async function exportFullBackupJSON() {
    return exportData("full_json_backup");
  }

  async function exportTransactionsCSV() {
    return exportData("transactions_csv");
  }

  async function exportData(type) {
    type = String(type || "").toLowerCase();
    var stamp = compactDateTime();

    if (type === "transactions_csv") {
      var txnRows = await getTransactionRows();
      var walletRows = await getWalletRows();
      var assetRows = await getAssetRows();
      var walletMap = walletRows.reduce(function (acc, row) { acc[row.id] = row.name; return acc; }, {});
      var assetMap = assetRows.reduce(function (acc, row) { acc[row.id] = row.name; return acc; }, {});
      return exportFile("wealth-os-transactions-" + stamp + ".csv", rowsToCSV(txnRows, [
        { label: "ID", key: "id" },
        { label: "Date", key: "transaction_date" },
        { label: "Type", value: function (row) { return displayTransactionType(row.transaction_type); } },
        { label: "Wallet", value: function (row) { return walletMap[row.wallet_id] || ""; } },
        { label: "To Wallet", value: function (row) { return walletMap[row.to_wallet_id] || ""; } },
        { label: "Asset", value: function (row) { return assetMap[row.asset_id] || ""; } },
        { label: "Amount", key: "amount" },
        { label: "Fee", key: "fee" },
        { label: "Tax", key: "tax" },
        { label: "Reference No", key: "reference_no" },
        { label: "Description", key: "description" },
        { label: "Created At", key: "created_at" }
      ]), "text/csv;charset=utf-8");
    }

    if (type === "assets_csv") {
      var assets = await getAssets();
      return exportFile("wealth-os-assets-" + stamp + ".csv", rowsToCSV(assets, [
        { label: "ID", key: "id" },
        { label: "Name", key: "name" },
        { label: "Category", key: "categoryName" },
        { label: "Status", key: "status" },
        { label: "Risk", key: "riskLevel" },
        { label: "Purchase Date", key: "purchaseDate" },
        { label: "Invested Amount", key: "purchaseValue" },
        { label: "Current Value", key: "currentValue" },
        { label: "Profit", key: "profit" },
        { label: "ROI", key: "roi" },
        { label: "Tags", key: "tags" },
        { label: "Notes", key: "notes" }
      ]), "text/csv;charset=utf-8");
    }

    if (type === "wallets_csv") {
      var wallets = await getWalletsDetailed();
      return exportFile("wealth-os-wallets-" + stamp + ".csv", rowsToCSV(wallets, [
        { label: "ID", key: "id" },
        { label: "Name", key: "name" },
        { label: "Type", key: "type" },
        { label: "Cash Balance", key: "cashBalance" },
        { label: "Held Asset Value", key: "custodyCurrentValue" },
        { label: "Total Exposure", key: "totalEconomicValue" },
        { label: "Currency", key: "currency" },
        { label: "Status", key: "status" },
        { label: "Notes", key: "notes" }
      ]), "text/csv;charset=utf-8");
    }

    if (type === "budgets_csv") {
      var budgetRows = await getBudgetActivityRows();
      var periodMap = (budgetRows.periods || []).reduce(function (acc, period) { acc[period.id] = period; return acc; }, {});
      return exportFile("wealth-os-budgets-" + stamp + ".csv", rowsToCSV(budgetRows.lines || [], [
        { label: "ID", key: "id" },
        { label: "Period Type", value: function (row) { return (periodMap[row.budget_period_id] || {}).period_type || ""; } },
        { label: "Period Start", value: function (row) { return (periodMap[row.budget_period_id] || {}).period_start || ""; } },
        { label: "Period End", value: function (row) { return (periodMap[row.budget_period_id] || {}).period_end || ""; } },
        { label: "Budget Name", value: function (row) { return (periodMap[row.budget_period_id] || {}).name || ""; } },
        { label: "Scope", key: "scope_type" },
        { label: "Scope Key", key: "scope_key" },
        { label: "Direction", key: "direction" },
        { label: "Budget Amount", key: "budget_amount" },
        { label: "Alert Threshold %", key: "alert_threshold_pct" },
        { label: "Status", key: "status" },
        { label: "Notes", key: "notes" }
      ]), "text/csv;charset=utf-8");
    }

    if (type === "recurring_rules_csv") {
      var rules = await getRecurringRules();
      return exportFile("wealth-os-recurring-rules-" + stamp + ".csv", rowsToCSV(rules, [
        { label: "ID", key: "id" },
        { label: "Name", key: "name" },
        { label: "Rule Type", key: "ruleTypeLabel" },
        { label: "Transaction Type", key: "transactionType" },
        { label: "Amount", key: "amount" },
        { label: "Fee", key: "fee" },
        { label: "Tax", key: "tax" },
        { label: "Frequency", key: "frequency" },
        { label: "Interval Count", key: "intervalCount" },
        { label: "Start Date", key: "startDate" },
        { label: "End Date", key: "endDate" },
        { label: "Next Run Date", key: "nextRunDate" },
        { label: "Last Run Date", key: "lastRunDate" },
        { label: "Status", key: "status" },
        { label: "Allocation Enabled", key: "allocationEnabled" },
        { label: "Allocation Method", key: "allocationMethod" },
        { label: "Description Template", key: "descriptionTemplate" }
      ]), "text/csv;charset=utf-8");
    }

    if (type === "net_worth_snapshot") {
      var dashboard = await getDashboardData();
      var snapshot = {
        exportedAt: new Date().toISOString(),
        netWorth: dashboard.kpi ? dashboard.kpi.netWorth : 0,
        totalCash: dashboard.kpi ? dashboard.kpi.totalCash : 0,
        totalPortfolio: dashboard.kpi ? dashboard.kpi.totalPortfolio : 0,
        totalInvested: dashboard.kpi ? dashboard.kpi.totalInvested : 0,
        totalProfit: dashboard.kpi ? dashboard.kpi.totalProfit : 0,
        roi: dashboard.kpi ? dashboard.kpi.roi : 0,
        allocation: dashboard.allocation || {},
        wallets: dashboard.wallets || [],
        topAssets: dashboard.topAssets || [],
        worstAssets: dashboard.worstAssets || [],
        goals: dashboard.goals || []
      };
      return exportFile("wealth-os-net-worth-snapshot-" + stamp + ".json", JSON.stringify(snapshot, null, 2), "application/json;charset=utf-8");
    }

    if (type === "budget_summary") {
      var monthly = [];
      var yearly = [];
      var monthlySummary = null;
      var yearlySummary = null;
      try {
        monthly = await getBudgetTracking("monthly");
        yearly = await getBudgetTracking("yearly");
        monthlySummary = await getBudgetTrackingSummary("monthly");
        yearlySummary = await getBudgetTrackingSummary("yearly");
      } catch (error) {
        monthly = [];
        yearly = [];
      }
      return exportFile("wealth-os-budget-summary-" + stamp + ".json", JSON.stringify({
        exportedAt: new Date().toISOString(),
        monthlySummary: monthlySummary,
        yearlySummary: yearlySummary,
        monthly: monthly,
        yearly: yearly
      }, null, 2), "application/json;charset=utf-8");
    }

    if (type === "profitability_summary") {
      var assetList = await getAssets();
      var analytics = await getAnalyticsData();
      return exportFile("wealth-os-profitability-summary-" + stamp + ".json", JSON.stringify({
        exportedAt: new Date().toISOString(),
        profitabilityScore: analytics.health ? analytics.health.profitability : null,
        ranking: analytics.ranking || [],
        assets: assetList.map(function (asset) {
          return {
            id: asset.id,
            name: asset.name,
            categoryName: asset.categoryName,
            currentValue: asset.currentValue,
            investedAmount: asset.purchaseValue,
            directExpense: asset.directExpense,
            allocatedExpense: asset.allocatedExpense,
            totalExpense: asset.totalExpense,
            profit: asset.profit,
            roi: asset.roi
          };
        })
      }, null, 2), "application/json;charset=utf-8");
    }

    if (type === "full_json_backup") {
      var backupWalletRows = await getWalletRows();
      var backupAssetRows = await getAssetRows();
      var backupTxnRows = await getTransactionRows();
      var backupGoalRows = await getGoalRows();
      var backupRules = await getRecurringRules();
      var backupBudgetRows = await getBudgetActivityRows();
      var backupDocuments = await getDocuments();
      var backupNotifications = await getNotifications();
      var backupActivity = await getActivityLog();
      return exportFile("wealth-os-full-backup-" + stamp + ".json", JSON.stringify({
        exportedAt: new Date().toISOString(),
        schema: "wealth-os-client-backup-v1",
        wallets: backupWalletRows,
        assets: backupAssetRows,
        transactions: backupTxnRows,
        goals: backupGoalRows,
        recurringRules: backupRules,
        budgetPeriods: backupBudgetRows.periods || [],
        budgetLines: backupBudgetRows.lines || [],
        documents: backupDocuments || [],
        notifications: backupNotifications || [],
        activityLog: backupActivity || []
      }, null, 2), "application/json;charset=utf-8");
    }

    throw new Error("Unsupported export type: " + type);
  }

  async function getAnalyticsData() {
    var walletRows = await getWalletRows();
    var txnRows = await getTransactionRows();
    var assets = await getAssets();
    var walletStats = computeWalletStats(walletRows, txnRows);
    var walletExposure = computeWalletExposure(walletRows, walletStats, assets);
    var allocation = assets.reduce(function (acc, asset) {
      acc[asset.categoryName] = (acc[asset.categoryName] || 0) + Number(asset.currentValue || 0);
      return acc;
    }, {});

    var monthlySeries = [];
    var today = new Date();
    for (var i = 5; i >= 0; i--) {
      monthlySeries.push(new Date(today.getFullYear(), today.getMonth() - i, 1));
    }

    var inflowByMonth = {};
    var outflowByMonth = {};
    var incomeBreak = {};
    var expenseBreak = {};

    txnRows.forEach(function (txn) {
      var amount = Number(txn.amount || 0);
      var fee = Number(txn.fee || 0);
      var typeLabel = displayTransactionType(txn.transaction_type);

      if (txn.transaction_date) {
        var date = new Date(txn.transaction_date);
        if (!Number.isNaN(date.getTime())) {
          var key = monthKey(date);
          if (!inflowByMonth[key]) inflowByMonth[key] = 0;
          if (!outflowByMonth[key]) outflowByMonth[key] = 0;

          if (INCOME_TYPES[txn.transaction_type]) {
            inflowByMonth[key] += amount - fee;
          } else if (EXPENSE_TYPES[txn.transaction_type]) {
            outflowByMonth[key] += amount + fee;
          }

          if (txn.transaction_type === "transfer" && txn.to_wallet_id) {
            inflowByMonth[key] += amount;
          }
        }
      }

      if (INCOME_TYPES[txn.transaction_type]) {
        incomeBreak[typeLabel] = (incomeBreak[typeLabel] || 0) + amount;
      } else if (EXPENSE_TYPES[txn.transaction_type]) {
        expenseBreak[typeLabel] = (expenseBreak[typeLabel] || 0) + amount + fee;
      }
    });

    var ranking = assets
      .slice()
      .sort(function (a, b) {
        var roiDiff = Number(b.roi || 0) - Number(a.roi || 0);
        if (roiDiff !== 0) return roiDiff;
        return Number(b.profit || 0) - Number(a.profit || 0);
      })
      .slice(0, 10)
      .map(function (asset) {
        return {
          name: asset.name,
          category: asset.categoryName,
          value: Number(asset.profit || 0),
          roi: Number(asset.roi || 0).toFixed(1)
        };
      });

    var walletRank = walletExposure
      .slice()
      .sort(function (a, b) { return Number(b.totalEconomicValue || 0) - Number(a.totalEconomicValue || 0); })
      .slice(0, 10)
      .map(function (wallet) {
        return {
          name: wallet.name,
          type: wallet.type,
          balance: Number(wallet.totalEconomicValue || 0)
        };
      });

    var totalPortfolio = assets.reduce(function (sum, asset) {
      return sum + Number(asset.currentValue || 0);
    }, 0);
    var totalCash = walletExposure.reduce(function (sum, wallet) {
      return sum + Number(wallet.cashBalance || 0);
    }, 0);
    var averageRoi = assets.length
      ? assets.reduce(function (sum, asset) { return sum + Number(asset.roi || 0); }, 0) / assets.length
      : 0;
    var diversification = Math.min(100, Object.keys(allocation).length * 20);
    var liquidity = (totalCash + totalPortfolio) > 0
      ? Math.min(100, Math.round((totalCash / (totalCash + totalPortfolio)) * 100))
      : 0;
    var cashReserve = liquidity;
    var profitability = Math.max(0, Math.min(100, Math.round(averageRoi + 50)));
    var growthTrend = monthlySeries.length > 1
      ? (
        (Number(inflowByMonth[monthKey(monthlySeries[monthlySeries.length - 1])] || 0) - Number(outflowByMonth[monthKey(monthlySeries[monthlySeries.length - 1])] || 0))
        >=
        (Number(inflowByMonth[monthKey(monthlySeries[0])] || 0) - Number(outflowByMonth[monthKey(monthlySeries[0])] || 0))
      ? 60 : 40)
      : 50;
    var score = Math.round((diversification + liquidity + cashReserve + profitability + growthTrend) / 5);
    var recommendations = [];
    if (liquidity < 20) recommendations.push("Increase available cash reserves to improve liquidity.");
    if (profitability < 50) recommendations.push("Review low-performing assets and expense-heavy positions.");
    if (diversification < 40) recommendations.push("Consider diversifying across more asset categories.");
    if (!recommendations.length) recommendations.push("Portfolio health looks stable based on current profitability and liquidity.");

    return {
      health: {
        score: score,
        diversification: diversification,
        liquidity: liquidity,
        cashReserve: cashReserve,
        profitability: profitability,
        growthTrend: growthTrend,
        recommendations: recommendations
      },
      allocation: allocation,
      cashFlow: monthlySeries.map(function (date) {
        var key = monthKey(date);
        return {
          label: monthLabel(date),
          inflow: Number(inflowByMonth[key] || 0),
          outflow: Number(outflowByMonth[key] || 0)
        };
      }),
      incomeBreak: incomeBreak,
      expenseBreak: expenseBreak,
      ranking: ranking,
      walletRank: walletRank
    };
  }

  window.wealthSupabase = {
    client: client,
    signIn: signIn,
    signUp: signUp,
    signOut: signOut,
    getSession: getSession,
    getCurrentProfile: getCurrentProfile,
    onAuthStateChange: onAuthStateChange
  };

  window.wealthData = {
    saveTheme: saveTheme,
    getDashboardData: getDashboardData,
    getCategories: getCategories,
    getWallets: getWallets,
    getWalletsDetailed: getWalletsDetailed,
    getWalletDetail: getWalletDetail,
    getAllowedCustodyWalletTypes: getAllowedCustodyWalletTypes,
    isCustodyWalletTypeAllowed: isCustodyWalletTypeAllowed,
    isMarketAssetType: isMarketAssetType,
    getAssets: getAssets,
    toggleFavorite: toggleFavorite,
    addAsset: addAsset,
    updateAsset: updateAsset,
    getAssetDetail: getAssetDetail,
    addAssetNote: addAssetNote,
    getAccountingDriftAudit: getAccountingDriftAudit,
    getTransactionTypes: getTransactionTypes,
    getTransactions: getTransactions,
    addTransaction: addTransaction,
    createAllocatedExpense: createAllocatedExpense,
    getAllocatedExpenseHistory: getAllocatedExpenseHistory,
    deleteTransaction: deleteTransaction,
    addWallet: addWallet,
    getGoals: getGoals,
    addGoal: addGoal,
    updateGoal: updateGoal,
    addToGoal: addToGoal,
    getRecurringRules: getRecurringRules,
    previewRecurringRule: previewRecurringRule,
    addRecurringRule: addRecurringRule,
    updateRecurringRule: updateRecurringRule,
    toggleRuleStatus: toggleRuleStatus,
    deleteRecurringRule: deleteRecurringRule,
    runRecurringRuleOnce: runRecurringRuleOnce,
    runRecurringAutomation: runRecurringAutomation,
    globalSearch: globalSearch,
    getBudgetTracking: getBudgetTracking,
    getBudgetTrackingSummary: getBudgetTrackingSummary,
    getBudgetMetadata: getBudgetMetadata,
    saveBudgetLine: saveBudgetLine,
    archiveBudgetLine: archiveBudgetLine,
    getNotifications: getNotifications,
    markNotificationRead: markNotificationRead,
    markAllRead: markAllRead,
    deleteNotification: deleteNotification,
    generateSmartNotifications: generateSmartNotifications,
    getActivityLog: getActivityLog,
    getDocuments: getDocuments,
    uploadDocument: uploadDocument,
    getDocumentUrl: getDocumentUrl,
    deleteDocument: deleteDocument,
    generateMonthlyReport: generateMonthlyReport,
    exportData: exportData,
    exportFullBackupJSON: exportFullBackupJSON,
    exportTransactionsCSV: exportTransactionsCSV,
    getAnalyticsData: getAnalyticsData
  };
})();

