function getGoals() {
  try {
    const ss = getDB();
    const data = ss.getSheetByName("Goals").getDataRange().getValues().slice(1);
    return data.map(g => ({
      id: g[0], name: g[1],
      target: parseFloat(g[2]) || 0,
      current: parseFloat(g[3]) || 0,
      targetDate: g[4] ? new Date(g[4]).toISOString().split('T')[0] : "",
      priority: g[5], notes: g[6], status: g[7],
      pct: g[2] > 0 ? Math.min(100, Math.round((g[3]/g[2])*100)) : 0
    }));
  } catch(e) { return { error: e.toString() }; }
}

function addGoal(goal) {
  try {
    const ss = getDB();
    const id = generateId("GOAL");
    ss.getSheetByName("Goals").appendRow([
      id, goal.name, parseFloat(goal.target)||0, parseFloat(goal.current)||0,
      new Date(goal.targetDate), goal.priority || "Medium", goal.notes || "", "Active"
    ]);
    logAudit("ADD","Goals",id,"",goal.name);
    return { success: true, id: id };
  } catch(e) { return { success: false, message: e.toString() }; }
}

function updateGoal(goal) {
  try {
    const ss = getDB();
    const sheet = ss.getSheetByName("Goals");
    const data = sheet.getDataRange().getValues();
    for (let i=1;i<data.length;i++){
      if (data[i][0]===goal.id){
        const row=i+1;
        sheet.getRange(row,2).setValue(goal.name);
        sheet.getRange(row,3).setValue(parseFloat(goal.target)||0);
        sheet.getRange(row,4).setValue(parseFloat(goal.current)||0);
        sheet.getRange(row,5).setValue(new Date(goal.targetDate));
        sheet.getRange(row,6).setValue(goal.priority);
        sheet.getRange(row,7).setValue(goal.notes||"");
        const status = (parseFloat(goal.current) >= parseFloat(goal.target) && parseFloat(goal.target)>0) ? "Completed" : "Active";
        sheet.getRange(row,8).setValue(status);
        return { success: true };
      }
    }
    return { success: false, message: "Not found" };
  } catch(e) { return { success: false, message: e.toString() }; }
}

function deleteGoal(goalId) {
  try {
    const ss = getDB();
    const sheet = ss.getSheetByName("Goals");
    const data = sheet.getDataRange().getValues();
    for (let i=1;i<data.length;i++){
      if (data[i][0]===goalId){ sheet.deleteRow(i+1); return {success:true}; }
    }
    return { success:false };
  } catch(e){ return {success:false, message:e.toString()}; }
}

function addToGoal(goalId, amount) {
  try {
    const ss = getDB();
    const sheet = ss.getSheetByName("Goals");
    const data = sheet.getDataRange().getValues();
    for (let i=1;i<data.length;i++){
      if (data[i][0]===goalId){
        const row=i+1;
        let curr = (parseFloat(data[i][3])||0) + (parseFloat(amount)||0);
        sheet.getRange(row,4).setValue(curr);
        const target = parseFloat(data[i][2])||0;
        if (curr >= target && target>0) sheet.getRange(row,8).setValue("Completed");
        return { success: true, newCurrent: curr };
      }
    }
    return { success:false };
  } catch(e){ return {success:false, message:e.toString()}; }
}