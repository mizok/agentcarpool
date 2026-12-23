// quick replies, forms, drawing messages, and polling
// Classic script, not a module: the files share one global scope and load in order (see index.html).

function splitChoices(text) {
  const m = text.match(/\n?\[\[(\+?)([^\[\]\n]+)\]\]\s*$/);
  if (!m) return [text, [], false];
  const multi = !!m[1];
  const opts = m[2].split(/[|｜]/).map(o => o.trim()).filter(Boolean).map(o => {
    const im = o.match(/^files\/([^=]+?\.(?:png|jpe?g|gif|webp))\s*=\s*(.+)$/i);  // a picture option: files/x.png=Label
    return im ? { label: im[2].trim(), img: im[1].trim() } : { label: o };
  }).filter(o => o.label.length <= 60).slice(0, multi ? 8 : 4);
  return [text.slice(0, m.index).trimEnd(), opts, multi];
}
// ```form {"title": .., "fields": [{"label": .., "type": ..}]} ``` — see AGENTS.*.md. Anything unexpected: shown as code.
const FIELD_TYPES = new Set(['text', 'textarea', 'number', 'range', 'date', 'time', 'color', 'choice', 'multi']);
function splitForm(text) {
  const m = [...text.matchAll(/(^|\n)\s*```form\s*\n([\s\S]*?)\n\s*```[ \t]*(?=\n|$)/g)].pop();
  if (!m) return [text, null];
  let f;
  try { f = JSON.parse(m[2]); } catch { return [text, null]; }
  const str = (v, n) => typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : '';
  const fields = (Array.isArray(f?.fields) ? f.fields : []).slice(0, 12).map(x => ({
    label: str(x?.label, 40), type: FIELD_TYPES.has(x?.type) ? x.type : 'text', optional: !!x?.optional,
    placeholder: str(x?.placeholder, 60), unit: str(x?.unit, 8),
    options: (Array.isArray(x?.options) ? x.options : []).map(o => str(o, 60)).filter(Boolean).slice(0, 8),
    min: Number.isFinite(x?.min) ? x.min : undefined, max: Number.isFinite(x?.max) ? x.max : undefined,
    step: Number.isFinite(x?.step) ? x.step : undefined, value: x?.value,
  })).filter(x => x.label && (!['choice', 'multi'].includes(x.type) || x.options.length));
  if (!fields.length) return [text, null];
  return [(text.slice(0, m.index) + text.slice(m.index + m[0].length)).trim(), { title: str(f.title, 60), submit: str(f.submit, 20), fields }];
}
function formCard(f) {
  const form = el('form', 'form-card');
  form.noValidate = true;
  if (f.title) form.append(el('h4', '', f.title));
  const read = [];  // per field: () => its answer ('' when blank)
  f.fields.forEach((x, n) => {
    const id = `f${Date.now().toString(36)}${n}`;
    const wrap = el('div', 'form-card__field');
    const lab = el('label', 'form-card__label', x.label); lab.htmlFor = id;
    if (x.optional) lab.append(el('small', '', T('optional')));
    wrap.append(lab);
    if (x.type === 'choice' || x.type === 'multi') {
      lab.removeAttribute('for');
      const box = el('div', 'choices'), picked = new Set();
      box.setAttribute('role', 'group'); box.setAttribute('aria-label', x.label);
      if (x.type === 'choice') box.dataset.single = '';
      x.options.forEach(o => {
        const b = el('button', 'choice', o);
        b.type = 'button'; b.setAttribute('aria-pressed', 'false');
        b.addEventListener('click', () => {
          if (x.type === 'choice') { picked.clear(); box.querySelectorAll('.choice').forEach(c => c.setAttribute('aria-pressed', 'false')); }
          picked.has(o) ? picked.delete(o) : picked.add(o);
          b.setAttribute('aria-pressed', String(picked.has(o)));
        });
        box.append(b);
      });
      wrap.append(box);
      read.push(() => x.options.filter(o => picked.has(o)).join(T('list_sep')));
    } else if (x.type === 'range') {
      const row = el('div', 'form-card__range'), inp = el('input'), out = el('output');
      inp.type = 'range'; inp.id = id;
      inp.min = x.min ?? 0; inp.max = x.max ?? 100; inp.step = x.step ?? 1;
      inp.value = Number.isFinite(x.value) ? x.value : (Number(inp.min) + Number(inp.max)) / 2;
      const show = () => { out.textContent = inp.value + (x.unit ? ' ' + x.unit : ''); };
      inp.addEventListener('input', show); show();
      row.append(inp, out); wrap.append(row);
      read.push(() => out.textContent);
    } else if (x.type === 'color') {
      const row = el('div', 'form-card__color'), inp = el('input'), hex = el('span');
      inp.type = 'color'; inp.id = id; inp.value = /^#[0-9a-f]{6}$/i.test(x.value) ? x.value : '#e8a0b4';
      const show = () => { hex.textContent = inp.value.toUpperCase(); };
      inp.addEventListener('input', show); show();
      row.append(inp, hex); wrap.append(row);
      read.push(() => inp.value.toUpperCase());
    } else {
      const inp = el(x.type === 'textarea' ? 'textarea' : 'input');
      if (x.type !== 'textarea') inp.type = x.type;
      if (x.type === 'number') { inp.inputMode = 'decimal'; if (x.min != null) inp.min = x.min; if (x.max != null) inp.max = x.max; if (x.step != null) inp.step = x.step; }
      inp.id = id; inp.placeholder = x.placeholder;
      if (typeof x.value === 'string' || Number.isFinite(x.value)) inp.value = x.value;
      wrap.append(inp);
      read.push(() => inp.value.trim() ? inp.value.trim() + (x.type === 'number' && x.unit ? ' ' + x.unit : '') : '');
    }
    form.append(wrap);
  });
  const err = el('p', 'form-card__err'); err.setAttribute('role', 'alert'); err.hidden = true;
  const go = el('button', 'form-card__go', f.submit || T('send_choices')); go.type = 'submit';
  form.append(err, go);
  form.addEventListener('submit', e => {
    e.preventDefault();
    const answers = f.fields.map((x, n) => [x, read[n]()]);
    const missing = answers.filter(([x, v]) => !v && !x.optional).map(([x]) => x.label);
    err.hidden = !missing.length;
    if (missing.length) { err.textContent = T('form_missing', missing.join(T('list_sep'))); return; }
    sendChoice(answers.filter(([, v]) => v).map(([x, v]) => x.label + T('form_colon') + v).join('\n'), form);
  });
  return form;
}
const sendError = err => err.body?.error === 'paused' ? T('paused', when(err.body.until))
  : err.body?.error === 'space_full' ? T('space_full', err.body.quota_mb)
  : T(err.message === '413' ? 'too_large' : 'send_failed');
