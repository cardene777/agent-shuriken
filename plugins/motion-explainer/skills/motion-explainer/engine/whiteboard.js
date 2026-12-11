// Pen engine for the whiteboard theme. It lays out the named scene pattern first, then reveals one
// stroke at a time with the marker at the active tip. Large scene changes use a zigzag board wipe.
(() => {
  'use strict';
const TH = window.MX_THEME;
const SC = window.MX_SCRIPT;
const UI = window.MX_UI || {};
const W = 896;
const H = 504;
const BOARD = { x: 31, y: 25, w: 834, h: 390 };
const DRAW_MS = 2500;
const LINE_MS = 5000;
const HOLD_MS = 2500;
const ERASE_MS = 760;
const mx = document.querySelector('#me-player .mx');
mx.classList.add('wb');
for (const [key, value] of Object.entries(TH.colors)) mx.style.setProperty('--' + key, value);
mx.style.setProperty('--font', TH.font);
const cv = document.createElement('div');
cv.className = 'cv';
mx.append(cv);
const board = document.createElement('div');
board.className = 'wb-board';
cv.append(board);
const NS = 'http://www.w3.org/2000/svg';
const svg = document.createElementNS(NS, 'svg');
svg.setAttribute('viewBox', '0 0 834 390');
board.append(svg);
const eraser = document.createElement('div');
eraser.className = 'wb-eraser';
cv.append(eraser);
const caption = document.createElement('div');
caption.className = 'wb-caption';
cv.append(caption);
const badge = document.createElement('div');
badge.className = 'pausebadge';
badge.innerHTML = '<svg class="ui" viewBox="0 0 34 34"><path class="ico" d="M11 6 L28 17 L11 28 Z"/></svg>';
mx.append(badge);
const marker = document.createElementNS(NS, 'g');
marker.setAttribute('class', 'wb-marker');
marker.innerHTML = '<path d="M-7 -31 L8 -31 L8 -7 L2 3 L-4 -7 Z"/><path d="M-4 -7 L8 -7 L2 3 Z"/>';
svg.append(marker);
const player = document.getElementById('me-player');
const playBtn = document.getElementById('me-play');
const playIco = playBtn && playBtn.querySelector('path');
const bar = document.getElementById('me-bar');
const barTrack = bar && bar.querySelector('.me-track');
const barFill = bar && bar.querySelector('.me-fill');
const timeEl = document.getElementById('me-time');
const speedBtn = document.getElementById('me-speed');
const speedMenu = document.getElementById('me-speed-menu');
const REDUCE = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = value => String(value ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const ink = key => TH.colors[{ teal: 'primary', vermilion: 'accent', gold: 'yellow' }[key] || key] || key || TH.colors.ink;
const image = key => TH.images[key] || '';
const textWidth = (text, size = 21) => Math.max(34, Array.from(String(text)).length * size * .94);
const el = (tag, attrs = {}) => {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    node.setAttribute(key, value);
  }
  return node;
};
const marks = [];
let shapes = new Map();
let connectors = [];
let group = null, sequence = 0;
function keep(node, kind, id, color, box) {
  node.dataset.wbKind = kind;
  node.dataset.wbId = id;
  node.style.color = ink(color || 'ink');
  if (box) {
    node.dataset.wbBox = [box.x, box.y, box.w, box.h].join(',');
  }
  group.append(node);
  marks.push({ node, kind, id, order: sequence++, box });
  return node;
}
function path(id, d, color = 'ink', width = 4, kind = 'line', box = null) {
  const p = keep(el('path', { d, pathLength: 1, class: 'wb-stroke wb-line' + (width >= 7 ? ' wb-heavy' : '') }), kind, id, color, box);
  p.style.stroke = ink(color);
  p.style.strokeWidth = width;
  return p;
}
function line(id, x1, y1, x2, y2, color = 'ink', width = 4, kind = 'line') {
  return path(id, `M${x1} ${y1} L${x2} ${y2}`, color, width, kind,
    { x: (x1 + x2) / 2, y: (y1 + y2) / 2, w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) });
}
function rect(id, x, y, w, h, color = 'ink', radius = 12, width = 4, kind = 'box') {
  const node = path(id, `M${x + radius} ${y} H${x + w - radius} Q${x + w} ${y} ${x + w} ${y + radius} V${y + h - radius} Q${x + w} ${y + h} ${x + w - radius} ${y + h} H${x + radius} Q${x} ${y + h} ${x} ${y + h - radius} V${y + radius} Q${x} ${y} ${x + radius} ${y} Z`, color, width, kind,
    { x: x + w / 2, y: y + h / 2, w, h });
  if (['box', 'bubble', 'document'].includes(kind)) {
    shapes.set(id, { id, kind: 'box', x, y, w, h, radius });
  }
  return node;
}
function circle(id, x, y, r, color = 'ink', width = 4, kind = 'circle') {
  const node = path(id, `M${x - r} ${y} C${x - r} ${y - r * .58} ${x - r * .58} ${y - r} ${x} ${y - r} C${x + r * .58} ${y - r} ${x + r} ${y - r * .58} ${x + r} ${y} C${x + r} ${y + r * .58} ${x + r * .58} ${y + r} ${x} ${y + r} C${x - r * .58} ${y + r} ${x - r} ${y + r * .58} ${x - r} ${y} Z`, color, width, kind,
    { x, y, w: r * 2, h: r * 2 });
  if (kind === 'circle') shapes.set(id, { id, kind: 'circle', x, y, r });
  return node;
}
function label(id, text, x, y, size = 21, color = 'ink', cls = 'wb-label') {
  size = Math.max(22, size);
  const w = textWidth(text, size);
  const node = keep(el('text', { x, y, class: 'wb-text ' + cls }), 'text', id, color, { x, y, w, h: size * 1.3 });
  node.style.fill = ink(color);
  node.style.stroke = ink(color);
  node.style.fontSize = size + 'px';
  node.textContent = text;
  return node;
}
function measuredTextWidth(text, size) {
  const node = el('text', { x: -1000, y: -1000, class: 'wb-text' });
  node.style.fontSize = size + 'px';
  node.textContent = text;
  svg.append(node);
  const width = Math.ceil(node.getComputedTextLength());
  node.remove();
  return Math.max(34, width || textWidth(text, size));
}
function arrow(id, points, color = 'teal', target = '') {
  const last = points[points.length - 1];
  const prev = points[points.length - 2];
  const angle = Math.atan2(last.y - prev.y, last.x - prev.x);
  const stop = last;
  const route = points;
  path(id, route.map((p, i) => (i ? 'L' : 'M') + p.x + ' ' + p.y).join(' '), color, 5, 'arrow');
  const back = 19;
  const side = 10;
  const a = { x: stop.x - Math.cos(angle) * back + Math.sin(angle) * side, y: stop.y - Math.sin(angle) * back - Math.cos(angle) * side };
  const b = { x: stop.x - Math.cos(angle) * back - Math.sin(angle) * side, y: stop.y - Math.sin(angle) * back + Math.cos(angle) * side };
  const head = path(id + '-head', `M${stop.x} ${stop.y} L${a.x} ${a.y} M${stop.x} ${stop.y} L${b.x} ${b.y}`, color, 5, 'arrowhead');
  if (target) {
    head.dataset.wbTarget = target;
    head.dataset.wbGap = '0';
  }
}
function diamond(id, x, y, w, h, color = 'gold') {
  const node = path(id, `M${x} ${y - h / 2} L${x + w / 2} ${y} L${x} ${y + h / 2} L${x - w / 2} ${y} Z`, color, 5, 'diamond', { x, y, w, h });
  shapes.set(id, { id, kind: 'diamond', x, y, w, h,
    corners: [[x, y - h / 2], [x + w / 2, y], [x, y + h / 2], [x - w / 2, y]] });
  return node;
}

function centerOf(shape) {
  return shape.kind === 'circle' || shape.kind === 'diamond'
    ? { x: shape.x, y: shape.y }
    : { x: shape.x + shape.w / 2, y: shape.y + shape.h / 2 };
}
function insideShape(shape, point) {
  if (shape.kind === 'circle') return Math.hypot(point.x - shape.x, point.y - shape.y) <= shape.r;
  if (shape.kind === 'diamond') return Math.abs(point.x - shape.x) / (shape.w / 2) + Math.abs(point.y - shape.y) / (shape.h / 2) <= 1;
  const radius = Math.min(shape.radius || 0, shape.w / 2, shape.h / 2);
  const cx = Math.max(shape.x + radius, Math.min(shape.x + shape.w - radius, point.x));
  const cy = Math.max(shape.y + radius, Math.min(shape.y + shape.h - radius, point.y));
  return point.x >= shape.x && point.x <= shape.x + shape.w && point.y >= shape.y && point.y <= shape.y + shape.h
    && (!radius || Math.hypot(point.x - cx, point.y - cy) <= radius + .1);
}
function shapeEdge(shape, toward) {
  const center = centerOf(shape);
  const dx = toward.x - center.x;
  const dy = toward.y - center.y;
  const length = Math.hypot(dx, dy) || 1;
  if (shape.kind === 'circle') return { x: center.x + dx / length * shape.r, y: center.y + dy / length * shape.r };
  if (shape.kind === 'diamond') {
    const scale = 1 / (Math.abs(dx / length) / (shape.w / 2) + Math.abs(dy / length) / (shape.h / 2));
    return { x: center.x + dx / length * scale, y: center.y + dy / length * scale };
  }
  let low = 0;
  let high = Math.max(shape.w, shape.h) * 2;
  for (let i = 0; i < 24; i++) {
    const distance = (low + high) / 2;
    const point = { x: center.x + dx / length * distance, y: center.y + dy / length * distance };
    if (insideShape(shape, point)) low = distance; else high = distance;
  }
  return { x: center.x + dx / length * low, y: center.y + dy / length * low };
}
function segmentHitsShape(a, b, shape, clearance = 8) {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const count = Math.max(2, Math.ceil(length / 5));
  for (let i = 1; i < count; i++) {
    const point = { x: a.x + (b.x - a.x) * i / count, y: a.y + (b.y - a.y) * i / count };
    if (insideShape({ ...shape, x: shape.kind === 'circle' || shape.kind === 'diamond' ? shape.x : shape.x - clearance,
      y: shape.kind === 'circle' || shape.kind === 'diamond' ? shape.y : shape.y - clearance,
      w: shape.w == null ? shape.w : shape.w + clearance * 2,
      h: shape.h == null ? shape.h : shape.h + clearance * 2,
      r: shape.r == null ? shape.r : shape.r + clearance }, point)) return true;
  }
  return false;
}
function routedCenters(from, to) {
  const a = centerOf(from);
  const b = centerOf(to);
  // A shape that holds an end (the overview around a ringed part) or that sits inside an end (the cards
  // inside a detail frame) belongs to that end, so the route may pass it; every other shape blocks.
  const belongs = shape => [from, to].some(end =>
    insideShape(shape, centerOf(end)) || insideShape(end, centerOf(shape)));
  const blockers = [...shapes.values()].filter(shape => shape.id !== from.id && shape.id !== to.id && !belongs(shape));
  if (!blockers.some(shape => segmentHitsShape(a, b, shape))) return [a, b];
  const candidates = [
    [a, { x: a.x, y: 24 }, { x: b.x, y: 24 }, b],
    [a, { x: a.x, y: 366 }, { x: b.x, y: 366 }, b],
    [a, { x: 24, y: a.y }, { x: 24, y: b.y }, b],
    [a, { x: 810, y: a.y }, { x: 810, y: b.y }, b],
  ];
  const route = candidates.find(points => points.slice(1).every((point, i) =>
    !blockers.some(shape => segmentHitsShape(points[i], point, shape))));
  if (!route) throw new Error(`whiteboard connector ${from.id} -> ${to.id}: no clear route`);
  return route;
}
function connector(id, fromId, toId, color = 'teal', withArrow = true, forced = null, routeHint = '') {
  const from = shapes.get(fromId);
  const to = shapes.get(toId);
  if (!from || !to) return null;
  let points;
  if (forced) {
    points = forced;
  } else {
    let centers = routedCenters(from, to);
    if (routeHint === 'upper' || routeHint === 'lower') {
      const a = centerOf(from);
      const b = centerOf(to);
      const sign = routeHint === 'upper' ? -1 : 1;
      centers = [a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + sign * Math.min(70, Math.abs(b.x - a.x) / 4) }, b];
    }
    points = [shapeEdge(from, centers[1]), ...centers.slice(1, -1), shapeEdge(to, centers[centers.length - 2])];
    if (withArrow) {
      const edge = points[points.length - 1];
      const previous = points[points.length - 2];
      const distance = Math.hypot(edge.x - previous.x, edge.y - previous.y) || 1;
      points[points.length - 1] = {
        x: edge.x - (edge.x - previous.x) / distance * 12,
        y: edge.y - (edge.y - previous.y) / distance * 12,
      };
    }
  }
  const node = path(id, points.map((point, i) => `${i ? 'L' : 'M'}${point.x} ${point.y}`).join(' '), color, 5, withArrow ? 'arrow' : 'connector');
  node.dataset.wbFrom = fromId;
  node.dataset.wbTarget = toId;
  if (withArrow) {
    const tip = points[points.length - 1];
    const previous = points[points.length - 2];
    const angle = Math.atan2(tip.y - previous.y, tip.x - previous.x);
    const side = 9;
    const back = 18;
    path(id + '-head', `M${tip.x} ${tip.y} L${tip.x - Math.cos(angle) * back + Math.sin(angle) * side} ${tip.y - Math.sin(angle) * back - Math.cos(angle) * side} M${tip.x} ${tip.y} L${tip.x - Math.cos(angle) * back - Math.sin(angle) * side} ${tip.y - Math.sin(angle) * back + Math.cos(angle) * side}`, color, 5, 'arrowhead');
  }
  connectors.push({ id, from: fromId, to: toId, points });
  return node;
}

