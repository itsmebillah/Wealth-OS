function setupWealthOS() {
  const ss = SpreadsheetApp.getActiveSpreadsheet() || 
             SpreadsheetApp.create("Wealth OS Database");
  
  const sheets = {
    "Users": ["user_id","name","password_hash","pin_hash","email","theme","created_at","last_login","status"],
    "Wallets": ["wallet_id","wallet_name","wallet_type","current_balance","currency","notes","created_at","status"],
    "AssetCategories": ["category_id","category_name","icon","description","created_at","status"],
    "Assets": ["asset_id","asset_name","category_id","purchase_date","purchase_value","current_value","status","risk_level","notes","tags","favorite","created_at"],
    "Transactions": ["transaction_id","transaction_date","asset_id","wallet_id","transaction_type","amount","quantity","unit_price","fee","tax","description","reference_no","created_at"],
    "RecurringRules": ["rule_id","rule_name","asset_id","wallet_id","transaction_type","amount","frequency","start_date","end_date","auto_generate","auto_confirm","next_run_date","status"],
    "Goals": ["goal_id","goal_name","target_amount","current_amount","target_date","priority","notes","status"],
    "Documents": ["document_id","asset_id","document_name","document_type","google_drive_link","upload_date","notes"],
    "AssetNotes": ["note_id","asset_id","note_text","created_at"],
    "ValuationHistory": ["valuation_id","asset_id","valuation_date","asset_value","notes"],
    "Notifications": ["notification_id","notification_type","title","message","due_date","priority","read_status","created_at"],
    "AuditLogs": ["log_id","event_time","action","entity","entity_id","old_value","new_value","user"]
  };

  for (const [name, headers] of Object.entries(sheets)) {
    let sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
    }
    sheet.clearContents();
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length)
      .setBackground("#4F46E5")
      .setFontColor("#FFFFFF")
      .setFontWeight("bold");
    sheet.setFrozenRows(1);
  }

  // Seed default categories
  const catSheet = ss.getSheetByName("AssetCategories");
  const categories = [
    ["CAT001","Stocks","📈","Stock market investments",new Date(),"Active"],
    ["CAT002","DPS","🏦","Deposit Pension Scheme",new Date(),"Active"],
    ["CAT003","FDR","💳","Fixed Deposit Receipt",new Date(),"Active"],
    ["CAT004","Savings","💰","Savings account",new Date(),"Active"],
    ["CAT005","Gold","🪙","Gold investments",new Date(),"Active"],
    ["CAT006","Land","🏗️","Land & property",new Date(),"Active"],
    ["CAT007","Livestock","🐄","Livestock & animals",new Date(),"Active"],
    ["CAT008","Business","💼","Business investments",new Date(),"Active"],
    ["CAT009","Crypto","₿","Cryptocurrency",new Date(),"Active"],
    ["CAT010","Cash","💵","Cash holdings",new Date(),"Active"],
    ["CAT011","Custom","⭐","Custom assets",new Date(),"Active"]
  ];
  if (catSheet.getLastRow() < 2) {
    catSheet.getRange(2, 1, categories.length, 6).setValues(categories);
  }

  // Seed default wallets
  const walletSheet = ss.getSheetByName("Wallets");
  const wallets = [
    ["W001","Cash","Cash",0,"BDT","Physical cash",new Date(),"Active"],
    ["W002","Bank Account","Bank",0,"BDT","Primary bank",new Date(),"Active"],
    ["W003","Broker Account","Broker",0,"BDT","Stock broker",new Date(),"Active"],
    ["W004","bKash","MFS",0,"BDT","bKash wallet",new Date(),"Active"],
    ["W005","Nagad","MFS",0,"BDT","Nagad wallet",new Date(),"Active"]
  ];
  if (walletSheet.getLastRow() < 2) {
    walletSheet.getRange(2, 1, wallets.length, 8).setValues(wallets);
  }

  // Store spreadsheet ID in Script Properties
  PropertiesService.getScriptProperties().setProperty("DB_ID", ss.getId());

  SpreadsheetApp.getUi().alert("✅ Wealth OS Setup Complete!\n\nSpreadsheet ID saved.\nNow run createDefaultUser() to create your login.");
}