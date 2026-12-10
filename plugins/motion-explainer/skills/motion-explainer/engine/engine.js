// The engine of an explainer video. It reads a theme (window.MX_THEME: colors, characters, pictures) and a
// script (window.MX_SCRIPT: cast, objects, scenes of beats, figures), lays out each scene so that actors and
// objects never overlap, plays the beats on a clock that can pause, resume and jump to a step, and draws the
// figures under the video from the same objects. Nothing in this file names a subject: every word on screen
// comes from the script, every picture from the theme or the script.
(() => {
'use strict';
const TH = window.MX_THEME, SC = window.MX_SCRIPT, UI = window.MX_UI || {};
const W = 896, H = 504;
const mx = document.querySelector('#me-player .mx');
const REDUCE = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// A number and the unit after it (20 USDC) stay on one line.
const rich = s => esc(s).replace(/(\d) (?=[A-Za-z])/g, '$1\u00a0').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const img = n => (TH.images || {})[n];
const color = k => TH.colors[k] || k;
const off = (e, v) => e.toggleAttribute('data-off', !!v);

/* Theme */
for (const [k, v] of Object.entries(TH.colors)) mx.style.setProperty('--' + k, v);
mx.style.setProperty('--font', TH.font);
/* The Sakuga VFX controls take the theme's colors through their own variables. */
for (const [k, v] of Object.entries({ ink: 'ink', card: 'paper', pri: 'primary', acc: 'accent', soft: 'primarySoft', tick: 'ok', fill: 'primary', dim: 'sub', track: 'line' }))
  if (TH.colors[v]) mx.style.setProperty('--sk-' + k, TH.colors[v]);
mx.style.setProperty('--sk-sh', '4px 5px 0 var(--sk-soft)');
mx.style.setProperty('--floor', TH.floorY + 'px');
for (const n of ['ok', 'ng']) if (img(n)) mx.style.setProperty('--img-' + n, `url(${img(n)})`);
/* The engine draws the rim of each character, so a picture holds none: white on a light background, and on
   a dark one a gray a little lighter than the background, which a white rim would float on. */
{
  const probe = el('i'); probe.style.color = TH.colors.bg; mx.append(probe);
  const rgb = (getComputedStyle(probe).color.match(/[\d.]+/g) || [255, 255, 255]).slice(0, 3).map(Number);
  probe.remove();
  const light = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255 > 0.5;
  mx.style.setProperty('--rim', light ? '#ffffff' : `rgb(${rgb.map(v => Math.round(v + (255 - v) * 0.15)).join(', ')})`);
}
if (TH.pixelated) mx.classList.add('pixel');
if (REDUCE) mx.classList.add('still-motion');

/* Frame */
const cv = el('div', 'cv'); mx.append(cv);
const bg = el('div', 'bg'); if (img('background')) bg.style.backgroundImage = `url(${img('background')})`;
const ttl = el('div', 'ttl', `<div class="vt">${TH.mark ? `<img alt="" src="${img(TH.mark)}">` : ''}<span>${esc(SC.title)}</span>${SC.subtitle ? `<small>${esc(SC.subtitle)}</small>` : ''}</div><div class="step"></div>`);
const stepEl = ttl.querySelector('.step');
const objLayer = el('div', 'objs'), actLayer = el('div', 'actors'), flyLayer = el('div', 'flies');
const NS = 'http://www.w3.org/2000/svg', svgEl = (tag, cls) => { const e = document.createElementNS(NS, tag); if (cls) e.setAttribute('class', cls); return e; };
const linkSvg = svgEl('svg', 'links'), linkLabels = el('div', 'linklabels');
linkSvg.setAttribute('viewBox', `0 0 ${W} ${H}`);
const bubble = el('div', 'bubble', '<p></p>'), bl = bubble.firstChild;
cv.append(bg, ttl, objLayer, linkSvg, linkLabels, actLayer, bubble, flyLayer);
const badge = el('div', 'pausebadge', '<svg class="ui" viewBox="0 0 34 34"><path class="ico" d="M11 6 L28 17 L11 28 Z"/></svg>');
mx.append(badge);
const ico = badge.querySelector('.ico');
const player = document.getElementById('me-player');
const playBtn = document.getElementById('me-play');
const playIco = playBtn && playBtn.querySelector('path');
const bar = document.getElementById('me-bar');
const barTrack = bar && bar.querySelector('.me-track');
const barFill = bar && bar.querySelector('.me-fill');
const timeEl = document.getElementById('me-time');
const speedBtn = document.getElementById('me-speed');
const speedMenu = document.getElementById('me-speed-menu');
const lineEl = document.getElementById('me-line');

/* Objects and their parts. R maps "object" and "object.part" to elements. */
const R = {}, OBJ = {}, RESTORE = [];
function reg(key, e, restore) { R[key] = e; if (restore) RESTORE.push([e, e.innerHTML]); }
function images(holder, base, states) {
  holder.dataset.state = 'base';
  for (const [k, n] of Object.entries({ base, ...(states || {}) })) { if (!n) continue; const i = el('img'); i.alt = ''; i.src = img(n); i.dataset.k = k; i.style.opacity = k === 'base' ? 1 : 0; holder.append(i); }
}
function swap(holder, state) { holder.dataset.state = state; for (const i of holder.querySelectorAll(':scope > img, :scope > .npic > img, :scope > .ppic > img, :scope > .vp > .shot > img')) i.style.opacity = i.dataset.k === state ? 1 : 0; }
function buildPart(oid, p) {
  let e;
  switch (p.type) {
    case 'text': e = el('p', 'part t-' + (p.style || 'body'), rich(p.text)); break;
    case 'button':
      // A Sakuga button sits in a holder, so that clearing it builds a fresh one without the landed check.
      if (p.look === 'sakuga') { e = el('div', 'part skbtn', `<sakuga-button>${esc(p.text)}</sakuga-button>`); break; }
      e = el('button', 'part btn', esc(p.text)); e.type = 'button'; e.tabIndex = -1; e.dataset.tone = p.tone || 'accent'; e._tone = e.dataset.tone; break;
    case 'row': e = el('div', 'part row'); if (p.justify) e.style.justifyContent = { start: 'flex-start', end: 'flex-end', center: 'center' }[p.justify]; for (const q of p.parts) e.append(buildPart(oid, q)); break;
    case 'tags': e = el('div', 'part tags'); for (const t of p.items) { const s = el('span', 'tg', esc(t.text)); s.dataset.tone = t.tone || 'primary'; s._tone = s.dataset.tone; s._off = !!t.hidden; off(s, t.hidden); e.append(s); if (t.id) reg(`${oid}.${t.id}`, s, true); } break;
    case 'checks': {
      // With the Sakuga look each row is a Sakuga checkbox, ticked when the row passes.
      const sk = p.look === 'sakuga';
      e = el('ul', 'part checks' + (p.style === 'plain' ? ' plain' : '') + (sk ? ' sk' : ''));
      for (const it of p.items) { const li = el('li', '', sk ? `<sakuga-checkbox>${rich(it.text)}</sakuga-checkbox><b class="tok"></b>` : `<span>${rich(it.text)}</span><b class="tok"></b>`); e.append(li); reg(`${oid}.${it.id}`, li, true); }
      break;
    }
    case 'slots': {
      e = el('div', 'part slots'); e.style.setProperty('--cols', p.cols || p.count);
      if (p.height) e.style.setProperty('--sh', p.height + 'px');
      e._items = Array.from({ length: p.count }, (_, i) => { const s = el('div', 'slot', p.numbered ? `<i>${i + 1}</i>` : ''); if (img(p.image)) s.style.setProperty('--img', `url(${img(p.image)})`); e.append(s); return s; });
      break;
    }
    case 'counter':
      // With the Sakuga look the count also fills a Sakuga progress bar toward the total.
      if (p.look === 'sakuga') { e = el('div', 'part counter skprog', `<sakuga-progress label="${esc(p.label || '')}"></sakuga-progress><p><b>${esc(p.start ?? 0)}</b> / ${esc(p.total)}${esc(p.unit || '')}</p>`); e._total = p.total; break; }
      e = el('div', 'part counter', `<b>${esc(p.start ?? 0)}</b>/${esc(p.total)}${esc(p.unit || '')}`); break;
    case 'image': {
      // Without a height, the box takes the shape of its picture at its width, so the picture shows whole there.
      const w = p.width || 110, h = p.height || Math.round(w * ((TH.aspect || {})[p.image] || 80 / 110));
      e = el('div', 'part pic'); e.style.width = w + 'px'; e.style.height = h + 'px'; images(e, p.image, p.states); break;
    }
    case 'field': e = el('div', 'part field', `<label>${esc(p.label)}</label><div class="box"><span class="val"></span><span class="ph">${esc(p.placeholder || '')}</span></div>`); break;
    default: throw new Error('unknown part type: ' + p.type);
  }
  e._off = !!p.hidden; off(e, p.hidden);
  if (p.id) reg(`${oid}.${p.id}`, e, ['text', 'button', 'counter', 'field'].includes(p.type));
  return e;
}
/* Nodes: pictures with short names, in rows, joined to their parent by lines. Used for org charts, shelves,
   folders with files: anything better shown as things than as sentences. */
const SVGNS = 'http://www.w3.org/2000/svg';
function nodeOf(n, size) {
  const d = el('div', 'node' + (n.tag ? ' tag' : '') + (n.chip ? ' chip' : '') + (n.float ? ' float' : ''));
  d.style.setProperty('--ns', (n.size || size || 86) + 'px');
  if (n.tone) d.style.setProperty('--tc', color(n.tone));
  if (n.rot != null) d.style.setProperty('--rot', n.rot + 'deg');
  if (!n.chip && !n.tag) { const pic = el('div', 'npic'); if (n.image) images(pic, n.image, n.states); else { pic.classList.add('blank'); images(pic, null, n.states); } d.append(pic); }
  d.dataset.state = 'base';
  d.append(el('span', 'nlabel', esc(n.label || '') + (n.sub ? `<small>${esc(n.sub)}</small>` : '')));
  if (!n.label) d.lastChild.dataset.off = '';
  d.append(el('b', 'tok'));
  d._label0 = d.querySelector('.nlabel').innerHTML;
  d._off = !!n.hidden; off(d, n.hidden);
  return d;
}
function buildNodes(oid, s) {
  const body = el('div', 'nodes' + (s.edges === 'string' ? ' strings' : '')); body.style.setProperty('--gap', (s.gap ?? 22) + 'px'); body.style.setProperty('--rowgap', (s.rowGap ?? 34) + 'px');
  const svg = document.createElementNS(SVGNS, 'svg'); svg.classList.add('edges');
  const halos = document.createElementNS(SVGNS, 'g'), lines = document.createElementNS(SVGNS, 'g');
  svg.append(halos, lines); body.append(svg); body._svg = svg;
  if (s.title) body.append(el('div', 'ntitle', esc(s.title)));
  body._nodes = [];
  body._style = s.edges === 'string' ? 'string' : 'tree';
  s.levels.forEach((level, li) => {
    const row = el('div', 'nrow');
    for (const n of level) {
      const d = nodeOf(n, s.size);
      d._parent = s.edges === false ? null : (n.parent ?? (li ? s.levels[li - 1][0].id : null));
      if (d._parent) {
        // Every line is one path in two layers: all the white halos first, then all the colored lines, so a
        // trunk shared by several children never shows a halo across another line.
        const mk = (cls, layer) => { const p = document.createElementNS(SVGNS, 'path'); p.setAttribute('class', cls); p.setAttribute('pathLength', '1'); layer.append(p); return p; };
        d._edge = body._style === 'string' ? [mk('line', lines)] : [mk('halo', halos), mk('line', lines)];
        edgeOff(d, n.hidden);
      }
      row.append(d); body._nodes.push(d);
      if (n.id) reg(`${oid}.${n.id}`, d, false);
    }
    body.append(row);
  });
  body._oid = oid;
  return body;
}
function edgeOff(d, v) { if (d._edge) for (const p of d._edge) off(p, v); }
function edgeGrow(d) { if (d._edge) for (const p of d._edge) { p.classList.remove('grow'); void p.getBoundingClientRect(); p.classList.add('grow'); } }
/* Positions inside a chart come from the layout (offsets), never from the screen, so a node that is still
   popping in or a chart that is still sliding into place gives the same lines as one at rest. */
function boxIn(e, body) {
  let x = 0, y = 0;
  for (let n = e; n && n !== body; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
  return { x, y, w: e.offsetWidth, h: e.offsetHeight, cx: x + e.offsetWidth / 2, b: y + e.offsetHeight };
}
function picBox(d, body) {
  const pic = d.querySelector('.npic');
  if (!pic) return boxIn(d.querySelector('.nlabel'), body);
  const shown = [...pic.querySelectorAll('img')].find(i => i.style.opacity !== '0' && i.offsetHeight);
  return boxIn(shown || pic, body);
}
/* A row whose nodes all hang from one node of an upper row sits under that node, not in the middle. */
function alignRows(body) {
  const cs = getComputedStyle(body), pl = parseFloat(cs.paddingLeft), inner = body.clientWidth - pl - parseFloat(cs.paddingRight);
  for (const row of body.querySelectorAll(':scope > .nrow')) {
    row.style.justifySelf = ''; row.style.marginLeft = '';
    if (row.classList.contains('empty')) continue;
    const ps = new Set([...row.children].map(d => d._parent));
    if (ps.size !== 1 || ps.has(null) || ps.has(undefined)) continue;
    const p = R[`${body._oid}.${[...ps][0]}`];
    if (!p || p.parentElement === row) continue;
    const w = row.offsetWidth, parent = picBox(p, body), centered = parent.cx - w / 2;
    let left = Math.max(pl, Math.min(pl + inner - w, centered));
    row.style.justifySelf = 'start'; row.style.marginLeft = (left - pl) + 'px';
    if (left !== centered) {
      const child = [...row.children].reduce((nearest, d) => Math.abs(picBox(d, body).cx - parent.cx) < Math.abs(picBox(nearest, body).cx - parent.cx) ? d : nearest);
      const aligned = left + parent.cx - picBox(child, body).cx;
      if (aligned >= pl && aligned + w <= pl + inner) {
        left = aligned; row.style.marginLeft = (left - pl) + 'px';
      }
    }
  }
}
function drawEdges(body) {
  if (!body || !body._svg) return;
  alignRows(body);
  body._svg.setAttribute('viewBox', `0 0 ${body.offsetWidth} ${body.offsetHeight}`);
  const by = new Map();
  for (const d of body._nodes) if (d._edge && !d.parentElement.classList.contains('empty')) { if (!by.has(d._parent)) by.set(d._parent, []); by.get(d._parent).push(d); }
  for (const [pid, kids] of by) {
    const p = R[`${body._oid}.${pid}`]; if (!p) continue;
    const pp = picBox(p, body);
    if (body._style === 'string') {
      // A tag hangs from the thing by a string: from just inside its lower edge to the hole at the top of the tag.
      for (const d of kids) {
        const t = boxIn(d.querySelector('.nlabel'), body), cx = t.cx, cy = t.y + 13;
        const sx = pp.cx + Math.max(-1, Math.min(1, (cx - pp.cx) / pp.w)) * pp.w * 0.24, sy = pp.b - pp.h * 0.1;
        const dd = `M${sx} ${sy} C${sx} ${sy + 46} ${cx} ${cy - 56} ${cx} ${cy}`;
        for (const path of d._edge) path.setAttribute('d', dd);
      }
      continue;
    }
    // One trunk down from the parent, one bus across all its children, one drop to each child.
    const px = pp.cx, py = boxIn(p, body).b + 6;
    const tops = kids.map(d => picBox(d, body));
    const bus = Math.round(py + (Math.min(...tops.map(t => t.y)) - 8 - py) / 2);
    kids.forEach((d, i) => {
      const cx = tops[i].cx, cy = tops[i].y - 8, sx = Math.sign(cx - px);
      const r = Math.max(0, Math.min(16, Math.abs(cx - px) / 2, bus - py - 2, cy - bus - 2));
      const dd = Math.abs(cx - px) < 1.5 ? `M${px} ${py} V${cy}` : `M${px} ${py} V${bus - r} Q${px} ${bus} ${px + sx * r} ${bus} H${cx - sx * r} Q${cx} ${bus} ${cx} ${bus + r} V${cy}`;
      for (const path of d._edge) path.setAttribute('d', dd);
    });
  }
}
/* A holder: a picture with a back and an optional front (a rail, a folder, a tray) and things hung on it or
   standing in it. The line they hang from or stand on comes from the anchors of the back picture. */
function buildHolder(oid, s) {
  const W0 = s.width || 440, H0 = W0 * ((TH.aspect || {})[s.back] || 0.6);
  const body = el('div', 'holder' + (s.labels === 'above' ? ' lab-above' : ''));
  const stage = el('div', 'hstage'); stage.style.width = W0 + 'px'; stage.style.height = H0 + 'px';
  const back = el('img', 'hb'); back.alt = ''; back.src = img(s.back); stage.append(back);
  if (s.front) { const f = el('img', 'hf'); f.alt = ''; f.src = img(s.front); stage.append(f); }
  body.append(stage);
  if (s.label) body.append(el('span', 'hlabel', esc(s.label)));
  const anchor = ((TH.anchors || {})[s.back] || {})[s.anchor || 'hang'];
  const line = (s.line ?? (anchor ? anchor[1] : 0.5)) * H0;
  body._standLine = line;
  body._nodes = [];
  // A thing with several pictures (an empty hanger that later holds a suit) is measured by all of them, and
  // every name sits on one line, so the names stay level whatever is hanging.
  const VB = (TH.vbox || {}), AS = (TH.aspect || {});
  const items = s.items.map(it => {
    const iw = it.width || s.itemWidth || 110, ih = iw * (AS[it.image] || 1);
    const vs = [it.image, ...Object.values(it.states || {})].map(n => VB[n] || [0, 0, 1, 1]);
    const vb = [Math.min(...vs.map(v => v[0])), Math.min(...vs.map(v => v[1])), Math.max(...vs.map(v => v[2])), Math.max(...vs.map(v => v[3]))];
    const own = VB[it.image] || [0, 0, 1, 1];
    const top = s.stand ? line - own[3] * ih : line - own[1] * ih;
    return { it, iw, ih, vb, top };
  });
  const labelLine = s.labels === 'above' ? Math.min(...items.map(m => m.top + m.vb[1] * m.ih)) - 8 : Math.max(...items.map(m => m.top + m.vb[3] * m.ih)) + 8;
  for (const { it, iw, ih, vb, top } of items) {
    const slot = el('div', 'hslot');
    slot.style.left = (it.x * W0) + 'px'; slot.style.top = top + 'px';
    const d = nodeOf(it, iw);
    const pic = d.querySelector('.npic'); pic.style.width = iw + 'px'; pic.style.height = ih + 'px';
    const lab = d.querySelector('.nlabel');
    if (s.labels === 'above') lab.style.bottom = (top + ih - labelLine) + 'px'; else lab.style.top = (labelLine - top) + 'px';
    const tok = d.querySelector('.tok'); tok.style.top = (vb[1] * ih + ih * (vb[3] - vb[1]) * 0.22 - 14) + 'px'; tok.style.right = ((1 - vb[2]) * iw - 14) + 'px';
    slot.append(d); stage.append(slot); body._nodes.push(d);
    if (it.id) reg(`${oid}.${it.id}`, d, false);
  }
  return body;
}
function buildScreen(oid, s) {
  const body = el('section', 'screen f-' + (s.frame || 'browser'));
  // The window shows the top of the page; a taller page is moved and zoomed inside it, as if scrolled.
  const SW = s.width || 620, ia = (TH.aspect && TH.aspect[s.image]) || 0.625, view = s.view || Math.min(ia, 0.62);
  body.style.setProperty('--w', SW + 'px');
  if (s.frame !== 'phone') body.append(el('div', 'bar', `<i></i><i></i><i></i><span>${esc(s.address || '')}</span>`));
  const vp = el('div', 'vp'); vp.style.height = (SW * view) + 'px';
  const shot = el('div', 'shot'); shot.style.height = (SW * ia) + 'px'; images(shot, s.image, s.states); vp.append(shot); body.append(vp);
  for (const [mid, m] of Object.entries(s.marks || {})) {
    const [x, y, w, h] = m.rect || m;
    const r = el('div', 'mark' + (m.kind ? ' k-' + m.kind : ''), '<span class="mtext"></span>');
    Object.assign(r.style, { left: x * 100 + '%', top: y * 100 + '%', width: w * 100 + '%', height: h * 100 + '%', fontSize: (h * SW * ia * 0.46) + 'px' });
    r._rect = [x, y, w, h]; r._off = true; off(r, true); shot.append(r); reg(`${oid}.${mid}`, r, false);
  }
  const cur = el('div', 'cursor', '<svg class="ui" viewBox="0 0 24 24"><path d="M5 2 L5 20 L9.6 15.6 L12.8 22.4 L16 21 L12.8 14.4 L19 14.4 Z" fill="#1c1a18" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/></svg>');
  off(cur, true); shot.append(cur);
  Object.assign(body, { _shot: shot, _cursor: cur, _z: 1, _W: SW, _Hv: SW * view, _Hs: SW * ia });
  return body;
}
/* Moves and zooms the page so that rect [x, y, w, h] (fractions of the page) fills the window; null shows its top. */
function focusOn(body, rect, pad = 0.03) {
  const SW = body._W, Hv = body._Hv, Hs = body._Hs;
  let z = 1, tx = 0, ty = 0;
  if (rect) {
    const [x, y, w, h] = rect, rw = w * SW, rh = h * Hs, p = pad * SW;
    z = Math.max(1, Math.min(SW / (rw + 2 * p), Hv / (rh + 2 * p), 4));
    tx = Math.min(0, Math.max(SW - SW * z, SW / 2 - (x * SW + rw / 2) * z));
    ty = Math.min(0, Math.max(Hv - Hs * z, Hv / 2 - (y * Hs + rh / 2) * z));
  }
  body._z = z; body._shot.style.setProperty('--z', z);
  body._shot.style.transform = `translate(${tx}px, ${ty}px) scale(${z})`;
}
function tapAt(body, mark, f) {
  const cur = body._cursor, [x, y, w, h] = mark._rect;
  off(cur, false);
  cur.style.left = (x + w * 0.62) * 100 + '%'; cur.style.top = (y + h * 0.55) * 100 + '%';
  if (f) later(620, () => { mark.classList.remove('click'); void mark.offsetWidth; mark.classList.add('click'); });
}
for (const [id, s] of Object.entries(SC.objects)) {
  let body;
  if (s.type === 'nodes') body = buildNodes(id, s);
  else if (s.type === 'holder') body = buildHolder(id, s);
  else if (s.type === 'screen') body = buildScreen(id, s);
  else if (s.type === 'prop') {
    // The picture takes its height from the tallest of its states before any picture loads, so the layout
    // never measures a prop smaller than it shows.
    const PW = s.width || 160, AS = TH.aspect || {}, VB = TH.vbox || {};
    body = el('div', 'prop'); body.style.width = PW + 'px';
    const picH = PW * Math.max(...[s.image, ...Object.values(s.states || {})].map(n => AS[n] || 1));
    const ownH = PW * (AS[s.image] || 1), own = VB[s.image] || [0, 0, 1, 1];
    const pic = el('div', 'ppic'); pic.style.height = picH + 'px';
    images(pic, s.image, s.states); body.append(pic); body._pic = pic;
    body._standBottom = (picH - ownH) / 2 + own[3] * ownH;
    if (s.label) body.append(el('span', 'plabel', esc(s.label)));
  } else {
    body = el('section', 'card' + (s.frame ? ' f-' + s.frame : '')); body.style.setProperty('--w', (s.width || 320) + 'px');
    if (s.frame === 'browser') body.append(el('div', 'bar', `<i></i><i></i><i></i><span>${esc(s.address || '')}</span>`));
    if (s.frame === 'phone') body.append(el('div', 'notch'));
    if (s.title && s.band) { const b = el('div', 'band', esc(s.title) + (s.note ? `<small>${esc(s.note)}</small>` : '')); b.style.background = color(s.band); body.append(b); }
    else if (s.title) body.append(el('div', 'head', `<i style="background:${color(s.dot || 'primary')}"></i>${esc(s.title)}${s.note ? `<small>${esc(s.note)}</small>` : ''}`));
    for (const p of s.parts || []) body.append(buildPart(id, p));
    // A Sakuga control throws its effects past its edges, so its card does not clip them.
    if (JSON.stringify(s.parts || []).includes('"look":"sakuga"')) body.classList.add('has-sk');
  }
  const wrap = el('div', 'obj'); wrap.dataset.object = id; wrap.append(body); off(wrap, true); objLayer.append(wrap);
  OBJ[id] = { wrap, body, spec: s }; R[id] = body;
}
/* A row whose nodes are all hidden takes no room, so a chart grows as its rows appear. */
function rowsOf(body) { let changed = false; for (const row of body.querySelectorAll(':scope > .nrow')) { const empty = !row.querySelector('.node:not([data-off])'); if (row.classList.contains('empty') !== empty) { row.classList.toggle('empty', empty); changed = true; } } return changed; }
/* When a row appears or goes, the chart takes its new shape at once while its thing would slide to its new place, so
   a node on screen would jump with the chart and slide back. The thing takes its new place at once instead, and its
   nodes on screen move from where they were to where they are now in one straight slide. */
function refreshNodes(e, f) {
  const body = e.closest('.nodes'); if (!body) return;
  const wrap = body.closest('.obj'), glides = f && !REDUCE && wrap && wrap.style.left && !wrap.hasAttribute('data-off');
  const stay = glides ? [...body.querySelectorAll(':scope > .nrow:not(.empty) .node:not([data-off])')].filter(d => d !== e).map(d => d.querySelector('.npic') || d) : [];
  const before = stay.length ? centerOn(stay) : null, was = before && wrap.getBoundingClientRect().width / wrap.offsetWidth;
  if (rowsOf(body)) {
    if (before) { if (wrap._glide) wrap._glide.cancel(); wrap.classList.add('snap'); }
    layout();
    if (before) { void wrap.offsetWidth; wrap.classList.remove('snap'); glideFrom(wrap, before, was, stay); }
  }
  drawEdges(body);
}
const centerOn = list => list.reduce((s, e) => { const r = e.getBoundingClientRect(); return [s[0] + (r.left + r.width / 2) / list.length, s[1] + (r.top + r.height / 2) / list.length]; }, [0, 0]);
/* The thing starts at a translate and a scale that put its nodes back where they were on screen, and both ease to
   none. Its origin is its top left corner, so a point of it moves on a straight line between its two places. */
function glideFrom(wrap, before, was, stay) {
  const now = wrap.getBoundingClientRect(), after = centerOn(stay), r = was / (now.width / wrap.offsetWidth);
  const dx = (before[0] - now.left - r * (after[0] - now.left)) / k, dy = (before[1] - now.top - r * (after[1] - now.top)) / k;
  if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && Math.abs(r - 1) < 0.002) return;
  const ease = getComputedStyle(wrap).getPropertyValue('--ease').trim() || 'ease';
  wrap._glide = wrap.animate([{ translate: `${dx}px ${dy}px`, scale: `${r}` }, { translate: '0px 0px', scale: '1' }], { duration: 600, easing: ease });
  wrap._glide.playbackRate = rate;
}
addEventListener('load', () => { for (const id in OBJ) drawEdges(OBJ[id].body); });
for (const id in OBJ) if (OBJ[id].body._nodes) { rowsOf(OBJ[id].body); drawEdges(OBJ[id].body); }
if (document.fonts) document.fonts.ready.then(() => { for (const id in OBJ) if (OBJ[id].body._nodes) drawEdges(OBJ[id].body); });

/* Actors */
const ACT = {};
for (const [id, a] of Object.entries(SC.cast)) {
  const ch = TH.characters[a.character];
  const w = el('div', 'actor', `<div class="inner"><img alt=""></div><span class="emote"></span>${a.label ? `<span class="label">${esc(a.label)}</span>` : ''}`);
  w.dataset.actor = id;
  const width = ch.width * (a.scale || 1);
  w.style.width = width + 'px';
  if (a.tone) w.querySelector('.label').style.background = color(a.tone);
  off(w, true); actLayer.append(w);
  ACT[id] = { w, ch, width, height: width * ch.aspect, img: w.querySelector('img'), emote: w.querySelector('.emote'), face: null, label: a.label || '' };
  R[id] = w;
}
function face(id, f) {
  const A = ACT[id], faces = A.ch.faces, name = faces[f] ? f : (A.ch.default || Object.keys(faces)[0]);
  if (A.face !== name) { A.img.src = img(faces[name]); A.face = name; }
}
const EMOTE_TONE = { '!': 'accent', '♪': 'yellow', '?': 'primary' };
function emote(id, sym) { const e = ACT[id].emote; if (!sym) { e.removeAttribute('data-on'); return; } e.textContent = sym; e.dataset.tone = EMOTE_TONE[sym] || 'accent'; e.setAttribute('data-on', ''); }
function act(id, a, f) {
  const w = ACT[id].w; w.classList.remove('hop', 'shake', 'write');
  if (!a || a === 'still') return;
  if (a === 'write' || f) { void w.offsetWidth; w.classList.add(a); }
}

/* Links: an arrow from one thing to another with a short label, declared by a scene, so the reader sees
   what goes where. The arrow runs between the edges of the two boxes at their final places in the layout. */
const LK = {};
for (const s of SC.scenes) for (const l of s.links || []) {
  // The dots ride on the line and on into the head up to its tip, so they are drawn last, over the head.
  const g = svgEl('g', 'link'), path = svgEl('path', 'line'), flow = svgEl('path', 'flow'), head = svgEl('path', 'head');
  g.append(path, head, flow); linkSvg.append(g);
  // The ends and the mark of a meant overlap let play.py tell which things an arrow joins.
  Object.assign(g.dataset, { link: l.id, from: l.from, to: l.to });
  if (l.overlap) g.dataset.overlap = '';
  const label = l.label ? el('span', 'llabel', rich(l.label)) : null;
  if (label) { label.dataset.link = l.id; if (l.overlap) label.dataset.overlap = ''; linkLabels.append(label); }
  for (const e of [g, label]) if (e) { e.dataset.tone = l.tone || 'sub'; off(e, true); }
  if (l.dash) g.classList.add('dash');
  LK[l.id] = { ...l, g, path, flow, head, label, on: false };
}
function linkBox(id) {
  if (OBJ[id]) {
    const w = OBJ[id].wrap; if (w.hasAttribute('data-off')) return null;
    const s = parseFloat((w.style.transform.match(/scale\(([\d.]+)\)/) || [0, 1])[1]), b = OBJ[id].body;
    return { x: parseFloat(w.style.left), y: parseFloat(w.style.top), w: b.offsetWidth * s, h: b.offsetHeight * s };
  }
  if (ACT[id]) { const A = ACT[id]; if (A.w.hasAttribute('data-off')) return null; return { x: parseFloat(A.w.style.left), y: TH.floorY - A.height, w: A.width, h: A.height }; }
  return null;
}
function edgePoint(b, dx, dy, pad) {
  const hw = b.w / 2 + pad, hh = b.h / 2 + pad, t = Math.min(dx ? hw / Math.abs(dx) : 1e9, dy ? hh / Math.abs(dy) : 1e9);
  return [b.x + b.w / 2 + dx * t, b.y + b.h / 2 + dy * t];
}
function drawLinks() {
  const shown = Object.values(LK).filter(l => l.on);
  for (const l of Object.values(LK)) {
    const a = l.on && linkBox(l.from), b = l.on && linkBox(l.to);
    off(l.g, !(a && b)); if (l.label) off(l.label, !(a && b));
    // An arrow that goes off drops its grow animation too: the animation holds the label at full opacity,
    // which would keep the label of an earlier scene on screen over the next one.
    if (!a || !b) { for (const e of [l.g, l.label]) if (e) e.classList.remove('grow', 'late'); continue; }
    let dx = (b.x + b.w / 2) - (a.x + a.w / 2), dy = (b.y + b.h / 2) - (a.y + a.h / 2);
    const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
    // Two arrows between the same two things, one each way, bow apart, one above and one below the straight line.
    const twin = shown.some(o => o !== l && o.from === l.to && o.to === l.from), bow = twin ? 30 : 0;
    const p0 = edgePoint(a, dx, dy, 6), p1 = edgePoint(b, -dx, -dy, 10);
    const c = [(p0[0] + p1[0]) / 2 - dy * bow, (p0[1] + p1[1]) / 2 + dx * bow];
    let tx = p1[0] - c[0], ty = p1[1] - c[1]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    // The head is a notched point. The line stops inside it, 12 pixels back from the tip, where the head is
    // wider than the line, so the round end of the line never pokes out of the tip.
    const L = 21, Wd = 13, NOTCH = 0.72, hx = p1[0] + tx * 2, hy = p1[1] + ty * 2, ex = hx - tx * 12, ey = hy - ty * 12;
    const d = `M${p0[0].toFixed(1)} ${p0[1].toFixed(1)} Q${c[0].toFixed(1)} ${c[1].toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
    // The dots go on along the axis of the head to 5 pixels short of the tip, so a dot never pokes past it.
    l.path.setAttribute('d', d); l.flow.setAttribute('d', `${d} L${(hx - tx * 5).toFixed(1)} ${(hy - ty * 5).toFixed(1)}`);
    l.head.setAttribute('d', `M${hx.toFixed(1)} ${hy.toFixed(1)} L${(hx - tx * L - ty * Wd).toFixed(1)} ${(hy - ty * L + tx * Wd).toFixed(1)} L${(hx - tx * L * NOTCH).toFixed(1)} ${(hy - ty * L * NOTCH).toFixed(1)} L${(hx - tx * L + ty * Wd).toFixed(1)} ${(hy - ty * L - tx * Wd).toFixed(1)} Z`);
    // The label stands beside the middle of the arrow, not on it, so the line stays whole: above a level
    // arrow, right of an upright one, and on the outside of a bowed one.
    if (l.label) {
      const mx0 = (p0[0] + 2 * c[0] + p1[0]) / 4, my0 = (p0[1] + 2 * c[1] + p1[1]) / 4;
      let nx = -(p1[1] - p0[1]), ny = p1[0] - p0[0]; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
      if (bow ? (nx * -dy + ny * dx) < 0 : (Math.abs(ny) > 0.35 ? ny > 0 : nx < 0)) { nx = -nx; ny = -ny; }
      // 18 pixels from the middle of the line leaves about 10 pixels between the label and the outline of the
      // line. The wings of the head reach 10 pixels farther out, so a label that reaches along the arrow to
      // within 10 pixels of the back corners of the head, as on a short arrow, stands 28 pixels out.
      const lw = l.label.offsetWidth, lh = l.label.offsetHeight;
      const along = Math.abs(ny) * lw / 2 + Math.abs(nx) * lh / 2, toHead = Math.hypot(p1[0] - mx0, p1[1] - my0) - (L - 2);
      const apart = (along + 10 > toHead ? 28 : 18) + Math.abs(nx) * lw / 2 + Math.abs(ny) * lh / 2;
      l.label.style.left = (mx0 + nx * apart) + 'px'; l.label.style.top = (my0 + ny * apart) + 'px';
    }
  }
}
function linkOn(l, on, f) {
  l.on = on; drawLinks();
  if (on && f) { for (const e of [l.g, l.label]) if (e) { e.classList.remove('grow'); void e.getBoundingClientRect(); e.classList.add('grow'); } }
}

/* Layout: actors take columns at the left and right edges, objects share the space between them. */
let comp = { cast: [], columns: [] }, speaker = null;
// With chapters on the bar alone, the top row of the frame is empty and the things may rise into it.
const PAD = 12, ACOL = 150, GAP = 18, TOP = SC.chapters === 'bar' ? 36 : 84, BOTTOM = H - 26;
function placeAt(e, left, top, scale, after) {
  const was = e.hasAttribute('data-off');
  if (was) e.classList.add('snap');
  if (was && after) e.classList.add('after');
  e.style.left = left + 'px';
  if (top != null) e.style.top = top + 'px';
  if (scale != null) e.style.transform = `scale(${scale})`;
  off(e, false);
  if (was) { void e.offsetWidth; e.classList.remove('snap', 'after'); }
}
/* Whether a thing on screen would slide to another place, or to another size. */
function slides(e, left, top, scale) {
  if (e.hasAttribute('data-off') || !e.style.left) return false;
  const far = (a, b, d) => b != null && Math.abs(parseFloat(a) - b) > d;
  return far(e.style.left, left, 1) || far(e.style.top, top, 1) || far(e.style.transform.replace(/[^\d.]/g, ''), scale, 0.005);
}
/* A Sakuga progress bar keeps drawing its cloud on the page-wide canvas for as long as it is in the page, even
   when its thing has faded out. So a thing that leaves the scene takes its bars out of the page, which stops
   their drawing, and puts them back when it returns. */
function park(body, away) {
  if (away) for (const e of body.querySelectorAll('sakuga-progress')) { const mark = document.createComment('parked'); mark._el = e; e.replaceWith(mark); (body._parked = body._parked || []).push(mark); }
  else if (body._parked) { for (const m of body._parked) if (m.parentNode) m.replaceWith(m._el); body._parked = null; }
}
function layout() {
  const plan = [], put = (e, left, top = null, scale = null) => plan.push([e, left, top, scale]);
  const cast = comp.cast.filter(c => ACT[c.id]);
  cast.forEach((c, i) => { c._side = c.side || (i % 2 ? 'right' : 'left'); ACT[c.id].w.dataset.side = c._side; });
  const left = cast.filter(c => c._side === 'left'), right = cast.filter(c => c._side === 'right');
  const col = c => Math.max(ACOL, ACT[c.id].width + 8);
  let x = PAD;
  for (const c of left) { put(ACT[c.id].w, x + (col(c) - ACT[c.id].width) / 2); x += col(c); }
  let xr = W - PAD;
  for (const c of right) { xr -= col(c); put(ACT[c.id].w, xr + (col(c) - ACT[c.id].width) / 2); }
  for (const id in ACT) if (!cast.some(c => c.id === id)) off(ACT[id].w, true);

  // A scene with arrows leaves room for them: wider gaps between columns and from the cast.
  // An arrow from a member of the cast needs more room on that side, for the arrow and the label above it.
  // A label keeps its size while the things scale, so a gap holds the widest label of the scene and 16 pixels.
  // A shake moves a thing 8 pixels and tilts it 3 degrees, which reaches about 16 pixels at the largest scale,
  // so in a scene that shakes a thing, a gap also holds that reach on each side of the label.
  let gx = comp.links ? 80 : GAP;
  const gy = comp.links ? 58 : GAP, room = comp.links ? 30 : 0;
  const onLinks = (comp.linkIds || []).map(id => LK[id]), margin = comp.shakes ? 16 + 32 : 16;
  const wide = ls => Math.max(0, ...ls.map(l => l.label ? l.label.offsetWidth + margin : 0));
  const need = wide(onLinks);
  const touches = side => {
    const ls = onLinks.filter(l => side.some(c => c.id === l.from || c.id === l.to));
    return ls.length ? Math.max(60, wide(ls) - room - 4) : 0;
  };
  const x0 = left.length ? x + 4 + room + touches(left) : 30, x1 = right.length ? xr - 4 - room - touches(right) : W - 30;
  const cols = comp.columns.map(c => c.filter(id => OBJ[id])).filter(c => c.length);
  const shown = new Set(cols.flat());
  for (const id in OBJ) if (!shown.has(id)) off(OBJ[id].wrap, true);
  for (const id in OBJ) park(OBJ[id].body, !shown.has(id));
  if (cols.length) {
    const dims = cols.map(c => {
      const ws = c.map(id => OBJ[id].body.offsetWidth), hs = c.map(id => OBJ[id].body.offsetHeight);
      return { w: Math.max(...ws), h: hs.reduce((a, b) => a + b, 0) + gy * (c.length - 1), ws, hs };
    });
    const sumW = dims.reduce((a, d) => a + d.w, 0), maxH = Math.max(...dims.map(d => d.h)), n = cols.length - 1;
    const cap = Math.min(comp.zoom || 1.3, (BOTTOM - TOP) / maxH), scaleAt = g => Math.min(cap, (x1 - x0) / (sumW + g * n));
    // Widen the gaps until a gap at the scale of the scene holds the label: at the scale the zoom and the height
    // allow when the width still fits, or where the width sets the scale, at g * (x1 - x0) / (sumW + g * n) = need.
    if (n && gx * scaleAt(gx) < need) {
      const g = need / cap;
      gx = scaleAt(g) >= cap ? g : need * sumW / Math.max(1, (x1 - x0) - need * n);
    }
    const totW = sumW + gx * n, s = scaleAt(gx);
    // The objects center on the frame, and move off the middle only as far as the cast needs.
    let cx = Math.max(x0, Math.min(x1 - totW * s, W / 2 - totW * s / 2));
    const tops = dims.map(d => TOP + ((BOTTOM - TOP) - d.h * s) / 2);
    let floorY = null;
    if (comp.floor) cols.forEach((c, i) => {
      const j = c.indexOf(comp.floor), floor = OBJ[comp.floor];
      if (j < 0 || !floor) return;
      const before = dims[i].hs.slice(0, j).reduce((a, h) => a + h + gy, 0);
      floorY = tops[i] + (before + floor.body.querySelector('.hstage').offsetTop + floor.body._standLine) * s;
    });
    cols.forEach((c, i) => {
      const d = dims[i];
      let cy = tops[i];
      if (floorY != null && c.length === 1 && OBJ[c[0]].spec.type === 'prop') {
        cy = Math.max(TOP, Math.min(BOTTOM - d.h * s, floorY - OBJ[c[0]].body._standBottom * s));
      }
      c.forEach((id, j) => { put(OBJ[id].wrap, cx + (d.w - d.ws[j]) * s / 2, cy, s); cy += (d.hs[j] + gy) * s; });
      cx += (d.w + gx) * s;
    });
  }
  // A thing that arrives while a thing that stays slides waits until the slide ends, so it never fades in over
  // the sliding one.
  const after = plan.some(a => slides(...a));
  for (const a of plan) placeAt(...a, after);
  placeBubble();
  drawLinks();
}
function placeBubble() {
  const A = speaker && ACT[speaker];
  if (!A || A.w.hasAttribute('data-off')) { off(bubble, true); return; }
  const left = parseFloat(A.w.style.left), cx = left + A.width / 2;
  const bx = Math.max(8, Math.min(W - 158, cx - 75));
  bubble.style.left = bx + 'px';
  bubble.style.bottom = (H - TH.floorY + A.height * (A.ch.head ?? 1) + 12) + 'px';
  bubble.style.setProperty('--tail', Math.max(22, Math.min(128, cx - bx)) + 'px');
  off(bubble, false);
}
/* The line under the video, for a screen too narrow to read the bubble. */
function caption(who, text) {
  if (!lineEl) return;
  lineEl.innerHTML = text ? (who && ACT[who].label ? `<b>${esc(ACT[who].label)}</b>` : '') + `<span>${rich(text)}</span>` : '';
}

/* Effects from the bundled Sakuga VFX core, sized to the scaled frame. A reader who asks for reduced motion
   sees none. */
const FX = window.SakugaFX;
let k = 1;
if (FX && TH.fx) Object.assign(FX.P, TH.fx);
function target(t) { return R[t] || (OBJ[t] && OBJ[t].body); }
const wordBoxes = new Map();
function wordShape(name, size, rot) {
  let b = wordBoxes.get(name);
  if (!b) {
    const c = FX.paint(name);
    if (!c) return null;
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 12) {
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1);
    }
    if (x1 < x0) return null;
    b = { x0: x0 - c.width / 2, y0: y0 - c.height / 2, x1: x1 - c.width / 2, y1: y1 - c.height / 2 };
    wordBoxes.set(name, b);
  }
  const s = size / FX.words[name][0], co = Math.cos(rot), si = Math.sin(rot);
  const turn = (x, y) => [x * co - y * si, x * si + y * co];
  const corners = (pad) => [turn(b.x0 * s - pad, b.y0 * s - pad), turn(b.x1 * s + pad, b.y0 * s - pad), turn(b.x1 * s + pad, b.y1 * s + pad), turn(b.x0 * s - pad, b.y1 * s + pad)];
  const bare = corners(0), xs = bare.map(p => p[0]);
  return { corners: corners(4), width: Math.max(...xs) - Math.min(...xs) };
}
function wordAt(shape, x, y) { return shape.corners.map(p => [p[0] + x, p[1] + y]); }
function project(poly, axis) { const a = poly.map(p => p[0] * axis[0] + p[1] * axis[1]); return [Math.min(...a), Math.max(...a)]; }
function polygonsMeet(a, b) {
  const axes = [[1, 0], [0, 1]];
  for (let i = 0; i < a.length; i++) { const p = a[i], q = a[(i + 1) % a.length]; axes.push([p[1] - q[1], q[0] - p[0]]); }
  return axes.every(axis => { const x = project(a, axis), y = project(b, axis); return x[1] >= y[0] && y[1] >= x[0]; });
}
function meetsRect(poly, r) { return polygonsMeet(poly, [[r.left, r.top], [r.right, r.top], [r.right, r.bottom], [r.left, r.bottom]]); }
function pointSegmentDistance(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = dx * dx + dy * dy;
  const t = d ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / d)) : 0;
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
}
function nearPolygon(p, poly, radius) {
  let sign = 0, inside = true;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], cross = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    if (cross) { const s = Math.sign(cross); if (sign && s !== sign) inside = false; sign ||= s; }
  }
  return inside || poly.some((a, i) => pointSegmentDistance(p, a, poly[(i + 1) % poly.length]) <= radius);
}
// Read the settled frame so a pop-in cannot hide the picture, text, or line the word must avoid.
function atAnimationEnd(read) {
  const moved = [];
  for (const a of document.getAnimations()) {
    const timing = a.effect && a.effect.getComputedTiming(), end = timing && timing.endTime;
    if (a.playState !== 'running' || !Number.isFinite(end)) continue;
    try { const now = a.currentTime; a.currentTime = end; moved.push([a, now]); } catch (_) {}
  }
  try { return read(); }
  finally { for (const [a, now] of moved) try { a.currentTime = now; } catch (_) {} }
}
function effectObstacles() {
  return atAnimationEnd(() => {
    const pageRect = r => ({ left: r.left + scrollX, top: r.top + scrollY, right: r.right + scrollX, bottom: r.bottom + scrollY });
    const visible = e => {
      if (!e || !e.isConnected || e.closest('.flies, [data-off]')) return false;
      for (let n = e; n && n !== cv.parentElement; n = n.parentElement) {
        const s = getComputedStyle(n);
        if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
      }
      const r = e.getBoundingClientRect(); return r.width > 0 || r.height > 0;
    };
    // Empty pictures, slots, and status marks are drawn by CSS, but are still things the word must avoid.
    const boxes = [...cv.querySelectorAll('.objs img, .actor img, .bubble, .npic, .nlabel, .plabel, .hlabel, .slot, .tok, .mark, .stamp, .emote')]
      .filter(e => !e.matches('.npic img'));
    const rects = boxes.filter(visible).map(e => pageRect(e.getBoundingClientRect()));
    const walker = document.createTreeWalker(cv, NodeFilter.SHOW_TEXT);
    for (let n; n = walker.nextNode();) {
      if (!n.nodeValue.trim() || !visible(n.parentElement)) continue;
      const range = new Range(); range.selectNodeContents(n);
      for (const r of range.getClientRects()) if (r.width && r.height) rects.push(pageRect(r));
    }
    const lines = [];
    for (const path of cv.querySelectorAll('.edges path.line, .links path.line')) {
      if (!visible(path)) continue;
      try {
        const matrix = path.getScreenCTM(), length = path.getTotalLength();
        if (!matrix || !length) continue;
        const scale = Math.max(Math.hypot(matrix.a, matrix.b), Math.hypot(matrix.c, matrix.d));
        const count = Math.max(1, Math.ceil(length * scale / 2));
        const radius = parseFloat(getComputedStyle(path).strokeWidth) * scale / 2;
        for (let i = 0; i <= count; i++) { const p = path.getPointAtLength(length * i / count).matrixTransform(matrix); lines.push({ p: [p.x + scrollX, p.y + scrollY], radius }); }
      } catch (_) {}
    }
    return { stage: pageRect(cv.getBoundingClientRect()), rects, lines };
  });
}
function freeWordSpot(name, x, y, size, rot) {
  const shape = wordShape(name, size, rot);
  if (!shape) return [x, y];
  const obstacles = effectObstacles();
  const bounds = poly => ({ left: Math.min(...poly.map(p => p[0])), top: Math.min(...poly.map(p => p[1])), right: Math.max(...poly.map(p => p[0])), bottom: Math.max(...poly.map(p => p[1])) });
  const first = wordAt(shape, x, y), limit = shape.width * 2, reach = bounds(first);
  reach.left -= limit; reach.top -= limit; reach.right += limit; reach.bottom += limit;
  // Only things that a nearby candidate could touch take part in the ring search.
  const rects = obstacles.rects.filter(r => r.right >= reach.left && r.left <= reach.right && r.bottom >= reach.top && r.top <= reach.bottom);
  const lines = obstacles.lines.filter(l => l.p[0] + l.radius >= reach.left && l.p[0] - l.radius <= reach.right && l.p[1] + l.radius >= reach.top && l.p[1] - l.radius <= reach.bottom);
  const blocked = poly => rects.some(r => meetsRect(poly, r)) || lines.some(l => nearPolygon(l.p, poly, l.radius));
  // A clear first spot stays exact; only a covered word searches inside the stage.
  if (!blocked(first)) return [x, y];
  const inside = poly => poly.every(p => p[0] >= obstacles.stage.left && p[0] <= obstacles.stage.right && p[1] >= obstacles.stage.top && p[1] <= obstacles.stage.bottom);
  const onRing = (radius, arc) => {
    const count = Math.max(8, Math.ceil(Math.PI * 2 * radius / arc));
    for (let i = 0; i < count; i++) {
      const angle = Math.PI * 2 * i / count, q = [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius], poly = wordAt(shape, q[0], q[1]);
      if (inside(poly) && !blocked(poly)) return q;
    }
    return null;
  };
  let coarse = null, coarseRadius = 0;
  for (let ring = 1; ring <= Math.ceil(limit / 4); ring++) {
    const radius = Math.min(ring * 4, limit), q = onRing(radius, 4);
    if (q) { coarse = q; coarseRadius = radius; break; }
  }
  if (coarse) {
    // Recheck the first clear band one pixel at a time so the coarse search does not move the word too far.
    for (let radius = Math.max(1, coarseRadius - 4); radius <= coarseRadius; radius++) {
      const q = onRing(radius, 2);
      if (q) return q;
    }
    return coarse;
  }
  return [x, y];
}
function effect(spec, at, point) {
  if (REDUCE || !FX || !spec || !at) return;
  const o = typeof spec === 'string' ? { word: spec } : spec;
  const p = point ? FX.at(at, point[0], point[1]) : FX.at(at, .5, .5);
  if (o.word) {
    const size = (o.size || 88) * k, rot = o.rot ?? -0.12;
    const q = freeWordSpot(o.word, p.x + (o.dx ?? 0) * k, p.y + (o.dy ?? -46) * k, size, rot);
    FX.sfx(o.word, q[0], q[1], { size, rot });
  }
  if (o.burst) { FX.burst(p.x, p.y, { r: (o.burst === true ? 56 : o.burst) * k }); FX.shards(p.x, p.y, { n: 7, speed: 230 * k }); }
  if (o.kira) FX.kira(p.x + (o.kdx ?? 40) * k, p.y - 20 * k, { r: 11 * k });
  if (o.puff) { const q = point ? p : FX.at(at, .5, 1); FX.puff(q.x - q.w * .4, q.y, { n: 4, vx: -26, size: 13 * k }); FX.puff(q.x + q.w * .4, q.y, { n: 4, vx: 26, size: 13 * k }); }
  if (o.slash) FX.slash(p.x, p.y, { len: 110 * k, ang: -0.6, thick: 12 * k });
  if (o.ring) {
    const picture = at._pic || at.querySelector(':scope > .npic') || at;
    const c = cv.getBoundingClientRect(), r = picture.getBoundingClientRect(), e = el('div', 'ring');
    const w = r.width / k + 16, h = r.height / k + 16;
    // The ring follows the shape of the picture: a round picture keeps its round corners, and any other picture gets
    // a rounded rectangle. An arc of radius q around a corner 8 pixels inside it holds that corner while
    // (q - 8) * sqrt(2) <= q, so the radius stays at 27 pixels or less.
    const corner = getComputedStyle(picture).borderTopLeftRadius;
    const radius = corner.endsWith('%') ? corner : Math.min(27, 8 + (parseFloat(corner) || 0)) + 'px';
    flyLayer.append(e);
    e.style.cssText = `left:${(r.left - c.left) / k - 8}px;top:${(r.top - c.top) / k - 8}px;width:${w}px;height:${h}px;border-radius:${radius};transform:scale(1);opacity:1;transition:none`;
    // Draw it here because vendored FX.ring grows from 0.3 times its size and starts inside the thing.
    void e.offsetWidth; e.style.transition = '';
    // It grows by 12 pixels on every side as it fades, the same for a small picture and a large one.
    e.style.transform = `scale(${(w + 24) / w}, ${(h + 24) / h})`; e.style.opacity = 0;
    later(600, () => e.remove());
  }
}
function centerOf(e) { const c = cv.getBoundingClientRect(), r = e.getBoundingClientRect(); return [(r.left + r.width / 2 - c.left) / k, (r.top + r.height / 2 - c.top) / k]; }
function fly(b) {
  const e = el('div', 'fly');
  let w, h;
  if (b.image) {
    w = b.width || 72;
    const aspect = (TH.aspect || {})[b.image];
    if (Number.isFinite(aspect)) { h = w * aspect; e.innerHTML = `<img alt="" src="${img(b.image)}" style="width:${w}px;height:${h}px">`; }
    else e.innerHTML = `<img alt="" src="${img(b.image)}" style="width:${w}px">`;
  }
  else { e.classList.add('slip'); e.innerHTML = rich(b.text); }
  flyLayer.append(e);
  const to = target(b.to), landing = b.at ? (to._pic || to.querySelector(':scope > .npic') || to) : to;
  if (h === undefined) { w = e.offsetWidth; h = e.offsetHeight; }
  const [x0, y0] = centerOf(target(b.from));
  let [x1, y1] = centerOf(to);
  if (b.at) {
    const c = cv.getBoundingClientRect(), r = landing.getBoundingClientRect();
    x1 = (r.left + r.width * b.at[0] - c.left) / k; y1 = (r.top + r.height * b.at[1] - c.top) / k;
  }
  // With lift disabled, keep the landing pose throughout so the fly only translates.
  const startTransform = b.lift === false ? `rotate(${b.tilt ?? 8}deg) scale(1)` : 'rotate(-10deg) scale(.8)';
  e.style.cssText += `;left:${x0 - w / 2}px;top:${y0 - h / 2}px;transform:${startTransform};transition:none`;
  void e.offsetWidth; e.style.transition = '';
  e.style.left = (x1 - w / 2) + 'px'; e.style.top = (y1 - h / 2) + 'px'; e.style.transform = `rotate(${b.tilt ?? 8}deg) scale(1)`;
  later(800, () => { e.style.opacity = 0; later(250, () => e.remove()); if (b.land) effect(b.land, landing, b.at); });
}
function stamp(b, f) {
  const object = OBJ[b.target];
  const host = object ? (object.body.classList.contains('card') ? object.wrap : object.body) : R[b.target];
  let s = host.querySelector(':scope > .stamp');
  if (!s) { s = el('div', 'stamp'); host.append(s); }
  s.textContent = b.text || ''; if (b.tone) s.dataset.tone = b.tone; else delete s.dataset.tone;
  if (!f || !img(b.image || 'stamp')) { s.setAttribute('data-on', ''); if (f) effect(b.fx, s); return; }
  const im = el('img', 'stamper'); im.alt = ''; im.src = img(b.image || 'stamp');
  const [cx, cy] = centerOf(s), w = 64, h = w * ((TH.aspect || {})[b.image || 'stamp'] || 1.6);
  im.style.cssText = `left:${cx - w / 2}px;top:${cy + 12 - h}px;width:${w}px`;
  flyLayer.append(im);
  later(290, () => { s.setAttribute('data-on', ''); effect(b.fx, s); });
  later(1050, () => im.remove());
}

/* Actions. f is true when played, false when the clock jumps and only the end state is set. */
const DO = {
  say(b, f) {
    if (b.face) face(b.who, b.face);
    if (b.act !== undefined) act(b.who, b.act, f);
    if (b.emote !== undefined) emote(b.who, b.emote);
    // A new speaker's bubble appears over that speaker at once: sliding there would sweep it across the frame.
    const moved = speaker !== b.who;
    speaker = b.who; bl.innerHTML = rich(b.text); caption(b.who, b.text);
    if (f) { bl.classList.remove('pop'); void bl.offsetWidth; bl.classList.add('pop'); }
    if (moved) bubble.classList.add('snap');
    placeBubble();
    if (moved) { void bubble.offsetWidth; bubble.classList.remove('snap'); }
  },
  face(b) { face(b.who, b.face); },
  act(b, f) { act(b.who, b.act, f); },
  emote(b) { emote(b.who, b.emote); },
  enter(b) { for (const w of [].concat(b.who)) if (!comp.cast.some(c => c.id === w)) comp.cast.push({ id: w, side: b.side }); layout(); },
  exit(b) { const ws = [].concat(b.who); comp.cast = comp.cast.filter(c => !ws.includes(c.id)); if (ws.includes(speaker)) speaker = null; layout(); },
  show(b, f) {
    if (LK[b.target]) linkOn(LK[b.target], true, f);
    else if (OBJ[b.target]) { if (!comp.columns.flat().includes(b.target)) { if (comp.columns[b.column]) comp.columns[b.column].push(b.target); else comp.columns.push([b.target]); } layout(); }
    else { const e = R[b.target]; off(e, false); edgeOff(e, false); refreshNodes(e, f); if (f) edgeGrow(e); }
  },
  hide(b, f) {
    if (LK[b.target]) linkOn(LK[b.target], false, f);
    else if (OBJ[b.target]) { comp.columns = comp.columns.map(c => c.filter(x => x !== b.target)); layout(); }
    else { off(R[b.target], true); edgeOff(R[b.target], true); refreshNodes(R[b.target], f); }
  },
  press(b, f) {
    const e = R[b.target], sk = e.querySelector(':scope > sakuga-button');
    // A Sakuga button plays its impact when pressed, and lands its check when the press worked (done).
    if (sk) { if (b.done) { if (sk.done) sk.done(0); } else if (f && !REDUCE && sk.impact) sk.impact(); return; }
    if (b.text) e.textContent = b.text; if (b.tone) e.dataset.tone = b.tone; if (f) { e.classList.add('press'); later(140, () => e.classList.remove('press')); }
  },
  set(b, f) {
    const e = R[b.target];
    if (e._items) for (const n of b.items || e._items.map((_, i) => i + 1)) { if (b.state) e._items[n - 1].dataset.s = b.state; else delete e._items[n - 1].dataset.s; }
    else if (b.state) e.dataset.s = b.state; else delete e.dataset.s;
    // A row that passes ticks its Sakuga checkbox: with its effects when played, quietly on a jump.
    const cb = e.querySelector(':scope > sakuga-checkbox');
    if (cb && b.state === 'ok' && !cb.checked) {
      const inp = f && !REDUCE && cb.shadowRoot && cb.shadowRoot.querySelector('input');
      if (inp) clickFromEngine(inp); else cb.checked = true;
    }
  },
  mark(b) { const e = R[b.target]; if (b.on === false) e.removeAttribute('data-on'); else e.setAttribute('data-on', ''); },
  text(b) { const e = R[b.target], t = e._label0 !== undefined ? e.querySelector('.nlabel') : (e.querySelector(':scope > .mtext') || e); t.innerHTML = rich(b.text) + (b.sub ? `<small>${esc(b.sub)}</small>` : ''); off(t, false); if (b.tone) e.dataset.tone = b.tone; if (t !== e) { layout(); drawEdges(e.closest('.nodes')); } },
  swap(b) { swap(R[b.target], b.state); },
  clear(b) { for (const t of [].concat(b.target)) restore(R[t]); },
  shake(b, f) { if (!f) return; const e = target(b.target); e.classList.remove('shake'); void e.offsetWidth; e.classList.add('shake'); },
  fly(b, f) { if (f) fly(b); },
  stamp(b, f) { stamp(b, f); },
  focus(b) { const body = OBJ[b.target].body, m = b.mark && R[`${b.target}.${b.mark}`]; focusOn(body, m ? m._rect : (b.rect || null), b.pad); },
  tap(b, f) { const m = R[b.target]; tapAt(m.closest('.screen'), m, f); },
  fx() {}
};
function restore(e) {
  const r = RESTORE.find(x => x[0] === e);
  if (r) e.innerHTML = r[1];
  delete e.dataset.s; e.removeAttribute('data-on'); off(e, e._off);
  if (e._label0 !== undefined) { const t = e.querySelector('.nlabel'); t.innerHTML = e._label0; off(t, !e._label0); delete e.dataset.tone; }
  edgeOff(e, e._off);
  if (e._tone) e.dataset.tone = e._tone;
  if (e._items) e._items.forEach(s => { delete s.dataset.s; });
  if (e.dataset.state) swap(e, 'base');
}
function run(b, f) {
  DO[b.do](b, f);
  if (f && b.fx && b.do !== 'stamp') effect(b.fx, target(b.fxAt || b.target) || (b.who && ACT[b.who].w));
}

/* Each kind of beat holds the screen for a natural time unless the script says otherwise. */
function natural(b) {
  if (b.hold) return b.hold;
  if (b.do === 'say') return Math.max(1300, Math.min(3800, b.text.length * 105 + 700));
  return { fly: 950, stamp: 1300, enter: 800, exit: 600, show: 800, press: 650, set: 750, shake: 600, focus: 1100, tap: 1100 }[b.do] || 500;
}
const BEATS = [], SCENE_T = [];
let T0 = 0;
SC.scenes.forEach((s, si) => {
  if (si) T0 += s.gap ?? 300;
  SCENE_T.push(T0);
  BEATS.push([T0, f => scene(si, f)]);
  let prev = 700;
  for (const b of s.beats) {
    T0 += b.wait ?? prev;
    const t = T0;
    if (b.do === 'fill') {
      const from = b.from ?? 0, step = b.step ?? 200;
      for (let n = from + 1; n <= b.to; n++) BEATS.push([t + (n - from - 1) * step, f => {
        R[b.target]._items[n - 1].dataset.s = 'done';
        if (b.counter) R[b.counter].querySelector('b').textContent = n;
        if (f && n === from + 1 && b.fx) effect(b.fx, R[b.target]._items[n - 1]);
      }]);
      prev = (b.to - from) * step + 400;
    } else if (b.do === 'count') {
      const from = b.from ?? 0, step = b.step ?? 60;
      for (let n = from + 1; n <= b.to; n++) BEATS.push([t + (n - from - 1) * step, f => {
        const e = R[b.target]; e.querySelector('b').textContent = n;
        const pg = e.querySelector(':scope > sakuga-progress');
        if (pg && pg.set) pg.set(n / e._total, !f);
        if (n === b.to && b.state) e.dataset.s = b.state;
        if (f && b.fx && (n - from) % (b.fxEvery || 1e9) === 1) effect(b.fx, e);
      }]);
      prev = (b.to - from) * step + 400;
    } else if (b.do === 'type') {
      const step = b.step ?? 90, chars = Array.from(b.text);
      BEATS.push([t, () => { off(R[b.target], false); R[b.target].setAttribute('data-on', ''); }]);
      chars.forEach((_, i) => BEATS.push([t + (i + 1) * step, () => { R[b.target].querySelector('.val, .mtext').textContent = chars.slice(0, i + 1).join(''); }]));
      BEATS.push([t + (chars.length + 2) * step, () => R[b.target].removeAttribute('data-on')]);
      prev = (chars.length + 3) * step + 200;
    } else {
      BEATS.push([t, f => run(b, f)]);
      prev = natural(b);
    }
  }
  T0 += prev;
});
const END = T0 + 600;
BEATS.sort((a, b) => a[0] - b[0]);
const sceneAt = t => { let i = 0; while (i + 1 < SCENE_T.length && SCENE_T[i + 1] <= t) i++; return i; };
const sceneEnd = i => (SCENE_T[i + 1] ?? END) - 1;

/* Steps: scenes in a row with the same chapter name make one step. The step being played is named under the
   title, and its start is marked on the time bar under the video. */
const CH = [], RUN = [];
SC.scenes.forEach((s, i) => {
  const name = s.chapter || '';
  if (!CH.length || CH[CH.length - 1].name !== name) CH.push({ name, t: SCENE_T[i] });
  RUN[i] = CH.length - 1;
});
CH.forEach((c, i) => { c.end = CH[i + 1] ? CH[i + 1].t : END; });
if (bar) bar.setAttribute('aria-valuemax', String(Math.round(END)));
if (barTrack) for (const c of CH) {
  const mark = el('span', 'me-mark');
  mark.style.left = c.t / END * 100 + '%';
  if (c.name) mark.title = c.name;
  barTrack.append(mark);
}
const clockText = t => { const s = Math.floor(Math.max(0, Math.min(END, t)) / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
let shownSecond = -1;
function setBar(t) {
  const p = Math.max(0, Math.min(1, t / END));
  if (barFill) barFill.style.width = p * 100 + '%';
  if (bar) bar.setAttribute('aria-valuenow', String(Math.round(t)));
  const second = Math.floor(t / 1000);
  if (timeEl && second !== shownSecond) { shownSecond = second; timeEl.textContent = clockText(t) + ' / ' + clockText(END); }
}
let stepNow = -1;
let engineClick = false;
function clickFromEngine(target) {
  engineClick = true;
  try { target.click(); } finally { engineClick = false; }
}
/* With chapters as tabs, the named chapters are the tabs of a Sakuga tab bar at the top, and the tab of the
   chapter being played is raised: it slides there with its landing effects when played, and moves there
   quietly on a jump. */
const NAMED = CH.filter(c => c.name);
let tabsEl = null;
if (SC.chapters === 'bar') ttl.hidden = true;
if (SC.chapters === 'tabs' && NAMED.length) {
  ttl.classList.add('tabs');
  tabsEl = el('sakuga-tabs', '', NAMED.map(c => `<option>${esc(c.name)}</option>`).join(''));
  tabsEl.setAttribute('label', SC.title);
  stepEl.append(tabsEl);
}
function chapter(i, f) {
  if (i === stepNow) return;
  stepNow = i;
  if (tabsEl) {
    const n = NAMED.indexOf(CH[i]);
    if (n < 0) return;
    const tab = tabsEl.shadowRoot && tabsEl.shadowRoot.querySelectorAll('button[role=tab]')[n];
    if (f && !REDUCE && tab) clickFromEngine(tab); else tabsEl.selected = n;
    return;
  }
  const old = stepEl.querySelector('.cur:not(.out)');
  if (!CH[i].name) { if (old) old.remove(); return; }
  const named = CH.filter(c => c.name).length, n = CH.slice(0, i + 1).filter(c => c.name).length;
  const cur = el('span', 'cur', `<b>${n}</b>${esc(CH[i].name)}${named > 1 ? `<small>/ ${named}</small>` : ''}`);
  stepEl.append(cur);
  if (old) { if (f) { old.classList.add('out'); later(450, () => old.remove()); } else old.remove(); }
  if (f) { cur.classList.add('in'); void cur.offsetWidth; cur.classList.remove('in'); }
}

function scene(i, f) {
  const s = SC.scenes[i];
  comp = { cast: (s.cast || []).map(c => typeof c === 'string' ? { id: c } : { ...c }), columns: (s.layout || (s.objects || []).map(o => [o])).map(c => [].concat(c)), floor: s.floor, zoom: s.zoom, links: !!(s.links || []).length, linkIds: (s.links || []).map(l => l.id), shakes: (s.beats || []).some(b => b.do === 'shake' && OBJ[b.target]) };
  if (!comp.cast.some(c => c.id === speaker)) speaker = null;
  // A mark over a head is a reaction to one moment, so it does not carry into the next scene.
  for (const id in ACT) emote(id, null);
  // So is a stamp: the verdict of one scene does not stay on the thing in the next.
  for (const id in OBJ) OBJ[id].wrap.querySelectorAll('.stamp').forEach(e => e.remove());
  chapter(RUN[i], f);
  for (const l of Object.values(LK)) l.on = false;
  for (const l of s.links || []) LK[l.id].on = !l.hidden;
  layout();
  if (f) for (const l of s.links || []) if (!l.hidden) for (const e of [LK[l.id].g, LK[l.id].label]) if (e) { e.classList.remove('grow', 'late'); void e.getBoundingClientRect(); e.classList.add('grow', 'late'); }
}
function reset() {
  flyLayer.innerHTML = '';
  for (const id in OBJ) if (OBJ[id].wrap._glide) { OBJ[id].wrap._glide.cancel(); OBJ[id].wrap._glide = null; }
  for (const key in R) if (!ACT[key] && !OBJ[key]) restore(R[key]);
  for (const id in OBJ) if (OBJ[id].body._nodes) { rowsOf(OBJ[id].body); drawEdges(OBJ[id].body); }
  for (const id in OBJ) if (OBJ[id].body._shot) { const b = OBJ[id].body; swap(b, 'base'); focusOn(b, null); off(b._cursor, true); b._shot.querySelectorAll('.mark').forEach(m => { m.querySelector('.mtext').textContent = ''; m.classList.remove('click'); }); }
  for (const id in OBJ) { const o = OBJ[id], b = o.body; b.classList.remove('shake'); o.wrap.querySelectorAll('.stamp').forEach(s => s.remove()); if (b.dataset.state) swap(b, 'base'); }
  for (const id in ACT) { face(id, ACT[id].ch.default); emote(id, null); act(id, null); }
  speaker = null; bl.textContent = ''; caption(null, '');
  comp = { cast: [], columns: [] };
  for (const l of Object.values(LK)) l.on = false;
  drawLinks();
  if (!tabsEl) stepEl.innerHTML = '';
  stepNow = -1;
}
/* Sets the end state of every beat before t, without motion or effects. */
function settle(t, play) {
  cv.classList.add('jump'); reset();
  for (const [bt, f] of BEATS) if (bt < t || (bt === 0 && t === 0 && !play)) f(false);
  void cv.offsetWidth; cv.classList.remove('jump');
}

/* The clock: plays like a video; a click on the video or the play button pauses or plays. With reduced motion,
   each scene shows at its end state for as long as it lasts. */
let T = 0, playing = false, last = 0, raf = 0, timers = [], held = -1, rate = 1;
function later(ms, f) { timers.push(setTimeout(f, ms / rate)); }
function syncAnimationRates() {
  for (const animation of document.getAnimations()) if (animation.playbackRate !== rate) animation.playbackRate = rate;
}
function tick(now) {
  raf = 0;
  const prev = T;
  T = Math.min(END, T + (now - last) * rate); last = now;
  if (REDUCE) { const i = sceneAt(T); if (i !== held) { held = i; settle(sceneEnd(i) + 1, false); } }
  else for (const [t, f] of BEATS) if (t > prev && t <= T) f(true);
  setBar(T);
  syncAnimationRates();
  if (T >= END) { setPlaying(false); return; }
  if (playing && !raf) raf = requestAnimationFrame(tick);
}
const ICON_PATH = {
  play: 'M11 6 L28 17 L11 28 Z',
  pause: 'M9 7 H14 V27 H9 Z M20 7 H25 V27 H20 Z',
  replay: 'M24 9 A10 10 0 1 0 27 19 M24 3 V10 H17'
};
function drawIcon(path, kind, paint) {
  if (!path) return;
  path.setAttribute('d', ICON_PATH[kind]);
  path.setAttribute('fill', kind === 'replay' ? 'none' : paint);
  path.setAttribute('stroke', kind === 'replay' ? paint : 'none');
  path.setAttribute('stroke-width', 3.5);
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
}
function setPlaying(v) {
  cancelAnimationFrame(raf); raf = 0;
  playing = v;
  mx.toggleAttribute('data-paused', !v);
  const done = T >= END;
  const state = done ? 'replay' : v ? 'pause' : 'play';
  const label = done ? (UI.replay || 'Replay') : v ? (UI.pause || 'Pause') : (UI.play || 'Play');
  drawIcon(ico, done ? 'replay' : 'play', color('primary'));
  if (playBtn) {
    drawIcon(playIco, state, 'currentColor');
    playBtn.setAttribute('aria-label', label);
    playBtn.setAttribute('title', label);
    playBtn.setAttribute('aria-pressed', String(v));
  }
  if (v) { last = performance.now(); raf = requestAnimationFrame(tick); }
}
function seek(t, play) {
  cancelAnimationFrame(raf); timers.forEach(clearTimeout); timers = [];
  if (REDUCE) { held = sceneAt(t); settle(sceneEnd(held) + 1, false); } else settle(t, play);
  T = play ? t - 1 : t;
  setBar(t);
  setPlaying(!!play);
}
function toggle() { if (playing) setPlaying(false); else if (T >= END) seek(0, true); else setPlaying(true); }
mx.addEventListener('click', () => { if (engineClick) return; player.focus(); toggle(); });
if (playBtn) playBtn.addEventListener('click', toggle);

let dragging = false, dragWasPlaying = false;
function seekPointer(e) {
  const r = bar.getBoundingClientRect();
  seek(Math.max(0, Math.min(END, (e.clientX - r.left) / r.width * END)), false);
}
if (bar) bar.addEventListener('pointerdown', e => {
  e.preventDefault(); dragging = true; dragWasPlaying = playing;
  if (playing) setPlaying(false);
  seekPointer(e);
});
window.addEventListener('pointermove', e => { if (dragging) seekPointer(e); });
function endDrag(e) {
  if (!dragging) return;
  if (e.type === 'pointerup') seekPointer(e);
  dragging = false;
  if (dragWasPlaying) setPlaying(true);
}
window.addEventListener('pointerup', endDrag);
window.addEventListener('pointercancel', endDrag);

function placeSpeedMenu() {
  speedMenu.hidden = false;
  const playerBox = player.getBoundingClientRect(), buttonBox = speedBtn.getBoundingClientRect();
  speedMenu.style.left = Math.max(0, buttonBox.right - playerBox.left - speedMenu.offsetWidth) + 'px';
  speedMenu.style.top = Math.max(0, buttonBox.top - playerBox.top - speedMenu.offsetHeight - 8) + 'px';
}
function closeSpeedMenu() {
  if (!speedMenu) return;
  speedMenu.hidden = true;
  speedBtn.setAttribute('aria-expanded', 'false');
}
if (speedBtn && speedMenu) {
  speedBtn.addEventListener('click', () => {
    if (!speedMenu.hidden) { closeSpeedMenu(); return; }
    placeSpeedMenu(); speedBtn.setAttribute('aria-expanded', 'true');
  });
  speedMenu.addEventListener('click', e => {
    const choice = e.target.closest('button[data-rate]');
    if (!choice) return;
    rate = Number(choice.dataset.rate);
    speedBtn.textContent = choice.textContent;
    for (const button of speedMenu.querySelectorAll('button[data-rate]')) button.setAttribute('aria-checked', String(button === choice));
    syncAnimationRates();
    closeSpeedMenu();
  });
  document.addEventListener('click', e => { if (!speedMenu.hidden && e.target !== speedBtn && !speedMenu.contains(e.target)) closeSpeedMenu(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSpeedMenu(); });
}
if (player) player.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeSpeedMenu(); return; }
  if (speedMenu && speedMenu.contains(document.activeElement)) return;
  if (e.key === ' ') { e.preventDefault(); toggle(); }
  else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault();
    seek(Math.max(0, Math.min(END, T + (e.key === 'ArrowRight' ? 5000 : -5000))), playing);
  }
});

/* Figures under the video, drawn from the objects of the script: a scene at its end with numbered marks, the
   order of states, two things side by side, and a table. */
function specOf(t) {
  const [oid, pid] = t.split('.'), o = SC.objects[oid];
  if (!pid) return o;
  const find = list => { for (const x of list || []) { if (x.id === pid) return x; const y = find(x.parts); if (y) return y; } return null; };
  return find(o.levels ? o.levels.flat() : o.items || o.parts);
}
function pictureOf(t, state) {
  const s = specOf(t), i = el('img');
  i.alt = ''; i.src = img(state ? s.states[state] : s.image); i.dataset.target = t;
  if (state) i.dataset.state = state;
  if (SC.objects[t.split('.')[0]].type === 'screen') i.classList.add('top');
  return i;
}
const STILLS = [];
function boxOf(key) {
  const e = ACT[key] ? ACT[key].w : OBJ[key] ? OBJ[key].wrap : R[key];
  const c = cv.getBoundingClientRect(), r = e.getBoundingClientRect(), kk = c.width / W;
  return [(r.left - c.left) / kk, (r.top - c.top) / kk, r.width / kk, r.height / kk];
}
function stillOf(f) {
  settle(sceneEnd(f.scene) + 1, false);
  const frame = el('div', 'mx mx-still');
  frame.style.cssText = mx.style.cssText;
  if (TH.pixelated) frame.classList.add('pixel');
  const copy = cv.cloneNode(true);
  copy.querySelector('.flies').innerHTML = '';
  frame.append(copy);
  const legend = el('ol', 'me-legend');
  Object.entries(f.labels).forEach(([key, label], n) => {
    const [x, y, w] = boxOf(key);
    const m = el('span', 'fig-mark', String(n + 1)); m.dataset.mark = key;
    m.style.left = Math.min(W - 30, Math.max(4, x + w - 16)) + 'px'; m.style.top = Math.max(4, y - 10) + 'px';
    copy.append(m);
    legend.append(el('li', '', `<span class="me-badge">${n + 1}</span><span>${esc(label)}</span>`));
  });
  STILLS.push(frame);
  const box = el('div', 'me-still');
  const mini = el('div', 'me-mini'); mini.append(frame);
  box.append(mini, legend);
  return box;
}
function figures() {
  const host = document.getElementById('me-figures');
  if (!host) return;
  for (const f of SC.figures || []) {
    const fig = el('figure', 'me-fig', `<p class="me-q">${esc(f.question)}</p><p class="me-a">${esc(f.answer)}</p>`);
    fig.dataset.kind = f.kind;
    if (f.kind === 'still') fig.append(stillOf(f));
    else if (f.kind === 'flow') {
      const ol = el('ol', 'me-flow'); ol.style.setProperty('--n', f.steps.length);
      f.steps.forEach((s, n) => { const li = el('li', 'me-step'), chip = el('div', 'me-chip'); chip.append(pictureOf(s.target, s.state)); li.append(chip, el('p', '', `<span class="me-sn">${n + 1}</span><span>${esc(s.text)}</span>`)); ol.append(li); });
      fig.append(ol);
    } else if (f.kind === 'compare') {
      const box = el('div', 'me-compare');
      for (const s of f.sides) { const side = el('div', 'me-side', `<h4>${esc(s.title)}</h4>`), chip = el('div', 'me-chip'); chip.append(pictureOf(s.target, s.state)); side.append(chip, el('ul', '', s.points.map(p => `<li>${esc(p)}</li>`).join(''))); box.append(side); }
      fig.append(box);
    } else {
      fig.append(el('div', 'me-table', `<table><thead><tr>${f.columns.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${f.rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`));
    }
    host.append(fig);
  }
}

function fit() {
  k = mx.clientWidth / W; cv.style.transform = `scale(${k})`;
  for (const s of STILLS) s.firstChild.style.transform = `scale(${s.clientWidth / W})`;
}
addEventListener('resize', fit);
if (typeof ResizeObserver === 'function') new ResizeObserver(fit).observe(mx);
fit();
figures();
fit();
window.MX = { END, SCENE_T, steps: CH.map(({ name, t, end }) => ({ name, t, end })), seek, now: () => T, playing: () => playing, rate: () => rate, play: () => { if (!playing) toggle(); }, pause: () => setPlaying(false) };
if (typeof window.SHOT_T === 'number') seek(window.SHOT_T + 1, false);
else {
  seek(0, false);
  let startPending = false;
  const firstView = new IntersectionObserver(entries => {
    if (startPending || !entries.some(entry => entry.target === player && entry.intersectionRatio >= 0.5)) return;
    startPending = true;
    later(600, () => { seek(0, true); firstView.disconnect(); });
  }, { threshold: 0.5 });
  firstView.observe(player);
}
})();
