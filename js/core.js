// enter/leave motion, dialogs, loading placeholders, api(), and small helpers
// Classic script, not a module: the files share one global scope and load in order (see index.html).

// ---------- enter / leave ----------
// Entering is plain CSS (an animation on the shown state). Leaving adds .is-leaving and hides when its
// animation ends; with reduced motion there is no animation, so it hides at once. Showing again mid-leave
// cancels the leave instead of hiding a thing someone just asked for.
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
function leave(node, done) {
  if (node.classList.contains('is-leaving')) return;
  node.classList.add('is-leaving');
  const stop = () => { clearTimeout(t); node.removeEventListener('animationend', onEnd); node.classList.remove('is-leaving'); node.cancelLeave = null; };
  const finish = () => { stop(); done(); };
  const onEnd = e => { if (e.target === node) finish(); };
  const t = setTimeout(finish, reducedMotion.matches ? 0 : 400);
  node.addEventListener('animationend', onEnd);
  node.cancelLeave = stop;
}
const showEl = n => { n.cancelLeave?.(); n.hidden = false; };
// A floating "to the end" button for a scrolling box, shown only while there's more below.
function jumpButton(box, content, btn) {
  const update = () => {
    const more = box.scrollHeight - box.scrollTop - box.clientHeight > 80;
    if (more) { if (btn.hidden || btn.classList.contains('is-leaving')) showEl(btn); }
    else if (!btn.hidden) hideEl(btn);
  };
  box.addEventListener('scroll', update, { passive: true });
  const ro = new ResizeObserver(update);
  ro.observe(box); ro.observe(content);
  btn.addEventListener('click', () => box.scrollTo({ top: box.scrollHeight, behavior: reducedMotion.matches ? 'auto' : 'smooth' }));
}
const hideEl = n => { if (!n.hidden) leave(n, () => { n.hidden = true; }); };
// Any open dialog holds one history entry, so the phone's back gesture closes it instead of leaving the app.
// One dialog handing over to the next (account menu → change PIN) keeps that entry: the close lands after the open.
const openDlg = d => {
  d.cancelLeave?.();
  if (!d.open) { d.showModal(); d.focus({ preventScroll: true }); }
  if (history.state?.view !== 'dlg') history.pushState({ view: 'dlg' }, '');
};
const closeDlg = d => {
  if (d.open) leave(d, () => {
    d.close();
    if (!document.querySelector('dialog.dlg[open]') && history.state?.view === 'dlg') history.back();
  });
};
addEventListener('popstate', () => {
  if (history.state?.view !== 'dlg') document.querySelectorAll('dialog.dlg[open]').forEach(closeDlg);
});
// Our own alert / confirm / prompt, in the page's look: tell(text) · ask(text, {ok, danger}) · ask(text, {input: value}).
// The answer comes the moment a button is pressed (so what follows still counts as that tap, e.g. a share sheet);
// Esc or the back gesture answers "cancel". A newer question cancels one left unanswered.
let askAnswer = null;
function ask(text, { ok = T('ok'), danger = false, input = null, alert = false } = {}) {
  askAnswer?.(input == null ? false : null);
  const d = $('askDlg'), inp = $('askInput');
  $('askText').textContent = text; $('askLabel').textContent = text;
  inp.hidden = input == null; inp.value = input ?? '';
  $('askNo').hidden = alert;
  $('askYes').textContent = ok;
  $('askYes').classList.toggle('is-danger', danger);
  openDlg(d);
  if (input != null) inp.focus();  // otherwise the dialog holds focus: no ring on OK, and Enter can't confirm by accident
  return new Promise(res => {
    askAnswer = v => { askAnswer = null; res(v); };
    d.cancelValue = input == null ? false : null;
  });
}
const tell = text => ask(text, { alert: true });
$('askForm').addEventListener('submit', e => {
  e.preventDefault();
  askAnswer?.($('askInput').hidden ? true : $('askInput').value);
  closeDlg($('askDlg'));
});
$('askNo').addEventListener('click', () => { askAnswer?.($('askDlg').cancelValue); closeDlg($('askDlg')); });
$('askDlg').addEventListener('close', () => askAnswer?.($('askDlg').cancelValue));
const replay = (n, cls) => { n.classList.remove(cls); void n.offsetWidth; n.classList.add(cls); };
document.querySelectorAll('dialog.dlg').forEach(d => d.addEventListener('cancel', e => { e.preventDefault(); closeDlg(d); })); // Esc
const log = $('log'), thread = $('thread'), busy = $('busy'), input = $('input'),
      fileInput = $('fileInput'), sendBtn = $('sendBtn'), status = $('status'), notice = $('notice');
