// quoting, attachments, skills menu, drag and drop, and sending
// Classic script, not a module: the files share one global scope and load in order (see index.html).

// ---------- quoting a reply: select part of it (or use its Quote button), then type ----------
let quote = null;
function setQuote(t) {
  quote = t.trim().replace(/\n{3,}/g, '\n\n').slice(0, 500) || null;
  $('quoteFab').hidden = true;
  showPicked();
  input.focus();
}
const quotable = n => (n?.nodeType === 1 ? n : n?.parentElement)?.closest('.row .bubble');  // theirs and the helper's
let fabTimer;
document.addEventListener('selectionchange', () => {
  clearTimeout(fabTimer);
  fabTimer = setTimeout(() => {
    const sel = getSelection(), fab = $('quoteFab');
    const text = sel.rangeCount && !sel.isCollapsed ? sel.toString().trim() : '';
    if (!text || !quotable(sel.anchorNode) || quotable(sel.anchorNode) !== quotable(sel.focusNode)) { fab.hidden = true; return; }
    const r = sel.getRangeAt(0).getBoundingClientRect();
    // below the selection: the phone's own copy menu sits above it
    fab.style.top = Math.min(innerHeight - 120, r.bottom + 12) + 'px';
    fab.style.left = Math.max(70, Math.min(innerWidth - 70, r.left + r.width / 2)) + 'px';
    fab.hidden = false;
  }, 150);
});
$('quoteFab').addEventListener('pointerdown', e => e.preventDefault());  // keep the selection while tapping
$('quoteFab').addEventListener('click', () => {
  const t = getSelection().toString();
  getSelection().removeAllRanges();
  setQuote(t);
});
log.addEventListener('scroll', () => { $('quoteFab').hidden = true; }, { passive: true });

let shownChips = new Set();
function showPicked() {
  const box = $('picked');
  box.replaceChildren();
  const keys = new Set();
  const mark = (c, key) => { keys.add(key); if (!shownChips.has(key)) c.classList.add('is-in'); };
  if (skill) {
    const c = el('span', 'chip');
    c.innerHTML = icon('i-wand').replace('class="i"', 'class="i lead"');
    c.append(el('span', null, skill.title));
    const x = el('button');
    x.type = 'button'; x.innerHTML = icon('i-x'); x.setAttribute('aria-label', T('skill_remove', skill.title));
    x.addEventListener('click', () => { skill = null; showPicked(); });
    c.append(x);
    mark(c, 's:' + skill.name);
    box.append(c);
  }
  if (quote) {
    const c = el('span', 'chip chip--quote');
    c.innerHTML = icon('i-quote').replace('class="i"', 'class="i lead"');
    c.append(el('span', null, quote.replace(/\s+/g, ' ')));
    const x = el('button');
    x.type = 'button'; x.innerHTML = icon('i-x'); x.setAttribute('aria-label', T('quote_remove'));
    x.addEventListener('click', () => { quote = null; showPicked(); });
    c.append(x);
    mark(c, 'q:' + quote);
    box.append(c);
  }
  picked.forEach((f, i) => {
    const c = el('span', 'chip');
    c.append(el('span', null, f.name));
    const x = el('button');
    x.type = 'button'; x.innerHTML = icon('i-x'); x.setAttribute('aria-label', T('file_remove', f.name));
    x.addEventListener('click', () => { picked.splice(i, 1); showPicked(); });
    c.append(x);
    mark(c, 'f:' + f.name);
    box.append(c);
  });
  shownChips = keys;
  box.hidden = !picked.length && !skill && !quote;
  updateSend();
}

function showNotice(text) {
  notice.textContent = text;
  notice.hidden = !text;
}

input.addEventListener('input', () => {
  input.style.height = 'auto';
  input.style.height = input.scrollHeight + 'px';
  updateSend();
  const slash = input.value.match(/^\/(\S*)$/);
  if (slash && skills.length) openMenu(slash[1]); else if (input.value) closeMenu();
});
const desktop = matchMedia('(hover: hover) and (pointer: fine)');
const hint = () => { // keyboard hint only on desktop and only when it fits
  input.placeholder = T(desktop.matches && input.clientWidth > 420 ? 'input_ph_desk' : 'input_ph');
};
hint(); addEventListener('resize', hint);
input.addEventListener('keydown', e => {
  if (!$('skillMenu').hidden && menuItems.length) {
    const q = (input.value.match(/^\/(\S*)$/) || [, ''])[1];
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      menuIndex = (menuIndex + (e.key === 'ArrowDown' ? 1 : -1) + menuItems.length) % menuItems.length;
      return openMenu(q);
    }
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); return chooseSkill(menuItems[menuIndex]); }
    if (e.key === 'Escape') { e.preventDefault(); return closeMenu(); }
  }
  // desktop (mouse): Enter sends, Shift+Enter is a new line; phones: Enter is a new line, tap Send.
  // never send on the Enter that confirms an IME candidate (keyCode 229 is Safari's composition end)
  if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
  if (e.metaKey || e.ctrlKey || (desktop.matches && !e.shiftKey)) { e.preventDefault(); $('form').requestSubmit(); }
});

