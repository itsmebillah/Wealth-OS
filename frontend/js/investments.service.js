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
  var PRICE_LABELS = Object.freeze({
    stock: "Current Price Per Share (BDT)",
    mutual_fund: "Current NAV Per Unit (BDT)",
    etf: "Current Price Per Unit (BDT)",
    crypto: "Current Coin Price",
    gold_etf: "Current Unit Price",
    bond: "Current Market Price",
    sukuk: "Current Market Price",
    gold: "Current Price Per Gram (BDT)"
  });
  function priceLabel(instrumentType) { return PRICE_LABELS[text(instrumentType).toLowerCase()] || "Current Market Price"; }

  function text(value) { return String(value == null ? "" : value).trim(); }
  function numberOrNull(value) {
    if (value === "" || value == null) return null;
    var number = Number(value);
    return Number.isFinite(number) ? number : null;
  }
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
      costBasisMethod: text(source.costBasisMethod || "average_cost").toLowerCase(),
      notes: text(source.notes)
    };
  }

  function validateBuyPayload(payload) {
    var value = normalizeBuyPayload(payload);
    var errors = [];
    var isNew = !value.positionId;
    var product = PRODUCT_TYPES[value.instrumentType];
    if (isNew && (!product || product.operationalStatus !== "active")) errors.push("Select an operational investment product.");
    if (isNew && (!value.name || value.name.length > 160)) errors.push("Instrument name must contain between 1 and 160 characters.");
    if (isNew && value.instrumentType !== "mutual_fund" && (!value.symbol || value.symbol.length > 40)) errors.push("Symbol must contain between 1 and 40 characters.");
    if (isNew && value.instrumentType === "mutual_fund" && value.symbol.length > 40) errors.push("Fund code cannot exceed 40 characters.");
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
      id: row.positionId || row.position_id,
      instrumentId: row.instrumentId || row.instrument_id,
      legacyAssetId: row.legacyAssetId || row.legacy_asset_id,
      financialAccountId: row.financialAccountId || row.financial_account_id,
      instrumentType: row.instrumentType || row.instrument_type_code,
      name: row.name || row.instrument_name || "",
      symbol: row.symbol || "",
      exchangeCode: row.exchange_code || "",
      currencyCode: row.currency_code || "BDT",
      costBasisMethod: row.costBasisMethod || row.cost_basis_method,
      quantity: Number(row.quantity || 0),
      costBasis: Number(row.remainingCostBasis == null ? row.cost_basis || 0 : row.remainingCostBasis),
      totalInvestedCost: Number(row.totalInvested == null ? row.total_invested_cost || 0 : row.totalInvested),
      averageCost: Number(row.averageCost == null ? row.average_cost || 0 : row.averageCost),
      marketPrice: Number(row.currentPrice == null ? row.market_price || 0 : row.currentPrice),
      marketValue: Number(row.currentValue == null ? row.market_value || 0 : row.currentValue),
      currentProfit: Number(row.unrealizedProfit == null ? row.current_profit || 0 : row.unrealizedProfit),
      currentROI: (row.roi == null ? row.current_roi : row.roi) == null ? null : Number(row.roi == null ? row.current_roi : row.roi),
      realizedGain: Number(row.realizedProfit == null ? row.realized_gain || 0 : row.realizedProfit),
      totalProfit: Number(row.totalReturn == null ? row.total_profit || 0 : row.totalReturn),
      dayGain: Number(row.dayGain || 0),
      performanceStatus: row.performance_status || "unavailable",
      calculationVersion: row.calculation_version || "",
      calculatedAt: row.calculated_at || null,
      allocationPercent: (row.portfolioContribution == null ? row.allocation_percent : row.portfolioContribution) == null ? null : Number(row.portfolioContribution == null ? row.allocation_percent : row.portfolioContribution),
      status: row.status || "open",
      dataQualityStatus: row.data_quality_status || "needs_review",
      openedOn: row.opened_on || "",
      closedOn: row.closed_on || ""
    };
  }

  async function getPositions() {
    var payload = await getPortfolio();
    return payload.positions;
  }
  function roundMoney(value) { return Math.round((Number(value) + Number.EPSILON) * 100) / 100; }

  async function getPortfolio(positionId) {
    var runtime = ensureRuntime();
    var profile = await runtime.getCurrentProfile();
    if (!profile) return { summary: {}, positions: [], history: [] };
    var response = await runtime.client.rpc("investment_position_engine", { p_position_id: positionId || null });
    if (response.error) {
      if (missingFoundation(response.error)) return { summary: {}, positions: [], history: [] };
      throw response.error;
    }
    var payload = response.data || {};
    return { summary: payload.summary || {}, positions: (payload.positions || []).map(mapPosition), history: payload.history || [] };
  }

  async function getPositionDetail(positionId) {
    var runtime = ensureRuntime();
    var portfolio = await getPortfolio(positionId);
    var position = portfolio.positions[0];
    if (!position) return { error: "Position not found" };
    var results = await Promise.all([
      runtime.client.from("position_lot_snapshot").select("*").eq("position_id", positionId).order("purchase_date"),
      runtime.client.from("investment_trades").select("*").eq("position_id", positionId).order("trade_date", { ascending: false }),
      runtime.client.from("position_valuations").select("*").eq("position_id", positionId).order("valuation_date", { ascending: false })
    ]);
    results.forEach(function (result) { if (result.error) throw result.error; });
    return { position: position, lots: results[0].data || [], trades: results[1].data || [], valuations: results[2].data || [], history: portfolio.history };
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
    return { success: true, positionId: await callRpc("record_investment_buy", { p_buy: validation.value }) };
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

  async function previewMarketPrice(positionId, marketPrice) {
    if (!positionId || !validScale(marketPrice, 12, true)) throw new Error("Enter a valid current price.");
    var data = await callRpc("preview_position_market_price", { p_position_id: positionId, p_market_price: Number(marketPrice) });
    return {
      positionId: data.positionId,
      quantity: Number(data.quantity || 0),
      averageCost: Number(data.averageCost || 0),
      marketPrice: Number(data.marketPrice || 0),
      marketValue: Number(data.marketValue || 0),
      unrealizedProfit: Number(data.unrealizedProfit || 0),
      roi: data.roi == null ? null : Number(data.roi),
      gainPercent: data.gainPercent == null ? null : Number(data.gainPercent)
    };
  }

  async function recordMarketPrice(payload) {
    var source = payload || {};
    if (!text(source.positionId) || !validScale(source.marketPrice, 12, true)) return { success: false, message: "Valid position and current price are required." };
    if (text(source.source).length > 80) return { success: false, message: "Price source cannot exceed 80 characters." };
    if (text(source.notes).length > 500) return { success: false, message: "Price notes cannot exceed 500 characters." };
    var id = await callRpc("record_position_market_price", { p_payload: {
      positionId: text(source.positionId), marketPrice: Number(source.marketPrice),
      valuationDate: text(source.valuationDate), source: text(source.source) || "Manual", notes: text(source.notes)
    } });
    return { success: true, valuationId: id };
  }

  function mapValuationHistory(data) {
    data = data || {};
    return {
      total: Number(data.total || 0), limit: Number(data.limit || 25), offset: Number(data.offset || 0),
      rows: (data.rows || []).map(function (row) { return {
        id: row.id, date: row.date, previousPrice: numberOrNull(row.previousPrice), currentPrice: Number(row.currentPrice || 0),
        changeAmount: numberOrNull(row.changeAmount), changePercent: numberOrNull(row.changePercent), marketValue: Number(row.marketValue || 0),
        unrealizedProfit: numberOrNull(row.unrealizedProfit), roi: numberOrNull(row.roi), source: text(row.source) || "Manual",
        notes: text(row.notes), updatedBy: text(row.updatedBy) || "Wealth OS", updatedAt: row.updatedAt,
        timeSincePreviousSeconds: numberOrNull(row.timeSincePreviousSeconds)
      }; })
    };
  }

  async function getValuationHistory(positionId, limit, offset) {
    return mapValuationHistory(await callRpc("position_valuation_history", {
      p_position_id: positionId, p_limit: Number(limit || 25), p_offset: Number(offset || 0)
    }));
  }

  async function previewTrade(payload) {
    return await callRpc("preview_investment_trade", { p_trade: payload || {} });
  }

  return Object.freeze({
    PRODUCT_TYPES: PRODUCT_TYPES,
    PRICE_LABELS: PRICE_LABELS,
    priceLabel: priceLabel,
    normalizeBuyPayload: normalizeBuyPayload,
    normalizeSellPayload: normalizeSellPayload,
    validateBuyPayload: validateBuyPayload,
    validateSellPayload: validateSellPayload,
    mapPosition: mapPosition,
    getPortfolio: getPortfolio,
    getPositions: getPositions,
    getPositionDetail: getPositionDetail,
    buyInvestment: buyInvestment,
    sellInvestment: sellInvestment,
    updateMarketPrice: updateMarketPrice,
    previewMarketPrice: previewMarketPrice,
    recordMarketPrice: recordMarketPrice,
    mapValuationHistory: mapValuationHistory,
    getValuationHistory: getValuationHistory,
    previewTrade: previewTrade
  });
});
