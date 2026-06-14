function getRecurringRules() {
  try {
    const ss = getDB();
    const data = ss.getSheetByName("RecurringRules").getDataRange().getValues().slice(1);
    const assetData = ss.getSheetByName("Assets").getDataRange().getValues().slice(1);
    const walletData = ss.getSheetByName("Wallets").getDataRange().getValues().slice(1);
    const assetMap = {}; assetData.forEach(a=>assetMap[a[0]]=a[1]);
    const walletMap = {}; walletData.forEach(w=>walletMap[w[0]]=w[1]);

    return data.map(r => ({
      id: r[0], name: r[1],
      assetId: r[2], assetName: assetMap[r[2]] || "—",
      walletId: r[3], walletName: walletMap[r[3]] || "—",
      type: r[4], amount: parseFloat(r[5])||0,
      frequency: r[6],
      startDate: r[7] ? new Date(r[7]).toISOString().split('T')[0] : "",
      endDate: r[8] ? new Date(r[8]).toISOString().split('T')[0] : "",
      autoGenerate: r[9]===true || r[9]==="TRUE",
      autoConfirm: r[10]===true || r[10]==="TRUE",
      nextRunDate: r[11] ? new Date(r[11]).toISOString().split('T')[0] : "",
      status: r[12]
    }));
  } catch(e){ return {error:e.toString()}; }
}

function addRecurringRule(rule) {
  try {
    const ss = getDB();
    const id = generateId("RULE");
    ss.getSheetByName("RecurringRules").appendRow([
      id, rule.name, rule.assetId||"", rule.walletId,
      rule.type, parseFloat(rule.amount)||0, rule.frequency,
      new Date(rule.startDate), rule.endDate?new Date(rule.endDate):"",
      rule.autoGenerate, rule.autoConfirm,
      new Date(rule.startDate), "Active"
    ]);
    logAudit("ADD","RecurringRules",id,"",rule.name);
    return { success:true, id:id };
  } catch(e){ return {success:false, message:e.toString()}; }
}

function toggleRuleStatus(ruleId) {
  try {
    const ss = getDB();
    const sheet = ss.getSheetByName("RecurringRules");
    const data = sheet.getDataRange().getValues();
    for (let i=1;i<data.length;i++){
      if (data[i][0]===ruleId){
        const newStatus = data[i][12]==="Active" ? "Paused" : "Active";
        sheet.getRange(i+1,13).setValue(newStatus);
        return { success:true, status:newStatus };
      }
    }
    return { success:false };
  } catch(e){ return {success:false}; }
}

function deleteRecurringRule(ruleId) {
  try {
    const ss = getDB();
    const sheet = ss.getSheetByName("RecurringRules");
    const data = sheet.getDataRange().getValues();
    for (let i=1;i<data.length;i++){
      if (data[i][0]===ruleId){ sheet.deleteRow(i+1); return {success:true}; }
    }
    return {success:false};
  } catch(e){ return {success:false, message:e.toString()}; }
}

function addFrequencyDays(date, freq) {
  const d = new Date(date);
  switch(freq) {
    case "Daily": d.setDate(d.getDate()+1); break;
    case "Weekly": d.setDate(d.getDate()+7); break;
    case "Monthly": d.setMonth(d.getMonth()+1); break;
    case "Quarterly": d.setMonth(d.getMonth()+3); break;
    case "Yearly": d.setFullYear(d.getFullYear()+1); break;
  }
  return d;
}

// Run this manually OR set a time-driven trigger (daily)
function runRecurringAutomation() {
  try {
    const ss = getDB();
    const sheet = ss.getSheetByName("RecurringRules");
    const data = sheet.getDataRange().getValues();
    const now = new Date(); now.setHours(0,0,0,0);
    let generated = 0;

    for (let i=1;i<data.length;i++){
      const r = data[i];
      if (r[12] !== "Active") continue;
      let nextRun = new Date(r[11]);
      const endDate = r[8] ? new Date(r[8]) : null;

      while (nextRun <= now && (!endDate || nextRun <= endDate)) {
        if (r[9] === true || r[9] === "TRUE") { // auto generate
          addTransactionInternal({
            transactionDate: Utilities.formatDate(nextRun, Session.getScriptTimeZone(), "yyyy-MM-dd"),
            assetId: r[2] || "", walletId: r[3],
            transactionType: r[4], amount: r[5],
            fee: 0, tax: 0,
            description: "Auto: " + r[1], referenceNo: r[0]
          });
          generated++;
        }
        nextRun = addFrequencyDays(nextRun, r[6]);
      }
      if (endDate && nextRun > endDate) {
        sheet.getRange(i+1,13).setValue("Completed");
      }
      sheet.getRange(i+1,12).setValue(nextRun);
    }
    return { success:true, generated: generated };
  } catch(e){ return {success:false, message:e.toString()}; }
}