function openMenu(query) {
  const q = query.toLowerCase();
  menuItems = skills.filter(s => !q || (s.title + s.name + s.hint).toLowerCase().includes(q));
  if (!menuItems.length) return closeMenu();
  menuIndex = Math.min(menuIndex, menuItems.length - 1);
  const list = $('skillList');
  list.replaceChildren();
  menuItems.forEach((s, i) => {
    const row = el('div', 'skill-row');
    const b = el('button', s.create ? 'skill skill--create' : 'skill');
    b.type = 'button'; b.setAttribute('role', 'option'); b.setAttribute('aria-selected', String(i === menuIndex));
    b.innerHTML = `<span class="skill__icon">${icon(s.create ? 'i-plus' : 'i-wand')}</span>`;
    const t = el('span', 'skill__text');
    const title = el('span', 'skill__title', s.title);
    if (s.mine) title.append(el('span', 'skill__mine', T('mine')));
    t.append(title);
    if (s.hint) t.append(el('span', 'skill__hint', s.hint));
    b.append(t);
    b.addEventListener('click', () => chooseSkill(s));
    row.append(b);
    if (s.mine) { // only your own skills can be deleted; shared ones belong to whoever runs this
      const d = el('button', 'skill__del');
      d.type = 'button'; d.innerHTML = icon('i-trash');
      d.setAttribute('aria-label', T('skill_delete', s.title)); d.title = T('skill_delete', s.title);
      d.addEventListener('click', () => deleteSkill(s));
      row.append(d);
    }
    list.append(row);
  });
  showEl($('skillMenu'));
  $('skillBtn').setAttribute('aria-expanded', 'true');
}

function closeMenu() {
  hideEl($('skillMenu'));
  $('skillBtn').setAttribute('aria-expanded', 'false');
  menuIndex = 0;
}

async function deleteSkill(s) {
  if (!await ask(T('skill_delete_confirm', s.title), { ok: T('delete'), danger: true })) return;
  try {
    await api('/api/skills/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: s.name }) });
  } catch { return tell(T('delete_failed')); }
  if (skill && skill.name === s.name) { skill = null; showPicked(); }
  loadSkills();
}

// skills can change after a job (the helper may have saved a new one), so reload them then
function loadSkills() {
  api('/api/skills?lang=' + LANG).then(j => {
    skills = j.skills;
    $('skillBtn').hidden = !skills.length;
    if (!$('skillMenu').hidden) openMenu((input.value.match(/^\/(\S*)$/) || [, ''])[1]);
  }).catch(() => {});
}

function chooseSkill(s) {
  skill = s;
  if (input.value.startsWith('/')) { input.value = ''; input.style.height = ''; }
  closeMenu();
  showPicked();
  input.focus();
}

$('skillBtn').addEventListener('click', () => $('skillMenu').hidden ? openMenu('') : closeMenu());
document.addEventListener('click', e => {
  if (!e.target.closest('#skillMenu, #skillBtn, #input')) closeMenu();
});

const addFiles = list => {
  const files = [...list];
  if (!files.length) return false;
  picked.push(...files);
  showPicked();
  return true;
};
fileInput.addEventListener('change', () => { addFiles(fileInput.files); fileInput.value = ''; });
// a screenshot or file pasted into the message box is attached; pasted text stays text
input.addEventListener('paste', e => { if (e.clipboardData && addFiles(e.clipboardData.files)) e.preventDefault(); });
// files dragged anywhere onto the chat (computers); every drop is caught so the browser never navigates to the file
let dragDepth = 0;
const canDrop = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files') && KEY && $('gate').hidden;
const endDrag = () => { dragDepth = 0; document.body.classList.remove('is-dropping'); };
addEventListener('dragenter', e => { if (canDrop(e)) { dragDepth++; document.body.classList.add('is-dropping'); } });
addEventListener('dragleave', () => { if (dragDepth && --dragDepth === 0) endDrag(); });
addEventListener('dragover', e => { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = canDrop(e) ? 'copy' : 'none'; });
addEventListener('drop', e => { e.preventDefault(); const ok = canDrop(e); endDrag(); if (ok) addFiles(e.dataTransfer.files); });

document.querySelectorAll('.idea').forEach(b => b.addEventListener('click', () => {
  input.value = T(b.dataset.textKey);
  input.dispatchEvent(new Event('input'));
  if ('attach' in b.dataset) fileInput.click();
  else { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
}));

let sendId = null;
$('form').addEventListener('submit', async e => {
  e.preventDefault();
  const typed = input.value.trim();
  const files = picked.slice();
  if (!typed && !files.length) return;
  const text = quote ? quote.split('\n').map(l => '> ' + l).join('\n') + '\n\n' + typed : typed;
  showNotice('');
  sendBtn.disabled = true;
  sendBtn.textContent = T(files.length ? 'uploading' : 'sending');
  const names = [];
  // the same id until this message is known to have arrived: sending again after a lost answer is taken once
  sendId = sendId && sendId.text === text ? sendId : { text, id: crypto.randomUUID() };
  try {
    for (const f of files) {
      names.push((await api('/api/upload?name=' + encodeURIComponent(f.name), { method: 'PUT', body: f })).name);
    }
    await api('/api/send', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, files: names, skill: skill && skill.name, lang: LANG, rid: sendId.id }),
    });
    sendId = null;
    input.value = ''; input.style.height = ''; picked = []; skill = null; quote = null; showPicked();
    await poll();
    log.scrollTop = log.scrollHeight;
  } catch (err) {
    showNotice(sendError(err, names.length === files.length));  // past the uploads: the send itself may have arrived
  } finally {
    sendBtn.textContent = T('send');
    updateSend();
  }
});

$('newBtn').addEventListener('click', async () => {
  if (!await ask(T('new_confirm'), { ok: T('new_topic') })) return;
  try { await api('/api/new', { method: 'POST' }); await poll(); refreshPast(); }
  catch (e) {
    if (e.body && e.body.error === 'full') {
      await tell(T('full_alert'));
      return openPast(true);
    }
    showNotice(T(e.message === '409' ? 'busy_new' : 'new_failed'));
  }
});
