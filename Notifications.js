function getNotifications() {
  try {
    const ss = getDB();
    const data = ss.getSheetByName("Notifications").getDataRange().getValues().slice(1);
    return data.map(n => ({
      id: n[0], type: n[1], title: n[2], message: n[3],
      dueDate: n[4] ? new Date(n[4]).toISOString().split('T')[0] : "",
      priority: n[5], readStatus: n[6],
      createdAt: n[7] ? new Date(n[7]).toLocaleDateString('en-GB',{day:'2-digit',month:'short'}) : ""
    })).sort((a,b) => new Date(a.dueDate||'2099-01-01') - new Date(b.dueDate||'2099-01-01'));
  } catch(e) { return { error: e.toString() }; }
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

    // Recurring rules due soon (within 7 days)
    const rules = ss.getSheetByName("RecurringRules").getDataRange().getValues().slice(1);
    rules.forEach(r => {
      if (r[12] !== "Active") return;
      const nextRun = new Date(r[11]);
      const daysUntil = Math.ceil((nextRun - now) / (1000*60*60*24));
      if (daysUntil >= 0 && daysUntil <= 7) {
        addNotif("Recurring", r[1] + " Due Soon",
          `${r[1]} (৳${r[5]}) is due on ${Utilities.formatDate(nextRun,Session.getScriptTimeZone(),"dd MMM yyyy")}`,
          nextRun, daysUntil <= 2 ? "High" : "Medium");
      }
    });

    // Goal deadlines approaching (within 30 days, not completed)
    const goals = ss.getSheetByName("Goals").getDataRange().getValues().slice(1);
    goals.forEach(g => {
      if (g[7] === "Completed") return;
      const target = new Date(g[4]);
      const daysUntil = Math.ceil((target - now) / (1000*60*60*24));
      if (daysUntil >= 0 && daysUntil <= 30) {
        const pct = g[2]>0 ? Math.round((g[3]/g[2])*100) : 0;
        addNotif("Goal", g[1] + " Deadline Approaching",
          `${g[1]} is ${pct}% complete with ${daysUntil} days remaining`,
          target, daysUntil <= 7 ? "Critical" : "Medium");
      }
    });

    return { success:true, created: created };
  } catch(e) { return { success:false, message: e.toString() }; }
}