function icon(id, name, x, y, size = 38, color = 'teal') {
  const r = size / 2;
  const c = ink(color);
  if (name === 'person') {
    circle(id + '-head', x, y - r * .38, r * .3, color, 4, 'icon');
    path(id + '-body', `M${x - r * .55} ${y + r * .65} Q${x} ${y + r * .08} ${x + r * .55} ${y + r * .65}`, color, 4, 'icon');
  } else if (name === 'calendar') {
    rect(id, x - r, y - r * .72, size, size * .82, color, 5, 4, 'icon');
    line(id + '-top', x - r, y - r * .2, x + r, y - r * .2, color, 3, 'icon');
  } else if (name === 'shelf') {
    rect(id, x - r, y - r * .72, size, size * .9, color, 2, 4, 'icon');
    line(id + '-shelf', x - r, y, x + r, y, color, 3, 'icon');
  } else {
    rect(id, x - r * .72, y - r, size * .72, size * .94, color, 3, 4, 'icon');
    line(id + '-spine', x, y - r, x, y + r * .88, color, 3, 'icon');
  }
  return c;
}
const PART_PADDING = 12;
const ICON_LABEL_GAP = 10;
const PART_GAP = 60;
const ENCLOSURE_GAP = 16;

// Cards, slips, bar labels, event boxes, and documents all enter the drawing through this part.
// Its outline is derived only from the content; callers cannot provide a width or height.
function boxPart(id, spec, center, role = 'card') {
  const item = spec || {};
  const fontSize = 22;
  const iconSize = item.icon ? 30 : 0;
  const labelText = role === 'document' ? item.title || 'Document' : item.text || item.label || '';
  const contentText = role === 'document' ? item.content || '' : '';
  const labelHeight = fontSize * 1.3;
  const iconHeight = iconSize ? iconSize + 2 : 0;
  const contentHeight = iconHeight + (iconHeight ? ICON_LABEL_GAP : 0) + labelHeight
    + (role === 'document' ? ICON_LABEL_GAP + labelHeight + 20 : 0);
  const width = Math.ceil(Math.max(
    iconSize,
    measuredTextWidth(labelText, fontSize),
    measuredTextWidth(contentText, fontSize),
  ) + PART_PADDING * 2);
  const height = Math.ceil(contentHeight + PART_PADDING * 2);
  const x = center.x - width / 2;
  const y = center.y - height / 2;
  const color = item.color || 'teal';
  rect(id, x, y, width, height, color, role === 'document' ? 4 : 12, 4,
    role === 'document' ? 'document' : 'box');
  let cursor = y + PART_PADDING;
  if (iconHeight) {
    icon(id + '-icon', item.icon, center.x, cursor + iconHeight / 2, iconSize, color);
    cursor += iconHeight + ICON_LABEL_GAP;
  }
  const title = label(id + (role === 'document' ? '-title' : '-label'), labelText,
    center.x, cursor + labelHeight / 2, fontSize, 'ink', iconHeight ? 'wb-small' : 'wb-label');
  title.dataset.wbCard = id;
  if (role === 'document') {
    cursor += labelHeight + ICON_LABEL_GAP;
    const content = label(id + '-content', contentText, center.x, cursor + labelHeight / 2,
      fontSize, 'ink', 'wb-document-line');
    content.dataset.wbCard = id;
    const fold = Math.min(24, width / 5);
    path(id + '-fold', `M${x + width - fold} ${y} L${x + width - fold} ${y + fold} L${x + width} ${y + fold}`,
      color, 3, 'document-detail');
    line(id + '-line', x + PART_PADDING, y + height - PART_PADDING,
      x + width - PART_PADDING, y + height - PART_PADDING, 'sub', 2, 'document-detail');
  }
  const outline = { id, kind: 'box', x, y, w: width, h: height, radius: role === 'document' ? 4 : 12 };
  return { id, role, x: center.x, y: center.y, w: width, h: height, outline };
}

