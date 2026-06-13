function doGet(e) {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('Wealth OS')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function getCategories() {
  const ss = getDB();
  const data = ss.getSheetByName("AssetCategories").getDataRange().getValues();
  return data.slice(1).filter(r => r[5] === "Active").map(r => ({
    id: r[0], name: r[1], icon: r[2]
  }));
}

function getWallets() {
  const ss = getDB();
  const data = ss.getSheetByName("Wallets").getDataRange().getValues();
  return data.slice(1).filter(r => r[7] === "Active").map(r => ({
    id: r[0], name: r[1], type: r[2], balance: r[3], currency: r[4]
  }));
}