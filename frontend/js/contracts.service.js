(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) {
    root.wealthContracts = api;
    if (root.wealthData) {
      root.wealthData.getContracts = api.getContracts;
      root.wealthData.getContractDetail = api.getContractDetail;
      root.wealthData.createContract = api.createContract;
      root.wealthData.updateContract = api.updateContract;
      root.wealthData.closeContract = api.closeContract;
    }
  }
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  var CONTRACT_TYPES = Object.freeze({
    dps: Object.freeze({ code: "dps", name: "DPS", operationalStatus: "active" }),
    fixed_deposit: Object.freeze({ code: "fixed_deposit", name: "Fixed Deposit", operationalStatus: "active" }),
    savings_certificate: Object.freeze({ code: "savings_certificate", name: "Savings Certificate", operationalStatus: "foundation" }),
    loan: Object.freeze({ code: "loan", name: "Loan", operationalStatus: "foundation" }),
    pension: Object.freeze({ code: "pension", name: "Pension", operationalStatus: "foundation" }),
    insurance: Object.freeze({ code: "insurance", name: "Insurance", operationalStatus: "foundation" }),
    recurring_investment_plan: Object.freeze({ code: "recurring_investment_plan", name: "Recurring Investment Plan", operationalStatus: "foundation" })
  });

  var TERMINAL_STATES = Object.freeze({ closed: true, closed_early: true, cancelled: true, archived: true });

  function normalizeText(value) {
    return String(value == null ? "" : value).trim();
  }

  function normalizeNumber(value) {
    if (value === "" || value == null) return null;
    var number = Number(value);
    return Number.isFinite(number) ? number : null;
  }

  function roundMoney(value) {
    return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
  }

  function moneyIsValid(value, allowZero) {
    var number = normalizeNumber(value);
    if (number == null || Math.abs(Math.round(number * 100) - number * 100) > 1e-8) return false;
    return allowZero ? number >= 0 : number > 0;
  }

  function rateIsValid(value) {
    var number = normalizeNumber(value);
    return number != null && number >= 0 && Math.abs(Math.round(number * 10000) - number * 10000) <= 1e-8;
  }

  function normalizeContractPayload(payload) {
    var source = payload || {};
    return {
      id: normalizeText(source.id),
      contractType: normalizeText(source.contractType).toLowerCase(),
      name: normalizeText(source.name),
      institutionName: normalizeText(source.institutionName),
      branchName: normalizeText(source.branchName),
      accountNumber: normalizeText(source.accountNumber),
      fundingAccountId: normalizeText(source.fundingAccountId),
      startDate: normalizeText(source.startDate),
      tenureMonths: normalizeNumber(source.tenureMonths),
      expectedProfitRate: normalizeNumber(source.expectedProfitRate),
      expectedMaturityAmount: normalizeNumber(source.expectedMaturityAmount),
      monthlyInstallment: normalizeNumber(source.monthlyInstallment),
      currentDepositedAmount: normalizeNumber(source.currentDepositedAmount),
      principal: normalizeNumber(source.principal),
      expectedProfitAmount: normalizeNumber(source.expectedProfitAmount),
      currentCarryingValue: normalizeNumber(source.currentCarryingValue),
      depositDay: normalizeNumber(source.depositDay),
      interestType: normalizeText(source.interestType) || "compound",
      compoundingFrequency: normalizeText(source.compoundingFrequency) || "monthly",
      interestFrequency: normalizeText(source.interestFrequency) || "at_maturity",
      taxRate: normalizeNumber(source.taxRate) || 0,
      exciseDuty: normalizeNumber(source.exciseDuty) || 0,
      processingFee: normalizeNumber(source.processingFee) || 0,
      depositMode: normalizeText(source.depositMode) || "manual",
      gracePeriodDays: normalizeNumber(source.gracePeriodDays) || 0,
      draftContractId: normalizeText(source.draftContractId),
      duplicateSourceId: normalizeText(source.duplicateSourceId),
      notes: normalizeText(source.notes)
    };
  }

  function validateContractPayload(payload, options) {
    var value = normalizeContractPayload(payload);
    var type = CONTRACT_TYPES[value.contractType];
    var isEdit = !!(options && options.isEdit);
    var errors = [];

    if (!type || type.operationalStatus !== "active") errors.push("Select a supported contract type.");
    if (!value.name) errors.push("Contract name is required.");
    if (value.name.length > 120) errors.push("Contract name cannot exceed 120 characters.");
    if (!isEdit && !value.fundingAccountId) errors.push("Funding Savings Account is required.");
    if (!isEdit && !/^\d{4}-\d{2}-\d{2}$/.test(value.startDate)) errors.push("Start date is required.");
    if (!isEdit && (!Number.isInteger(value.tenureMonths) || value.tenureMonths < 1 || value.tenureMonths > 1200)) {
      errors.push("Tenure must be between 1 and 1200 whole months.");
    }
    if (!rateIsValid(value.expectedProfitRate)) errors.push("Expected profit rate must be a non-negative percentage with at most four decimals.");
    if (!moneyIsValid(value.expectedMaturityAmount, false)) errors.push("Expected maturity amount must be greater than zero with at most two decimals.");
    if (value.notes.length > 2000) errors.push("Notes cannot exceed 2000 characters.");

    if (value.contractType === "dps") {
      if (!isEdit && !moneyIsValid(value.monthlyInstallment, false)) errors.push("Monthly installment must be greater than zero.");
      if (!isEdit && !moneyIsValid(value.currentDepositedAmount, true)) errors.push("Current deposited amount must be zero or greater.");
      if (!isEdit && moneyIsValid(value.monthlyInstallment, false) && moneyIsValid(value.currentDepositedAmount, true)) {
        var installmentCents = Math.round(value.monthlyInstallment * 100);
        var depositedCents = Math.round(value.currentDepositedAmount * 100);
        if (depositedCents % installmentCents !== 0) errors.push("Current deposited amount must be an exact multiple of the monthly installment.");
        if (Number.isInteger(value.tenureMonths) && depositedCents / installmentCents > value.tenureMonths) {
          errors.push("Current deposited amount exceeds the contract tenure.");
        }
        if (Number.isInteger(value.tenureMonths) && moneyIsValid(value.expectedMaturityAmount, false)
          && value.expectedMaturityAmount < value.monthlyInstallment * value.tenureMonths) {
          errors.push("Expected maturity amount cannot be below total scheduled contributions.");
        }
      }
    }

    if (value.contractType === "fixed_deposit") {
      if (!isEdit && !moneyIsValid(value.principal, false)) errors.push("Principal must be greater than zero.");
      if (!moneyIsValid(value.expectedProfitAmount, true)) errors.push("Expected profit must be zero or greater.");
      if (!moneyIsValid(value.currentCarryingValue, true)) errors.push("Current carrying value must be zero or greater.");
      if (moneyIsValid(value.principal, false) && moneyIsValid(value.expectedProfitAmount, true)
        && moneyIsValid(value.expectedMaturityAmount, false)
        && Math.round(value.expectedMaturityAmount * 100) !== Math.round((value.principal + value.expectedProfitAmount) * 100)) {
        errors.push("Expected maturity amount must equal principal plus expected profit.");
      }
      if (moneyIsValid(value.principal, false) && moneyIsValid(value.currentCarryingValue, true)
        && value.currentCarryingValue < value.principal) {
        errors.push("Current carrying value cannot be below principal while the contract is active.");
      }
    }

    return { valid: errors.length === 0, errors: errors, value: value };
  }

  function validateClosurePayload(payload, contract) {
    var source = payload || {};
    var value = {
      contractId: normalizeText(source.contractId),
      closureDate: normalizeText(source.closureDate),
      closureValue: normalizeNumber(source.closureValue),
      reason: normalizeText(source.reason)
    };
    var errors = [];
    if (!value.contractId) errors.push("Contract is required.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value.closureDate)) errors.push("Closure date is required.");
    if (!moneyIsValid(value.closureValue, true)) errors.push("Closure value must be zero or greater.");
    if (!value.reason || value.reason.length > 500) errors.push("Closure reason must contain between 1 and 500 characters.");
    if (contract && contract.startDate && value.closureDate < contract.startDate) errors.push("Closure date cannot precede the start date.");
    return { valid: errors.length === 0, errors: errors, value: value };
  }

  function calculateMaturityDate(startDate, tenureMonths) {
    if (!startDate || !Number.isInteger(Number(tenureMonths))) return "";
    var parts = String(startDate).split("-").map(Number);
    if (parts.length !== 3 || parts.some(function (part) { return !Number.isFinite(part); })) return "";
    var date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    var originalDay = date.getUTCDate();
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + Number(tenureMonths));
    var lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
    date.setUTCDate(Math.min(originalDay, lastDay));
    return date.toISOString().slice(0, 10);
  }

  function normalizeTenure(value, unit) {
    var tenure = Number(value);
    if (!Number.isInteger(tenure) || tenure < 1) return null;
    return String(unit || "months").toLowerCase() === "years" ? tenure * 12 : tenure;
  }

  function dateAtDepositDay(startDate, monthOffset, depositDay) {
    var parts = String(startDate || "").split("-").map(Number);
    if (parts.length !== 3 || parts.some(function (part) { return !Number.isFinite(part); })) return "";
    var month = new Date(Date.UTC(parts[0], parts[1] - 1 + Number(monthOffset || 0), 1));
    var lastDay = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)).getUTCDate();
    month.setUTCDate(Math.min(Math.max(Number(depositDay || parts[2]), 1), lastDay));
    return month.toISOString().slice(0, 10);
  }

  function periodicRate(annualRate, frequency) {
    var periods = { daily: 365, monthly: 12, quarterly: 4, half_yearly: 2, yearly: 1 };
    var count = periods[String(frequency || "monthly").toLowerCase()] || 12;
    return { count: count, rate: Number(annualRate || 0) / 100 / count };
  }

  function calculateDpsProjection(input, asOfDate) {
    var source = input || {};
    var tenureMonths = normalizeTenure(source.tenure, source.tenureUnit);
    var monthlyDeposit = Number(source.monthlyDepositAmount || 0);
    var depositDay = Number(source.depositDay || 1);
    var startDate = normalizeText(source.startDate);
    if (!tenureMonths || tenureMonths > 1200 || monthlyDeposit <= 0 || depositDay < 1 || depositDay > 31 || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      return { valid: false, error: "Valid DPS amount, deposit day, start date, and tenure are required." };
    }
    var annualRate = Math.max(0, Number(source.expectedInterestRate || 0));
    var interestType = String(source.interestType || "compound").toLowerCase();
    var frequency = periodicRate(annualRate, source.compoundingFrequency);
    var monthlyRate = interestType === "simple" ? annualRate / 100 / 12 : Math.pow(1 + frequency.rate, frequency.count / 12) - 1;
    var today = String(asOfDate || new Date().toISOString().slice(0, 10));
    var balance = 0;
    var totalInterest = 0;
    var completed = 0;
    var confirmedDeposits = Math.max(0, Math.min(tenureMonths, Math.floor(Number(source.currentDepositedAmount || 0) / monthlyDeposit)));
    var schedule = [];
    for (var index = 0; index < tenureMonths; index += 1) {
      // The first installment is never before the start date.
      var shift = dateAtDepositDay(startDate, 0, depositDay) < String(startDate) ? 1 : 0;
      var dueDate = dateAtDepositDay(startDate, index + shift, depositDay);
      var deposit = monthlyDeposit;
      var interest = interestType === "simple"
        ? monthlyDeposit * annualRate / 100 * ((tenureMonths - index) / 12)
        : (balance + deposit) * monthlyRate;
      balance += deposit + interest;
      totalInterest += interest;
      var paid = index < confirmedDeposits;
      if (paid) completed += 1;
      schedule.push({
        sequence: index + 1,
        dueDate: dueDate,
        deposit: roundMoney(deposit),
        interest: roundMoney(interest),
        runningBalance: roundMoney(balance),
        status: paid ? "paid" : (dueDate < today ? "missed" : "pending")
      });
    }
    var tax = totalInterest * Math.max(0, Number(source.taxRate || 0)) / 100;
    var deductions = tax + Math.max(0, Number(source.exciseDuty || 0)) + Math.max(0, Number(source.processingFee || 0));
    var expectedProfit = Math.max(0, totalInterest - deductions);
    var maturityDate = calculateMaturityDate(startDate, tenureMonths);
    var maturityTime = new Date(maturityDate + "T00:00:00Z");
    var todayTime = new Date(today + "T00:00:00Z");
    var next = schedule.find(function (entry) { return entry.status === "pending"; }) || null;
    return {
      valid: true,
      tenureMonths: tenureMonths,
      maturityDate: maturityDate,
      nextDepositDate: next ? next.dueDate : "",
      completedDeposits: completed,
      remainingDeposits: tenureMonths - completed,
      daysRemaining: Math.max(0, Math.ceil((maturityTime - todayTime) / 86400000)),
      progressPercent: roundMoney(completed / tenureMonths * 100),
      totalDeposited: roundMoney(monthlyDeposit * tenureMonths),
      expectedProfit: roundMoney(expectedProfit),
      expectedMaturityAmount: roundMoney(monthlyDeposit * tenureMonths + expectedProfit),
      schedule: schedule
    };
  }

  function calculateFdrProjection(input, asOfDate) {
    var source = input || {};
    var principal = Number(source.principal || 0);
    var startDate = normalizeText(source.startDate);
    var maturityDate = normalizeText(source.maturityDate);
    var annualRate = Math.max(0, Number(source.interestRate || 0));
    if (principal <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(maturityDate) || maturityDate < startDate) {
      return { valid: false, error: "Valid FDR principal, start date, and maturity date are required." };
    }
    var start = new Date(startDate + "T00:00:00Z");
    var maturity = new Date(maturityDate + "T00:00:00Z");
    var asOf = new Date(String(asOfDate || new Date().toISOString().slice(0, 10)) + "T00:00:00Z");
    var totalDays = Math.max(1, Math.round((maturity - start) / 86400000));
    var elapsedDays = Math.max(0, Math.min(totalDays, Math.round((asOf - start) / 86400000)));
    var frequency = periodicRate(annualRate, source.compoundingFrequency || source.interestFrequency);
    var years = totalDays / 365;
    var grossInterest = String(source.interestType || "compound").toLowerCase() === "simple"
      ? principal * annualRate / 100 * years
      : principal * (Math.pow(1 + frequency.rate, frequency.count * years) - 1);
    var tax = grossInterest * Math.max(0, Number(source.taxRate || 0)) / 100;
    var netInterest = Math.max(0, grossInterest - tax - Math.max(0, Number(source.exciseDuty || 0)) - Math.max(0, Number(source.processingFee || 0)));
    var accruedInterest = netInterest * elapsedDays / totalDays;
    var tenureMonths = normalizeTenure(source.tenure, source.tenureUnit) || Math.max(1, Math.round(totalDays / (365 / 12)));
    var schedule = [];
    for (var index = 1; index <= tenureMonths; index += 1) {
      var projectionDate = index === tenureMonths ? maturityDate : calculateMaturityDate(startDate, index);
      var projectionDays = Math.max(0, Math.min(totalDays, Math.round((new Date(projectionDate + "T00:00:00Z") - start) / 86400000)));
      var projectionYears = projectionDays / 365;
      var projectedGrossInterest = String(source.interestType || "compound").toLowerCase() === "simple"
        ? principal * annualRate / 100 * projectionYears
        : principal * (Math.pow(1 + frequency.rate, frequency.count * projectionYears) - 1);
      var projectedNetInterest = Math.max(0, projectedGrossInterest * (1 - Math.max(0, Number(source.taxRate || 0)) / 100)
        - (Math.max(0, Number(source.exciseDuty || 0)) + Math.max(0, Number(source.processingFee || 0))) * projectionDays / totalDays);
      schedule.push({ sequence: index, dueDate: projectionDate, deposit: index === 1 ? roundMoney(principal) : 0,
        interest: roundMoney(projectedNetInterest), runningBalance: roundMoney(principal + projectedNetInterest), status: projectionDate <= asOf.toISOString().slice(0, 10) ? "current" : "projected" });
    }
    return {
      valid: true,
      currentValue: roundMoney(principal + accruedInterest),
      accruedInterest: roundMoney(accruedInterest),
      expectedMaturityValue: roundMoney(principal + netInterest),
      expectedProfit: roundMoney(netInterest),
      totalDeposited: roundMoney(principal),
      remainingDeposits: 0,
      daysRemaining: Math.max(0, totalDays - elapsedDays),
      progressPercent: roundMoney(elapsedDays / totalDays * 100),
      projectedROI: roundMoney(netInterest / principal * 100),
      schedule: schedule
    };
  }

  function ensureRuntime() {
    if (typeof window === "undefined" || !window.wealthSupabase || !window.wealthSupabase.client) {
      throw new Error("Contract service requires the authenticated Supabase application runtime.");
    }
    return window.wealthSupabase;
  }

  function isMissingFoundation(error) {
    var code = error && error.code ? String(error.code) : "";
    var message = error && error.message ? String(error.message).toLowerCase() : "";
    return code === "42P01" || code === "PGRST202" || code === "PGRST205" || message.indexOf("contract_") >= 0;
  }

  function mapProjection(row) {
    return {
      id: row.contract_id,
      contractType: row.contract_type,
      contractTypeName: row.contract_type_name,
      legacyAssetId: row.legacy_asset_id || "",
      fundingAccountId: row.servicing_financial_account_id || "",
      name: row.name || "",
      currencyCode: row.currency_code || "BDT",
      startDate: row.start_date || "",
      maturityDate: row.maturity_date || "",
      status: row.status || "draft",
      dataQualityStatus: row.data_quality_status || "needs_review",
      earlyClosureAllowed: !!row.early_closure_allowed,
      closedOn: row.closed_on || "",
      closureReason: row.closure_reason || "",
      monthlyInstallment: row.monthly_installment == null ? null : Number(row.monthly_installment),
      tenureMonths: row.tenure_months == null ? null : Number(row.tenure_months),
      expectedProfitRate: row.expected_profit_rate == null ? null : Number(row.expected_profit_rate),
      principal: row.principal == null ? null : Number(row.principal),
      currentDepositedAmount: row.current_deposited_amount == null ? null : Number(row.current_deposited_amount),
      remainingInstallments: row.remaining_installments == null ? null : Number(row.remaining_installments),
      expectedProfitAmount: row.expected_profit_amount == null ? null : Number(row.expected_profit_amount),
      expectedMaturityAmount: row.expected_maturity_amount == null ? null : Number(row.expected_maturity_amount),
      currentCarryingValue: row.current_carrying_value == null ? null : Number(row.current_carrying_value),
      notes: row.notes || "",
      terminal: !!TERMINAL_STATES[row.status]
    };
  }

  function mapRealityProjection(row) {
    if (!row) return null;
    return {
      id: row.id, contractId: row.contract_id, calculatedAt: row.calculated_at, asOfDate: row.as_of_date,
      expectedMaturityValue: Number(row.expected_maturity_value || 0),
      currentProjection: Number(row.current_projection || 0), actualProjection: Number(row.actual_projection || 0),
      difference: Number(row.difference_amount || 0), projectionAccuracy: Number(row.projection_accuracy || 0),
      depositHealthScore: Number(row.deposit_health_score || 0), missedDepositCount: Number(row.missed_deposit_count || 0),
      earlyClosureImpact: Number(row.early_closure_impact || 0), futureWealthImpact: Number(row.future_wealth_impact || 0),
      projectedComponents: row.projected_components || {}, actualComponents: row.actual_components || {}
    };
  }

  function simulateProjectionWhatIf(baseline, scenario) {
    var current = baseline || {}; var input = scenario || {};
    var expected = Number(current.expectedMaturityValue || 0); var actual = Number(current.actualProjection || expected);
    var remaining = Math.max(0, Number(input.remainingDeposits || 0));
    var monthly = Math.max(0, Number(input.monthlyDeposit || 0));
    var missed = Math.min(remaining, Math.max(0, Number(input.missedFutureDeposits || 0)));
    var penalty = Math.max(0, Number(input.additionalPenalty || 0));
    var rateImpact = Number((current.projectedComponents || {}).expectedProfit || 0) * Number(input.interestRateChange || 0) / 100;
    var closure = input.earlyClosureValue === "" || input.earlyClosureValue == null ? null : Math.max(0, Number(input.earlyClosureValue));
    var simulated = closure == null ? Math.max(0, actual - missed * monthly - penalty + rateImpact) : closure;
    var difference = simulated - expected;
    return {
      expectedMaturityValue: roundMoney(expected), actualProjection: roundMoney(simulated), difference: roundMoney(difference),
      projectionAccuracy: roundMoney(expected > 0 ? Math.max(0, Math.min(100, 100 - Math.abs(difference) / expected * 100)) : 100),
      futureWealthImpact: roundMoney(simulated - Number((current.actualComponents || {}).currentValue || 0)),
      missedDepositImpact: roundMoney(-missed * monthly), interestChangeImpact: roundMoney(rateImpact), penaltyImpact: roundMoney(-penalty),
      earlyClosureImpact: closure == null ? 0 : roundMoney(closure - expected)
    };
  }

  async function getContracts() {
    var runtime = ensureRuntime();
    var profile = await runtime.getCurrentProfile();
    if (!profile) return [];
    var response = await runtime.client
      .from("contract_projection_snapshot")
      .select("*")
      .eq("user_id", profile.id)
      .order("created_at", { ascending: false });
    if (response.error) {
      if (isMissingFoundation(response.error)) return [];
      throw response.error;
    }
    var contracts = (response.data || []).map(mapProjection);
    var reality = await runtime.client.from("current_financial_product_projection").select("*").eq("user_id", profile.id);
    if (reality.error && !isMissingFoundation(reality.error)) throw reality.error;
    var comparisons = (reality.data || []).map(mapRealityProjection);
    return contracts.map(function (contract) {
      contract.reality = comparisons.find(function (comparison) { return comparison.contractId === contract.id; }) || null;
      return contract;
    });
  }

  async function getProjectionHistory(contractId) {
    var runtime = ensureRuntime();
    var response = await runtime.client.from("financial_product_projection_snapshots").select("*")
      .eq("contract_id", contractId).order("calculated_at", { ascending: false });
    if (response.error) throw response.error;
    return (response.data || []).map(mapRealityProjection);
  }

  async function getPremiumDetail(contractId) {
    var runtime = ensureRuntime();
    var response = await runtime.client.from("financial_product_premium_detail").select("*").eq("contract_id", contractId).single();
    if (response.error) throw response.error;
    return response.data;
  }

  async function saveDraft(payload, contractId, wizardStep) {
    var id = await rpc("save_financial_product_draft", { p_product: payload || {}, p_contract_id: contractId || null, p_wizard_step: Number(wizardStep || 1) });
    return { success: true, id: id };
  }

  async function archiveProduct(contractId, reason) {
    var id = await rpc("archive_financial_product", { p_contract_id: contractId, p_reason: normalizeText(reason) });
    return { success: true, id: id };
  }

  async function attachProductDocument(contractId, documentId, documentType) {
    var id = await rpc("attach_financial_product_document", { p_contract_id: contractId, p_document_id: documentId, p_document_type: documentType });
    return { success: true, id: id };
  }

  async function recordProductEvent(payload) {
    if (!payload || !payload.contractId || !payload.eventType || !payload.effectiveDate) return { success: false, message: "Product, event type, and effective date are required." };
    var id = await rpc("record_financial_product_event", { p_event: payload });
    return { success: true, id: id };
  }

  async function getContractDetail(contractId) {
    var runtime = ensureRuntime();
    var rows = await getContracts();
    var contract = rows.find(function (row) { return row.id === contractId; });
    if (!contract) return { error: "Contract not found" };
    var results = await Promise.all([
      runtime.client.from("contract_schedule_entries").select("id, sequence_number, due_date, cash_flow_type, direction, planned_amount, status, settled_amount, settled_on").eq("contract_id", contractId).order("sequence_number"),
      runtime.client.from("contract_state_history").select("id, from_status, to_status, effective_date, reason, created_at").eq("contract_id", contractId).order("effective_date", { ascending: false }),
      runtime.client.from("contract_valuations").select("id, valuation_date, carrying_value, valuation_type, source, notes, created_at").eq("contract_id", contractId).order("valuation_date", { ascending: false })
    ]);
    results.forEach(function (result) { if (result.error) throw result.error; });
    return { contract: contract, schedule: results[0].data || [], history: results[1].data || [], valuations: results[2].data || [] };
  }

  async function rpc(name, args) {
    var runtime = ensureRuntime();
    var response = await runtime.client.rpc(name, args);
    if (response.error) {
      if (isMissingFoundation(response.error)) throw new Error("Contract Engine migration 042 has not been deployed.");
      throw response.error;
    }
    return response.data;
  }

  async function createContract(payload) {
    var validation = validateContractPayload(payload, { isEdit: false });
    if (!validation.valid) return { success: false, message: validation.errors[0], errors: validation.errors };
    var value = validation.value;
    var maturityDate = calculateMaturityDate(value.startDate, value.tenureMonths);
    var product;
    if (value.contractType === "dps") {
      var dps = calculateDpsProjection({
        monthlyDepositAmount: value.monthlyInstallment,
        depositDay: value.depositDay || Number(String(value.startDate).slice(-2)),
        startDate: value.startDate,
        tenure: value.tenureMonths,
        tenureUnit: "months",
        expectedInterestRate: value.expectedProfitRate,
        interestType: value.interestType,
        compoundingFrequency: value.compoundingFrequency,
        taxRate: value.taxRate, exciseDuty: value.exciseDuty, processingFee: value.processingFee,
        depositMode: value.depositMode, currentDepositedAmount: value.currentDepositedAmount
      });
      if (!dps.valid) return { success: false, message: dps.error, errors: [dps.error] };
      product = Object.assign({}, value, {
        institutionName: value.institutionName || value.name,
        maturityDate: dps.maturityDate,
        monthlyDepositAmount: value.monthlyInstallment,
        depositDay: value.depositDay || Number(String(value.startDate).slice(-2)),
        tenureMonths: value.tenureMonths,
        tenureUnit: "months",
        expectedInterestRate: value.expectedProfitRate,
        interestType: value.interestType, compoundingFrequency: value.compoundingFrequency,
        taxRate: value.taxRate, exciseDuty: value.exciseDuty, processingFee: value.processingFee,
        depositMode: value.depositMode, gracePeriodDays: value.gracePeriodDays,
        currentValue: value.currentDepositedAmount,
        expectedProfitAmount: dps.expectedProfit,
        expectedMaturityAmount: dps.expectedMaturityAmount,
        schedule: dps.schedule
      });
    } else {
      var fdr = calculateFdrProjection({
        principal: value.principal,
        startDate: value.startDate,
        maturityDate: maturityDate,
        tenure: value.tenureMonths,
        tenureUnit: "months",
        interestRate: value.expectedProfitRate,
        interestType: value.interestType,
        compoundingFrequency: value.compoundingFrequency,
        taxRate: value.taxRate,
        exciseDuty: value.exciseDuty,
        processingFee: value.processingFee
      }, value.startDate);
      if (!fdr.valid) return { success: false, message: fdr.error, errors: [fdr.error] };
      product = Object.assign({}, value, {
        institutionName: value.institutionName || value.name,
        maturityDate: maturityDate,
        tenureMonths: value.tenureMonths,
        expectedInterestRate: value.expectedProfitRate,
        interestType: value.interestType, compoundingFrequency: value.compoundingFrequency,
        interestFrequency: value.interestFrequency, taxRate: value.taxRate,
        exciseDuty: value.exciseDuty, processingFee: value.processingFee,
        currentValue: value.principal,
        expectedProfitAmount: fdr.expectedProfit,
        expectedMaturityAmount: fdr.expectedMaturityValue,
        schedule: [{ sequence: 1, dueDate: maturityDate, deposit: fdr.expectedMaturityValue, interest: fdr.expectedProfit, runningBalance: fdr.expectedMaturityValue, status: "pending" }]
      });
    }
    product.branchName = value.branchName; product.accountNumber = value.accountNumber;
    var id = value.draftContractId
      ? await rpc("finalize_financial_product_draft", { p_contract_id: value.draftContractId, p_product: product })
      : value.duplicateSourceId
        ? await rpc("duplicate_financial_product", { p_source_id: value.duplicateSourceId, p_product: product })
        : await rpc("create_financial_product", { p_product: product });
    return { success: true, id: id };
  }

  async function recordDpsDeposit(payload) {
    var source = payload || {};
    if (!source.contractId || !source.scheduleEntryId || !/^\d{4}-\d{2}-\d{2}$/.test(String(source.depositedOn || "")) || Number(source.amount || 0) <= 0) {
      return { success: false, message: "Contract, schedule entry, deposit date, and positive amount are required." };
    }
    var id = await rpc("record_dps_deposit", {
      p_contract_id: source.contractId,
      p_schedule_entry_id: source.scheduleEntryId,
      p_deposited_on: source.depositedOn,
      p_amount: Number(source.amount),
      p_notes: normalizeText(source.notes)
    });
    return { success: true, id: id };
  }

  async function updateContract(payload) {
    var validation = validateContractPayload(payload, { isEdit: true });
    if (!validation.valid) return { success: false, message: validation.errors[0], errors: validation.errors };
    var id = await rpc("update_contract", { p_contract_id: validation.value.id, p_patch: validation.value });
    return { success: true, id: id };
  }

  async function closeContract(payload, contract) {
    var validation = validateClosurePayload(payload, contract);
    if (!validation.valid) return { success: false, message: validation.errors[0], errors: validation.errors };
    var id = await rpc("close_contract", {
      p_contract_id: validation.value.contractId,
      p_closure_date: validation.value.closureDate,
      p_closure_value: validation.value.closureValue,
      p_reason: validation.value.reason
    });
    return { success: true, id: id };
  }

  return Object.freeze({
    CONTRACT_TYPES: CONTRACT_TYPES,
    normalizeContractPayload: normalizeContractPayload,
    validateContractPayload: validateContractPayload,
    validateClosurePayload: validateClosurePayload,
    calculateMaturityDate: calculateMaturityDate,
    normalizeTenure: normalizeTenure,
    calculateDpsProjection: calculateDpsProjection,
    calculateFdrProjection: calculateFdrProjection,
    mapRealityProjection: mapRealityProjection,
    simulateProjectionWhatIf: simulateProjectionWhatIf,
    mapProjection: mapProjection,
    getContracts: getContracts,
    getContractDetail: getContractDetail,
    getProjectionHistory: getProjectionHistory,
    getPremiumDetail: getPremiumDetail,
    saveDraft: saveDraft,
    archiveProduct: archiveProduct,
    attachProductDocument: attachProductDocument,
    recordProductEvent: recordProductEvent,
    createContract: createContract,
    recordDpsDeposit: recordDpsDeposit,
    updateContract: updateContract,
    closeContract: closeContract
  });
});
