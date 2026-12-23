// the conversation list
// Classic script, not a module: the files share one global scope and load in order (see index.html).

// ---------- conversation list ----------
let selecting = false, pastFull = false, listKey = '';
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
    // nothing changed: leave the list exactly as it is, where they last scrolled it
    const key = JSON.stringify([conversations, limit, LANG, new Date().toDateString()]), first = !listKey;
    if (key === listKey) { $('pastEdit').hidden = !conversations.length; setSelecting(selectMode && conversations.length > 0); return; }
    listKey = key;
    const top = $('pastBody').scrollTop;
    openRow = null;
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
      const row = el('div', 'conv-row');
      if (!c.current) {  // the open chat can't be deleted, so it doesn't slide
        const del = el('button', 'conv-del');
        del.type = 'button'; del.tabIndex = -1; del.setAttribute('aria-hidden', 'true');  // keyboards use "Select"
        del.innerHTML = '<svg class="i"><use href="#i-trash"/></svg>';
        del.append(T('delete'));
        del.addEventListener('click', () => askDelete([c.id], row));
        row.append(del);
      }
      row.append(b);
      b.addEventListener('click', () => {
        if (row.dataset.swiped) return delete row.dataset.swiped;  // the end of a swipe, not a tap
        if (openRow) return closeRow();
        if (!selecting) return openConv(c);
        if (c.current) return;
        const on = !picked2.has(c.id);
        on ? picked2.add(c.id) : picked2.delete(c.id);
        b.setAttribute('aria-pressed', String(on));
        updateDel();
      });
      list.append(row);
    });
    $('pastEdit').hidden = !conversations.length;
    setSelecting(selectMode && conversations.length > 0);
    const cur = list.querySelector('.conv.is-current');
    if (first) { if (cur && !quiet) cur.scrollIntoView({ block: 'center' }); }
    else $('pastBody').scrollTop = top;  // the list changed: rebuilt, but where they were
  } catch { listKey = ''; list.replaceChildren(el('p', 'past-empty', T('load_failed'))); }
  if (!quiet && !wide.matches) $('past').focus({ preventScroll: true });
}

