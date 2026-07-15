(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) {
    root.wealthFinancialAccounts = api;
    if (root.wealthData) {
      root.wealthData.getFinancialAccounts = api.getFinancialAccountRows;
      root.wealthData.getFinancialAccountsDetailed = api.getFinancialAccountsDetailed;
      root.wealthData.createFinancialAccount = api.createFinancialAccount;
    }
  }
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  var ACCOUNT_TYPES = Object.freeze({
    cash: Object.freeze({ code: "cash", name: "Cash", legacyWalletType: "cash", operationalStatus: "active" }),
    savings_account: Object.freeze({ code: "savings_account", name: "Savings Account", legacyWalletType: "bank", operationalStatus: "active" }),
    broker_account: Object.freeze({ code: "broker_account", name: "Broker Account", legacyWalletType: "broker", operationalStatus: "active" }),
    mobile_financial_service: Object.freeze({ code: "mobile_financial_service", name: "Mobile Financial Service", legacyWalletType: "mfs", operationalStatus: "active" }),
    credit_card: Object.freeze({ code: "credit_card", name: "Credit Card", legacyWalletType: null, operationalStatus: "foundation" })
  });

  var LEGACY_TYPE_TO_ACCOUNT_TYPE = Object.freeze({
    cash: "cash",
    bank: "savings_account",
    broker: "broker_account",
    mfs: "mobile_financial_service"
  });

  function normalizeAccountType(value) {
    return String(value || "").trim().toLowerCase();
  }

  function normalizeCurrencyCode(value) {
    return String(value || "BDT").trim().toUpperCase();
  }

  function normalizeOpeningBalance(value) {
    if (value === "" || value == null) return 0;
    var balance = Number(value);
    return Number.isFinite(balance) ? balance : NaN;
  }

  function normalizeAccountPayload(payload) {
    var source = payload || {};
    return {
      name: String(source.name || "").trim(),
      accountType: normalizeAccountType(source.accountType || source.type),
      openingBalance: normalizeOpeningBalance(source.openingBalance != null ? source.openingBalance : source.balance),
      currencyCode: normalizeCurrencyCode(source.currencyCode || source.currency),
      notes: String(source.notes || "").trim()
    };
  }

  function validateAccountPayload(payload) {
    var normalized = normalizeAccountPayload(payload);
    var type = ACCOUNT_TYPES[normalized.accountType];
    var errors = [];

    if (!normalized.name) errors.push("Account name is required.");
    if (normalized.name.length > 120) errors.push("Account name cannot exceed 120 characters.");
    if (!type) errors.push("Select a supported financial account type.");
    if (type && type.operationalStatus !== "active") {
      errors.push(type.name + " is foundation-only in Sprint 1.");
    }
    if (!Number.isFinite(normalized.openingBalance)) errors.push("Opening balance must be a valid number.");
    if (Number.isFinite(normalized.openingBalance) && normalized.openingBalance < 0) {
      errors.push("Opening balance cannot be negative.");
    }
    if (!/^[A-Z]{3}$/.test(normalized.currencyCode)) {
      errors.push("Currency code must contain exactly three letters.");
    }
    if (normalized.currencyCode !== "BDT") {
      errors.push("Sprint 1 supports BDT accounts only.");
    }
    if (normalized.notes.length > 2000) errors.push("Notes cannot exceed 2000 characters.");

    return { valid: errors.length === 0, errors: errors, value: normalized };
  }

  function accountTypeForLegacyWallet(walletType) {
    return LEGACY_TYPE_TO_ACCOUNT_TYPE[normalizeAccountType(walletType)] || null;
  }

  function accountTypeLabel(accountType) {
    var type = ACCOUNT_TYPES[normalizeAccountType(accountType)];
    return type ? type.name : "Financial Account";
  }

  function canonicalAccountToLegacyProjection(account, legacyWallet) {
    var wallet = legacyWallet || {};
    var accountType = normalizeAccountType(account && account.account_type);
    var legacyWalletId = account && account.legacy_wallet_id ? account.legacy_wallet_id : wallet.id;
    return Object.assign({}, wallet, {
      id: legacyWalletId || (account && account.id) || "",
      financialAccountId: account && account.id ? account.id : "",
      name: account && account.name ? account.name : (wallet.name || ""),
      accountType: accountType || accountTypeForLegacyWallet(wallet.typeKey || wallet.walletTypeKey),
      type: accountType ? accountTypeLabel(accountType) : (wallet.type || "Financial Account"),
      typeKey: wallet.typeKey || wallet.walletTypeKey || (ACCOUNT_TYPES[accountType] || {}).legacyWalletType || "",
      walletTypeKey: wallet.walletTypeKey || wallet.typeKey || (ACCOUNT_TYPES[accountType] || {}).legacyWalletType || "",
      currency: account && account.currency_code ? account.currency_code : (wallet.currency || "BDT"),
      status: account && account.status ? account.status : (wallet.status || "active"),
      migrationState: account && account.migration_state ? account.migration_state : "compatibility_fallback"
    });
  }

  function ensureRuntime() {
    if (typeof window === "undefined" || !window.wealthSupabase || !window.wealthSupabase.client) {
      throw new Error("Financial Account service requires the authenticated Supabase application runtime.");
    }
    return window.wealthSupabase;
  }

  function isMissingFoundation(error) {
    var code = error && error.code ? String(error.code) : "";
    var message = error && error.message ? String(error.message).toLowerCase() : "";
    return code === "42P01"
      || code === "PGRST202"
      || code === "PGRST205"
      || message.indexOf("financial_account") >= 0;
  }

  async function getFinancialAccountRows() {
    var runtime = ensureRuntime();
    var profile = await runtime.getCurrentProfile();
    if (!profile) return [];

    var response = await runtime.client
      .from("financial_account_balances")
      .select("financial_account_id, legacy_wallet_id, name, account_type, account_type_name, balance_nature, operational_status, currency_code, status, migration_state, opening_balance, current_balance, created_at")
      .eq("user_id", profile.id)
      .order("created_at", { ascending: true });

    if (response.error) throw response.error;
    return (response.data || []).map(function (row) {
      return Object.assign({ id: row.financial_account_id }, row);
    });
  }

  async function getFinancialAccountsDetailed() {
    if (typeof window === "undefined" || !window.wealthData) return [];
    var legacyWallets = await window.wealthData.getWalletsDetailed();
    try {
      var accounts = await getFinancialAccountRows();
      var accountByWallet = accounts.reduce(function (map, account) {
        if (account.legacy_wallet_id) map[account.legacy_wallet_id] = account;
        return map;
      }, {});
      var projected = legacyWallets.map(function (wallet) {
        return canonicalAccountToLegacyProjection(accountByWallet[wallet.id], wallet);
      });
      var accountOnly = accounts
        .filter(function (account) { return !account.legacy_wallet_id; })
        .map(function (account) { return canonicalAccountToLegacyProjection(account, {}); });
      return projected.concat(accountOnly);
    } catch (error) {
      if (!isMissingFoundation(error)) throw error;
      return legacyWallets.map(function (wallet) {
        return canonicalAccountToLegacyProjection(null, wallet);
      });
    }
  }

  async function createFinancialAccount(payload) {
    var validation = validateAccountPayload(payload);
    if (!validation.valid) return { success: false, message: validation.errors[0], errors: validation.errors };

    var runtime = ensureRuntime();
    var response = await runtime.client.rpc("create_financial_account", {
      p_account: validation.value
    });
    if (response.error) {
      if (isMissingFoundation(response.error)) {
        return { success: false, message: "Financial Accounts migration 041 has not been deployed." };
      }
      throw response.error;
    }

    var result = Array.isArray(response.data) ? response.data[0] : response.data;
    return {
      success: true,
      id: result && result.legacy_wallet_id ? result.legacy_wallet_id : "",
      financialAccountId: result && result.financial_account_id ? result.financial_account_id : ""
    };
  }

  return Object.freeze({
    ACCOUNT_TYPES: ACCOUNT_TYPES,
    normalizeAccountPayload: normalizeAccountPayload,
    validateAccountPayload: validateAccountPayload,
    accountTypeForLegacyWallet: accountTypeForLegacyWallet,
    accountTypeLabel: accountTypeLabel,
    canonicalAccountToLegacyProjection: canonicalAccountToLegacyProjection,
    getFinancialAccountRows: getFinancialAccountRows,
    getFinancialAccountsDetailed: getFinancialAccountsDetailed,
    createFinancialAccount: createFinancialAccount
  });
});