// sends just that line; whatever is being typed in the box stays put
async function sendChoice(text, box, files = []) {
  const btns = box.querySelectorAll('button, input, textarea');
  btns.forEach(b => { b.disabled = true; });
  showNotice('');
  try {
    await api('/api/send', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, files, lang: LANG }),
    });
    await poll();
    log.scrollTop = log.scrollHeight;
  } catch (err) {
    btns.forEach(b => { b.disabled = false; });
    showNotice(sendError(err));
  }
}

function copyButton(text) {
  const b = el('button', 'tool');
  b.type = 'button';
  const idle = icon('i-copy') + T('copy');
  b.innerHTML = idle;
  b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(text); } catch { return; }
    b.innerHTML = icon('i-check') + T('copied'); b.dataset.done = '';
    setTimeout(() => { b.innerHTML = idle; delete b.dataset.done; }, 1600);
  });
  return b;
}

// build the nodes for one message; ctx remembers the previous time (for time dividers)
function build(m, ctx, fresh) {
  if (m.role === 'note') {
    const d = el('div', 'divider', T('new_topic'));
    if (fresh) d.classList.add('is-new');
    return [d];
  }
  const nodes = [];
  if (m.ts - ctx.lastTs > 15 * 60) nodes.push(el('div', 'divider time', when(m.ts)));
  ctx.lastTs = m.ts;
  const row = el('div', 'row ' + m.role);
  if (fresh) row.classList.add('is-new');
  if (m.skill) {
    const t = el('div', 'tag');
    t.innerHTML = icon('i-wand');
    t.append(el('span', null, m.skill));
    row.append(t);
  }
  let text = m.text, choices = [], multi = false, form = null;
  if (m.role === 'bot' && text) [text, choices, multi] = splitChoices(text);
  if (m.role === 'bot' && text) [text, form] = splitForm(text);
  const pics = new Set(choices.filter(c => c.img).map(c => c.img));  // shown as options, not again as attachments
  if (text && m.role === 'bot') { const b = el('div', 'bubble md'); b.append(md(text)); row.append(b); }
  else if (text) {
    const b = el('div', 'bubble'), q = text.match(/^(?:>[^\n]*(?:\n|$))+/);  // their message starts with a quote (> lines)
    if (q) b.append(el('span', 'bubble__quote', q[0].replace(/^> ?/gm, '').trim()));
    b.append(document.createTextNode((q ? text.slice(q[0].length) : text).trim()));
    row.append(b);
  }
  const files = (m.files || []).filter(n => !pics.has(n)), vers = m.vers || {}, gone = new Set(m.gone || []);
  // a file this chat has shown with more than one content gets a way to its earlier versions
  const hist = files.filter(n => {
    if (!vers[n]) return false;
    const r = ctx.vers[n] ||= { v: null, n: 0 };
    if (r.v !== vers[n]) { r.v = vers[n]; r.n++; }
    return r.n > 1;
  });
  if (files.length) {
    const box = el('div', 'attachments');
    files.forEach(n => box.append(attachment(n, vers[n], gone.has(n))));
    hist.forEach(n => {
      const b = el('button', 'ver-btn');
      b.type = 'button';
      b.innerHTML = icon('i-history');
      b.append(el('span', null, hist.length > 1 ? T('versions_of', n.split('/').pop()) : T('versions')));
      b.addEventListener('click', () => openVersions(n));
      box.append(b);
    });
    row.append(box);
  }
  if (pics.size) {  // the sample pictures: hidden while they are options, shown as ordinary pictures once those go
    const box = el('div', 'attachments');
    box.dataset.pics = ''; box.hidden = true;
    choices.filter(c => c.img).forEach(c => box.append(attachment(c.img)));
    row.append(box);
  }
  if (form) row.append(formCard(form));
  if (choices.length) {
    const box = el('div', 'choices');
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', T('choices'));
    const chosen = new Set(), go = el('button', '', T('send_choices'));
    choices.forEach(({ label: c, img }) => {
      const b = el('button', 'choice' + (img ? ' choice--img' : ''));
      b.type = 'button';
      if (img) { const i = new Image(); i.src = fileUrl(img) + '&thumb=1'; i.alt = ''; i.loading = 'lazy'; b.append(i); }
      b.append(el('span', '', c));
      if (multi) {
        b.setAttribute('aria-pressed', 'false');
        b.addEventListener('click', () => {
          chosen.has(c) ? chosen.delete(c) : chosen.add(c);
          b.setAttribute('aria-pressed', String(chosen.has(c)));
          go.disabled = !chosen.size;
        });
      } else b.addEventListener('click', () => sendChoice(c, box, img ? [img] : []));
      box.append(b);
    });
    if (multi) {  // sent in the order they were offered, with the chosen pictures
      go.type = 'button'; go.disabled = true;
      go.addEventListener('click', () => {
        const picks = choices.filter(c => chosen.has(c.label));
        sendChoice(picks.map(c => c.label).join(T('list_sep')), box, picks.filter(c => c.img).map(c => c.img));
      });
      const wrap = el('div', 'choices__send'); wrap.append(go); box.append(wrap);
    }
    row.append(box);
  }
  if (m.role === 'bot' && text) {
    const tools = el('div', 'tools');
    const qb = el('button', 'tool');
    qb.type = 'button'; qb.innerHTML = icon('i-quote') + T('quote');
    qb.addEventListener('click', () => setQuote(plainText(text)));
    tools.append(copyButton(plainText(text)), qb);
    row.append(tools);
  }
  nodes.push(row);
  return nodes;
}

