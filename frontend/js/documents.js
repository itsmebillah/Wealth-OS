/* ════ DOCUMENTS PAGE ════ */
let _docsData = [];
const DOC_ICONS = {
  'Land Deed':'fa-file-signature',
  'FD Certificate':'fa-certificate',
  'Bank Statement':'fa-building-columns',
  'BO Statement':'fa-chart-line',
  'Tax Document':'fa-file-invoice-dollar',
  Receipt:'fa-receipt',
  Invoice:'fa-file-invoice',
  Contract:'fa-file-contract',
  Photo:'fa-image',
  PDF:'fa-file-pdf',
  Statement:'fa-file-lines',
  General:'fa-file'
};

async function loadDocumentsPage() {
  const grid = document.getElementById('docs-grid');
  if (grid) grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><i class="fa-solid fa-spinner fa-spin"></i>Loading documents...</div>`;
  try {
    _docsData = await window.wealthData.getDocuments();
    syncDocumentCategoryFilter();
    renderDocuments();
  } catch (error) {
    if (grid) grid.innerHTML = emptyStateHTML('fa-triangle-exclamation', 'Unable to load documents', error && error.message ? error.message : 'Please try again.', '', 'grid-column:1/-1;');
  }
}

function titleFromEntityType(type) {
  const labels = { asset: 'Asset', wallet: 'Wallet', goal: 'Goal', general: 'General' };
  return labels[type] || 'General';
}

function syncDocumentCategoryFilter() {
  const filter = document.getElementById('doc-category-filter');
  if (!filter) return;
  const current = filter.value;
  const categories = Array.from(new Set((_docsData || []).map(d => d.category).filter(Boolean))).sort();
  filter.innerHTML = '<option value="">All Categories</option>' + categories.map(category => `<option value="${escapeHTML(category)}">${escapeHTML(category)}</option>`).join('');
  filter.value = categories.includes(current) ? current : '';
}

function documentEntityLabel(doc) {
  if (!doc || doc.linkedEntityType === 'general') return 'General';
  return `${doc.linkedEntityLabel || titleFromEntityType(doc.linkedEntityType)} · ${titleFromEntityType(doc.linkedEntityType)}`;
}

function renderDocuments() {
  const search = (document.getElementById('doc-search')?.value || '').toLowerCase();
  const category = document.getElementById('doc-category-filter')?.value || '';
  let list = _docsData;
  if (category) list = list.filter(d => d.category === category);
  if (search) {
    list = list.filter(d => [
      d.title,
      d.category,
      d.linkedEntityLabel,
      d.fileName,
      d.notes
    ].some(value => String(value || '').toLowerCase().includes(search)));
  }

  if (!list.length) {
    document.getElementById('docs-grid').innerHTML = emptyStateHTML(
      'fa-folder-open',
      search || category ? 'No matching documents' : 'No documents yet',
      search || category ? 'Try a different search or category.' : 'Upload deeds, certificates, statements, tax files, and other important records.',
      search || category ? '' : '<button class="btn-primary btn-sm" onclick="openDocumentUpload()"><i class="fa-solid fa-upload"></i> Upload Document</button>',
      'grid-column:1/-1;'
    );
    return;
  }
  document.getElementById('docs-grid').innerHTML = list.map(d => `
    <div class="doc-card">
      <div class="doc-icon"><i class="fa-solid ${DOC_ICONS[d.category]||'fa-file'}"></i></div>
      <div class="doc-name">${escapeHTML(d.title)}</div>
      <div class="doc-meta">${escapeHTML(d.category)} · ${escapeHTML(d.uploadDate)}<br>${escapeHTML(documentEntityLabel(d))}</div>
      <div class="doc-actions">
        <button class="doc-link" onclick="viewDocument('${d.id}')">View</button>
        <button class="doc-link" onclick="downloadDocument('${d.id}')">Download</button>
        <button class="row-action-btn" title="Delete" onclick="removeDoc('${d.id}')"><i class="fa-solid fa-trash"></i></button>
      </div>
    </div>`).join('');
}

async function openDocumentUpload() {
  try {
    await prepareDocumentEntitySelects();
    document.getElementById('doc-title').value = '';
    document.getElementById('doc-file').value = '';
    document.getElementById('doc-type').value = 'General';
    document.getElementById('doc-entity-type').value = 'general';
    document.getElementById('doc-notes').value = '';
    document.getElementById('doc-upload-date').value = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    updateDocumentEntitySelect();
    openModal('modal-upload-doc');
  } catch (error) {
    toast(error && error.message ? error.message : 'Failed to prepare document upload', 'error');
  }
}

async function prepareDocumentEntitySelects() {
  if (!_assetsData.length) _assetsData = await window.wealthData.getAssets();
  if (!_wallets.length) await loadWalletsForSelects();
  if (!_goalsData.length) _goalsData = await window.wealthData.getGoals();
  const legacyAsset = document.getElementById('doc-asset');
  if (legacyAsset) {
    legacyAsset.innerHTML = '<option value="">&mdash; None &mdash;</option>' + _assetsData.map(asset => `<option value="${asset.id}">${escapeHTML(asset.name)}</option>`).join('');
  }
}

function updateDocumentEntitySelect() {
  const type = document.getElementById('doc-entity-type').value;
  const group = document.getElementById('doc-entity-group');
  const select = document.getElementById('doc-entity-id');
  group.style.display = type === 'general' ? 'none' : 'block';
  if (type === 'asset') {
    select.innerHTML = _assetsData.length
      ? _assetsData.map(asset => `<option value="${asset.id}">${escapeHTML(asset.name)}</option>`).join('')
      : '<option value="">No assets</option>';
  } else if (type === 'wallet') {
    select.innerHTML = _wallets.length
      ? _wallets.map(wallet => `<option value="${wallet.id}">${escapeHTML(wallet.name)}</option>`).join('')
      : '<option value="">No wallets</option>';
  } else if (type === 'goal') {
    select.innerHTML = _goalsData.length
      ? _goalsData.map(goal => `<option value="${goal.id}">${escapeHTML(goal.name)}</option>`).join('')
      : '<option value="">No goals</option>';
  } else {
    select.innerHTML = '';
  }
}

async function uploadDocFn() {
  const file = document.getElementById('doc-file').files[0];
  const entityType = document.getElementById('doc-entity-type').value;
  const entityId = entityType === 'general' ? '' : document.getElementById('doc-entity-id').value;
  const title = document.getElementById('doc-title').value.trim() || (file ? file.name : '');
  const payload = {
    title,
    category: document.getElementById('doc-type').value,
    linkedEntityType: entityType,
    linkedEntityId: entityId,
    notes: document.getElementById('doc-notes').value
  };
  if (!file) return toast('Choose a file to upload', 'error');
  if (!payload.title) return toast('Document title is required', 'error');
  if (entityType !== 'general' && !entityId) return toast(`Select a ${titleFromEntityType(entityType).toLowerCase()} to link`, 'error');

  const btn = document.getElementById('upload-doc-btn');
  btn.disabled = true;
  btn.textContent = 'Uploading...';
  try {
    const result = await window.wealthData.uploadDocument(file, payload);
    btn.disabled = false;
    btn.textContent = 'Upload';
    if (result.success) {
      toast('Document uploaded', 'success');
      closeModal('modal-upload-doc');
      await loadDocumentsPage();
    }
  } catch (error) {
    btn.disabled = false;
    btn.textContent = 'Upload';
    toast(error && error.message ? error.message : 'Upload failed', 'error');
  }
}

async function viewDocument(id) {
  try {
    const result = await window.wealthData.getDocumentUrl(id, false);
    window.open(result.url, '_blank', 'noopener');
  } catch (error) {
    toast(error && error.message ? error.message : 'Unable to open document', 'error');
  }
}

async function downloadDocument(id) {
  try {
    const doc = _docsData.find(item => item.id === id);
    const result = await window.wealthData.getDocumentUrl(id, true);
    const link = document.createElement('a');
    link.href = result.url;
    link.download = doc ? doc.fileName : 'document';
    document.body.appendChild(link);
    link.click();
    link.remove();
  } catch (error) {
    toast(error && error.message ? error.message : 'Unable to download document', 'error');
  }
}

async function removeDoc(id) {
  if (!confirm('Delete this document?')) return;
  try {
    const result = await window.wealthData.deleteDocument(id);
    if (result.success) {
      toast('Document deleted', 'success');
      await loadDocumentsPage();
    }
  } catch (error) {
    toast(error && error.message ? error.message : 'Delete failed', 'error');
  }
}

async function loadDocumentsPage() {
  const grid = document.getElementById('docs-grid');
  if (grid) grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><i class="fa-solid fa-spinner fa-spin"></i>Loading documents...</div>`;
  try {
    _docsData = await window.wealthData.getDocuments();
    syncDocumentCategoryFilter();
    renderDocuments();
  } catch (error) {
    if (grid) grid.innerHTML = emptyStateHTML('fa-triangle-exclamation', 'Unable to load documents', error && error.message ? error.message : 'Please try again.', '', 'grid-column:1/-1;');
  }
}

