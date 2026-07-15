function getAnalyticsData(rangeDays) {
  try {
    const ss = getDB();
    const now = new Date();
    rangeDays = rangeDays || 180;
    const from = new Date(now.getTime() - rangeDays*24*60*60*1000);

    const txnData = ss.getSheetByName("Transactions").getDataRange().getValues().slice(1);
    const assetData = ss.getSheetByName("Assets").getDataRange().getValues().slice(1);
    const catData = ss.getSheetByName("AssetCategories").getDataRange().getValues().slice(1);
    const walletData = ss.getSheetByName("Wallets").getDataRange().getValues().slice(1);

    const catMap = {}; catData.forEach(c=>catMap[c[0]]=c[1]);
    const assetMap = {}; assetData.forEach(a=>assetMap[a[0]]={name:a[1], cat:catMap[a[2]]||"Other"});

    const filtered = txnData.filter(t => t[1] && new Date(t[1]) >= from);

    // ── ALLOCATION ──
    const alloc = {};
    assetData.filter(a=>a[6]!=='Archived').forEach(a=>{
      const c = catMap[a[2]]||"Other";
      alloc[c] = (alloc[c]||0) + (parseFloat(a[5])||0);
    });

    // ── CASH FLOW (monthly, last 6 months regardless of range) ──
    const months = [];
    for (let i=5;i>=0;i--){
      const d = new Date(now.getFullYear(), now.getMonth()-i, 1);
      const dEnd = new Date(now.getFullYear(), now.getMonth()-i+1, 0);
      const label = d.toLocaleString('default',{month:'short'});
      let inflow=0, outflow=0;
      txnData.forEach(t=>{
        const td = new Date(t[1]); if(td<d||td>dEnd) return;
        const amt = parseFloat(t[5])||0;
        const incTypes=['Deposit','Income','Dividend','Interest','Profit','Asset Sale','Sell','Bonus Share'];
        if(incTypes.includes(t[4])) inflow+=amt; else outflow+=amt;
      });
      months.push({label, inflow, outflow});
    }

    // ── INCOME BREAKDOWN ──
    const incomeTypes = ['Dividend','Interest','Profit','Income','Asset Sale','Sell'];
    const incomeBreak = {};
    filtered.forEach(t=>{
      if(incomeTypes.includes(t[4])) incomeBreak[t[4]] = (incomeBreak[t[4]]||0)+(parseFloat(t[5])||0);
    });

    // ── EXPENSE BREAKDOWN ──
    const expenseBreak = {};
    filtered.forEach(t=>{
      if(['Expense','Maintenance Fee','Buy','Asset Purchase'].includes(t[4])){
        const key = t[4]==='Expense' ? (t[10]||'Other Expense') : t[4];
        expenseBreak[key] = (expenseBreak[key]||0)+(parseFloat(t[5])||0)+(parseFloat(t[8])||0);
      }
    });

    // ── ASSET PERFORMANCE RANKING ──
    const assetPnl = {};
    txnData.forEach(t=>{
      const aid=t[2]; if(!aid) return;
      if(!assetPnl[aid]) assetPnl[aid]={invested:0,returned:0,income:0,expense:0};
      const amt=parseFloat(t[5])||0, fee=parseFloat(t[8])||0;
      if(['Buy','Asset Purchase'].includes(t[4])) assetPnl[aid].invested+=amt+fee;
      if(['Sell','Asset Sale'].includes(t[4])) assetPnl[aid].returned+=amt-fee;
      if(['Dividend','Interest','Profit'].includes(t[4])) assetPnl[aid].income+=amt;
      if(['Expense','Maintenance Fee'].includes(t[4])) assetPnl[aid].expense+=amt;
    });
    const performanceAssets = assetData.map(a=>{
      const pnl = assetPnl[a[0]]||{invested:0,returned:0,income:0,expense:0};
      const curr = parseFloat(a[5])||0;
      const inv = pnl.invested || parseFloat(a[4]) || 1;
      const profit = (curr+pnl.returned+pnl.income)-(inv+pnl.expense);
      const roi = inv>0 ? (profit/inv*100) : 0;
      return { id:a[0], name:a[1], category: catMap[a[2]]||"Other", value:curr, profit, rawROI:roi, roi, status:a[6] };
    });
    const ranking = wealthAssetRanking.rankAssets(performanceAssets, {
      topLimit: 10,
      bottomLimit: 0
    }).ranked;

    // ── WALLET RANKING ──
    const walletRank = walletData.filter(w=>w[7]==='Active').map(w=>({
      name:w[1], type:w[2], balance:parseFloat(w[3])||0
    })).sort((a,b)=>b.balance-a.balance);

    // ── HEALTH SCORE ──
    const totalCash = walletData.reduce((s,w)=>s+(parseFloat(w[3])||0),0);
    const totalPortfolio = Object.values(alloc).reduce((a,b)=>a+b,0);
    const netWorth = totalCash+totalPortfolio;
    const numCategories = Object.keys(alloc).length;
    const diversification = Math.min(100, numCategories*15); // up to ~6-7 categories = 100
    const liquidityRatio = netWorth>0 ? (totalCash/netWorth*100) : 0;
    const liquidity = Math.min(100, liquidityRatio*2.5);
    const cashReserveTarget = netWorth*0.15;
    const cashReserve = cashReserveTarget>0 ? Math.min(100,(totalCash/cashReserveTarget)*100) : 50;
    const totalProfit = ranking.reduce((s,a)=>s+a.profit,0);
    const profitability = totalProfit>=0 ? Math.min(100, 50+(totalProfit/Math.max(totalPortfolio,1))*100) : Math.max(0,50+(totalProfit/Math.max(totalPortfolio,1))*100);
    const growthTrend = months[5].inflow >= months[0].inflow ? 70 : 40;

    const healthScore = Math.round(
      diversification*0.25 + liquidity*0.20 + cashReserve*0.15 + profitability*0.25 + growthTrend*0.15
    );

    const recommendations = [];
    if (diversification < 60) recommendations.push("Diversify across more asset categories to reduce risk.");
    if (liquidityRatio < 10) recommendations.push("Cash reserve is low — consider keeping more liquid funds.");
    if (cashReserve < 50) recommendations.push("Build your cash reserve towards 15% of net worth.");
    if (totalProfit < 0) recommendations.push("Overall portfolio is in loss — review underperforming assets.");
    if (!recommendations.length) recommendations.push("Portfolio health looks good. Keep it up!");

    return {
      allocation: alloc,
      cashFlow: months,
      incomeBreak, expenseBreak,
      ranking, walletRank,
      health: {
        score: healthScore,
        diversification: Math.round(diversification),
        liquidity: Math.round(liquidity),
        cashReserve: Math.round(cashReserve),
        profitability: Math.round(profitability),
        growthTrend: Math.round(growthTrend),
        recommendations
      }
    };
  } catch(e) { return { error: e.toString() }; }
}