let last = -1, epoch = null, booted = false, fails = 0, picked = [];
let skills = [], skill = null, menuItems = [], menuIndex = 0;

const icon = id => `<svg class="i" aria-hidden="true"><use href="#${id}"/></svg>`;

// A load that takes a moment shows placeholders in box: not before 120 ms (a quick one never flashes),
// and once shown, for at least 380 ms (no strobe). What was in box waits hidden, and comes back if it fails.
async function loading(box, rows, task) {
  let shown = 0, group;
  const t = setTimeout(() => {
    group = el('div', 'sk-group'); group.setAttribute('aria-hidden', 'true');
    group.append(...rows());
    box.append(group); box.classList.add('is-loading'); box.setAttribute('aria-busy', 'true');
    shown = performance.now();
  }, 120);
  try { return await task; }
  finally {
    clearTimeout(t);
    if (shown) {
      await new Promise(r => setTimeout(r, 380 - (performance.now() - shown)));
      await reveal(box, () => { group.remove(); box.classList.remove('is-loading'); box.removeAttribute('aria-busy'); });
    }
  }
}

// The placeholders give way to the real content in a view transition: the box glides to its new height while
// the placeholders fade out and the content rises in. Only this handover runs in a transition, never the load
// itself (a transition freezes the screen until its update is done). Boxes finishing together share one.
let revealing = null, vtSeq = 0;
function reveal(box, unload) {
  if (!document.startViewTransition || reducedMotion.matches) { unload(); replay(box, 'sk-in'); return Promise.resolve(); }
  return new Promise(done => {
    if (!revealing) {
      const batch = revealing = [];
      // the old picture is taken first; then the callback swaps, lets the caller draw (it resumes on `done`),
      // and the new picture is taken a moment later, content included
      const vt = document.startViewTransition(() => { revealing = null; batch.forEach(f => f()); return new Promise(r => setTimeout(r)); });
      vt.finished.finally(() => batch.boxes.forEach(b => { b.style.viewTransitionName = ''; b.style.viewTransitionClass = ''; }));
      batch.boxes = [];
    }
    box.style.viewTransitionName = 'sk-' + ++vtSeq;
    box.style.viewTransitionClass = 'sk-box';
    revealing.boxes.push(box);
    revealing.push(() => { unload(); done(); });
  });
}
const sk = (cls, css) => { const d = el('div', 'sk ' + (cls || '')); if (css) d.style.cssText = css; return d; };
const skRows = (n, h) => () => Array.from({ length: n }, (_, i) => sk('', `height:${h}px; opacity:${1 - i * .18}`));
const chatSk = () => [sk('sk-bubble me'), sk('sk-bubble bot'), sk('sk-bubble me', 'width:38%')];

// Kahpoo always answers in JSON. No answer in time, no answer at all, or something else answering (an error page
// from the tunnel or a proxy) is a connection problem: e.net. Only Kahpoo's own "signed out" signs this device out.
async function api(url, opts = {}) {
  const ctl = new AbortController();
  const timer = opts.body instanceof Blob ? 0 : setTimeout(() => ctl.abort(), 15000);  // an upload takes as long as it takes
  let r, body = null;
  try {
    r = await fetch(url, { ...opts, signal: ctl.signal, headers: { ...(opts.headers || {}), 'X-Key': KEY } });
    if ((r.headers.get('Content-Type') || '').includes('application/json')) body = await r.json();
  } catch { /* no answer, or cut off */ }
  finally { clearTimeout(timer); }
  if (!body) { const e = new Error(r && !r.ok ? String(r.status) : 'net'); e.net = true; e.body = {}; throw e; }
  if (r.status === 403 && body.error === 'signed_out') logout();
  if (!r.ok) { const e = new Error(r.status); e.body = body; throw e; }
  return body;
}

// v: the version a message showed (its content's hash); without it, the file as it is now
function fileUrl(name, v) {
  return '/files/' + name.split('/').map(encodeURIComponent).join('/') + '?k=' + encodeURIComponent(KEY) + (v ? '&v=' + v : '');
}

function when(ts) {
  const d = new Date(ts * 1000), now = new Date();
  const t = d.toLocaleTimeString(LANG, { hour: 'numeric', minute: '2-digit' });
  if (d.toDateString() === now.toDateString()) return t;
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return T('yesterday') + ' ' + t;
  return d.toLocaleDateString(LANG, { month: 'numeric', day: 'numeric' }) + ' ' + t;
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text; // textContent: never parsed as HTML
  return e;
}

