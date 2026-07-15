function getAssets() {
  try {
    const ss = getDB();
    const assetData = ss.getSheetByName("Assets").getDataRange().getValues().slice(1);
    const catData = ss.getSheetByName("AssetCategories").getDataRange().getValues().slice(1);
    const txnData = ss.getSheetByName("Transactions").getDataRange().getValues().slice(1);

    const catMap = {};
    catData.forEach(c => catMap[c[0]] = { name: c[1], icon: c[2] });

    return assetData.map(a => {
      const aid = a[0];
      const pnl = txnData.filter(t => t[2] === aid).reduce((acc, t) => {
        const type = t[4], amt = parseFloat(t[5]) || 0, fee = parseFloat(t[8]) || 0;
        if (["Buy","Asset Purchase"].includes(type)) acc.invested += amt + fee;
        if (["Sell","Asset Sale"].includes(type)) acc.returned += amt - fee;
        if (["Dividend","Interest","Profit"].includes(type)) acc.income += amt;
        if (["Expense","Maintenance Fee"].includes(type)) acc.expense += amt;
        return acc;
      }, { invested: 0, returned: 0, income: 0, expense: 0 });

      const curr = parseFloat(a[5]) || 0;
      const inv = pnl.invested || parseFloat(a[4]) || 0;
      const profit = (curr + pnl.returned + pnl.income) - (inv + pnl.expense);
      const roi = inv > 0 ? ((profit / inv) * 100) : 0;

      return {
        id: a[0], name: a[1], categoryId: a[2],
        categoryName: catMap[a[2]] ? catMap[a[2]].name : "Other",
        categoryIcon: catMap[a[2]] ? catMap[a[2]].icon : "📦",
        purchaseDate: a[3] ? new Date(a[3]).toISOString().split('T')[0] : "",
        purchaseValue: inv,
        currentValue: curr,
        status: a[6], riskLevel: a[7], notes: a[8],
        tags: a[9], favorite: a[10] === true || a[10] === "TRUE",
        profit: profit, rawROI: roi, roi: roi
      };
    });
  } catch(e) { return { error: e.toString() }; }
}

function addAsset(asset) {
  try {
    const ss = getDB();
    const sheet = ss.getSheetByName("Assets");
    const id = generateId("AST");
    sheet.appendRow([
      id, asset.name, asset.categoryId, new Date(asset.purchaseDate),
      parseFloat(asset.purchaseValue) || 0, parseFloat(asset.currentValue) || 0,
      asset.status || "Active", asset.riskLevel || "Medium",
      asset.notes || "", asset.tags || "", false, new Date()
    ]);

    // If initial investment, create a Buy/Asset Purchase transaction
    if (asset.walletId && parseFloat(asset.purchaseValue) > 0) {
      addTransactionInternal({
        transactionDate: asset.purchaseDate,
        assetId: id, walletId: asset.walletId,
        transactionType: "Asset Purchase",
        amount: asset.purchaseValue, quantity: "", unitPrice: "",
        fee: 0, tax: 0,
        description: "Initial purchase: " + asset.name, referenceNo: ""
      });
    }

    logAudit("ADD", "Assets", id, "", asset.name);
    return { success: true, id: id };
  } catch(e) { return { success: false, message: e.toString() }; }
}

function updateAsset(asset) {
  try {
    const ss = getDB();
    const sheet = ss.getSheetByName("Assets");
    const data = sheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (data[i][0] === asset.id) {
        const row = i + 1;
        sheet.getRange(row, 2).setValue(asset.name);
        sheet.getRange(row, 3).setValue(asset.categoryId);
        sheet.getRange(row, 6).setValue(parseFloat(asset.currentValue) || 0);
        sheet.getRange(row, 7).setValue(asset.status);
        sheet.getRange(row, 8).setValue(asset.riskLevel);
        sheet.getRange(row, 9).setValue(asset.notes || "");
        sheet.getRange(row, 10).setValue(asset.tags || "");

        // Log valuation history if currentValue changed
        if (asset.logValuation) {
          ss.getSheetByName("ValuationHistory").appendRow([
            generateId("VAL"), asset.id, new Date(), parseFloat(asset.currentValue) || 0, asset.notes || ""
          ]);
        }
        logAudit("EDIT", "Assets", asset.id, "", asset.name);
        return { success: true };
      }
    }
    return { success: false, message: "Asset not found" };
  } catch(e) { return { success: false, message: e.toString() }; }
}

