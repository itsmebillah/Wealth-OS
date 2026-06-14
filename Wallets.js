function getWalletsDetailed() {
  try {
    const ss = getDB();
    const walletData = ss.getSheetByName("Wallets").getDataRange().getValues().slice(1);
    const txnData = ss.getSheetByName("Transactions").getDataRange().getValues().slice(1);
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30*24*60*60*1000);

    return walletData.filter(w => w[7] === "Active").map(w => {
      const wid = w[0];

let balance = 0;
let inFlow = 0;
let outFlow = 0;

txnData
  .filter(t => t[3] === wid)
  .forEach(t => {
    const type = t[4];
    const amt = parseFloat(t[5]) || 0;
    const fee = parseFloat(t[8]) || 0;
    const txnDate = t[1] ? new Date(t[1]) : null;
    const isRecent = txnDate && txnDate >= thirtyDaysAgo;

    if (["Deposit","Income","Dividend","Interest","Profit","Asset Sale","Sell","Bonus Share"].includes(type)) {
      balance += amt - fee;
      if (isRecent) inFlow += amt;
    } else if (["Withdrawal","Expense","Buy","Asset Purchase","Maintenance Fee","Transfer"].includes(type)) {
      balance -= (amt + fee);
      if (isRecent) outFlow += amt;
    }
  });
            return {
        id: w[0], name: w[1], type: w[2],
        balance: balance, currency: w[4], notes: w[5],
        inFlow, outFlow
      };
    });
  } catch(e) { return { error: e.toString() }; }
}

function addWallet(wallet) {
  try {
    const ss = getDB();
    const id = generateId("WAL");
    ss.getSheetByName("Wallets").appendRow([
      id, wallet.name, wallet.type, parseFloat(wallet.balance) || 0,
      wallet.currency || "BDT", wallet.notes || "", new Date(), "Active"
    ]);
    logAudit("ADD", "Wallets", id, "", wallet.name);
    return { success: true, id: id };
  } catch(e) { return { success: false, message: e.toString() }; }
}

function updateWallet(wallet) {
  try {
    const ss = getDB();
    const sheet = ss.getSheetByName("Wallets");
    const data = sheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (data[i][0] === wallet.id) {
        sheet.getRange(i+1, 2).setValue(wallet.name);
        sheet.getRange(i+1, 3).setValue(wallet.type);
        sheet.getRange(i+1, 6).setValue(wallet.notes || "");
        return { success: true };
      }
    }
    return { success: false, message: "Not found" };
  } catch(e) { return { success: false, message: e.toString() }; }
}

function deleteWallet(walletId) {
  try {
    const ss = getDB();
    const sheet = ss.getSheetByName("Wallets");
    const data = sheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (data[i][0] === walletId) {
        sheet.getRange(i+1, 8).setValue("Archived");
        return { success: true };
      }
    }
    return { success: false };
  } catch(e) { return { success: false, message: e.toString() }; }
}