$('pastEdit').addEventListener('click', () => setSelecting(!selecting));
let delIds = [];
function askDelete(ids) {
  delIds = ids;
  $('delTitle').textContent = T('del_title', ids.length);
  $('delFiles').checked = false;  // keeping files stays the default
  openDlg($('delDlg'));
}
$('delBtn').addEventListener('click', () => { if (picked2.size) askDelete([...picked2]); });
$('delCancel').addEventListener('click', () => { closeDlg($('delDlg')); closeRow(); });
$('delOk').addEventListener('click', async () => {
  $('delOk').disabled = $('delBtn').disabled = true;
  try {
    await api('/api/conversations/delete', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: delIds, files: $('delFiles').checked }),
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

// ---------- swipe a chat left to show its delete button (touch only: the mouse has "Select") ----------
const DEL_W = 96;
let swipe = null, openRow = null;
function setRow(row, x, animate) {
  const b = row.querySelector('.conv');
  b.style.transition = animate ? 'transform .3s var(--drawer)' : 'none';
  b.style.transform = x ? `translateX(${x}px)` : '';
  if (x) row.classList.add('is-swiping');
  else if (!animate) row.classList.remove('is-swiping');
  else b.addEventListener('transitionend', () => { if (!b.style.transform) row.classList.remove('is-swiping'); }, { once: true });
}
function closeRow() { if (openRow) { setRow(openRow, 0, true); openRow = null; } }
$('pastList').addEventListener('pointerdown', e => {
  const row = e.target.closest('.conv-row');
  if (row) delete row.dataset.swiped;
  if (openRow && openRow !== row) closeRow();
  if (e.pointerType === 'mouse' || selecting || !row || !row.querySelector('.conv-del') || e.target.closest('.conv-del')) return;
  swipe = { row, x: e.clientX, y: e.clientY, id: e.pointerId, base: row === openRow ? -DEL_W : 0, dx: 0, on: false };
});
$('pastList').addEventListener('pointermove', e => {
  if (!swipe || e.pointerId !== swipe.id) return;
  const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
  if (!swipe.on) {
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
    if (Math.abs(dy) > Math.abs(dx)) { swipe = null; return; }  // they're scrolling the list
    swipe.on = true;
    swipe.row.setPointerCapture(e.pointerId);
  }
  swipe.dx = dx;
  const x = swipe.base + dx;  // a little give past the button, rubber-banded; none to the right
  setRow(swipe.row, x < -DEL_W ? -DEL_W + (x + DEL_W) / 3 : Math.min(0, x), false);
});
function endSwipe(e) {
  if (!swipe || e.pointerId !== swipe.id) return;
  if (e.type === 'lostpointercapture' && e.target !== swipe.row) return;  // the card handing its capture to the row
  const s = swipe;
  swipe = null;
  if (!s.on) return;
  s.row.dataset.swiped = '1';
  const open = s.base + s.dx < -DEL_W / 2;
  setRow(s.row, open ? -DEL_W : 0, true);
  if (open) openRow = s.row; else if (openRow === s.row) openRow = null;
}
['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => $('pastList').addEventListener(t, endSwipe));

// ---------- drag the drawer left to put it away: it follows the finger; distance or a flick decides ----------
let pull = null;
$('past').addEventListener('pointerdown', e => {
  if (wide.matches || e.pointerType === 'mouse' || selecting || e.target.closest('.conv-row, #delFoot')) return;
  pull = { x: e.clientX, y: e.clientY, id: e.pointerId, w: $('past').offsetWidth, dx: 0, v: 0, lx: e.clientX, lt: e.timeStamp, on: false };
});
$('past').addEventListener('pointermove', e => {
  if (!pull || e.pointerId !== pull.id) return;
  const past = $('past'), scrim = $('pastScrim'), dx = e.clientX - pull.x, dy = e.clientY - pull.y;
  if (!pull.on) {
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
    if (Math.abs(dy) > Math.abs(dx) || dx > 0) { pull = null; return; }
    pull.on = true;
    past.setPointerCapture(e.pointerId);
    past.style.animation = scrim.style.animation = 'none';
    past.style.transition = scrim.style.transition = 'none';
  }
  if (e.timeStamp > pull.lt) { pull.v = (e.clientX - pull.lx) / (e.timeStamp - pull.lt); pull.lx = e.clientX; pull.lt = e.timeStamp; }
  pull.dx = Math.min(0, dx);
  past.style.transform = `translateX(${pull.dx}px)`;
  scrim.style.opacity = String(1 + pull.dx / pull.w);
});
function endPull(e) {
  if (!pull || e.pointerId !== pull.id) return;
  if (e.type === 'lostpointercapture' && e.target !== $('past')) return;  // a child handing its capture over
  const p = pull, past = $('past'), scrim = $('pastScrim');
  pull = null;
  if (!p.on) return;
  const away = p.dx < -p.w / 3 || p.v < -0.5;  // past a third of the way, or flicked (px per ms)
  const ms = away ? 200 : 300;
  past.style.transition = `transform ${ms}ms var(${away ? '--leave' : '--drawer'})`;
  scrim.style.transition = `opacity ${ms}ms linear`;
  past.style.transform = away ? 'translateX(-100%)' : '';
  scrim.style.opacity = away ? '0' : '';
  setTimeout(() => {
    past.style.transition = scrim.style.transition = past.style.animation = scrim.style.animation = '';
    if (!away) return;
    past.hidden = scrim.hidden = true;
    past.style.transform = scrim.style.opacity = '';
    if (history.state?.view === 'past') history.back();  // popstate finds it already put away
    $('pastBtn').focus();
  }, ms);
}
['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => $('past').addEventListener(t, endPull));