function groupMark(id, parts, color = 'gold', style = 'box') {
  const outlines = parts.map(part => part.outline || part);
  const x = Math.min(...outlines.map(outline => outline.x)) - ENCLOSURE_GAP;
  const y = Math.min(...outlines.map(outline => outline.y)) - ENCLOSURE_GAP;
  const right = Math.max(...outlines.map(outline => outline.x + outline.w)) + ENCLOSURE_GAP;
  const bottom = Math.max(...outlines.map(outline => outline.y + outline.h)) + ENCLOSURE_GAP;
  if (style === 'ring') {
    const radius = Math.max(right - x, bottom - y) / 2;
    circle(id, (x + right) / 2, (y + bottom) / 2, radius, color, 6);
  } else {
    rect(id, x, y, right - x, bottom - y, color, 16, 6, 'enclosure');
  }
  return { id, kind: style, x, y, w: right - x, h: bottom - y };
}

// Every pattern asks this one layout step for relative positions. The step reserves the cast first,
// uses about 80% of the remaining board, and can switch a long row to two rows without shrinking text.
function sceneLayout(scene, cast) {
  const reservedLeft = cast.some(entry => entry.side === 'left') ? 120 : 0;
  const reservedRight = cast.some(entry => entry.side === 'right') ? 120 : 0;
  const free = { x: reservedLeft, y: 0, w: 834 - reservedLeft - reservedRight, h: 390 };
  const frame = {
    x: free.x + free.w * .1,
    y: free.h * .1,
    w: free.w * .8,
    h: free.h * .8,
  };
  const point = (column, row) => ({ x: frame.x + frame.w * column, y: frame.y + frame.h * row });
  const row = (count, atRow, inset = 0) => Array.from({ length: count }, (_, index) =>
    point(count === 1 ? .5 : inset + (1 - inset * 2) * index / (count - 1), atRow));
  const twoRows = (count, upper = .32, lower = .72) => {
    const first = Math.ceil(count / 2);
    return [...row(first, upper, .06), ...row(count - first, lower, .06)];
  };
  const fitRow = (parts, atRow, minimumGap = PART_GAP) => {
    const total = parts.reduce((sum, part) => sum + part.w, 0) + minimumGap * Math.max(0, parts.length - 1);
    if (total <= frame.w) return row(parts.length, atRow, 0);
    const positions = twoRows(parts.length);
    const split = Math.ceil(parts.length / 2);
    const rowWidths = [parts.slice(0, split), parts.slice(split)].map(values =>
      values.reduce((sum, part) => sum + part.w, 0) + minimumGap * Math.max(0, values.length - 1));
    if (Math.max(...rowWidths) <= frame.w) return positions;
    throw new Error(`whiteboard layout ${scene.chapter || scene.pattern}: parts do not fit at 22 px`);
  };
  return { scene: scene.chapter || scene.pattern, free, frame, point, row, twoRows, fitRow };
}
function defaults(data, key, fallback) {
  return Array.isArray(data[key]) && data[key].length ? data[key] : fallback;
}
function sceneCast(scene) {
  return (scene.cast || []).map((entry, index) => typeof entry === 'string'
    ? { id: entry, side: index % 2 ? 'right' : 'left' }
    : { id: entry.id, side: entry.side || (index % 2 ? 'right' : 'left') })
    .filter(entry => SC.cast && SC.cast[entry.id] && TH.characters[SC.cast[entry.id].character]);
}
function patternTransform() {
  return '';
}
function transformGeometry(transform) {
  const match = /translate\(([-.\d]+) ([-.\d]+)\) scale\(([-.\d]+)\)/.exec(transform);
  if (!match) return;
  const tx = +match[1];
  const ty = +match[2];
  const scale = +match[3];
  const transformPoint = value => ({ x: tx + value.x * scale, y: ty + value.y * scale });
  shapes = new Map([...shapes].map(([id, shape]) => {
    const next = { ...shape };
    if (shape.kind === 'circle' || shape.kind === 'diamond') {
      const center = transformPoint(shape);
      next.x = center.x;
      next.y = center.y;
      if (shape.r != null) next.r = shape.r * scale;
      if (shape.w != null) next.w = shape.w * scale;
      if (shape.h != null) next.h = shape.h * scale;
      if (shape.corners) next.corners = shape.corners.map(([x, y]) => [tx + x * scale, ty + y * scale]);
    } else {
      next.x = tx + shape.x * scale;
      next.y = ty + shape.y * scale;
      next.w = shape.w * scale;
      next.h = shape.h * scale;
      next.radius = (shape.radius || 0) * scale;
    }
    return [id, next];
  }));
  connectors = connectors.map(spec => ({ ...spec, points: spec.points.map(transformPoint) }));
}
function drawPattern(scene, index) {
  marks.length = 0;
  sequence = 0;
  shapes = new Map();
  connectors = [];
  const sceneGroup = el('g', { class: 'wb-scene', 'data-scene': index, 'data-pattern': scene.pattern });
  const cast = sceneCast(scene);
  group = el('g', { class: 'wb-pattern' });
  const transform = patternTransform(cast, Boolean(scene.data && scene.data.document));
  if (transform) group.setAttribute('transform', transform);
  sceneGroup.append(group);
  svg.insertBefore(sceneGroup, marker);
  const d = scene.data || {};
  const facts = { pattern: scene.pattern };
  const items = defaults(d, 'items', [{ text: 'First' }, { text: 'Second' }, { text: 'Third' }]);
  const layout = sceneLayout(scene, cast);

  // Chapter door: introduce one question with a strong centered title.
  if (scene.pattern === 'chapterDoor') {
    label('door-title', d.title || SC.title, 570, 132, 38, 'ink', 'wb-title');
    line('door-underline', 420, 177, 720, 177, 'teal', 7, 'underline');
    label('door-question', d.question || scene.lines[0], 570, 235, 24, 'ink');

  // Roadmap: show the ordered stages of an explicitly marked procedure.
  } else if (scene.pattern === 'roadmap') {
    const n = Math.max(3, items.length);
    const positions = n > 4 ? layout.twoRows(n, .3, .72) : layout.row(n, .5, .02);
    items.forEach((item, i) => {
      const position = positions[i];
      const part = boxPart('road-item-' + i, item, position, 'card');
      if (i === (d.current || 0)) {
        groupMark('road-current', [part]);
      }
    });
    items.slice(1).forEach((_, i) => connector('road-' + (i + 1), 'road-item-' + i, 'road-item-' + (i + 1), 'teal'));
    facts.stageCount = n;
    facts.current = d.current || 0;

  // Network: connect related nodes and highlight the route through them.
  } else if (scene.pattern === 'network') {
    const nodes = defaults(d, 'items', items).slice(0, 7);
    const spots = [[135, 85], [375, 72], [665, 105], [230, 238], [490, 230], [690, 290], [410, 315]];
    const links = defaults(d, 'links', nodes.slice(1).map((_, i) => [i, i + 1]));
    nodes.forEach((item, i) => {
      const spot = spots[i];
      circle('network-node-' + i, spot[0], spot[1], 52, item.color || 'teal', 5);
      label('network-label-' + i, item.text, spot[0], spot[1], 22);
    });
    links.forEach((pair, i) => {
      const highlighted = (d.path || []).includes(pair[0]) && (d.path || []).includes(pair[1]);
      connector('network-link-' + i, 'network-node-' + pair[0], 'network-node-' + pair[1], highlighted ? 'vermilion' : 'sub', false);
    });
    facts.nodeCount = nodes.length;
    facts.highlightedPath = d.path || [0, 1, 2];

  // Zoom: move from one overview object into its selected details.
  } else if (scene.pattern === 'zoom') {
    const overviewAt = layout.point(.08, .5);
    const overview = boxPart('zoom-overview', d.overview || { text: 'Overview', icon: 'shelf' }, overviewAt, 'card');
    groupMark('zoom-focus', [overview], 'gold', 'ring');
    const detailPositions = [layout.point(.62, .32), layout.point(.9, .32), layout.point(.76, .78)];
    const details = defaults(d, 'details', items).slice(0, 3).map((item, i) =>
      boxPart('zoom-detail-' + i, item, detailPositions[i], 'card'));
    const left = Math.min(...details.map(part => part.outline.x)) - ENCLOSURE_GAP;
    const top = Math.min(...details.map(part => part.outline.y)) - ENCLOSURE_GAP * 2 - 22;
    const right = Math.max(...details.map(part => part.outline.x + part.outline.w)) + ENCLOSURE_GAP;
    const bottom = Math.max(...details.map(part => part.outline.y + part.outline.h)) + ENCLOSURE_GAP;
    rect('zoom-detail-frame', left, top, right - left, bottom - top, 'ink', 14, 5, 'enclosure');
    shapes.set('zoom-detail-frame', { id: 'zoom-detail-frame', kind: 'box', x: left, y: top, w: right - left, h: bottom - top, radius: 14 });
    label('zoom-focus-label', d.focus || 'Detail', (left + right) / 2, top + 18, 22, 'vermilion');
    connector('zoom-spread-a', 'zoom-focus', 'zoom-detail-frame', 'teal', true, null, 'upper');
    connector('zoom-spread-b', 'zoom-focus', 'zoom-detail-frame', 'teal', true, null, 'lower');

  // Comparison and before/after: place two aligned alternatives side by side.
  } else if (scene.pattern === 'comparison' || scene.pattern === 'beforeAfter') {
    const divider = layout.point(.5, .5).x;
    line('compare-divider', divider, layout.frame.y, divider, layout.frame.y + layout.frame.h, 'sub', 4);
    const leftX = layout.point(.22, .5).x;
    const rightX = layout.point(.78, .5).x;
    label('compare-left-title', d.leftTitle || (scene.pattern === 'beforeAfter' ? 'Before' : 'Left'), leftX, layout.point(.5, .08).y, 25, 'teal');
    label('compare-right-title', d.rightTitle || (scene.pattern === 'beforeAfter' ? 'After' : 'Right'), rightX, layout.point(.5, .08).y, 25, 'vermilion');
    const left = defaults(d, 'leftRows', items.slice(0, 2));
    const right = defaults(d, 'rightRows', items.slice(0, 2));
    if (left.length > 2 || right.length > 2) {
      throw new Error(`whiteboard layout ${layout.scene}: comparison rows do not fit at 22 px`);
    }
    const comparisonRows = left.length === 1 && right.length === 1 ? [.58] : [.355, .85];
    const leftCards = left.slice(0, 3).map((item, i) => {
      return boxPart('compare-left-' + i, { color: 'teal', ...item },
        { x: leftX, y: layout.point(.5, comparisonRows[i]).y }, 'card');
    });
    const rightCards = right.slice(0, 3).map((item, i) => {
      return boxPart('compare-right-' + i, { color: 'vermilion', ...item },
        { x: rightX, y: layout.point(.5, comparisonRows[i]).y }, 'card');
    });
    if (scene.pattern === 'beforeAfter') {
      connector('before-after-arrow', 'compare-left-0', 'compare-right-0', 'gold');
    }
    const chosen = (d.winner || 'right') === 'left' ? leftCards[0] : rightCards[0];
    groupMark('compare-choice', [chosen]);

  // Layers: stack dependent levels from their base upward.
  } else if (scene.pattern === 'layers') {
    const columns = defaults(d, 'columns', [{ title: 'Layers', layers: items }]);
    columns.slice(0, 2).forEach((column, columnIndex) => {
      const centerX = columns.length > 1 ? 245 + columnIndex * 345 : 417;
      label('layers-title-' + columnIndex, column.title || '', centerX, 70, 23, 'ink');
      const layers = defaults(column, 'layers', items);
      layers.slice(0, 4).forEach((item, itemIndex) => {
        const y = 308 - itemIndex * 64;
        boxPart('layer-' + columnIndex + '-' + itemIndex,
          { ...item, color: item.color || ['teal', 'gold', 'vermilion'][itemIndex % 3] }, { x: centerX, y }, 'slip');
      });
    });

  // Exploded view: separate one whole into individually labelled parts.
  } else if (scene.pattern === 'exploded') {
    const whole = boxPart('exploded-whole', d.whole || { text: 'Whole', icon: 'book', color: 'gold' }, layout.point(.5, .5), 'card');
    const parts = defaults(d, 'parts', items).slice(0, 4);
    parts.forEach((item, i) => {
      const target = boxPart('exploded-part-' + i, item,
        layout.point(i % 2 ? .92 : .08, i < 2 ? .18 : .82), 'card');
      void whole;
      void target;
      connector('exploded-leader-' + i, 'exploded-whole', 'exploded-part-' + i, item.color || 'teal', false);
    });

  // Table and decision matrix: align comparable values in a fixed grid.
  } else if (scene.pattern === 'table' || scene.pattern === 'decisionMatrix') {
    const cols = defaults(d, 'columns', ['Item', 'Value', 'Decision']);
    const rows = defaults(d, 'rows', [['First', '✓', 'Take'], ['Second', '✗', 'Skip']]);
    const shifted = scene.pattern === 'decisionMatrix' && cast.some(entry => entry.side === 'right');
    const x = shifted ? 20 : 95;
    const y = 72;
    const width = shifted ? 640 : 644;
    const height = scene.pattern === 'decisionMatrix' ? 76 : 68;
    const columnWidth = width / cols.length;
    label('table-title', d.title || '', x + width / 2, 40, 24, 'ink');
    rect('table-frame', x, y, width, height * (rows.length + 1), 'ink', 3, 5, 'grid');
    for (let i = 1; i < cols.length; i++) {
      line('table-col-' + i, x + i * columnWidth, y, x + i * columnWidth, y + height * (rows.length + 1), 'ink', 3);
    }
    for (let i = 1; i <= rows.length; i++) {
      line('table-row-' + i, x, y + i * height, x + width, y + i * height, 'ink', 3);
    }
    cols.forEach((value, i) => {
      label('table-head-' + i, value, x + columnWidth * (i + .5), y + height / 2, 22, 'teal');
    });
    rows.forEach((row, rowIndex) => {
      row.forEach((value, columnIndex) => {
        const color = /[✓○]/.test(value) ? 'teal' : /[✗×]/.test(value) ? 'vermilion' : 'ink';
        label('table-cell-' + rowIndex + '-' + columnIndex, value, x + columnWidth * (columnIndex + .5), y + height * (rowIndex + 1.5), 22, color);
      });
    });
    facts.decisions = rows.map(row => row[row.length - 1]);
    facts.symbols = rows.flat().filter(value => /[✓○✗×]/.test(value));

  // Bars: compare magnitudes from one shared baseline.
  } else if (scene.pattern === 'bars') {
    label('bars-title', d.title || '', 417, 52, 24, 'ink');
    line('bars-y-axis', 150, 80, 150, 330, 'ink', 4);
    line('bars-x-axis', 150, 330, 760, 330, 'ink', 4);
    const rows = defaults(d, 'rows', items.map((item, i) => ({ ...item, value: i + 1, display: String(i + 1) })));
    const max = Math.max(1, ...rows.map(row => Math.abs(row.value || 0)));
    rows.slice(0, 4).forEach((row, i) => {
      const y = 110 + i * 58;
      const length = 480 * Math.abs(row.value || 0) / max;
      boxPart('bar-name-' + i, { text: row.label || row.text, color: row.color || 'teal' }, { x: 92, y }, 'bar-label');
      line('bar-' + i, 170, y, 170 + length, y, row.color || ['teal', 'gold', 'vermilion'][i % 3], 18, 'bar');
      const value = row.display || String(row.value);
      boxPart('bar-value-' + i, { text: value }, { x: 170 + length + 58, y }, 'bar-label');
    });

  // Scatter: reveal clusters and outliers on two axes.
  } else if (scene.pattern === 'scatter') {
    line('scatter-y-axis', 125, 65, 125, 330, 'ink', 4);
    line('scatter-x-axis', 125, 330, 760, 330, 'ink', 4);
    label('scatter-y-label', d.yLabel || 'Y', 78, 76, 17);
    label('scatter-x-label', d.xLabel || 'X', 735, 360, 17);
    const points = defaults(d, 'points', [{ x: 250, y: 250 }, { x: 300, y: 220 }, { x: 350, y: 270 }, { x: 520, y: 150 }, { x: 580, y: 130 }, { x: 650, y: 170 }]);
    points.forEach((point, i) => {
      circle('scatter-point-' + i, point.x, point.y, 7, i < 3 ? 'teal' : 'vermilion', 5, 'point');
    });
    const clusters = defaults(d, 'clusters', [{ x: 300, y: 245, w: 180, h: 100, label: 'Near' }, { x: 585, y: 150, w: 190, h: 110, label: 'Far' }]);
    clusters.forEach((cluster, i) => {
      rect('scatter-cluster-' + i, cluster.x - cluster.w / 2, cluster.y - cluster.h / 2, cluster.w, cluster.h, i ? 'vermilion' : 'teal', 30, 4, 'enclosure');
      label('scatter-cluster-label-' + i, cluster.label, cluster.x, cluster.y - cluster.h / 2 - 30, 17);
    });

  // Branch: split one diamond question into two uncrossed paths.
  } else if (scene.pattern === 'branch') {
    const showDiamond = d.diamond !== false && d.question !== null;
    if (showDiamond) {
      diamond('branch-question', 520, 85, 270, 100, 'gold');
      const question = typeof d.question === 'string' ? d.question : (d.question && d.question.text) || 'Which route?';
      label('branch-question-label', question, 520, 85, 22);
    }
    const yes = d.yes || { text: 'Yes' };
    const no = d.no || { text: 'No' };
    const yesPart = boxPart('branch-yes', { color: 'teal', ...yes }, layout.point(.61, .78), 'card');
    const noPart = boxPart('branch-no', { color: 'vermilion', ...no }, layout.point(.88, .78), 'card');
    if (showDiamond) {
      connector('branch-left', 'branch-question', 'branch-yes', 'teal');
      connector('branch-right', 'branch-question', 'branch-no', 'vermilion');
      label('branch-yes-label', d.yesLabel || 'Yes', yesPart.x - 82, 190, 22, 'teal');
      label('branch-no-label', d.noLabel || 'No', noPart.x + 18, 190, 22, 'vermilion');
    }
    facts.hasDiamond = showDiamond;
    facts.branchCount = 2;

  // Cycle: size each card to its label and keep the loop centered and open.
  } else if (scene.pattern === 'cycle') {
    const cycle = items.slice(0, 5);
    const count = cycle.length;
    const radiusX = d.spacious ? 275 : 235;
    const radiusY = d.spacious ? 125 : 105;
    const centerX = 417;
    const centerY = 195;
    const layouts = cycle.map((item, i) => {
      const angle = -Math.PI / 2 + i * Math.PI * 2 / count;
      const fontSize = item.icon ? 17 : 20;
      const width = Math.max(130, measuredTextWidth(item.text || '', fontSize) + 40);
      const height = item.icon ? 88 : 62;
      return {
        item,
        x: centerX + Math.cos(angle) * radiusX,
        y: centerY + Math.sin(angle) * radiusY,
        w: width,
        h: height,
      };
    });
    layouts.forEach((layout, i) => {
      const next = layouts[(i + 1) % count];
      const dx = next.x - layout.x;
      const dy = next.y - layout.y;
      const length = Math.hypot(dx, dy) || 1;
      const ux = dx / length;
      const uy = dy / length;
      const sourceEdge = Math.min(layout.w / 2 / Math.max(Math.abs(ux), .001), layout.h / 2 / Math.max(Math.abs(uy), .001));
      const targetEdge = Math.min(next.w / 2 / Math.max(Math.abs(ux), .001), next.h / 2 / Math.max(Math.abs(uy), .001));
      void ux;
      void uy;
      void sourceEdge;
      void targetEdge;
      boxPart('cycle-item-' + i, layout.item, { x: layout.x, y: layout.y }, 'card');
    });
    layouts.forEach((_, i) => connector('cycle-arrow-' + i, 'cycle-item-' + i,
      'cycle-item-' + ((i + 1) % count), i === count - 1 ? 'gold' : 'teal'));

  // Timeline: alternate events around one chronological axis.
  } else if (scene.pattern === 'timeline') {
    const dates = defaults(d, 'dates', ['Day 1', 'Day 2', 'Day 3']);
    const events = defaults(d, 'events', items);
    const gap = 534 / Math.max(1, dates.length - 1);
    line('timeline-axis', 145, 195, 689, 195, 'ink', 5);
    dates.forEach((date, i) => {
      const x = 150 + i * gap;
      const above = i % 2 === 0;
      line('timeline-tick-' + i, x, 182, x, 208, 'ink', 4);
      label('timeline-date-' + i, date, x, above ? 228 : 163, 22, 'teal');
      const event = events[i] || { text: '' };
      const eventCard = boxPart('timeline-event-' + i, event, { x, y: above ? 76 : 314 }, 'event');
      line('timeline-stem-' + i, x, above ? eventCard.y + eventCard.h / 2 : eventCard.y - eventCard.h / 2,
        x, above ? 181 : 209, 'sub', 3);
    });

  // Dialogue: the theme's robots speak, and every short tail ends at the speaking robot's face.
  } else if (scene.pattern === 'dialogue') {
    facts.dialogueLines = defaults(d, 'lines', [{ from: 'left', text: 'Ask' }, { from: 'right', text: 'Answer' }]).slice(0, 3);
    facts.requestedTailLength = Number.isFinite(d.tailLength) ? d.tailLength : null;
    facts.bubbles = [];

  // Balance: lower the pan that carries the heavier choice.
  } else if (scene.pattern === 'balance') {
    const heavier = d.heavier || 'right';
    const offset = Number.isFinite(d.heavyOffset) ? d.heavyOffset : 24;
    const leftY = heavier === 'left' ? 220 + offset : 220 - offset;
    const rightY = heavier === 'right' ? 220 + offset : 220 - offset;
    label('balance-title', d.title || '', 417, 48, 23);
    const beamLeft = { x: 105, y: leftY - 90 };
    const beamRight = { x: 730, y: rightY - 90 };
    const beamY = x => beamLeft.y + (beamRight.y - beamLeft.y) * (x - beamLeft.x) / (beamRight.x - beamLeft.x);
    const pans = [[210, leftY, d.left || { text: 'Left' }], [625, rightY, d.right || { text: 'Right' }]];
    pans.forEach(([x, y, item], i) => {
      path('balance-pan-' + i,
        `M${x - 95} ${beamY(x - 95)} L${x - 110} ${y - 10} M${x + 95} ${beamY(x + 95)} L${x + 110} ${y - 10} M${x - 110} ${y - 10} Q${x} ${y + 34} ${x + 110} ${y - 10}`,
        'ink', 5, 'pan');
      const panTop = y - 10;
      const cardPart = boxPart('balance-card-' + i,
        { color: i ? 'vermilion' : 'teal', ...item }, { x, y: panTop - ENCLOSURE_GAP - 48 }, 'card');
      if (cardPart.outline.y + cardPart.outline.h > panTop - ENCLOSURE_GAP) {
        throw new Error(`whiteboard layout ${layout.scene}: balance card touches its pan`);
      }
    });
    line('balance-beam', beamLeft.x, beamLeft.y, beamRight.x, beamRight.y, 'gold', 7, 'support');
    const pivotY = beamY(417);
    line('balance-support', 417, pivotY + 14, 417, 304, 'ink', 8, 'support');
    path('balance-base', 'M345 324 Q417 286 489 324', 'ink', 8, 'support');
    facts.heavier = heavier;
    facts.leftY = leftY;
    facts.rightY = rightY;
    facts.heavyPanLower = heavier === 'left' ? leftY > rightY : rightY > leftY;
  }

  if (d.forceOverlap) {
    label('forced-overlap', d.forceOverlap, 417, 208, 22, 'vermilion');
  }
  if (d.connectorFault === 'diamond-corner' && shapes.has('branch-question') && shapes.has('branch-yes')) {
    const question = shapes.get('branch-question');
    const yes = shapes.get('branch-yes');
    connector('fault-diamond-corner', 'branch-yes', 'branch-question', 'vermilion', false,
      [shapeEdge(yes, centerOf(question)), { x: question.x - question.w / 2, y: question.y - question.h / 2 }]);
  } else if (d.connectorFault === 'box-edge' && shapes.has('branch-yes') && shapes.has('branch-no')) {
    const yes = shapes.get('branch-yes');
    const no = shapes.get('branch-no');
    connector('fault-box-edge', 'branch-yes', 'branch-no', 'vermilion', false,
      [{ x: yes.x + 4, y: yes.y }, { x: yes.x + yes.w - 4, y: yes.y }, shapeEdge(no, centerOf(yes))]);
  } else if (d.connectorFault === 'unrelated-circle' && shapes.has('network-node-0') && shapes.has('network-node-2') && shapes.has('network-node-1')) {
    connector('fault-unrelated-circle', 'network-node-0', 'network-node-2', 'vermilion', false,
      [shapeEdge(shapes.get('network-node-0'), centerOf(shapes.get('network-node-1'))),
        centerOf(shapes.get('network-node-1')), shapeEdge(shapes.get('network-node-2'), centerOf(shapes.get('network-node-1')))]);
  }
  transformGeometry(transform);
  group = sceneGroup;
  if (d.document) {
    // The document stands beside the robot who opens it, PART_GAP from the robot's picture, as every other
    // part keeps from its neighbors; speakerPart puts the robot at x 20 (left) or 814 minus its width (right).
    const side = cast[0] && cast[0].side || 'left';
    const castSpec = cast[0] && SC.cast[cast[0].id];
    const robotWidth = castSpec ? TH.characters[castSpec.character].width * (castSpec.scale || 1) : 0;
    // The same width boxPart gives a document: its widest line plus the padding on both sides.
    const documentWidth = Math.ceil(Math.max(measuredTextWidth(d.document.title || 'Document', 22),
      measuredTextWidth(d.document.content || '', 22)) + PART_PADDING * 2);
    const documentCenter = side === 'right'
      ? { x: 814 - robotWidth - PART_GAP - documentWidth / 2, y: 178 }
      : { x: 20 + robotWidth + PART_GAP + documentWidth / 2, y: 178 };
    boxPart('scene-document', d.document, documentCenter, 'document');
    facts.document = { id: 'scene-document', title: d.document.title || '', content: d.document.content || '' };
  }
  facts.shapes = [...shapes.values()];
  facts.connectors = connectors;
  facts.cast = cast;
  return { index, pattern: scene.pattern, facts, marks: marks.map(mark => ({ id: mark.id, kind: mark.kind, box: mark.box })) };
}

