// sign-in, PIN, things to remember, and people (owner)
// Classic script, not a module: the files share one global scope and load in order (see index.html).

// ---------- sign in / set PIN ----------
const setupCode = (location.hash.match(/^#setup=([\w-]+)$/) || [])[1];
let person = null; // who was picked on the sign-in screen {id, name}
async function showGate(mode) {
  const setup = mode === 'setup';
  showEl($('gate'));
  $('gateError').hidden = true;
  if (!setup && !person) return choosePerson();
  $('people').hidden = true; $('gateForm').hidden = false;
  $('switchBtn').hidden = setup;
  $('gateHint').textContent = setup
    ? T('setup_hint')
    : T('pin_for', person.name);
  $('pin').autocomplete = setup ? 'new-password' : 'current-password';
  $('pin').placeholder = T(setup ? 'pin_set_ph' : 'pin_ph');
  $('pin2').hidden = !setup;
  $('gateBtn').textContent = T(setup ? 'finish_setup' : 'enter');
  $('pin').focus();
}
async function choosePerson() {
  $('gateForm').hidden = true;
  $('gateHint').textContent = T('who');
  const box = $('people');
  box.replaceChildren(); box.hidden = false;
  try {
    const { people } = await loading(box, () => [sk('', 'width:132px; height:142px; border-radius:20px'), sk('', 'width:132px; height:142px; border-radius:20px')],
      fetch('/api/people').then(r => r.json()));
    const saved = localStorage.getItem('helperUser');
    const pick = (p, tapped) => {
      person = p; localStorage.setItem('helperUser', p.id); showGate('login');
      if (tapped) replay($('gateForm'), 'step-in');
    };
    const remembered = people.find(p => p.id === saved);
    if (remembered || people.length === 1) return pick(remembered || people[0]);
    if (!people.length) { $('gateHint').textContent = T('no_people'); return; }
    const faces = ['#2e6b5a', '#b0553a', '#3d6a9e', '#7a5a9c', '#a07a1f', '#46808a'];
    people.forEach(p => {
      const b = el('button', 'person');
      b.type = 'button';
      const face = el('span', 'person__face', [...p.name.trim()][0]?.toUpperCase() || '?');
      face.setAttribute('aria-hidden', 'true');
      // a stable colour per account
      face.style.setProperty('--face', faces[[...p.id].reduce((h, ch) => h * 31 + ch.charCodeAt(0) >>> 0, 7) % faces.length]);
      b.append(face, el('span', 'person__name', p.name));
      b.addEventListener('click', () => pick(p, true));
      box.append(b);
    });
  } catch { $('gateHint').textContent = T('offline'); }
}
$('switchBtn').addEventListener('click', () => {
  person = null; localStorage.removeItem('helperUser'); $('pin').value = ''; showGate('login');
  replay($('people'), 'step-in');
});
function logout() {
  KEY = '';
  applyBot();
  localStorage.removeItem('helperToken');
  $('past').hidden = $('pastScrim').hidden = true;
  showGate('login');
}
$('gateForm').addEventListener('submit', async e => {
  e.preventDefault();
  const setup = !$('pin2').hidden, pin = $('pin').value.trim();
  const fail = msg => { $('gateError').textContent = msg; $('gateError').hidden = false; };
  if (!/^\d{6}$/.test(pin)) return fail(T('pin_format'));
  if (setup && pin !== $('pin2').value.trim()) return fail(T('pin_mismatch'));
  $('gateBtn').disabled = true;
  try {
    const r = await fetch(setup ? '/api/setup' : '/api/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(setup ? { invite: setupCode, pin } : { user: person.id, pin }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      if (setup && r.status === 403) { history.replaceState(null, '', '/'); }
      return fail(T(j.error) || T('failed_retry'));
    }
    KEY = j.token;
    localStorage.setItem('helperToken', KEY);
    if (j.user) localStorage.setItem('helperUser', j.user);
    history.replaceState(null, '', '/');
    $('pin').value = ''; $('pin2').value = '';
    hideEl($('gate'));
    startApp();
  } catch { fail(T('offline')); }
  finally { $('gateBtn').disabled = false; }
});

// ---------- change PIN ----------
const pinFail = msg => { $('pinError').textContent = msg; $('pinError').hidden = false; };
const showUsed = j => {
  $('usedLine').textContent = j.quota_mb ? T('used_of', size(j.used || 0), j.quota_mb) : T('used', size(j.used || 0));
  $('usedLine').hidden = false;
};
const size = b => b < 1e6 ? `${Math.max(1, Math.round(b / 1e3))} KB` : b < 1e9 ? `${(b / 1e6).toFixed(1)} MB` : `${(b / 1e9).toFixed(2)} GB`;
$('pinBtn').addEventListener('click', () => {
  openDlg($('accountDlg'));
  const req = api('/api/me'), waits = [req];
  $('usedLine').hidden = false;
  if (!$('usedLine').textContent) waits.push(loading($('usedLine'), () => [sk('', 'height:14px; width:9em; margin:3px auto')], req));
  Promise.all(waits).then(([j]) => showUsed(j)).catch(() => { if (!$('usedLine').textContent) $('usedLine').hidden = true; });
});
$('accountClose').addEventListener('click', () => closeDlg($('accountDlg')));
// a tap on the dimmed backdrop closes the menu (not the forms, so no typing is lost)
$('accountDlg').addEventListener('click', e => {
  // only a tap on the dialog itself (its backdrop): a key press clicks at 0,0, which reads as outside
  if (e.target !== e.currentTarget) return;
  const r = e.currentTarget.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeDlg(e.currentTarget);
});
// the account menu stays open underneath: closing what it opened, however it closes, comes back to the menu
$('pwBtn').addEventListener('click', () => {
  ['pinOld', 'pinNew', 'pinNew2'].forEach(id => { $(id).value = ''; });
  $('pinError').hidden = true;
  openDlg($('pwDlg'));
});
$('pinCancel').addEventListener('click', () => closeDlg($('pwDlg')));
$('logoutBtn').addEventListener('click', async () => {
  if (!await ask(T('logout_confirm'), { ok: T('logout'), danger: true })) return;
  try { await pushOff(); } catch {} // the next person on this device shouldn't get this person's notifications
  try { await api('/api/logout', { method: 'POST' }); } catch {}
  localStorage.removeItem('helperToken');
  location.reload(); // reload so nothing from this chat stays on screen
});
$('pinForm').addEventListener('submit', async e => {
  e.preventDefault();
  const old = $('pinOld').value.trim(), nw = $('pinNew').value.trim();
  if (!/^\d{6}$/.test(old)) return pinFail(T('pin_old_6'));
  if (!/^\d{6}$/.test(nw)) return pinFail(T('pin_new_6'));
  if (nw !== $('pinNew2').value.trim()) return pinFail(T('pin_new_mismatch'));
  $('pinSave').disabled = true;
  try {
    const r = await fetch('/api/pin', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Key': KEY },
      body: JSON.stringify({ old, new: nw }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return pinFail(T(j.error) || T('failed_retry'));
    KEY = j.token;
    localStorage.setItem('helperToken', KEY);
    closeDlg($('pwDlg'));
    tell(T('pin_changed'));
  } catch { pinFail(T('offline')); }
  finally { $('pinSave').disabled = false; }
});

// ---------- things to remember about me ----------
let promptLimit = 4000;
const promptCount = () => {
  const n = $('promptText').value.length;
  $('promptCount').textContent = T('prompt_count', n, promptLimit);
  $('promptCount').classList.toggle('is-over', n > promptLimit);
};
$('promptText').addEventListener('input', promptCount);
// ---------- people (owner only) ----------
async function loadMembers() {
  const list = $('memberList');
  try {
    const get = api('/api/admin/people');
    const { me, people } = await (list.childElementCount ? get : loading(list, skRows(3, 58), get));
    list.replaceChildren(...people.map(p => {
      const row = el('div', 'member'), text = el('div', 'member__text'), name = el('span', 'member__name', p.name);
      if (p.owner) name.append(el('span', 'member__badge', T('owner_badge')));
      text.append(name, el('span', 'member__meta', `${p.id} · ${p.joined ? T('devices_n', p.devices) : T('not_joined')}`));
      const acts = el('div', 'member__actions');
      const rename = el('button', 'tool', T('rename'));
      rename.type = 'button';
      rename.addEventListener('click', async () => {
        const n = ((await ask(T('rename_prompt', p.name), { input: p.name, ok: T('save') })) || '').trim();
        if (!n || n === p.name) return;
        try { await post('/api/admin/rename', { id: p.id, name: n }); loadMembers(); } catch { tell(T('failed_retry')); }
      });
      acts.append(rename);
      if (p.id !== me) { // re-inviting yourself would sign you out of this very page
        const again = el('button', 'tool', T('reinvite'));
        again.type = 'button';
        again.addEventListener('click', async () => { if (await ask(T('reinvite_confirm', p.name), { ok: T('reinvite'), danger: true })) invite(p.id, p.name, false); });
        acts.append(again);
      }
      row.append(text, acts);
      return row;
    }));
  } catch { list.replaceChildren(el('p', 'field-hint', T('load_failed'))); }
}
const post = (url, body) => api(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
async function invite(id, name, isNew) {
  const fail = msg => { $('addError').textContent = msg; $('addError').hidden = false; };
  $('addError').hidden = true;
  try {
    const { link } = await post('/api/admin/invite', { id, name, new: isNew, lang: LANG });
    $('inviteFor').textContent = T('invite_for', name);
    $('inviteLink').value = link;
    $('membersMain').hidden = true; $('inviteBox').hidden = false;
    replay($('inviteBox'), 'step-in');
    $('inviteCopy').focus();
    return true;
  } catch (e) {
    const err = e.body && e.body.error;
    if (isNew) fail(T(err === 'bad_id' || err === 'taken' ? err : 'failed_retry'));
    else tell(T('failed_retry'));
    return false;
  }
}
$('lbClose').addEventListener('click', () => closeDlg($('lightbox')));
$('lightbox').addEventListener('close', () => getSelection()?.removeAllRanges());

// ---------- notifications: Web Push, so a reply reaches the phone after they've left the page ----------
// iPhone only offers push to a site added to the Home Screen; elsewhere the browser asks for permission once.
const pushOK = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const iosTab = /iP(hone|ad|od)/.test(navigator.userAgent) && !navigator.standalone;
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let pushOn = false; // known before the tap, so the permission prompt can run inside the tap (Safari insists)
const postJSON = (url, body) => api(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const pushSub = async () => { const r = pushOK && await navigator.serviceWorker.getRegistration('/'); return r ? r.pushManager.getSubscription() : null; };

async function pushOff() {
  const s = await pushSub();
  if (!s) return;
  await postJSON('/api/push/unsubscribe', { endpoint: s.endpoint });
  await s.unsubscribe();
}

async function renderNotify(failed) {
  const hint = !pushOK ? T(iosTab ? 'notify_ios' : 'notify_unsupported')
    : Notification.permission === 'denied' ? T('notify_blocked') : failed ? T('notify_failed') : '';
  pushOn = pushOK && Notification.permission === 'granted' && !!(await pushSub());
  $('notifyState').textContent = hint && !pushOn ? '' : T(pushOn ? 'notify_on' : 'notify_off');
  $('notifyState').toggleAttribute('data-on', pushOn);
  $('notifyBtn').setAttribute('aria-pressed', pushOn);
  $('notifyHint').textContent = hint;
  // only the Home Screen app offers it: a browser tab gets no row (one already on stays, so it can be turned off)
  $('notifyBtn').hidden = !installed && !pushOn;
  $('notifyHint').hidden = !hint || $('notifyBtn').hidden;
}

$('notifyBtn').addEventListener('click', async () => {
  if (!pushOK || Notification.permission === 'denied') return renderNotify();
  $('notifyBtn').disabled = true;
  try {
    if (pushOn) await pushOff();
    else {
      if (await Notification.requestPermission() !== 'granted') return;
      const reg = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
      const { key } = await api('/api/push/key');
      const raw = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
      const s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw });
      await postJSON('/api/push/subscribe', { endpoint: s.endpoint, app: installed });
    }
    await renderNotify();
  } catch { await renderNotify(true); }
  finally { $('notifyBtn').disabled = false; if (Notification.permission !== 'granted') renderNotify(); }
});
$('pinBtn').addEventListener('click', () => renderNotify());

// a subscription the server lost (restored backup, another device's logout) is quietly handed back on start
async function resyncPush() {
  if (!pushOK || Notification.permission !== 'granted') return;
  const s = await pushSub();
  if (s) postJSON('/api/push/subscribe', { endpoint: s.endpoint, app: installed }).catch(() => {});  // also fills in the device kind for the log
}

// ---------- the owner's banner: what stops everyone, and the command that fixes it ----------
function showTrouble(t) {
  $('trouble').hidden = !t;
  if (!t) return;
  const cmds = {
    login: t.agent === 'claude' ? 'CLAUDE_CONFIG_DIR="$PWD/claude-home" claude auth login' : 'CODEX_HOME="$PWD/codex-home" codex login',
    missing: 'python3 server.py install-service',
  };
  $('troubleText').textContent = t.kind === 'quota' ? (t.until ? T('trouble_quota', when(t.until)) : T('trouble_quota_later')) : T('trouble_' + t.kind);
  $('troubleCmd').textContent = cmds[t.kind] || '';
  $('troubleCmd').hidden = !cmds[t.kind];
}
$('lbShare').addEventListener('click', () => lbShown && shareFile(lbShown.name, true, lbShown.url));

// ---------- the assistant's name and picture: each person's own ----------
let botAvatar = 0, botPick = null;  // botPick: a JPEG to upload, 'reset', or null (unchanged)
const avatarUrl = v => v ? `/api/bot/avatar?k=${encodeURIComponent(KEY)}&v=${v}` : '/logo.svg';
function applyBot(b = {}) {
  BOT_NAME = b.name || ''; botAvatar = b.avatar || 0;
  applyI18n();
  document.querySelectorAll('.avatar img:not(#botImg)').forEach(i => { i.src = avatarUrl(botAvatar); });
  // the notification's title (sw.js): pushes carry nothing, so the worker reads the name from here
  self.caches?.open('kahpoo').then(c => c.put('/bot-name', new Response(T('app')))).catch(() => {});
}
// a centred square, 256 px, as JPEG: small enough to send, and the server only takes JPEG
async function squareJpeg(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const s = Math.min(img.naturalWidth, img.naturalHeight), c = document.createElement('canvas');
    c.width = c.height = 256;
    c.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, 256, 256);
    return await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(), 'image/jpeg', .85));
  } finally { URL.revokeObjectURL(url); }
}
const botFail = msg => { $('botError').textContent = msg || ''; $('botError').hidden = !msg; };
// assistant settings: its picture and nickname, and the things to remember (personal instructions)
$('botBtn').addEventListener('click', async () => {
  botPick = null; botFail('');
  $('botName').value = BOT_NAME; $('botName').placeholder = I18N[LANG].app;
  $('botImg').src = avatarUrl(botAvatar);
  $('promptText').value = ''; $('promptCount').textContent = T('loading'); $('botSave').disabled = true;
  openDlg($('botDlg'));
  try {
    const j = await api('/api/prompt');
    $('promptText').value = j.text; promptLimit = j.limit; promptCount();
    $('botSave').disabled = false;
  } catch { botFail(T('load_failed')); }
});
// the picture: a tap on it offers a new photo, or the original back (only when it isn't already)
$('botFace').addEventListener('click', () => {
  $('botReset').hidden = botPick === 'reset' || (!botPick && !botAvatar);
  openDlg($('faceDlg'));
});
$('faceCancel').addEventListener('click', () => closeDlg($('faceDlg')));
$('botFile').addEventListener('change', async () => {
  const f = $('botFile').files[0];
  $('botFile').value = '';
  if (!f) return;
  closeDlg($('faceDlg'));
  try { botPick = await squareJpeg(f); $('botImg').src = URL.createObjectURL(botPick); botFail(''); }
  catch { botFail(T('bot_bad_img')); }
});
$('botReset').addEventListener('click', () => { botPick = 'reset'; $('botImg').src = '/logo.svg'; botFail(''); closeDlg($('faceDlg')); });
$('botCancel').addEventListener('click', () => closeDlg($('botDlg')));
$('botForm').addEventListener('submit', async e => {
  e.preventDefault();
  if ($('promptText').value.length > promptLimit) return botFail(T('too_long'));
  $('botSave').disabled = true;
  try {
    if (botPick === 'reset') await post('/api/bot/avatar/reset', {});
    else if (botPick) await api('/api/bot/avatar', { method: 'PUT', body: botPick });
    await post('/api/bot', { name: $('botName').value });
    await post('/api/prompt', { text: $('promptText').value });
    applyBot((await api('/api/me')).bot);
    closeDlg($('botDlg'));
  } catch { botFail(T('failed_retry')); }
  finally { $('botSave').disabled = false; }
});