function deleteAsset(assetId) {
  try {
    const ss = getDB();
    const sheet = ss.getSheetByName("Assets");
    const data = sheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (data[i][0] === assetId) {
        sheet.getRange(i + 1, 7).setValue("Archived");
        logAudit("ARCHIVE", "Assets", assetId, "", "");
        return { success: true };
      }
    }
    return { success: false, message: "Not found" };
  } catch(e) { return { success: false, message: e.toString() }; }
}

function toggleFavorite(assetId) {
  try {
    const ss = getDB();
    const sheet = ss.getSheetByName("Assets");
    const data = sheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (data[i][0] === assetId) {
        const curr = data[i][10] === true || data[i][10] === "TRUE";
        sheet.getRange(i + 1, 11).setValue(!curr);
        return { success: true, favorite: !curr };
      }
    }
    return { success: false };
  } catch(e) { return { success: false }; }
}

function getAssetDetail(assetId) {
  try {
    const ss = getDB();
    const assetData = ss.getSheetByName("Assets").getDataRange().getValues();
    const txnData = ss.getSheetByName("Transactions").getDataRange().getValues().slice(1);
    const notesData = ss.getSheetByName("AssetNotes").getDataRange().getValues().slice(1);
    const valData = ss.getSheetByName("ValuationHistory").getDataRange().getValues().slice(1);
    const catData = ss.getSheetByName("AssetCategories").getDataRange().getValues().slice(1);

    let asset = null;
    for (let i = 1; i < assetData.length; i++) {
      if (assetData[i][0] === assetId) {
        const cat = catData.find(c => c[0] === assetData[i][2]);
        asset = {
          id: assetData[i][0], name: assetData[i][1],
          categoryId: assetData[i][2], categoryName: cat ? cat[1] : "Other",
          purchaseDate: assetData[i][3] ? new Date(assetData[i][3]).toISOString().split('T')[0] : "",
          purchaseValue: assetData[i][4], currentValue: assetData[i][5],
          status: assetData[i][6], riskLevel: assetData[i][7],
          notes: assetData[i][8], tags: assetData[i][9]
        };
        break;
      }
    }
    if (!asset) return { error: "Asset not found" };

    const transactions = txnData.filter(t => t[2] === assetId).map(t => ({
      id: t[0], date: new Date(t[1]).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}),
      type: t[4], amount: parseFloat(t[5]) || 0, fee: parseFloat(t[8]) || 0,
      description: t[10]
    })).sort((a,b) => new Date(b.date) - new Date(a.date));

    const notes = notesData.filter(n => n[1] === assetId).map(n => ({
      id: n[0], text: n[2], date: new Date(n[3]).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})
    })).sort((a,b) => new Date(b.date) - new Date(a.date));

    const valuations = valData.filter(v => v[1] === assetId).map(v => ({
      date: new Date(v[2]).toLocaleDateString('en-GB',{day:'2-digit',month:'short'}),
      value: parseFloat(v[3]) || 0
    })).sort((a,b) => new Date(a.date) - new Date(b.date));

    return { asset, transactions, notes, valuations };
  } catch(e) { return { error: e.toString() }; }
}

function addAssetNote(assetId, text) {
  try {
    const ss = getDB();
    ss.getSheetByName("AssetNotes").appendRow([generateId("NOTE"), assetId, text, new Date()]);
    return { success: true };
  } catch(e) { return { success: false, message: e.toString() }; }
}
