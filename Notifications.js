function getNotifications() {
  try {
    const ss = getDB();
    const data = ss.getSheetByName("Notifications").getDataRange().getValues().slice(1);
    return data.map(n => ({
      id: n[0], type: n[1], category: n[1], title: n[2], message: n[3],
      dueDate: n[4] ? new Date(n[4]).toISOString().split('T')[0] : "",
      priority: n[5], readStatus: n[6],
      actionLabel: actionLabelForNotification_(n[1], n[2]),
      actionType: actionTypeForNotification_(n[1], n[2]),
      targetId: actionTargetForNotification_(n[1], n[2]),
      createdAt: n[7] ? new Date(n[7]).toLocaleDateString('en-GB',{day:'2-digit',month:'short'}) : ""
    })).sort((a,b) => new Date(a.dueDate||'2099-01-01') - new Date(b.dueDate||'2099-01-01'));
  } catch(e) { return { error: e.toString() }; }
}

function actionLabelForNotification_(category, title) {
  const text = String(category || "") + " " + String(title || "");
  if (/goal/i.test(text)) return "View Goal";
  if (/wallet|cash|balance/i.test(text)) return "Review Wallet";
  if (/deposit|maturity|asset/i.test(text)) return "Review Asset";
  if (/recurring/i.test(text)) return "Review Rule";
  return "Review";
}

function actionTypeForNotification_(category, title) {
  const text = String(category || "") + " " + String(title || "");
  if (/wallet|cash|balance|goal|recurring/i.test(text)) return "page";
  if (/deposit|maturity|asset/i.test(text)) return "page";
  return "page";
}

function actionTargetForNotification_(category, title) {
  const text = String(category || "") + " " + String(title || "");
  if (/wallet|cash|balance/i.test(text)) return "wallets";
  if (/goal/i.test(text)) return "goals";
  if (/recurring/i.test(text)) return "transactions";
  if (/deposit|maturity|asset/i.test(text)) return "assets";
  return "notifications";
}

function markNotificationRead(id) {
  try {
    const ss = getDB();
    const sheet = ss.getSheetByName("Notifications");
    const data = sheet.getDataRange().getValues();
    for (let i=1;i<data.length;i++){
      if (data[i][0]===id){ sheet.getRange(i+1,7).setValue("Read"); return {success:true}; }
    }
    return {success:false};
  } catch(e){ return {success:false}; }
}

function markAllRead() {
  try {
    const ss = getDB();
    const sheet = ss.getSheetByName("Notifications");
    const data = sheet.getDataRange().getValues();
    for (let i=1;i<data.length;i++){
      if (data[i][6]==="Unread") sheet.getRange(i+1,7).setValue("Read");
    }
    return {success:true};
  } catch(e){ return {success:false}; }
}

function deleteNotification(id) {
  try {
    const ss = getDB();
    const sheet = ss.getSheetByName("Notifications");
    const data = sheet.getDataRange().getValues();
    for (let i=1;i<data.length;i++){
      if (data[i][0]===id){ sheet.deleteRow(i+1); return {success:true}; }
    }
    return {success:false};
  } catch(e){ return {success:false}; }
}

// Auto-generate notifications based on goals, recurring rules, valuations
function generateSmartNotifications() {
  try {
    const ss = getDB();
    const notifSheet = ss.getSheetByName("Notifications");
    const existing = notifSheet.getDataRange().getValues().slice(1);
    const existingKeys = new Set(existing.map(n => n[1]+"|"+n[2]));

    let created = 0;
    const now = new Date();

    function addNotif(type, title, message, dueDate, priority) {
      const key = type+"|"+title;
      if (existingKeys.has(key)) return;
      notifSheet.appendRow([generateId("NOTIF"), type, title, message, dueDate, priority, "Unread", new Date()]);
      created++;
    }

    const walletSheet = ss.getSheetByName("Wallets");
    if (walletSheet) {
      const wallets = walletSheet.getDataRange().getValues().slice(1);
      let totalCash = 0;
      wallets.forEach(w => {
        if (w[7] !== "Active") return;
        const balance = parseFloat(w[3]) || 0;
        totalCash += balance;
        if (balance < 0) {
          addNotif("Critical", w[1] + " Negative Balance",
            `${w[1]} balance is ${balance.toFixed(2)} ${w[4] || "BDT"}`,
            now, "Critical");
        }
      });
      if (wallets.length && totalCash >= 0 && totalCash < 10000) {
        addNotif("Due", "Cash Balance Running Low",
          `Available cash across active wallets is ${totalCash.toFixed(2)} BDT`,
          now, "Medium");
      }
    }

    // Recurring rules due soon (within 7 days)
    const rules = ss.getSheetByName("RecurringRules").getDataRange().getValues().slice(1);
    rules.forEach(r => {
      if (r[12] !== "Active") return;
      const nextRun = new Date(r[11]);
      const daysUntil = Math.ceil((nextRun - now) / (1000*60*60*24));
      if (daysUntil >= 0 && daysUntil <= 7) {
        addNotif("Due", r[1] + " Due Soon",
          `${r[1]} (৳${r[5]}) is due on ${Utilities.formatDate(nextRun,Session.getScriptTimeZone(),"dd MMM yyyy")}`,
          nextRun, daysUntil <= 2 ? "High" : "Medium");
      }
    });

    // Goal deadlines approaching (within 30 days, not completed)
    const goals = ss.getSheetByName("Goals").getDataRange().getValues().slice(1);
    goals.forEach(g => {
      if (g[7] === "Completed" || (parseFloat(g[2]) > 0 && parseFloat(g[3]) >= parseFloat(g[2]))) {
        addNotif("Milestone", g[1] + " Goal Completed",
          `${g[1]} has reached its target amount`,
          now, "Low");
        return;
      }
      const target = new Date(g[4]);
      const daysUntil = Math.ceil((target - now) / (1000*60*60*24));
      if (daysUntil >= 0 && daysUntil <= 30) {
        const pct = g[2]>0 ? Math.round((g[3]/g[2])*100) : 0;
        addNotif(daysUntil <= 7 ? "Critical" : "Due", g[1] + " Deadline Approaching",
          `${g[1]} is ${pct}% complete with ${daysUntil} days remaining`,
          target, daysUntil <= 7 ? "Critical" : "Medium");
      }
    });

    const assetSheet = ss.getSheetByName("Assets");
    if (assetSheet) {
      const assets = assetSheet.getDataRange().getValues().slice(1);
      assets.forEach(a => {
        const name = String(a[1] || "");
        const status = String(a[6] || "");
        if (/fixed deposit/i.test(name) && status === "Matured") {
          addNotif("Milestone", name + " Has Matured",
            "Fixed deposit status is marked Matured",
            now, "Low");
        }
      });
    }

    return { success:true, created: created };
  } catch(e) { return { success:false, message: e.toString() }; }
}