// ---------- one-tap clean-up: unused files (the safe default), or every chat with its files ----------
const cleanWhat = () => document.querySelector('input[name=cleanWhat]:checked').value;
const cleanMode = () => { $('cleanOk').classList.toggle('is-danger', cleanWhat() === 'all'); };
$('cleanBtn').addEventListener('click', () => {
  document.querySelector('input[name=cleanWhat][value=files]').checked = true;
  cleanMode(); $('cleanError').hidden = true;
  openDlg($('cleanDlg'));
});
$('cleanForm').addEventListener('change', cleanMode);
$('cleanCancel').addEventListener('click', () => closeDlg($('cleanDlg')));
$('cleanForm').addEventListener('submit', async e => {
  e.preventDefault();
  const what = cleanWhat();
  $('cleanOk').disabled = true;
  try {
    const { freed } = await post('/api/clean', { what });
    closeDlg($('cleanDlg'));
    if (what === 'all') { await poll(); refreshPast(); }
    api('/api/me').then(showUsed).catch(() => {});
    tell(freed ? T('cleaned', size(freed)) : T('cleaned_none'));
  } catch (err) {
    $('cleanError').textContent = T(err.message === '409' ? 'busy_clean' : 'failed_retry');
    $('cleanError').hidden = false;
  } finally { $('cleanOk').disabled = false; }
});