const mainCtx = { lastTs: 0, vers: {} };

// ---------- a file's versions: see, open or put back an earlier one ----------
async function openVersions(name) {
  $('verName').textContent = name.split('/').pop();
  const list = $('verList');
  list.replaceChildren(el('li', 'ver sk'), el('li', 'ver sk'));
  openDlg($('verDlg'));
  let vs;
  try { vs = (await api('/api/versions?name=' + encodeURIComponent(name))).versions; }
  catch { closeDlg($('verDlg')); return tell(T('failed_retry')); }
  list.replaceChildren(...vs.map(r => verRow(name, r)));
}
function verRow(name, r) {
  const li = el('li', 'ver' + (r.current ? ' is-current' : '')), url = fileUrl(name, r.v);
  const pic = /\.(jpe?g|png|gif|webp)$/i.test(name) && r.size != null;
  const look = el(pic ? 'a' : 'span', 'ver__look');
  if (pic) {
    look.href = url; look.target = '_blank'; look.setAttribute('aria-label', T('open_photo', name));
    const i = new Image(); i.src = url + '&thumb=1'; i.alt = ''; i.loading = 'lazy'; look.append(i);
    look.addEventListener('click', e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); openLightbox(url, name); });
  } else look.innerHTML = icon(r.size == null ? 'i-history' : 'i-file');
  const txt = el('span', 'ver__text');
  txt.append(el('b', null, when(r.ts)), el('small', null, r.size == null ? T('ver_gone') : size(r.size) + (r.current ? ' · ' + T('ver_current') : '')));
  li.append(look, txt);
  if (r.size == null) return li;
  if (!pic) { const o = el('a', 'ghost ver__act', T('ver_open')); o.href = url; o.target = '_blank'; li.append(o); }
  if (!r.current) {
    const b = el('button', 'ver__act', T('ver_restore'));
    b.type = 'button';
    b.addEventListener('click', async () => {
      b.disabled = true;
      try { await post('/api/versions/restore', { name, v: r.v }); closeDlg($('verDlg')); await poll(); }
      catch (e) { tell(T(e.message === '409' ? 'busy_restore' : e.message === '410' ? 'ver_gone' : 'failed_retry')); b.disabled = false; }
    });
    li.append(b);
  }
  return li;
}
$('verClose').addEventListener('click', () => closeDlg($('verDlg')));
// No scrolling on its own: a conversation opens at its start, and the floating button takes them to the end.
jumpButton(log, thread, $('logJump'));

