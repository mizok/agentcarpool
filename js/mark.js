// circling what to change on a photo
// Classic script, not a module: the files share one global scope and load in order (see index.html).

// ---------- marking a photo: draw on it, then the marked copy is attached to the message ----------
let lbShown = null, strokes = [];  // strokes: lists of points, 0–1 across the photo
const cv = $('lbCanvas');
function drawStrokes(ctx, w, h, onPhoto = false) {
  if (!onPhoto) ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = '#ff2d2d'; ctx.lineCap = ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(4, Math.min(w, h) / 90);
  for (const st of strokes) {
    ctx.beginPath();
    st.forEach(([x, y], i) => (i ? ctx.lineTo(x * w, y * h) : ctx.moveTo(x * w, y * h)));
    if (st.length === 1) ctx.lineTo(st[0][0] * w + .1, st[0][1] * h);
    ctx.stroke();
  }
}
function placeCanvas() {
  const r = $('lbImg').getBoundingClientRect(), d = $('lightbox').getBoundingClientRect(), dpr = devicePixelRatio || 1;
  Object.assign(cv.style, { left: r.left - d.left + 'px', top: r.top - d.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
  drawStrokes(cv.getContext('2d'), cv.width, cv.height);
}
function startMark() {
  strokes = [];
  $('lbBar').hidden = true; $('lbMarkBar').hidden = $('lbHint').hidden = cv.hidden = false;
  $('lbMarkUndo').disabled = $('lbMarkDone').disabled = true;
  placeCanvas();
}
function endMark() {
  getSelection()?.removeAllRanges();  // anything a press managed to select anyway
  $('lbBar').hidden = false; $('lbMarkBar').hidden = $('lbHint').hidden = cv.hidden = true;
}
addEventListener('resize', () => { if (!cv.hidden) placeCanvas(); });
const at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
cv.addEventListener('pointerdown', e => {
  e.preventDefault();  // no selection or callout from the press
  cv.setPointerCapture(e.pointerId);
  strokes.push([at(e)]);
  $('lbHint').hidden = true;
  drawStrokes(cv.getContext('2d'), cv.width, cv.height);
});
cv.addEventListener('pointermove', e => {
  if (!cv.hasPointerCapture(e.pointerId)) return;
  strokes[strokes.length - 1].push(at(e));
  drawStrokes(cv.getContext('2d'), cv.width, cv.height);
});
cv.addEventListener('pointerup', () => { $('lbMarkUndo').disabled = $('lbMarkDone').disabled = !strokes.length; });
$('lbMark').addEventListener('click', startMark);
$('lbMarkCancel').addEventListener('click', endMark);
$('lbMarkUndo').addEventListener('click', () => {
  strokes.pop();
  drawStrokes(cv.getContext('2d'), cv.width, cv.height);
  $('lbMarkUndo').disabled = $('lbMarkDone').disabled = !strokes.length;
});
$('lbMarkDone').addEventListener('click', async () => {
  const { name, full } = lbShown;
  $('lbMarkDone').disabled = true;
  if (!full.complete) await new Promise(r => { full.onload = r; full.onerror = r; });
  // the original at up to 2048 px, with the marks on top
  const k = Math.min(1, 2048 / Math.max(full.naturalWidth, full.naturalHeight));
  const out = document.createElement('canvas');
  out.width = Math.round(full.naturalWidth * k); out.height = Math.round(full.naturalHeight * k);
  const ctx = out.getContext('2d');
  ctx.drawImage(full, 0, 0, out.width, out.height);
  drawStrokes(ctx, out.width, out.height, true);
  const blob = await new Promise(r => out.toBlob(r, 'image/jpeg', .9));
  const base = name.split('/').pop().replace(/\.[^.]+$/, '');
  addFiles([new File([blob], `${base}${T('mark_suffix')}.jpg`, { type: 'image/jpeg' })]);
  endMark();
  closeDlg($('lightbox'));
  if (!input.value.trim()) { input.value = T('mark_text'); input.dispatchEvent(new Event('input')); }
  input.focus();
});

$('lightbox').addEventListener('click', e => { if (e.target === e.currentTarget && $('lbCanvas').hidden) closeDlg(e.currentTarget); }); // the dark area around the photo

$('stopBtn').addEventListener('click', async () => {
  const b = $('stopBtn');
  b.disabled = true; b.textContent = T('stopping');
  try { await api('/api/stop', { method: 'POST' }); await poll(); }
  catch { b.disabled = false; b.textContent = T('stop'); showNotice(T('failed_retry')); }
});
