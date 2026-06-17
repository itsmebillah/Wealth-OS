function getTransactions(filters) {
  try {
    const ss = getDB();
    const txnData = ss.getSheetByName("Transactions").getDataRange().getValues().slice(1);
    const assetData = ss.getSheetByName("Assets").getDataRange().getValues().slice(1);
    const walletData = ss.getSheetByName("Wallets").getDataRange().getValues().slice(1);

    const assetMap = {}; assetData.forEach(a => assetMap[a[0]] = a[1]);
    const walletMap = {}; walletData.forEach(w => walletMap[w[0]] = w[1]);

    let result = txnData.map(t => ({
      id: t[0],
      date: t[1] ? new Date(t[1]).toISOString().split('T')[0] : "",
      dateDisplay: t[1] ? new Date(t[1]).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}) : "",
      assetId: t[2], assetName: assetMap[t[2]] || "—",
      walletId: t[3], walletName: walletMap[t[3]] || "—",
      type: t[4], amount: parseFloat(t[5]) || 0,
      quantity: t[6], unitPrice: t[7],
      fee: parseFloat(t[8]) || 0, tax: parseFloat(t[9]) || 0,
      description: t[10], referenceNo: t[11]
    }));

    result.sort((a,b) => new Date(b.date) - new Date(a.date));

    if (filters) {
      if (filters.type) result = result.filter(t => t.type === filters.type);
      if (filters.assetId) result = result.filter(t => t.assetId === filters.assetId);
      if (filters.walletId) result = result.filter(t => t.walletId === filters.walletId);
      if (filters.search) {
        const s = filters.search.toLowerCase();
        result = result.filter(t =>
          String(t.id).toLowerCase().includes(s) ||
          t.description.toLowerCase().includes(s) ||
          t.assetName.toLowerCase().includes(s) ||
          t.type.toLowerCase().includes(s)
        );
      }
    }

    return result;
  } catch(e) { return { error: e.toString() }; }
}

function addTransactionInternal(txn) {
  const ss = getDB();
  const sheet = ss.getSheetByName("Transactions");
  const id = generateId("TXN");
  sheet.appendRow([
    id, new Date(txn.transactionDate), txn.assetId || "", txn.walletId || "",
    txn.transactionType, parseFloat(txn.amount) || 0,
    txn.quantity || "", txn.unitPrice || "",
    parseFloat(txn.fee) || 0, parseFloat(txn.tax) || 0,
    txn.description || "", txn.referenceNo || "", new Date()
  ]);

  // Update wallet balance
  if (txn.walletId) updateWalletBalance(txn.walletId, txn.transactionType, parseFloat(txn.amount)||0, parseFloat(txn.fee)||0, 1);

  // Handle Transfer (second wallet)
  if (txn.transactionType === "Transfer" && txn.toWalletId) {
    updateWalletBalance(txn.toWalletId, "Deposit", parseFloat(txn.amount)||0, 0, 1);
    sheet.appendRow([
      generateId("TXN"), new Date(txn.transactionDate), "", txn.toWalletId,
      "Deposit", parseFloat(txn.amount) || 0, "", "", 0, 0,
      "Transfer in: " + (txn.description||""), txn.referenceNo || "", new Date()
    ]);
  }

  // Update asset current value if Buy/Sell
  if (txn.assetId && ["Buy","Asset Purchase","Sell","Asset Sale","Valuation Update"].includes(txn.transactionType)) {
    updateAssetValueFromTxn(txn.assetId, txn.transactionType, parseFloat(txn.amount)||0);
  }

  logAudit("ADD", "Transactions", id, "", txn.transactionType + " " + txn.amount);
  return { success: true, id: id };
}

function addTransaction(txn) {
  try { return addTransactionInternal(txn); }
  catch(e) { return { success: false, message: e.toString() }; }
}

function updateWalletBalance(walletId, type, amount, fee, sign) {
  const ss = getDB();
  const sheet = ss.getSheetByName("Wallets");
  const data = sheet.getDataRange().getValues();
  const incTypes = ["Deposit","Income","Dividend","Interest","Profit","Asset Sale","Sell","Bonus Share"];
  const decTypes = ["Withdrawal","Expense","Buy","Asset Purchase","Maintenance Fee","Transfer"];

  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === walletId) {
      let bal = parseFloat(data[i][3]) || 0;
      if (incTypes.includes(type)) bal += (amount - fee) * sign;
      else if (decTypes.includes(type)) bal -= (amount + fee) * sign;
      sheet.getRange(i+1, 4).setValue(bal);
      return;
    }
  }
}

function updateAssetValueFromTxn(assetId, type, amount) {
  const ss = getDB();
  const sheet = ss.getSheetByName("Assets");
  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === assetId) {
      let curr = parseFloat(data[i][5]) || 0;
      if (["Buy","Asset Purchase","Bonus Share"].includes(type)) curr += amount;
      if (["Sell","Asset Sale"].includes(type)) curr -= amount;
      if (type === "Valuation Update") curr = amount;
      sheet.getRange(i+1, 6).setValue(Math.max(0, curr));
      return;
    }
  }
}

function deleteTransaction(txnId) {
  try {
    const ss = getDB();
    const sheet = ss.getSheetByName("Transactions");
    const data = sheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (data[i][0] === txnId) {
        const t = data[i];
        // Reverse wallet effect
        if (t[3]) updateWalletBalance(t[3], t[4], parseFloat(t[5])||0, parseFloat(t[8])||0, -1);
        sheet.deleteRow(i + 1);
        logAudit("DELETE", "Transactions", txnId, t[4]+" "+t[5], "");
        return { success: true };
      }
    }
    return { success: false, message: "Not found" };
  } catch(e) { return { success: false, message: e.toString() }; }
}

function getTransactionTypes() {
  return [
    "Deposit","Withdrawal","Transfer","Buy","Sell","Dividend","Interest",
    "Expense","Income","Maintenance Fee","Profit","Adjustment",
    "Valuation Update","Bonus Share","Rights Share","Asset Purchase","Asset Sale"
  ];
}