// The phone's share sheet (LINE, Messages, AirDrop…). The file itself goes, never a link: links here carry the sign-in key.
const CAN_SHARE = !!(navigator.canShare && navigator.canShare({ files: [new File([''], 'a.png', { type: 'image/png' })] }));
// Only the photo viewer keeps one, fetched when it opens so the tap shares at once; everything else fetches
// afresh, since the agent often rewrites a file under the same name.
const shareFiles = new Map();
function shareBlob(name, fresh = true, url = fileUrl(name)) {
  if (fresh) shareFiles.delete(url);
  if (!shareFiles.has(url)) shareFiles.set(url, fetch(url, { cache: 'no-store' })
    .then(r => r.ok ? r.blob() : Promise.reject(new Error(r.status)))
    .then(b => new File([b], name.split('/').pop(), { type: b.type }))
    .catch(e => { shareFiles.delete(url); throw e; }));
  return shareFiles.get(url);
}
async function shareFile(name, prefetched = false, url = fileUrl(name)) {
  let f;
  try { f = await shareBlob(name, !prefetched, url); } catch { return tell(T('share_failed')); }
  if (!navigator.canShare({ files: [f] })) return tell(T('share_type'));
  try { await navigator.share({ files: [f] }); }
  catch (e) {  // AbortError: they closed the sheet
    // the download outlasted the tap: the dialog's button is a fresh one, which the share sheet accepts
    if (e.name === 'NotAllowedError') { if (await ask(T('share_again'), { ok: T('share') })) navigator.share({ files: [f] }).catch(() => {}); }
    else if (e.name !== 'AbortError') tell(T('share_failed'));
  }
}

// shows the thumbnail at once, then swaps in the original when it has loaded
function openLightbox(url, name, v) {
  const img = new Image();
  img.id = 'lbImg'; img.src = url + '&thumb=1'; img.alt = name;
  ($('lbImg') || {}).remove?.();
  $('lightbox').prepend(img);
  const full = new Image();
  full.onload = () => { if (img.alt === name) img.src = url; };
  full.src = url;
  lbShown = { name, full, url, v };
  $('lbUse').hidden = !isOld(name, v);
  endMark();
  $('lbOpen').href = url;
  $('lbShare').hidden = !CAN_SHARE;
  if (CAN_SHARE) shareBlob(name, true, url).catch(() => {});  // ready before the tap, and fresh each time it opens
  $('lightbox').setAttribute('aria-label', name);
  openDlg($('lightbox'));
}

// shown while this version isn't the file as it is now (syncFiles keeps it right)
function useBtn(name, v) {
  const b = el('button', 'use-ver', T('ver_use'));
  b.type = 'button'; b.dataset.name = name; b.dataset.v = v; b.hidden = true;
  b.addEventListener('click', () => useVersion(name, v, b));
  return b;
}

function attachment(name, v, gone) {
  const ext = (name.split('.').pop() || '').toLowerCase();
  if (gone) {  // that version was cleared: say so, never show another version in its place
    const d = el('div', 'file is-gone');
    d.innerHTML = `<span class="file__icon">${icon('i-history')}</span>`;
    const txt = el('span', 'file__text');
    txt.append(el('span', 'file__name', name.split('/').pop()), el('span', 'file__meta', T('ver_gone')));
    d.append(txt);
    return d;
  }
  if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) {
    const a = el('a', 'photo');
    a.href = fileUrl(name, v); a.target = '_blank'; a.setAttribute('aria-label', T('open_photo', name));
    const img = new Image(); img.src = a.href + '&thumb=1'; img.alt = ''; img.loading = 'lazy'; // thumbnails in the chat; the original opens on tap
    if (!img.complete) { a.classList.add('sk'); img.onload = img.onerror = () => a.classList.remove('sk'); }
    a.append(img);
    a.addEventListener('click', e => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      e.preventDefault();
      openLightbox(a.href, name, v);
    });
    return a;
  }
  const a = el('a', 'file');
  a.href = fileUrl(name, v); a.target = '_blank';
  a.innerHTML = `<span class="file__icon">${icon('i-file')}</span>`;
  const txt = el('span', 'file__text');
  txt.append(el('span', 'file__name', name.split('/').pop()), el('span', 'file__meta', (ext ? ext.toUpperCase() + ' · ' : '') + T('tap_open')));
  a.append(txt);
  if (!CAN_SHARE && !v) return a;
  if (!CAN_SHARE) { const row = el('div', 'file-row'); row.append(a, useBtn(name, v)); return row; }
  const row = el('div', 'file-row'), sh = el('button', 'file__share');
  sh.type = 'button'; sh.innerHTML = icon('i-share');
  sh.setAttribute('aria-label', T('share_file', name.split('/').pop())); sh.title = T('share');
  sh.addEventListener('click', () => shareFile(name, false, a.href));
  row.append(a, sh);
  if (v) row.append(useBtn(name, v));
  return row;
}
