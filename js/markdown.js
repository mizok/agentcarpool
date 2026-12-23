// rendering the helper's Markdown
// Classic script, not a module: the files share one global scope and load in order (see index.html).

// ---------- Markdown ----------
// A small renderer for what the helper actually writes. It builds DOM nodes (never innerHTML), so a reply can't inject markup.
// ponytail: no nested blocks inside list items and no reference links; swap in a library if replies need them.
const LIST_ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const indentOf = l => l.match(/^\s*/)[0].replace(/\t/g, '  ').length;
const blockStart = l => /^\s*(```|~~~|#{1,6}\s|>)/.test(l) || LIST_ITEM.test(l) || TABLE_ROW.test(l) || /^\s*((\*\s*){3,}|(-\s*){3,}|(_\s*){3,})$/.test(l);
function md(src) {
  const out = document.createDocumentFragment();
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  let i = 0, m;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    if ((m = line.match(/^\s*(```|~~~)\s*([\w+#.-]*)/))) {
      const code = [];
      for (i++; i < lines.length && !lines[i].trim().startsWith(m[1]); i++) code.push(lines[i]);
      i++;
      out.append(codeBlock(code.join('\n'), m[2]));
    } else if ((m = line.match(/^\s*(#{1,6})\s+(.*?)\s*#*\s*$/))) {
      const h = el('p', 'md-h md-h' + Math.min(m[1].length, 3));
      inline(h, m[2]); out.append(h); i++;
    } else if (/^\s*((\*\s*){3,}|(-\s*){3,}|(_\s*){3,})$/.test(line)) {
      out.append(el('hr')); i++;
    } else if (/^\s*>/.test(line)) {
      const q = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, ''));
      const b = el('blockquote'); b.append(md(q.join('\n'))); out.append(b);
    } else if (TABLE_ROW.test(line) && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1] || '')) {
      const cells = l => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      const t = el('table'), head = el('tr');
      cells(line).forEach(c => { const th = el('th'); inline(th, c); head.append(th); });
      t.append(head);
      for (i += 2; i < lines.length && TABLE_ROW.test(lines[i]); i++) {
        const tr = el('tr');
        cells(lines[i]).forEach(c => { const td = el('td'); inline(td, c); tr.append(td); });
        t.append(tr);
      }
      const wrap = el('div', 'md-table'); wrap.append(t); out.append(wrap);
    } else if (LIST_ITEM.test(line)) {
      let node; [node, i] = list(lines, i); out.append(node);
    } else {
      const p = el('p');
      let first = true;
      while (i < lines.length && lines[i].trim() && (first || !blockStart(lines[i]))) {
        if (!first) p.append(el('br'));
        inline(p, lines[i++].trim()); first = false;
      }
      out.append(p);
    }
  }
  return out;
}
function list(lines, i) {
  const base = indentOf(lines[i]), ordered = /^\s*\d/.test(lines[i]);
  const L = el(ordered ? 'ol' : 'ul');
  if (ordered && parseInt(lines[i], 10) > 1) L.start = parseInt(lines[i], 10);
  let li = null;
  while (i < lines.length) {
    const l = lines[i], m = l.match(LIST_ITEM), ind = indentOf(l);
    if (!l.trim()) {
      const next = lines[i + 1] || '';
      if (LIST_ITEM.test(next) && indentOf(next) >= base) { i++; continue; }
      break;
    }
    if (m && ind < base + 2) {
      if (ind < base || /\d/.test(m[2]) !== ordered) break;
      li = el('li'); inline(li, m[3]); L.append(li); i++;
    } else if (li && m) {
      let sub; [sub, i] = list(lines, i); li.append(sub);
    } else if (li && ind >= base + 2) {
      li.append(el('br')); inline(li, l.trim()); i++;
    } else break;
  }
  return [L, i];
}
const INLINE = /(`+)([^`][\s\S]*?)\1|\*\*(?=\S)(.+?)(?<=\S)\*\*|(?<!\w)__(?=\S)(.+?)(?<=\S)__(?!\w)|~~(.+?)~~|(?<![\w*])\*(?=[^\s*])(.+?)(?<=[^\s*])\*(?![\w*])|(?<!\w)_(?=[^\s_])(.+?)(?<=[^\s_])_(?!\w)|\[([^\]]+)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)|(https?:\/\/[^\s<>]*[^\s<>.,;:!?'")\]，。！？、）」』])/g;
function inline(parent, text) {
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > last) parent.append(text.slice(last, m.index));
    let n;
    if (m[2] !== undefined) n = el('code', null, m[2]);
    else if (m[3] || m[4]) { n = el('strong'); inline(n, m[3] || m[4]); }
    else if (m[5]) { n = el('del'); inline(n, m[5]); }
    else if (m[6] || m[7]) { n = el('em'); inline(n, m[6] || m[7]); }
    else n = link(m[8] || m[10], m[9] || m[10]);
    parent.append(n);
    last = m.index + m[0].length;
  }
  parent.append(text.slice(last));
}
// web links open in a new tab; links to the helper's own files open that file; anything else stays plain text
function link(label, href) {
  const f = href.match(/(?:^|\/)files\/([^/?#]+)$/);
  let url = null;
  if (/^(https?:|mailto:)/i.test(href)) url = href;
  else if (f) { try { url = fileUrl(decodeURIComponent(f[1])); } catch {} }
  if (!url) { const s = el('span'); inline(s, label); return s; }
  const a = el('a');
  a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
  inline(a, label);
  return a;
}
function codeBlock(code, lang) {
  const wrap = el('div', 'md-code'), head = el('div', 'md-code__head');
  head.append(el('span', null, lang || T('code')), copyButton(code));
  const pre = el('pre'), c = el('code');
  highlight(c, code, lang.toLowerCase());
  pre.append(c); wrap.append(head, pre);
  return wrap;
}
// ponytail: one generic highlighter (comments, strings, numbers, keywords) instead of a grammar per language
const KEYWORDS = new Set(('if else elif for while do return function def class import from export const let var new try catch except finally raise throw ' +
  'with as in of not and or is None null undefined nil true false True False this self async await yield break continue switch case default ' +
  'public private protected static void int float double string bool boolean char long fn pub struct enum impl match use mod type interface extends implements ' +
  'lambda pass global del echo then fi done esac local select insert update delete where create table into values join on group by order limit set').split(' '));
function highlight(node, code, lang) {
  if (!lang || /^(text|txt|plain|plaintext|md|markdown)$/.test(lang)) { node.textContent = code; return; }
  const hash = /^(py|python|sh|bash|shell|zsh|console|rb|ruby|ya?ml|toml|r|perl|pl|ini|conf|dockerfile|makefile|ps1|powershell)$/.test(lang);
  const dash = /^(sql|lua|hs|haskell)$/.test(lang);
  const markup = /^(html|xml|svg|vue)$/.test(lang);
  const comments = [hash && /#[^\n]*/.source, dash && /--[^\n]*/.source, !hash && !dash && !markup && /\/\/[^\n]*/.source,
    !hash && !markup && /\/\*[\s\S]*?\*\//.source, markup && /<!--[\s\S]*?-->/.source].filter(Boolean).join('|');
  const re = new RegExp(`(${comments})|("(?:\\\\.|[^"\\\\\\n])*"|'(?:\\\\.|[^'\\\\\\n])*'|\`(?:\\\\.|[^\`\\\\])*\`)|\\b(0x[\\da-fA-F]+|\\d[\\d_]*(?:\\.\\d+)?(?:[eE][+-]?\\d+)?)\\b|([A-Za-z_$][\\w$]*)`, 'g');
  let last = 0;
  for (const m of code.matchAll(re)) {
    const cls = m[1] ? 'tk-c' : m[2] ? 'tk-s' : m[3] ? 'tk-n' : (KEYWORDS.has(m[4]) || (lang === 'sql' && KEYWORDS.has(m[4].toLowerCase()))) ? 'tk-k' : null;
    if (!cls) continue;
    if (m.index > last) node.append(code.slice(last, m.index));
    node.append(el('span', cls, m[0]));
    last = m.index + m[0].length;
  }
  node.append(code.slice(last));
}
// what "Copy" puts on the clipboard: the reply without Markdown marks, ready to paste into a chat app
const plainText = t => t.replace(/^\s*(```|~~~).*$/gm, '').replace(/^\s*#{1,6}\s+/gm, '').replace(/\*\*|__|~~|`/g, '').replace(/(?<![\w*])\*(?=[^\s*])(.+?)(?<=[^\s*])\*(?![\w*])/g, '$1')
  .replace(/\[([^\]]+)\]\(\s*<?([^)\s>]+)>?\s*\)/g, (_, a, h) => /^https?:/.test(h) ? `${a} ${h}` : a).replace(/\n{3,}/g, '\n\n').trim();

// The helper ends a reply with a line like [[Blue|Add a photo|Landscape]] when it offers choices, or
// [[+Blue|Add a photo|Landscape]] when they may pick several (see AGENTS.*.md)