let robotCast = [];
function robotFaceSource(robot, face) {
  const name = robot.character.faces[face] ? face : robot.character.default;
  return { name, src: image(robot.character.faces[name]) };
}
function shapeBounds(shape) {
  if (shape.kind === 'circle') return { x: shape.x - shape.r, y: shape.y - shape.r, w: shape.r * 2, h: shape.r * 2 };
  if (shape.kind === 'diamond') return { x: shape.x - shape.w / 2, y: shape.y - shape.h / 2, w: shape.w, h: shape.h };
  return { x: shape.x, y: shape.y, w: shape.w, h: shape.h };
}
function boxClearOfShapes(box, sceneShapes, clearance) {
  return sceneShapes.every(shape => {
    const bounds = shapeBounds(shape);
    return box.x + box.w <= bounds.x - clearance || box.x >= bounds.x + bounds.w + clearance
      || box.y + box.h <= bounds.y - clearance || box.y >= bounds.y + bounds.h + clearance;
  });
}
function speakerPart(scene, meta, root, entry) {
    const castSpec = SC.cast[entry.id];
    const character = TH.characters[castSpec.character];
    const width = character.width * (castSpec.scale || 1);
    const height = width * character.aspect;
    const x = entry.side === 'right' ? 814 - width : 20;
    const baseY = 370 - height;
    const first = robotFaceSource({ character }, character.default);
    const node = el('image', { class: 'wb-robot', 'data-cast': entry.id, 'data-character': castSpec.character,
      'data-face': first.name, x, y: baseY, width, height, href: first.src, preserveAspectRatio: 'xMidYMax meet' });
    root.append(node);
    const bubble = el('g', { class: 'wb-robot-bubble', 'data-speaker': entry.id });
    const faceY = baseY + height * .28;
    const speech = (scene.beats || []).filter(beat => beat.who === entry.id && beat.do === 'say');
    const bubbleFontSize = 22;
    const bubbleWidth = Math.max(112, ...speech.map(beat => measuredTextWidth(beat.text || '', bubbleFontSize) + 28));
    const bubbleHeight = 58;
    let bubbleX = entry.side === 'right' ? x - bubbleWidth - 12 : x + width + 12;
    let bubbleY = faceY - bubbleHeight / 2;
    const sceneShapes = meta.facts.shapes.filter(shape => shape.kind !== 'robot');
    if (!boxClearOfShapes({ x: bubbleX, y: bubbleY, w: bubbleWidth, h: bubbleHeight }, sceneShapes, 60)) {
      bubbleX = Math.max(8, Math.min(834 - bubbleWidth - 8, x + width / 2 - bubbleWidth / 2));
      let bubbleBottom = baseY - 12;
      for (const shape of sceneShapes) {
        const bounds = shapeBounds(shape);
        const horizontallyNear = bubbleX + bubbleWidth > bounds.x - 60 && bubbleX < bounds.x + bounds.w + 60;
        if (horizontallyNear) bubbleBottom = Math.min(bubbleBottom, bounds.y - 60);
      }
      bubbleY = bubbleBottom - bubbleHeight;
    }
    const bubblePath = el('path', { d: `M${bubbleX + 12} ${bubbleY} H${bubbleX + bubbleWidth - 12} Q${bubbleX + bubbleWidth} ${bubbleY} ${bubbleX + bubbleWidth} ${bubbleY + 12} V${bubbleY + bubbleHeight - 12} Q${bubbleX + bubbleWidth} ${bubbleY + bubbleHeight} ${bubbleX + bubbleWidth - 12} ${bubbleY + bubbleHeight} H${bubbleX + 12} Q${bubbleX} ${bubbleY + bubbleHeight} ${bubbleX} ${bubbleY + bubbleHeight - 12} V${bubbleY + 12} Q${bubbleX} ${bubbleY} ${bubbleX + 12} ${bubbleY} Z`, class: 'wb-robot-bubble-box' });
    const text = el('text', { x: bubbleX + bubbleWidth / 2, y: bubbleY + bubbleHeight / 2, class: 'wb-text wb-robot-bubble-text' });
    text.style.fontSize = bubbleFontSize + 'px';
    const aboveRobot = bubbleY + bubbleHeight < baseY;
    const startX = aboveRobot ? Math.max(bubbleX + 12, Math.min(bubbleX + bubbleWidth - 12, entry.side === 'right' ? x + 4 : x + width - 4))
      : entry.side === 'right' ? bubbleX + bubbleWidth : bubbleX;
    const startY = aboveRobot ? bubbleY + bubbleHeight : faceY;
    const endX = entry.side === 'right' ? x + 4 : x + width - 4;
    const tail = el('path', { d: `M${startX} ${startY} L${endX} ${faceY}`, class: 'wb-robot-bubble-tail',
      'data-tail-start-x': startX, 'data-tail-start-y': startY, 'data-tail-end-x': endX, 'data-tail-end-y': faceY });
    bubble.append(bubblePath, tail, text);
    root.append(bubble);
    const robot = { id: entry.id, side: entry.side, node, bubble, text, character, width, height, x, baseY };
    meta.facts.shapes.push({ id: 'robot:' + entry.id, kind: 'robot', x, y: baseY, w: width, h: height, radius: 0 });
    if (scene.pattern === 'dialogue') {
      const entries = (meta.facts.dialogueLines || []).map((value, index) => ({ value, index }))
        .filter(({ value, index }) => (value.from || (index % 2 ? 'right' : 'left')) === entry.side);
      entries.forEach(({ value, index }, speakerIndex) => {
        const bubbleWidth = Math.max(180, measuredTextWidth(value.text || '', 22) + PART_PADDING * 2);
        const bubbleHeight = 54;
        const faceX = entry.side === 'right' ? x + 4 : x + width - 4;
        const placement = speakerIndex === 0
          ? { x: entry.side === 'right' ? faceX - 12 - bubbleWidth : faceX + 12, y: faceY + 18 }
          : { x: Math.max(8, Math.min(834 - bubbleWidth - 8, faceX - bubbleWidth / 2)), y: faceY - 12 - bubbleHeight };
        const box = { x: placement.x, y: placement.y, w: bubbleWidth, h: bubbleHeight };
        const bubbleId = 'dialogue-bubble-' + index;
        rect(bubbleId, box.x, box.y, box.w, box.h, value.color || 'ink', 18, 4, 'bubble');
        const bubbleLabel = label('dialogue-text-' + index, value.text || '', box.x + box.w / 2, box.y + box.h / 2, 22);
        bubbleLabel.dataset.wbCard = bubbleId;
        const beside = speakerIndex === 0;
        const start = beside
          ? { x: entry.side === 'right' ? box.x + box.w : box.x,
            y: Math.max(box.y + 12, Math.min(box.y + box.h - 12, faceY)) }
          : { x: Math.max(box.x + 12, Math.min(box.x + box.w - 12, faceX)), y: box.y + box.h };
        const dx = faceX - start.x;
        const dy = faceY - start.y;
        const directLength = Math.hypot(dx, dy) || 1;
        const tailLength = meta.facts.requestedTailLength == null ? Math.min(40, directLength) : meta.facts.requestedTailLength;
        const tip = { x: start.x + dx / directLength * tailLength, y: start.y + dy / directLength * tailLength };
        line('dialogue-tail-' + index, start.x, start.y, tip.x, tip.y, value.color || 'ink', 4, 'bubble-tail');
        meta.facts.bubbles.push({ tailLength, side: entry.side, pointsAtSpeaker: dx * (tip.x - start.x) + dy * (tip.y - start.y) > 0 });
      });
    }
    return robot;
}
function drawRobotCast(scene, meta) {
  robotCast = [];
  const root = svg.querySelector(`.wb-scene[data-scene="${meta.index}"]`);
  for (const entry of sceneCast(scene)) {
    robotCast.push(speakerPart(scene, meta, root, entry));
  }
}
function updateRobotCast(local, scene) {
  const elapsed = Math.max(0, local - scene._erase);
  const beatTimes = (scene.beats || []).map((_, index) => 450 + index * 900);
  for (const robot of robotCast) {
    const hop = elapsed < 300 && !REDUCE ? Math.sin(Math.PI * elapsed / 300) * 15 : 0;
    robot.node.setAttribute('y', robot.baseY - hop);
    let face = robot.character.default;
    let saying = null;
    (scene.beats || []).forEach((beat, index) => {
      if (beatTimes[index] > elapsed || beat.who !== robot.id) return;
      if (beat.face) face = beat.face;
      if (beat.do === 'say') saying = elapsed - beatTimes[index] <= Math.max(1500, beat.hold || 0) ? beat : null;
    });
    const source = robotFaceSource(robot, face);
    if (robot.node.dataset.face !== source.name) {
      robot.node.dataset.face = source.name;
      robot.node.setAttribute('href', source.src);
    }
    robot.bubble.toggleAttribute('data-on', Boolean(saying) && scene.pattern !== 'dialogue');
    robot.text.textContent = saying ? saying.text : '';
  }
}

