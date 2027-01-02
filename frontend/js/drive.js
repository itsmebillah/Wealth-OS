/* Documents in the user's own Google Drive. Only metadata is stored by us.
   The access token lives in memory only; there is no refresh token. */
(function () {
  const SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const API = 'https://www.googleapis.com/drive/v3';
  const clientId = (window.WEALTH_OS_CONFIG || {}).googleClientId;
  if (!clientId) return;
  let token = '', expires = 0, email = '', box;
  const db = () => window.wealthSupabase.client.from('drive_documents');
  const say = (m, t) => toast(m, t || 'error');

  function loadGis() {
    if (document.getElementById('gis')) return;
    const s = document.createElement('script');
    s.id = 'gis'; s.src = 'https://accounts.google.com/gsi/client';
    document.head.appendChild(s);
  }
  async function call(url, opts = {}) {
    if (!token || Date.now() > expires) { token = ''; render(); throw new Error('Connect Google Drive again.'); }
    const r = await fetch(url, { ...opts, headers: { ...opts.headers, Authorization: 'Bearer ' + token } });
    if (r.ok) return r;
    const text = await r.text();
    if (r.status === 401) { token = ''; render(); throw new Error('Connect Google Drive again.'); }
    if (/storageQuota/i.test(text)) throw new Error('Your Google Drive is full.');
    const err = new Error(r.status === 404 ? 'File not found in this Google account.' : 'Google Drive request failed.');
    err.status = r.status; throw err;
  }
  function connect() {
    if (!window.google?.accounts) return say('Google is still loading. Try again.', 'info');
    google.accounts.oauth2.initTokenClient({
      client_id: clientId, scope: SCOPE, prompt: 'select_account',
      callback: async (res) => {
        if (res.error) return say('Google Drive was not connected.');
        token = res.access_token; expires = Date.now() + (res.expires_in - 60) * 1000;
        try { email = (await (await call(API + '/about?fields=user')).json()).user.emailAddress; } catch (e) { say(e.message); }
        render();
      },
      error_callback: () => say('Google sign-in was closed or blocked.')
    }).requestAccessToken();
  }
  async function folderId() {
    const q = encodeURIComponent("name='Wealth OS' and mimeType='application/vnd.google-apps.folder' and trashed=false");
    const found = await (await call(`${API}/files?q=${q}&fields=files(id)`)).json();
    if (found.files.length) return found.files[0].id;
    const made = await call(API + '/files', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Wealth OS', mimeType: 'application/vnd.google-apps.folder' }) });
    return (await made.json()).id;
  }
  async function upload(file) {
    const start = await call('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: file.name, parents: [await folderId()] }) });
    const done = await (await call(start.headers.get('Location'), { method: 'PUT', body: file })).json();
    const saved = await db().insert({ drive_file_id: done.id, name: file.name, mime_type: file.type, size_bytes: file.size, owner_email: email });
    if (saved.error) { await trash(done.id); throw new Error('Could not save the file details.'); }
  }
  const trash = (id) => call(`${API}/files/${id}`, { method: 'PATCH',
    headers: { 'Content-Type': 'application/json' }, body: '{"trashed":true}' });
  async function download(row) {
    const blob = await (await call(`${API}/files/${row.drive_file_id}?alt=media`)).blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = row.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function remove(row) {
    if (!window.confirm('Move "' + row.name + '" to your Drive trash?')) return;
    try { await trash(row.drive_file_id); } catch (e) { if (e.status !== 404) throw e; }
    const r = await db().delete().eq('id', row.id);
    if (r.error) throw new Error('Could not remove the record.');
    render();
  }
  function button(parent, label, fn) {
    const b = document.createElement('button');
    b.className = 'btn-secondary btn-sm'; b.textContent = label; b.style.margin = '4px 8px 4px 0';
    b.onclick = async () => {
      b.disabled = true;
      try { await fn(); } catch (e) { say(e.message); }
      b.disabled = false;
    };
    parent.appendChild(b);
  }
  function line(text) {
    const d = document.createElement('div');
    d.className = 'settings-copy'; d.textContent = text;
    return box.appendChild(d);
  }
  let drawing = 0;
  async function render() {
    const turn = ++drawing;
    const res = await db().select('*').order('created_at', { ascending: false });
    if (turn !== drawing) return;
    box.textContent = '';
    const title = line('My Google Drive'); title.className = 'panel-title';
    if (/; wv\)/.test(navigator.userAgent)) line('Google sign-in does not work inside this app yet. Open Wealth OS in your browser.');
    else if (!token) button(box, 'Connect Google Drive', connect);
    else {
      line('Connected: ' + email);
      const input = document.createElement('input');
      input.type = 'file'; input.hidden = true;
      input.onchange = async () => {
        if (!input.files[0]) return;
        say('Uploading…', 'info');
        try { await upload(input.files[0]); say('Uploaded', 'success'); } catch (e) { say(e.message); }
        render();
      };
      box.appendChild(input);
      button(box, 'Upload to Drive', () => input.click());
      button(box, 'Disconnect', () => google.accounts.oauth2.revoke(token, () => { token = ''; render(); }));
    }
    if (res.error) return void line('Could not load your Drive files.');
    res.data.forEach((row) => {
      const item = line(row.name + ' · ' + (row.owner_email || ''));
      item.style.cssText = 'margin-top:12px;overflow-wrap:anywhere;';
      if (!token) return;
      const actions = box.appendChild(document.createElement('div'));
      button(actions, 'Open', () => { window.open(`https://drive.google.com/file/d/${row.drive_file_id}/view`, '_blank', 'noopener'); });
      button(actions, 'Download', () => download(row));
      button(actions, 'Delete', () => remove(row));
    });
  }
  const original = window.loadDocumentsPage;
  window.loadDocumentsPage = async function () {
    loadGis();
    if (!box) {
      box = document.createElement('div');
      box.style.marginTop = '24px';
      document.getElementById('page-documents').appendChild(box);
      const old = document.querySelector('#page-documents [onclick="openDocumentUpload()"]');
      if (old) old.style.display = 'none';
    }
    await Promise.all([original(), render()]);
  };
})();
