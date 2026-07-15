(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) {
    root.wealthInvestments = api;
    if (root.wealthData) {
      root.wealthData.getPositions = api.getPositions;
      root.wealthData.getPositionDetail = api.getPositionDetail;
      root.wealthData.buyInvestment = api.buyInvestment;
      root.wealthData.sellInvestment = api.sellInvestment;
      root.wealthData.updatePositionMarketPrice = api.updateMarketPrice;
    }
  }
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  var PRODUCT_TYPES = Object.freeze({
    stock: Object.freeze({ code: "stock", name: "Stock", operationalStatus: "active", brokerCustody: true }),
    mutual_fund: Object.freeze({ code: "mutual_fund", name: "Mutual Fund", operationalStatus: "active", brokerCustody: true }),
    etf: Object.freeze({ code: "etf", name: "ETF", operationalStatus: "active", brokerCustody: true }),
    gold: Object.freeze({ code: "gold", name: "Gold", operationalStatus: "active", brokerCustody: false }),
    crypto: Object.freeze({ code: "crypto", name: "Crypto", operationalStatus: "foundation", brokerCustody: true }),
    business_investment: Object.freeze({ code: "business_investment", name: "Business Investment", operationalStatus: "foundation", brokerCustody: false })
  });

  function text(value) { return String(value == null ? "" : value).trim(); }
  function numberOrNull(value) {
    if (value === "" || value == null) return null;
    var number = Number(value);
    return Number.isFinite(number) ? number : null;
  }
  function roundMoney(value) { return Math.round((Number(value) + Number.EPSILON) * 100) / 100; }
  function roundQuantity(value) { return Math.round((Number(value) + Number.EPSILON) * 1e12) / 1e12; }
  function validScale(value, scale, allowZero) {
    var number = numberOrNull(value);
    if (number == null || (allowZero ? number < 0 : number <= 0)) return false;
    var factor = Math.pow(10, scale);
    return Math.abs(Math.round(number * factor) - number * factor) <= 1e-5;
  }

  function normalizeBuyPayload(payload) {
    var source = payload || {};
    return {
      positionId: text(source.positionId),
      instrumentType: text(source.instrumentType).toLowerCase(),
      name: text(source.name),
      symbol: text(source.symbol).toUpperCase(),
      exchangeCode: text(source.exchangeCode).toUpperCase(),
      fundingAccountId: text(source.fundingAccountId),
      custodyAccountId: text(source.custodyAccountId),
      tradeDate: text(source.tradeDate),
      quantity: numberOrNull(source.quantity),
      unitPrice: numberOrNull(source.unitPrice),
      fees: numberOrNull(source.fees == null || source.fees === "" ? 0 : source.fees),
      taxes: numberOrNull(source.taxes == null || source.taxes === "" ? 0 : source.taxes),
      marketPrice: numberOrNull(source.marketPrice == null || source.marketPrice === "" ? source.unitPrice : source.marketPrice),
      costBasisMethod: text(source.costBasisMethod || "fifo").toLowerCase()
    };
  }

  function validateBuyPayload(payload) {
    var value = normalizeBuyPayload(payload);
    var errors = [];
    var isNew = !value.positionId;
    var product = PRODUCT_TYPES[value.instrumentType];
    if (isNew && (!product || product.operationalStatus !== "active")) errors.push("Select an operational investment product.");
    if (isNew && (!value.name || value.name.length > 160)) errors.push("Instrument name must contain between 1 and 160 characters.");
    if (isNew && (!value.symbol || value.symbol.length > 40)) errors.push("Symbol must contain between 1 and 40 characters.");
    if (isNew && !value.custodyAccountId) errors.push("Custody account is required.");
    if (isNew && value.costBasisMethod !== "fifo" && value.costBasisMethod !== "average_cost") errors.push("Select FIFO or Average Cost.");
    if (!value.fundingAccountId) errors.push("Funding account is required.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value.tradeDate)) errors.push("Trade date is required.");
    if (!validScale(value.quantity, 12, false)) errors.push("Quantity must be greater than zero with at most twelve decimals.");
    if (!validScale(value.unitPrice, 12, false)) errors.push("Unit price must be greater than zero.");
    if (!validScale(value.marketPrice, 12, false)) errors.push("Market price must be greater than zero.");
    if (!validScale(value.fees, 2, true)) errors.push("Fees must be zero or greater with at most two decimals.");
    if (!validScale(value.taxes, 2, true)) errors.push("Taxes must be zero or greater with at most two decimals.");
    return { valid: errors.length === 0, errors: errors, value: value };
  }

  function normalizeSellPayload(payload) {
    var source = payload || {};
    return {
      positionId: text(source.positionId),
      destinationAccountId: text(source.destinationAccountId),
      tradeDate: text(source.tradeDate),
      quantity: numberOrNull(source.quantity),
      unitPrice: numberOrNull(source.unitPrice),
      fees: numberOrNull(source.fees == null || source.fees === "" ? 0 : source.fees),
      taxes: numberOrNull(source.taxes == null || source.taxes === "" ? 0 : source.taxes)
    };
  }

  function validateSellPayload(payload, position) {
    var value = normalizeSellPayload(payload);
    var errors = [];
    if (!value.positionId) errors.push("Position is required.");
    if (!value.destinationAccountId) errors.push("Destination account is required.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value.tradeDate)) errors.push("Trade date is required.");
    if (!validScale(value.quantity, 12, false)) errors.push("Quantity must be greater than zero.");
    if (!validScale(value.unitPrice, 12, false)) errors.push("Unit price must be greater than zero.");
    if (!validScale(value.fees, 2, true) || !validScale(value.taxes, 2, true)) errors.push("Fees and taxes must be zero or greater.");
    if (position && value.quantity != null && value.quantity > Number(position.quantity)) errors.push("Sell quantity exceeds the open position.");
    if (position && position.openedOn && value.tradeDate && value.tradeDate < position.openedOn) errors.push("Sell date cannot precede the position opening date.");
    if (value.quantity && value.unitPrice && roundMoney(value.quantity * value.unitPrice) < roundMoney((value.fees || 0) + (value.taxes || 0))) {
      errors.push("Fees and taxes cannot exceed sale proceeds.");
    }
    return { valid: errors.length === 0, errors: errors, value: value };
  }

  function planLotDisposal(lots, saleQuantity, method) {
    var source = (lots || []).filter(function (lot) { return Number(lot.remainingQuantity) > 0; }).map(function (lot) {
      return Object.assign({}, lot, {
        remainingQuantity: Number(lot.remainingQuantity),
        remainingCostBasis: Number(lot.remainingCostBasis)
      });
    }).sort(function (a, b) {
      return String(a.purchaseDate).localeCompare(String(b.purchaseDate)) || String(a.id).localeCompare(String(b.id));
    });
    var quantity = Number(saleQuantity);
    var openQuantity = source.reduce(function (sum, lot) { return sum + lot.remainingQuantity; }, 0);
    var openBasis = roundMoney(source.reduce(function (sum, lot) { return sum + lot.remainingCostBasis; }, 0));
    if (!(quantity > 0) || quantity > openQuantity + 1e-12) throw new Error("Sale quantity exceeds open lots.");
    var allocations = [];
    if (method === "fifo") {
      var remaining = quantity;
      source.forEach(function (lot) {
        if (remaining <= 1e-12) return;
        var used = Math.min(lot.remainingQuantity, remaining);
        var basis = Math.abs(used - lot.remainingQuantity) <= 1e-12
          ? lot.remainingCostBasis
          : roundMoney(lot.remainingCostBasis * used / lot.remainingQuantity);
        allocations.push({ lotId: lot.id, quantity: roundQuantity(used), costBasis: basis });
        remaining = roundQuantity(remaining - used);
      });
    } else if (method === "average_cost") {
      var targetBasis = Math.abs(quantity - openQuantity) <= 1e-12 ? openBasis : roundMoney(openBasis * quantity / openQuantity);
      var usedQuantity = 0;
      var usedBasis = 0;
      source.forEach(function (lot, index) {
        var last = index === source.length - 1;
        var allocatedQuantity = last ? roundQuantity(quantity - usedQuantity) : roundQuantity(quantity * lot.remainingQuantity / openQuantity);
        var allocatedBasis = last ? roundMoney(targetBasis - usedBasis)
          : (openBasis === 0 ? 0 : roundMoney(targetBasis * lot.remainingCostBasis / openBasis));
        allocations.push({ lotId: lot.id, quantity: allocatedQuantity, costBasis: allocatedBasis });
        usedQuantity = roundQuantity(usedQuantity + allocatedQuantity);
        usedBasis = roundMoney(usedBasis + allocatedBasis);
      });
    } else {
      throw new Error("Unsupported cost basis method.");
    }
    return {
      allocations: allocations,
      disposedCostBasis: roundMoney(allocations.reduce(function (sum, item) { return sum + item.costBasis; }, 0)),
      remainingQuantity: roundQuantity(openQuantity - quantity),
      remainingCostBasis: roundMoney(openBasis - allocations.reduce(function (sum, item) { return sum + item.costBasis; }, 0))
    };
  }

  function ensureRuntime() {
    if (typeof window === "undefined" || !window.wealthSupabase || !window.wealthSupabase.client) {
      throw new Error("Investment service requires the authenticated Supabase application runtime.");
    }
    return window.wealthSupabase;
  }
  function missingFoundation(error) {
    var code = error && error.code ? String(error.code) : "";
    var message = error && error.message ? String(error.message).toLowerCase() : "";
    return code === "42P01" || code === "PGRST202" || code === "PGRST205" || message.indexOf("position_snapshot") >= 0;
  }
  function mapPosition(row) {
    return {
      id: row.position_id,
      instrumentId: row.instrument_id,
      legacyAssetId: row.legacy_asset_id,
      financialAccountId: row.financial_account_id,
      instrumentType: row.instrument_type_code,
      name: row.instrument_name || "",
      symbol: row.symbol || "",
      exchangeCode: row.exchange_code || "",
      currencyCode: row.currency_code || "BDT",
      costBasisMethod: row.cost_basis_method,
      quantity: Number(row.quantity || 0),
      costBasis: Number(row.cost_basis || 0),
      totalInvestedCost: Number(row.total_invested_cost || 0),
      averageCost: Number(row.average_cost || 0),
      marketPrice: Number(row.market_price || 0),
      marketValue: Number(row.market_value || 0),
      currentProfit: Number(row.current_profit || 0),
      currentROI: row.current_roi == null ? null : Number(row.current_roi),
      realizedGain: Number(row.realized_gain || 0),
      totalProfit: Number(row.total_profit || 0),
      performanceStatus: row.performance_status || "unavailable",
      calculationVersion: row.calculation_version || "",
      calculatedAt: row.calculated_at || null,
      allocationPercent: row.allocation_percent == null ? null : Number(row.allocation_percent),
      status: row.status || "open",
      dataQualityStatus: row.data_quality_status || "needs_review",
      openedOn: row.opened_on || "",
      closedOn: row.closed_on || ""
    };
  }

  async function getPositions() {
    var runtime = ensureRuntime();
    var profile = await runtime.getCurrentProfile();
    if (!profile) return [];
    var response = await runtime.client.from("position_snapshot").select("*").eq("user_id", profile.id)
      .order("status", { ascending: false }).order("market_value", { ascending: false });
    if (response.error) {
      if (missingFoundation(response.error)) return [];
      throw response.error;
    }
    return (response.data || []).map(mapPosition);
  }

  async function getPositionDetail(positionId) {
    var runtime = ensureRuntime();
    var positions = await getPositions();
    var position = positions.find(function (item) { return item.id === positionId; });
    if (!position) return { error: "Position not found" };
    var results = await Promise.all([
      runtime.client.from("position_lot_snapshot").select("*").eq("position_id", positionId).order("purchase_date"),
      runtime.client.from("investment_trades").select("*").eq("position_id", positionId).order("trade_date", { ascending: false }),
      runtime.client.from("position_valuations").select("*").eq("position_id", positionId).order("valuation_date", { ascending: false })
    ]);
    results.forEach(function (result) { if (result.error) throw result.error; });
    return { position: position, lots: results[0].data || [], trades: results[1].data || [], valuations: results[2].data || [] };
  }

  async function callRpc(name, args) {
    var runtime = ensureRuntime();
    var response = await runtime.client.rpc(name, args);
    if (response.error) {
      if (missingFoundation(response.error)) throw new Error("Investment Engine migration 043 has not been deployed.");
      throw response.error;
    }
    return response.data;
  }
  async function buyInvestment(payload) {
    var validation = validateBuyPayload(payload);
    if (!validation.valid) return { success: false, errors: validation.errors, message: validation.errors[0] };
    return { success: true, positionId: await callRpc("execute_investment_buy", { p_buy: validation.value }) };
  }
  async function sellInvestment(payload, position) {
    var validation = validateSellPayload(payload, position);
    if (!validation.valid) return { success: false, errors: validation.errors, message: validation.errors[0] };
    return { success: true, tradeId: await callRpc("execute_investment_sell", { p_sell: validation.value }) };
  }
  async function updateMarketPrice(positionId, marketPrice, valuationDate) {
    if (!positionId || !validScale(marketPrice, 12, true)) return { success: false, message: "Valid position and market price are required." };
    var id = await callRpc("update_position_market_price", {
      p_position_id: positionId,
      p_market_price: Number(marketPrice),
      p_valuation_date: valuationDate || new Date().toISOString().slice(0, 10)
    });
    return { success: true, positionId: id };
  }

  return Object.freeze({
    PRODUCT_TYPES: PRODUCT_TYPES,
    normalizeBuyPayload: normalizeBuyPayload,
    normalizeSellPayload: normalizeSellPayload,
    validateBuyPayload: validateBuyPayload,
    validateSellPayload: validateSellPayload,
    planLotDisposal: planLotDisposal,
    mapPosition: mapPosition,
    getPositions: getPositions,
    getPositionDetail: getPositionDetail,
    buyInvestment: buyInvestment,
    sellInvestment: sellInvestment,
    updateMarketPrice: updateMarketPrice
  });
});
