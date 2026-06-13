// ─── UTILITIES ───────────────────────────────────────────
function hashString(str) {
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    str,
    Utilities.Charset.UTF_8
  );
  return bytes.map(b => ('0' + (b & 0xFF).toString(16)).slice(-2)).join('');
}

function getDB() {
  const id = PropertiesService.getScriptProperties().getProperty("DB_ID");
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}

function generateId(prefix) {
  return prefix + "_" + new Date().getTime() + "_" + Math.floor(Math.random() * 1000);
}

// ─── CREATE DEFAULT USER ──────────────────────────────────
function createDefaultUser() {
  const ss = getDB();
  const sheet = ss.getSheetByName("Users");
  
  const defaultPassword = "1234";
  const defaultPin = "1234";
  const name = "Masum";
  
  const user = [
    generateId("USR"),
    name,
    hashString(defaultPassword),
    hashString(defaultPin),
    "",
    "dark",
    new Date(),
    "",
    "Active"
  ];
  
  sheet.appendRow(user);
  SpreadsheetApp.getUi().alert(
    "✅ User Created!\n\nPassword: " + defaultPassword + "\nPIN: " + defaultPin + "\n\nChange these after first login!"
  );
}

// ─── AUTH FUNCTIONS (called from frontend) ───────────────
function verifyPassword(password) {
  try {
    const ss = getDB();
    const sheet = ss.getSheetByName("Users");
    const data = sheet.getDataRange().getValues();
    
    for (let i = 1; i < data.length; i++) {
      if (data[i][8] === "Active" && data[i][2] === hashString(password)) {
        // Update last login
        sheet.getRange(i + 1, 8).setValue(new Date());
        return {
          success: true,
          userId: data[i][0],
          name: data[i][1],
          theme: data[i][5]
        };
      }
    }
    return { success: false, message: "Wrong password" };
  } catch(e) {
    return { success: false, message: e.toString() };
  }
}

function verifyPin(userId, pin) {
  try {
    const ss = getDB();
    const sheet = ss.getSheetByName("Users");
    const data = sheet.getDataRange().getValues();
    
    for (let i = 1; i < data.length; i++) {
      if (data[i][0] === userId && data[i][3] === hashString(pin)) {
        logAudit("LOGIN", "Users", userId, "", "");
        return { success: true };
      }
    }
    return { success: false, message: "Wrong PIN" };
  } catch(e) {
    return { success: false, message: e.toString() };
  }
}

function changePassword(userId, oldPass, newPass) {
  try {
    const ss = getDB();
    const sheet = ss.getSheetByName("Users");
    const data = sheet.getDataRange().getValues();
    
    for (let i = 1; i < data.length; i++) {
      if (data[i][0] === userId && data[i][2] === hashString(oldPass)) {
        sheet.getRange(i + 1, 3).setValue(hashString(newPass));
        logAudit("CHANGE_PASSWORD", "Users", userId, "***", "***");
        return { success: true };
      }
    }
    return { success: false, message: "Old password incorrect" };
  } catch(e) {
    return { success: false, message: e.toString() };
  }
}

function changePin(userId, oldPin, newPin) {
  try {
    const ss = getDB();
    const sheet = ss.getSheetByName("Users");
    const data = sheet.getDataRange().getValues();
    
    for (let i = 1; i < data.length; i++) {
      if (data[i][0] === userId && data[i][3] === hashString(oldPin)) {
        sheet.getRange(i + 1, 4).setValue(hashString(newPin));
        return { success: true };
      }
    }
    return { success: false, message: "Old PIN incorrect" };
  } catch(e) {
    return { success: false, message: e.toString() };
  }
}

function saveTheme(userId, theme) {
  try {
    const ss = getDB();
    const sheet = ss.getSheetByName("Users");
    const data = sheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (data[i][0] === userId) {
        sheet.getRange(i + 1, 6).setValue(theme);
        return { success: true };
      }
    }
    return { success: false };
  } catch(e) {
    return { success: false };
  }
}

// ─── AUDIT LOG ────────────────────────────────────────────
function logAudit(action, entity, entityId, oldVal, newVal) {
  try {
    const ss = getDB();
    const sheet = ss.getSheetByName("AuditLogs");
    sheet.appendRow([
      generateId("LOG"),
      new Date(),
      action,
      entity,
      entityId,
      oldVal,
      newVal,
      "Masum"
    ]);
  } catch(e) {}
}