async function removeDoc(id) {
  if (!confirm('Delete this document?')) return;
  try {
    const result = await window.wealthData.deleteDocument(id);
    if (result.success) {
      toast('Document deleted', 'success');
      await loadDocumentsPage();
    }
  } catch (error) {
    toast(error && error.message ? error.message : 'Delete failed', 'error');
  }
}

async function uploadDocFn() {
  const file = document.getElementById('doc-file').files[0];
  const entityType = document.getElementById('doc-entity-type').value;
  const entityId = entityType === 'general' ? '' : document.getElementById('doc-entity-id').value;
  const title = document.getElementById('doc-title').value.trim() || (file ? file.name : '');
  const payload = {
    title,
    category: document.getElementById('doc-type').value,
    linkedEntityType: entityType,
    linkedEntityId: entityId,
    notes: document.getElementById('doc-notes').value
  };
  if (!file) return toast('Choose a file to upload', 'error');
  if (!payload.title) return toast('Document title is required', 'error');
  if (entityType !== 'general' && !entityId) return toast(`Select a ${titleFromEntityType(entityType).toLowerCase()} to link`, 'error');

  const btn = document.getElementById('upload-doc-btn');
  btn.disabled = true;
  btn.textContent = 'Uploading...';
  try {
    const result = await window.wealthData.uploadDocument(file, payload);
    btn.disabled = false;
    btn.textContent = 'Upload';
    if (result.success) {
      toast('Document uploaded', 'success');
      closeModal('modal-upload-doc');
      await loadDocumentsPage();
    }
  } catch (error) {
    btn.disabled = false;
    btn.textContent = 'Upload';
    toast(error && error.message ? error.message : 'Upload failed', 'error');
  }
}
