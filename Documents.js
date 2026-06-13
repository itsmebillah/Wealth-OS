function getDocuments() {
  try {
    const ss = getDB();
    const data = ss.getSheetByName("Documents").getDataRange().getValues().slice(1);
    const assetData = ss.getSheetByName("Assets").getDataRange().getValues().slice(1);
    const assetMap = {}; assetData.forEach(a=>assetMap[a[0]]=a[1]);

    return data.map(d => ({
      id: d[0], assetId: d[1], assetName: assetMap[d[1]] || "—",
      name: d[2], type: d[3], link: d[4],
      uploadDate: d[5] ? new Date(d[5]).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}) : "",
      notes: d[6]
    })).sort((a,b) => new Date(b.uploadDate) - new Date(a.uploadDate));
  } catch(e) { return { error: e.toString() }; }
}

// Upload file (base64) to Google Drive, save link in Sheet
function uploadDocument(fileData, fileName, mimeType, docType, assetId, notes) {
  try {
    const folderName = "Wealth OS Documents";
    let folder;
    const folders = DriveApp.getFoldersByName(folderName);
    folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(folderName);

    const decoded = Utilities.base64Decode(fileData);
    const blob = Utilities.newBlob(decoded, mimeType, fileName);
    const file = folder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

    const ss = getDB();
    const id = generateId("DOC");
    ss.getSheetByName("Documents").appendRow([
      id, assetId || "", fileName, docType, file.getUrl(), new Date(), notes || ""
    ]);
    logAudit("ADD","Documents",id,"",fileName);
    return { success:true, id:id, link: file.getUrl() };
  } catch(e) { return { success:false, message:e.toString() }; }
}

function deleteDocument(docId) {
  try {
    const ss = getDB();
    const sheet = ss.getSheetByName("Documents");
    const data = sheet.getDataRange().getValues();
    for (let i=1;i<data.length;i++){
      if (data[i][0]===docId){
        sheet.deleteRow(i+1);
        return {success:true};
      }
    }
    return {success:false};
  } catch(e){ return {success:false, message:e.toString()}; }
}