function render(m) {
  build(m, mainCtx, booted).forEach(n => thread.insertBefore(n, busy));
}

function setStatus(state) {
  status.dataset.state = state;
  status.textContent = T('status_' + state);
}

let busyStart = 0, shownSecs = -1;
function showElapsed() {
  if (busy.hidden || !busyStart) { shownSecs = -1; return; }
  const t = Math.max(0, Math.floor((Date.now() - busyStart) / 1000));
  if (t === shownSecs) return;
  shownSecs = t;
  $('busyTitle').textContent = T('working_for', Math.floor(t / 60), t % 60);
}
setInterval(showElapsed, 250); // 4× a second so the count never skips a number

async function poll() {
  try {
    // look=1 only while someone is actually using this window: a tab merely left open behind other windows on the
    // computer must not hold back the phone's notification. On a phone or tablet, on screen is in use (one app at a
    // time, and focus there isn't something to rely on).
    const inUse = !document.hidden && (document.hasFocus() || matchMedia('(pointer: coarse)').matches);
    const j = await api('/api/messages?after=' + last + (inUse ? '&look=1' : ''));
    fails = 0;
    if (epoch !== null && j.epoch !== epoch) { // switched conversation (maybe on another device): redraw everything
      epoch = j.epoch;
      thread.querySelectorAll('.row:not(#busy), .divider').forEach(n => n.remove());
      last = -1; mainCtx.lastTs = 0; mainCtx.vers = {}; booted = false;
      replay(thread, 'swap-in');
      log.scrollTop = 0;  // another conversation: from its start
      return poll();
    }
    epoch = j.epoch;
    if ('trouble' in j) showTrouble(j.trouble);
    // a poll and the post-send fetch can return the same batch: skip ids already drawn
    for (const m of j.messages) { if (m.id <= last) continue; render(m); last = m.id; }
    // quick replies only make sense under the latest reply
    const lastRow = [...thread.querySelectorAll('.row:not(#busy)')].pop();
    thread.querySelectorAll('.row > .choices, .form-card').forEach(c => {
      if (c.parentElement !== lastRow || j.busy) { const pics = c.parentElement.querySelector('[data-pics]'); if (pics) pics.hidden = false; c.remove(); }
    });
    $('empty').hidden = last >= 0;
    $('newBtn').disabled = last < 0; // nothing said yet: it's already a new chat
    const changed = busy.hidden === j.busy;
    busy.hidden = !j.busy;
    if (changed && j.busy) { busy.classList.add('is-new'); $('stopBtn').disabled = false; $('stopBtn').textContent = T('stop'); }
    if (changed && !j.busy && booted) loadSkills();
    if (changed && booted) refreshPast();
    setStatus(j.busy ? 'busy' : 'idle');
    if (j.progress) {
      busyStart = Date.now() - j.progress.elapsed * 1000; // the server's clock; the page only ticks between polls
      showElapsed();
      $('busyStep').textContent = j.progress.step || T('step_default');
    }
    booted = true;
  } catch (e) {
    if (++fails >= 2) setStatus('offline');
  }
}

function updateSend() {
  sendBtn.disabled = !input.value.trim() && !picked.length;
}
