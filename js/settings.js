// settings (owner), and starting the app
// Classic script, not a module: the files share one global scope and load in order (see index.html).

// ---------- settings (owner) ----------
const SET_GROUPS = [['set_space', ['keep_convs', 'tmp_days', 'orphan_days', 'quota_mb', 'max_upload_mb']],
                    ['set_quota', ['gate_5h', 'gate_week']], ['set_work', ['timeout_min', 'web_search']]];
function renderAccount(account, gate) {
  const box = $('acctBox');
  const wins = ['primary', 'secondary'].filter(k => account[k]?.used != null);
  box.replaceChildren(...(wins.length ? wins.map(k => {
    const w = account[k], g = gate[k];
    const row = el('div');
    const head = el('div', 'acct__row');
    head.append(el('span', '', T('win_' + k)),
      el('span', '', `${w.used}%` + (w.resets_at ? ` · ${T('resets', when(w.resets_at))}` : '')));
    const m = el('div', 'meter' + (w.used >= g ? ' is-over' : ''));
    const bar = el('span'); bar.style.width = Math.min(100, w.used) + '%';
    const mark = el('i'); mark.style.left = `calc(${Math.min(100, g)}% - 1px)`; mark.title = T('gate_mark');
    m.append(bar, mark);
    row.append(head, m);
    return row;
  }) : [el('span', 'acct__empty', T('acct_empty'))]));
}
function renderSettings(j) {
  const form = $('settingsForm');
  form.replaceChildren();
  for (const [title, keys] of SET_GROUPS) {
    form.append(el('h3', '', T(title)));
    for (const k of keys) {
      const [label, unit, hint] = T('s_' + k), v = j.settings[k];
      const row = el('label', 'set-row'); row.dataset.key = k;
      const num = el('span', 'set-num');
      const inp = el('input');
      inp.name = k;
      if (typeof v === 'boolean') { inp.type = 'checkbox'; inp.checked = v; inp.setAttribute('role', 'switch'); }
      else { inp.type = 'number'; inp.inputMode = 'numeric'; inp.value = v; [inp.min, inp.max] = j.ranges[k]; }
      num.append(inp);
      if (unit) num.append(el('span', '', unit));
      row.append(el('span', '', label), num);
      if (hint) row.append(el('small', '', hint));
      form.append(row);
    }
  }
}
// usage (owner): the account's windows and who used how much, all in one place
function renderUsage(j) {
  renderAccount(j.account, j.gate);
  const ub = $('usageBox');
  if (!j.usage.length) return ub.replaceChildren(el('p', 'acct__empty', T('usage_empty')));
  const t = el('table', 'usage'), hr = el('tr');
  ['u_who', 'u_req', 'u_img', 'u_min'].forEach(c => hr.append(el('th', '', T(c))));
  t.append(hr);
  j.usage.forEach(p => { const tr = el('tr'); [p.name, p.requests, p.images, p.minutes].forEach(x => tr.append(el('td', '', String(x)))); t.append(tr); });
  ub.replaceChildren(t);
}
$('usageBtn').addEventListener('click', async () => {
  $('usageMsg').hidden = true;
  openDlg($('usageDlg'));
  const get = api('/api/admin/usage');
  try {
    if ($('acctBox').childElementCount) renderUsage(await get);
    else { const [j] = await Promise.all([get, loading($('acctBox'), skRows(2, 38), get), loading($('usageBox'), skRows(3, 36), get)]); renderUsage(j); }
  } catch { $('usageMsg').textContent = T('load_failed'); $('usageMsg').hidden = false; }
});
$('usageClose').addEventListener('click', () => closeDlg($('usageDlg')));
const settingsMsg = (key, cls) => { const m = $('settingsMsg'); m.textContent = key ? T(key) : ''; m.className = cls || ''; m.hidden = !key; };
$('settingsBtn').addEventListener('click', async () => {
  settingsMsg('');
  openDlg($('settingsDlg'));
  const form = $('settingsForm');
  try {
    const get = api('/api/admin/settings');
    renderSettings(await (form.childElementCount ? get : loading(form, skRows(6, 62), get)));
  } catch { settingsMsg('load_failed', 'is-bad'); }
});
$('settingsClose').addEventListener('click', () => closeDlg($('settingsDlg')));
$('settingsForm').addEventListener('input', () => settingsMsg(''));
$('settingsForm').addEventListener('submit', async e => {
  e.preventDefault();
  const body = {};
  $('settingsForm').querySelectorAll('input').forEach(i => { body[i.name] = i.type === 'checkbox' ? i.checked : Number(i.value); });
  $('settingsForm').querySelectorAll('.set-row').forEach(r => r.classList.remove('is-bad'));
  $('settingsSave').disabled = true;
  try {
    renderSettings(await api('/api/admin/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }));
    settingsMsg('settings_saved', 'is-ok');
  } catch (err) {
    (err.body?.keys || []).forEach(k => $('settingsForm').querySelector(`[data-key="${k}"]`)?.classList.add('is-bad'));
    settingsMsg(err.body?.keys ? 'settings_bad' : 'failed_retry', 'is-bad');
  } finally { $('settingsSave').disabled = false; }
});

$('membersBtn').addEventListener('click', () => {
  $('membersMain').hidden = false; $('inviteBox').hidden = true; $('addError').hidden = true;
  openDlg($('membersDlg'));
  loadMembers();
});
$('membersClose').addEventListener('click', () => closeDlg($('membersDlg')));
$('addForm').addEventListener('submit', async e => {
  e.preventDefault();
  const id = $('addId').value.trim().toLowerCase(), name = $('addName').value.trim();
  $('addBtn').disabled = true;
  if (await invite(id, name, true)) { $('addId').value = ''; $('addName').value = ''; }
  $('addBtn').disabled = false;
});
$('inviteShare').hidden = !navigator.share;
$('inviteShare').addEventListener('click', () => navigator.share({ text: $('inviteFor').textContent, url: $('inviteLink').value }).catch(() => {}));
$('inviteCopy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('inviteLink').value); } catch { $('inviteLink').select(); return; }
  $('inviteCopy').textContent = T('copied');
  setTimeout(() => { $('inviteCopy').textContent = T('copy'); }, 1600);
});
$('inviteDone').addEventListener('click', () => {
  $('inviteBox').hidden = true; $('membersMain').hidden = false;
  replay($('membersMain'), 'step-in');
  loadMembers();
});


function startApp() {
  api('/api/me').then(j => {
    $('hi').textContent = T('hi', j.name);
    $('accountTitle').textContent = T('account_of', j.name);
    $('usageBtn').hidden = $('membersBtn').hidden = $('settingsBtn').hidden = !j.owner;
    applyBot(j.bot);
    if (!themeSaving) { themeSaved = j.theme || 'slate'; applyTheme(themeSaved); }  // the server's copy, unless a pick is being saved
  }).catch(() => {});
  loadSkills();
  resyncPush();
  loading(thread, chatSk, poll());
  if (wide.matches) openPast(false, true);
}

// poll() keeps itself going while the page is on screen; a reply that lands while it's hidden arrives as a push
// (account.js). Coming back to the page, to the window, or onto the network checks at once.
addEventListener('online', () => { if (KEY && !document.hidden) poll(); });
addEventListener('focus', () => { if (KEY) poll(); });
// leaving the page says so at once: "in use" otherwise lingers for the 8 s after the last poll, and a quick
// reply that lands in that gap would send no push (keepalive lets it out while the page is going away)
const away = () => { if (KEY) fetch('/api/away', { method: 'POST', keepalive: true, headers: { 'X-Key': KEY } }).catch(() => {}); };
document.addEventListener('visibilitychange', () => { if (!KEY) return; if (document.hidden) away(); else poll(); });
addEventListener('pagehide', away);
addEventListener('blur', () => { if (!matchMedia('(pointer: coarse)').matches) away(); });  // a computer: they went to another window
// for offline use, whether or not notifications are on (sw.js); pushes go through the same one
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
if (setupCode) showGate('setup');
else if (!KEY) showGate('login');
else startApp();
