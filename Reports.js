function generateMonthlyReport(year, month) {
  try {
    const ss = getDB();
    const from = new Date(year, month-1, 1);
    const to = new Date(year, month, 0, 23,59,59);

    const txnData = ss.getSheetByName("Transactions").getDataRange().getValues().slice(1);
    const assetData = ss.getSheetByName("Assets").getDataRange().getValues().slice(1);
    const goalData = ss.getSheetByName("Goals").getDataRange().getValues().slice(1);
    const catData = ss.getSheetByName("AssetCategories").getDataRange().getValues().slice(1);
    const assetMap = {}; assetData.forEach(a=>assetMap[a[0]]={name:a[1], cat:a[2], curr:parseFloat(a[5])||0, status:a[6]});
    const catMap = {}; catData.forEach(c=>catMap[c[0]]=c[1]);

    const periodTxns = txnData.filter(t => {
      const d = new Date(t[1]);
      return d >= from && d <= to;
    });

    let income=0, expense=0, passiveIncome=0, profit=0;
    const incTypes = ['Dividend','Interest','Profit','Income','Sell','Asset Sale'];
    const expTypes = ['Expense','Maintenance Fee'];
    const passiveTypes = ['Dividend','Interest','Profit'];

    periodTxns.forEach(t => {
      const amt = parseFloat(t[5])||0;
      if (incTypes.includes(t[4])) income += amt;
      if (expTypes.includes(t[4])) expense += amt;
      if (passiveTypes.includes(t[4])) passiveIncome += amt;
    });
    profit = income - expense;

    // Net worth at end of period
    const wallets = ss.getSheetByName("Wallets").getDataRange().getValues().slice(1);
    const totalCash = wallets.reduce((s,w)=>s+(parseFloat(w[3])||0),0);
    const totalPortfolio = assetData.filter(a=>a[6]!=='Archived').reduce((s,a)=>s+(parseFloat(a[5])||0),0);
    const netWorth = totalCash + totalPortfolio;

    // Top/Worst assets by activity in period
    const assetActivity = {};
    periodTxns.forEach(t=>{
      if(!t[2]) return;
      if(!assetActivity[t[2]]) assetActivity[t[2]] = {income:0, expense:0};
      const amt = parseFloat(t[5])||0;
      if(incTypes.includes(t[4])) assetActivity[t[2]].income += amt;
      if(expTypes.includes(t[4])) assetActivity[t[2]].expense += amt;
    });
    const assetSummary = Object.entries(assetActivity).map(([aid,v])=>({
      id: aid,
      name: assetMap[aid]?assetMap[aid].name:aid,
      status: assetMap[aid]?assetMap[aid].status:'',
      rawROI: null,
      profit: v.income - v.expense,
      net: v.income - v.expense
    }));
    const activityRanking = wealthAssetRanking.rankAssets(assetSummary, {
      topLimit: 5,
      bottomLimit: 5
    });

    // Goal progress
    const goals = goalData.map(g=>({
      name:g[1], current:parseFloat(g[3])||0, target:parseFloat(g[2])||0,
      pct: g[2]>0?Math.round((g[3]/g[2])*100):0
    }));

    return {
      period: Utilities.formatDate(from, Session.getScriptTimeZone(), "MMMM yyyy"),
      netWorth, income, expense, profit, passiveIncome,
      topAssets: activityRanking.top,
      worstAssets: activityRanking.bottom,
      goals,
      transactionCount: periodTxns.length
    };
  } catch(e) { return { error: e.toString() }; }
}

function exportFullBackupJSON() {
  try {
    const ss = getDB();
    const sheets = ["Users","Wallets","AssetCategories","Assets","Transactions","RecurringRules","Goals","Documents","AssetNotes","ValuationHistory","Notifications"];
    const backup = {};
    sheets.forEach(name => {
      const sheet = ss.getSheetByName(name);
      const data = sheet.getDataRange().getValues();
      const headers = data[0];
      backup[name] = data.slice(1).map(row => {
        const obj = {};
        headers.forEach((h,i) => obj[h] = row[i] instanceof Date ? row[i].toISOString() : row[i]);
        return obj;
      });
    });
    backup.exportDate = new Date().toISOString();

    // Remove password/pin hashes from export
    if (backup.Users) backup.Users.forEach(u => { delete u.password_hash; delete u.pin_hash; });

    return { success:true, data: JSON.stringify(backup, null, 2) };
  } catch(e) { return { success:false, message:e.toString() }; }
}

function exportTransactionsCSV() {
  try {
    const ss = getDB();
    const data = ss.getSheetByName("Transactions").getDataRange().getValues();
    const csv = data.map(row => row.map(cell => {
      if (cell instanceof Date) return Utilities.formatDate(cell, Session.getScriptTimeZone(), "yyyy-MM-dd");
      const s = String(cell).replace(/"/g,'""');
      return s.includes(',') ? `"${s}"` : s;
    }).join(',')).join('\n');
    return { success:true, data: csv };
  } catch(e) { return { success:false, message:e.toString() }; }
}
