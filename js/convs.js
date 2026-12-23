// the conversation list
// Classic script, not a module: the files share one global scope and load in order (see index.html).

// ---------- conversation list ----------
let selecting = false, pastFull = false;
const picked2 = new Set(); // ids checked in select mode

function setSelecting(on) {
  selecting = on;
  picked2.clear();
  $('pastList').classList.toggle('selecting', on);
  $('pastList').querySelectorAll('.conv').forEach(b => b.setAttribute('aria-pressed', 'false'));
  $('pastEdit').textContent = T(on ? 'cancel' : 'select');
  $('delFoot').hidden = !on;
  updateDel();
}
function updateDel() {
  $('delBtn').disabled = !picked2.size;
  $('delBtn').textContent = picked2.size ? T('delete_n', picked2.size) : T('delete_pick');
}

// the list is a page of its own: it gets a history entry, so the phone's back gesture returns to the chat
// phone: a drawer with a history entry, so the back gesture closes it. Wide screen: always open beside the chat.
const wide = matchMedia('(min-width: 900px)');
async function openPast(selectMode = false, quiet = false) {
  if (!wide.matches) {
    if (history.state?.view !== 'past') history.pushState({ view: 'past' }, '');
    showEl($('pastScrim'));
  }
  showEl($('past'));
  const list = $('pastList');
  try {
    const get = api('/api/conversations');  // a list already on screen just refreshes in place
    const { conversations, limit } = await (list.childElementCount ? get
      : loading(list, () => [sk('', 'height:10px; width:40%; margin:4px 4px 10px'), ...skRows(5, 60)()], get));
    pastFull = conversations.length >= limit;
    list.replaceChildren();
    const q = el('div');
    q.id = 'pastQuota';
    q.classList.toggle('is-full', pastFull);
    const meter = el('div', 'meter'), bar = el('span');
    bar.style.width = Math.min(100, conversations.length / limit * 100) + '%';
    meter.append(bar);
    q.append(el('span', null, pastFull
      ? T('quota_full', conversations.length, limit)
      : T('quota', conversations.length, limit)), meter);
    list.append(q);
    if (!conversations.length) {
      list.append(el('p', 'past-empty', T('no_convs', limit)));
    }
    conversations.forEach(c => {
      const b = el('button', 'conv');
      b.type = 'button';
      b.dataset.id = c.id;
      const meta = el('span', 'conv__meta', T('conv_meta', when(c.ts), c.count));
      if (c.current) {
        b.classList.add('is-current');
        meta.prepend(el('span', 'conv__badge', T('current')));
      }
      b.append(el('span', 'conv__title', c.title), meta);
      b.addEventListener('click', () => {
        if (!selecting) return openConv(c);
        if (c.current) return;
        const on = !picked2.has(c.id);
        on ? picked2.add(c.id) : picked2.delete(c.id);
        b.setAttribute('aria-pressed', String(on));
        updateDel();
      });
      list.append(b);
    });
    $('pastEdit').hidden = !conversations.length;
    setSelecting(selectMode && conversations.length > 0);
    const cur = list.querySelector('.conv.is-current');
    if (cur && !quiet) cur.scrollIntoView({ block: 'center' });
  } catch { list.replaceChildren(el('p', 'past-empty', T('load_failed'))); }
  if (!quiet && !wide.matches) $('past').focus({ preventScroll: true });
}

$('pastEdit').addEventListener('click', () => setSelecting(!selecting));
$('delBtn').addEventListener('click', () => {
  const n = picked2.size;
  if (!n) return;
  $('delTitle').textContent = T('del_title', n);
  $('delFiles').checked = false;  // keeping files stays the default
  openDlg($('delDlg'));
});
$('delCancel').addEventListener('click', () => closeDlg($('delDlg')));
$('delOk').addEventListener('click', async () => {
  $('delOk').disabled = $('delBtn').disabled = true;
  try {
    await api('/api/conversations/delete', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: [...picked2], files: $('delFiles').checked }),
    });
  } catch { tell(T('delete_failed')); }
  $('delOk').disabled = false;
  closeDlg($('delDlg'));
  openPast();
});

async function openConv(c) {
  if (c.current) return closePast();
  try {
    await loading(thread, chatSk, (async () => {
      await api(`/api/conversations/${encodeURIComponent(c.id)}/open`, { method: 'POST' });
      closePast();
      await poll();
    })());
    refreshPast();
    log.scrollTop = 0;  // from its start; the floating button goes to the end
  } catch (e) {
    tell(T(e.message === '409' ? 'busy_switch' : 'failed_retry'));
  }
}

const refreshPast = () => { if (wide.matches && KEY && !selecting) openPast(false, true); };
function closePast() {
  if (wide.matches) return;
  if (history.state?.view === 'past') history.back(); // popstate below does the hiding
  else { hideEl($('past')); hideEl($('pastScrim')); }
}
addEventListener('popstate', () => {
  if (wide.matches) return;
  const want = history.state?.view === 'past';
  if (want && $('past').hidden && KEY) openPast();
  if (!want && !$('past').hidden) {
    if (selecting) setSelecting(false);
    hideEl($('past')); hideEl($('pastScrim')); $('pastBtn').focus();
  }
});
$('pastScrim').addEventListener('click', closePast);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !wide.matches && !$('past').hidden && !document.querySelector('dialog[open]')) closePast();
});
wide.addEventListener('change', () => {
  $('pastScrim').hidden = true;
  if (selecting) setSelecting(false);
  if (wide.matches) { if (KEY && $('gate').hidden) openPast(false, true); }
  else { $('past').hidden = true; if (history.state?.view === 'past') history.back(); }
});
$('pastBtn').addEventListener('click', () => openPast());
$('pastBack').addEventListener('click', () => {
  if (selecting) setSelecting(false);
  else closePast();
});
jumpButton($('pastBody'), $('pastList'), $('pastJump'));  // the list's own "to the end" button