const scenes = [];
const starts = [];
let end = 0;
for (const [index, scene] of SC.scenes.entries()) {
  starts.push(end);
  const lines = scene.lines || (scene.beats || []).filter(beat => beat.do === 'caption').map(beat => beat.text);
  scene.lines = lines.length ? lines : [''];
  scene._duration = Math.max(LINE_MS, scene.lines.length * LINE_MS);
  scene._erase = index ? ERASE_MS : 0;
  end += scene._duration + scene._erase;
  scenes.push({ index, pattern: scene.pattern, facts: {} });
}
const END = end + 300;
if (bar) bar.setAttribute('aria-valuemax', String(Math.round(END)));
for (const start of starts) {
  if (barTrack) {
    const mark = document.createElement('span');
    mark.className = 'me-mark';
    mark.style.left = start / END * 100 + '%';
    barTrack.append(mark);
  }
}
let shownScene = -1;
let currentMeta = null;
function sceneAt(time) {
  let index = 0;
  while (index + 1 < starts.length && starts[index + 1] <= time) {
    index++;
  }
  return index;
}
function localAt(time, index) {
  return time - starts[index];
}
function showScene(index) {
  if (shownScene === index) return;
  svg.querySelectorAll('.wb-scene').forEach(node => node.remove());
  currentMeta = drawPattern(SC.scenes[index], index);
  drawRobotCast(SC.scenes[index], currentMeta);
  scenes[index] = currentMeta;
  shownScene = index;
  svg.append(marker);
}
function progressMarks(local, scene) {
  const drawStart = scene._erase;
  const quickPattern = ['network', 'branch', 'timeline', 'balance'].includes(scene.pattern);
  const usable = quickPattern ? 600 : Math.max(400, Math.min(DRAW_MS, scene._duration - HOLD_MS));
  const progress = Math.max(0, Math.min(1, (local - drawStart) / usable));
  const each = 1 / Math.max(1, marks.length);
  let active = null;
  let activeProgress = 0;
  marks.forEach((mark, i) => {
    const markProgress = Math.max(0, Math.min(1, (progress - i * each) / each));
    mark.node.style.opacity = markProgress > 0 ? 1 : 0;
    if (mark.node.tagName === 'path') {
      mark.node.style.strokeDasharray = '1';
      mark.node.style.strokeDashoffset = String(1 - markProgress);
    }
    if (markProgress > 0 && markProgress < 1) {
      active = mark;
      activeProgress = markProgress;
    }
  });
  marker.style.display = active && !REDUCE ? '' : 'none';
  if (active) {
    let point = {
      x: active.box && active.box.x || 417,
      y: active.box && active.box.y || 195,
    };
    if (active.node.tagName === 'path') {
      try {
        const length = active.node.getTotalLength();
        point = active.node.getPointAtLength(length * activeProgress);
      } catch (_) {
        // A zero-length path keeps the marker at its recorded center.
      }
    }
    marker.setAttribute('transform', `translate(${point.x} ${point.y}) rotate(-48)`);
    marker.style.color = active.node.style.stroke || active.node.style.color || ink('ink');
  }
}
function update(time) {
  const index = sceneAt(Math.min(time, END - 1));
  const scene = SC.scenes[index];
  const local = localAt(time, index);
  const erasing = index > 0 && local < scene._erase;
  showScene(index);
  progressMarks(erasing ? 0 : local, scene);
  updateRobotCast(local, scene);
  eraser.toggleAttribute('data-on', erasing && !REDUCE);
  if (erasing) {
    const progress = local / scene._erase;
    const row = Math.floor(progress * 5);
    const across = progress * 5 - row;
    eraser.style.left = 55 + (row % 2 ? 1 - across : across) * 710 + 'px';
    eraser.style.top = 68 + row * 55 + 'px';
  }
  const captionTime = Math.max(0, local - scene._erase);
  const lineIndex = Math.min(scene.lines.length - 1, Math.floor(captionTime / LINE_MS));
  caption.textContent = scene.lines[lineIndex] || '';
  caption.dataset.hold = String(HOLD_MS);
  caption.dataset.duration = String(LINE_MS);
  caption.dataset.scene = String(index);
  setBar(time);
}
const clockText = time => {
  const seconds = Math.floor(Math.max(0, Math.min(END, time)) / 1000);
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
};
function setBar(time) {
  const progress = Math.max(0, Math.min(1, time / END));
  if (barFill) {
    barFill.style.width = progress * 100 + '%';
  }
  if (bar) {
    bar.setAttribute('aria-valuenow', String(Math.round(time)));
  }
  if (timeEl) {
    timeEl.textContent = clockText(time) + ' / ' + clockText(END);
  }
}
const ICON = {
  play: 'M11 6 L28 17 L11 28 Z',
  pause: 'M9 7 H14 V27 H9 Z M20 7 H25 V27 H20 Z',
  replay: 'M24 9 A10 10 0 1 0 27 19 M24 3 V10 H17',
};
function drawIcon(kind) {
  if (!playIco) return;
  playIco.setAttribute('d', ICON[kind]);
  playIco.setAttribute('fill', kind === 'replay' ? 'none' : 'currentColor');
  playIco.setAttribute('stroke', kind === 'replay' ? 'currentColor' : 'none');
  playIco.setAttribute('stroke-width', '3.5');
}
let T = 0;
let playing = false;
let last = 0;
let raf = 0;
let rate = 1;
function setPlaying(value) {
  cancelAnimationFrame(raf);
  raf = 0;
  playing = value;
  mx.toggleAttribute('data-paused', !value);
  const kind = T >= END ? 'replay' : value ? 'pause' : 'play';
  const name = UI[kind] || kind;
  drawIcon(kind);
  if (playBtn) {
    playBtn.setAttribute('aria-label', name);
    playBtn.setAttribute('title', name);
    playBtn.setAttribute('aria-pressed', String(value));
  }
  if (value) {
    last = performance.now();
    raf = requestAnimationFrame(tick);
  }
}
function tick(now) {
  const elapsed = (now - last) * rate;
  last = now;
  T = Math.min(END, T + elapsed);
  update(T);
  if (T >= END) {
    setPlaying(false);
    return;
  }
  if (playing) {
    raf = requestAnimationFrame(tick);
  }
}
function seek(time, play = false) {
  T = Math.max(0, Math.min(END, time));
  update(T);
  setPlaying(play);
}
function toggle() {
  if (playing) {
    setPlaying(false);
  } else if (T >= END) {
    seek(0, true);
  } else {
    setPlaying(true);
  }
}
mx.addEventListener('click', toggle);
if (playBtn) {
  playBtn.addEventListener('click', toggle);
}
let dragging = false;
let wasPlaying = false;
function seekPointer(event) {
  const bounds = bar.getBoundingClientRect();
  seek((event.clientX - bounds.left) / bounds.width * END, false);
}
if (bar) {
  bar.addEventListener('pointerdown', event => {
    event.preventDefault();
    dragging = true;
    wasPlaying = playing;
    seekPointer(event);
  });
  addEventListener('pointermove', event => {
    if (dragging) {
      seekPointer(event);
    }
  });
  addEventListener('pointerup', event => {
    if (!dragging) return;
    seekPointer(event);
    dragging = false;
    if (wasPlaying) {
      setPlaying(true);
    }
  });
}
if (speedBtn && speedMenu) {
  speedBtn.addEventListener('click', () => {
    speedMenu.hidden = !speedMenu.hidden;
    speedBtn.setAttribute('aria-expanded', String(!speedMenu.hidden));
  });
  speedMenu.addEventListener('click', event => {
    const button = event.target.closest('[data-rate]');
    if (!button) return;
    rate = Number(button.dataset.rate);
    speedBtn.textContent = button.textContent;
    speedMenu.hidden = true;
  });
}
player.addEventListener('keydown', event => {
  if (event.key === ' ') {
    event.preventDefault();
    toggle();
  } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
    event.preventDefault();
    seek(T + (event.key === 'ArrowRight' ? 5000 : -5000), playing);
  }
});
function fit() {
  cv.style.transform = `scale(${mx.clientWidth / W})`;
}
addEventListener('resize', fit);
if (typeof ResizeObserver === 'function') {
  new ResizeObserver(fit).observe(mx);
}
fit();
seek(0, false);
window.MX = {
  END,
  SCENE_T: starts,
  steps: SC.scenes.map((scene, index) => ({
    name: typeof scene.chapter === 'string' ? scene.chapter : '',
    t: starts[index],
    end: starts[index] + scene._duration + scene._erase,
  })),
  seek,
  now: () => T,
  playing: () => playing,
  rate: () => rate,
  play: () => {
    if (!playing) {
      toggle();
    }
  },
  pause: () => setPlaying(false),
  whiteboardScenes: () => scenes,
  whiteboardState: () => ({
    scene: shownScene,
    meta: currentMeta,
    erasing: eraser.hasAttribute('data-on'),
    captionDuration: LINE_MS,
    captionHold: HOLD_MS,
  }),
};
if (typeof window.SHOT_T === 'number') {
  seek(window.SHOT_T + 1, false);
} else {
  let pending = false;
  const observer = new IntersectionObserver(entries => {
    const visible = entries.some(entry => entry.target === player && entry.intersectionRatio >= .5);
    if (pending || !visible) return;
    pending = true;
    setTimeout(() => {
      seek(0, true);
      observer.disconnect();
    }, 600);
  }, { threshold: .5 });
  observer.observe(player);
}
})();
