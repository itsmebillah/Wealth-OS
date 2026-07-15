function getDashboardData() {
  try {
    const ss = getDB();
    const now = new Date();
    const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const firstOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastOfLastMonth = new Date(now.getFullYear(), now.getMonth(), 0);

    // ── RAW DATA ──
    const txnData   = ss.getSheetByName("Transactions").getDataRange().getValues().slice(1);
    const assetData = ss.getSheetByName("Assets").getDataRange().getValues().slice(1);
    const walletData= ss.getSheetByName("Wallets").getDataRange().getValues().slice(1);
    const goalData  = ss.getSheetByName("Goals").getDataRange().getValues().slice(1);
    const notifData = ss.getSheetByName("Notifications").getDataRange().getValues().slice(1);
    const catData   = ss.getSheetByName("AssetCategories").getDataRange().getValues().slice(1);

    // ── WALLET BALANCES ──
    // Recalculate from transactions
    const walletMap = {};
    walletData.forEach(w => {
      walletMap[w[0]] = { name: w[1], type: w[2], balance: 0, currency: w[4] };
    });

    txnData.forEach(t => {
      const type   = t[4];
      const amount = parseFloat(t[5]) || 0;
      const fee    = parseFloat(t[8]) || 0;
      const wid    = t[3];
      if (!wid || !walletMap[wid]) return;

      if (["Deposit","Income","Dividend","Interest","Profit","Asset Sale","Sell"].includes(type)) {
        walletMap[wid].balance += amount - fee;
      } else if (["Withdrawal","Expense","Buy","Asset Purchase","Maintenance Fee"].includes(type)) {
        walletMap[wid].balance -= (amount + fee);
      } else if (type === "Transfer") {
        // handled separately via reference_no pairing — simple: deduct from source
        walletMap[wid].balance -= amount;
      }
    });

    // ── ASSET VALUES ──
    const assetMap = {};
    assetData.forEach(a => {
      const catId = a[2];
      const cat   = catData.find(c => c[0] === catId);
      assetMap[a[0]] = {
        id: a[0], name: a[1], category: cat ? cat[1] : "Other",
        purchaseValue: parseFloat(a[4]) || 0,
        currentValue:  parseFloat(a[5]) || 0,
        status: a[6]
      };
    });

    // Build per-asset realized P&L from transactions
    const assetPnl = {};
    txnData.forEach(t => {
      const aid    = t[2];
      const type   = t[4];
      const amount = parseFloat(t[5]) || 0;
      const fee    = parseFloat(t[8]) || 0;
      if (!aid) return;
      if (!assetPnl[aid]) assetPnl[aid] = { invested: 0, returned: 0, income: 0, expense: 0 };
      if (["Buy","Asset Purchase","Deposit"].includes(type))      assetPnl[aid].invested  += amount + fee;
      if (["Sell","Asset Sale"].includes(type))                    assetPnl[aid].returned  += amount - fee;
      if (["Dividend","Interest","Profit"].includes(type))         assetPnl[aid].income    += amount;
      if (["Expense","Maintenance Fee"].includes(type))            assetPnl[aid].expense   += amount;
    });

    // ── KPIs ──
    let totalPortfolio = 0, totalInvested = 0, passiveIncome = 0, totalWithdrawn = 0;
    const activeAssets = assetData.filter(a => a[6] !== "Archived");
    activeAssets.forEach(a => {
      totalPortfolio += parseFloat(a[5]) || 0;
    });
    Object.values(assetPnl).forEach(p => {
      totalInvested  += p.invested;
      const currPortfolio = activeAssets.reduce(
 (s,a)=>s+(parseFloat(a[5])||0),0
);

const totalProfit =
 currPortfolio +
 passiveIncome -
 totalInvested;
      passiveIncome  += p.income;
    });
    txnData.forEach(t => {
      if (t[4] === "Withdrawal") totalWithdrawn += parseFloat(t[5]) || 0;
    });

    const totalCash = Object.values(walletMap).reduce((s, w) => s + (w.balance || 0), 0);
const netWorth = totalPortfolio + totalCash;

const totalProfit = totalPortfolio + passiveIncome - totalInvested;

const roi = totalInvested > 0
  ? ((totalProfit / totalInvested) * 100)
  : 0;

    // ── MONTHLY COMPARISON ──
    function sumTxnInRange(types, from, to) {
      return txnData.filter(t => {
        const d = new Date(t[1]);
        return types.includes(t[4]) && d >= from && d <= to;
      }).reduce((s, t) => s + (parseFloat(t[5]) || 0), 0);
    }
    const thisMonthIncome  = sumTxnInRange(["Dividend","Interest","Profit","Income","Sell","Asset Sale"], firstOfMonth, now);
    const thisMonthExpense = sumTxnInRange(["Expense","Maintenance Fee","Buy","Asset Purchase"], firstOfMonth, now);
    const lastMonthIncome  = sumTxnInRange(["Dividend","Interest","Profit","Income","Sell","Asset Sale"], firstOfLastMonth, lastOfLastMonth);

    const monthlyGrowth = lastMonthIncome > 0 ? (((thisMonthIncome - lastMonthIncome) / lastMonthIncome) * 100).toFixed(1) : 0;

    // ── ASSET PERFORMANCE ──
    const assetPerf = activeAssets.map(a => {
      const pnl = assetPnl[a[0]] || { invested: 0, returned: 0, income: 0, expense: 0 };
      const curr = parseFloat(a[5]) || 0;
      const inv  = pnl.invested || parseFloat(a[4]) || 1;
      const profit = (curr + pnl.returned + pnl.income) - (inv + pnl.expense);
      const roi    = inv > 0 ? ((profit / inv) * 100) : 0;
      return { id: a[0], name: a[1], currentValue: curr, profit, rawROI: roi, roi, status: a[6] };
    });
    const performanceRanking = wealthAssetRanking.rankAssets(assetPerf, {
      topLimit: 5,
      bottomLimit: 5
    });

    // ── ALLOCATION ──
    const allocMap = {};
    activeAssets.forEach(a => {
      const catId = a[2];
      const cat   = catData.find(c => c[0] === catId);
      const label = cat ? cat[1] : "Other";
      allocMap[label] = (allocMap[label] || 0) + (parseFloat(a[5]) || 0);
    });

    // ── NET WORTH TREND (last 6 months) ──
    const trend = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const label = d.toLocaleString('default', { month: 'short', year: '2-digit' });
      // Simplified: cumulative invested up to that month
      const cumInv = txnData.filter(t => {
        return new Date(t[1]) <= new Date(d.getFullYear(), d.getMonth() + 1, 0) &&
               ["Buy","Asset Purchase","Deposit"].includes(t[4]);
      }).reduce((s, t) => s + (parseFloat(t[5]) || 0), 0);
      trend.push({ label, value: cumInv });
    }
    // Last point = current net worth
    if (trend.length) trend[trend.length - 1].value = netWorth;

    // ── INCOME vs EXPENSE (last 6 months) ──
    const incExpLabels = [];
    const incData = [], expData = [];
    for (let i = 5; i >= 0; i--) {
      const from = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const to   = new Date(now.getFullYear(), now.getMonth() - i + 1, 0);
      incExpLabels.push(from.toLocaleString('default', { month: 'short' }));
      incData.push(sumTxnInRange(["Dividend","Interest","Profit","Income"], from, to));
      expData.push(sumTxnInRange(["Expense","Maintenance Fee"], from, to));
    }

    // ── RECENT TRANSACTIONS (last 10) ──
    const recentTxn = txnData
      .filter(t => t[1])
      .sort((a, b) => new Date(b[1]) - new Date(a[1]))
      .slice(0, 10)
      .map(t => ({
        date: new Date(t[1]).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
        type: t[4], amount: parseFloat(t[5]) || 0,
        desc: t[10] || t[4],
        assetName: assetMap[t[2]] ? assetMap[t[2]].name : ""
      }));

    // ── GOALS ──
    const goalsProgress = goalData.filter(g => g[7] !== "Completed").map(g => ({
      name: g[1],
      target: parseFloat(g[2]) || 0,
      current: parseFloat(g[3]) || 0,
      targetDate: g[4] ? new Date(g[4]).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : "",
      pct: g[2] > 0 ? Math.min(100, Math.round((g[3] / g[2]) * 100)) : 0
    }));

    // ── NOTIFICATIONS ──
    const unreadNotif = notifData.filter(n => n[6] === "Unread").length;

    // ── WALLET LIST ──
    console.log(walletMap);
    const wallets = Object.values(walletMap).map(w => ({
      name: w.name, type: w.type,
      balance: w.balance,
      currency: w.currency
    }));

    return {
      kpi: {
        netWorth, totalPortfolio, totalCash,
        totalInvested,
totalProfit,
roi: roi.toFixed(1),
        passiveIncome, totalWithdrawn, monthlyGrowth
      },
      bestAsset: performanceRanking.best,
      worstAsset: performanceRanking.worst,
      topAssets: performanceRanking.top,
      worstAssets: performanceRanking.bottom,
      eligibleAssetCount: performanceRanking.eligibleCount,
      allocation:  allocMap,
      trend, incExpLabels, incData, expData,
      recentTxn, goalsProgress, wallets,
      unreadNotif,
      userName: Session.getActiveUser().getEmail().split('@')[0] || "User"
    };
  } catch(e) {
    return { error: e.toString() };
  }
}