// ---------- theme colour: each person's own, kept with the account ----------
// the dot colours are the light-mode accents in css/app.css; the names match server.py THEMES
const THEMES = { slate: '#4a5d73', blue: '#0a6cd6', green: '#2e6b5a', terra: '#a8462f', plum: '#76488a', rose: '#b3306a', amber: '#8a5c00' };
function applyTheme(t) {
  if (!THEMES[t]) t = 'slate';
  if (t === 'slate') delete document.documentElement.dataset.accent; else document.documentElement.dataset.accent = t;
  try { localStorage.setItem('kahpooTheme', t); } catch {}
  themeIcons(t);
  const r = document.querySelector(`#themes input[value="${t}"]`);
  if (r) r.checked = true;
  $('themeName').textContent = T('theme_' + t);
}
$('themes').insertAdjacentHTML('beforeend', Object.entries(THEMES).map(([t, c]) =>
  `<label class="theme-opt" style="--dot:${c}"><input type="radio" name="theme" value="${t}"><i></i><span>${T('theme_' + t)}</span></label>`).join(''));
applyTheme(localStorage.getItem('kahpooTheme') || 'slate');
$('themeBtn').addEventListener('click', () => openDlg($('themeDlg')));  // on top of the menu: closing comes back to it
$('themeDone').addEventListener('click', () => closeDlg($('themeDlg')));
$('themeClose').addEventListener('click', () => closeDlg($('themeDlg')));
// one save at a time, always of the latest pick: quick taps can't land out of order and leave the server on an
// older colour, and a failure only undoes the pick if nothing newer came after it
let themeWant = null, themeSaved = null, themeSaving = false;
async function saveTheme() {
  if (themeSaving) return;
  themeSaving = true;
  while (themeWant !== themeSaved) {
    const t = themeWant;
    try { await post('/api/theme', { theme: t }); themeSaved = t; }
    catch {
      if (themeWant === t) { applyTheme(themeSaved); themeWant = themeSaved; tell(T('theme_failed')); }
    }
  }
  themeSaving = false;
}
$('themes').addEventListener('change', e => {
  themeSaved ??= localStorage.getItem('kahpooTheme') || 'slate';  // what the server has (/api/me set it on start)
  themeWant = e.target.value;
  applyTheme(themeWant);  // show it at once
  saveTheme();
});
