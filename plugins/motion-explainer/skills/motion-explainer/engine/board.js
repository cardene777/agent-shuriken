// Boards of the whiteboard theme: small sheets that are wiped and redrawn in place, and large sheets that are
// drawn part by part with a camera, shown whole, and turned like a page.
// Everything here is measured in the pixels of a 1920 x 1080 view. The steps and their times come from
// scripts/board_plan.py in MX_SCRIPT.plan; this file draws the pictures, finds the views, and shows one moment.
window.MX_BOARDS = ({ cv, theme, script, reduce }) => {
const VIEW = { w: 1920, h: 1080 };
// The caption band starts below this line, so pictures stay above it.
const READ_H = 960;
const SHEET = { w: 3840, h: 2160 };
const BODY = 56;
const HEADING = 84;
const DOOR = 108;
const LEADING = 1.26;
const PEN = 7;
const ICON = 150;
// A picture of one row has the whole height to itself, so its icons are larger.
const ROW_ICON = 210;
// What a viewer reads keeps this far from the frame of a view that shows more than one part.
const MARGIN = 56;
const NEAR = 24;
const CENTER = 960;
const HEADING_Y = 150;
const BODY_Y = 560;
const SIDE = 80;
const ERASER = { w: 92, h: 190, pitch: 160, shake: 26, beat: 200 };
const STRIPS = 24;
const GONE = 0.66;
const NS = 'http://www.w3.org/2000/svg';
const icons = { ...window.MX_ICONS, ...(script.icons || {}) };
const GOLD = '#a97f16';
const ink = key => (key === 'gold' ? GOLD : theme.colors[{ teal: 'primary', vermilion: 'accent' }[key] || key] || theme.colors.ink);
const clamp = value => Math.max(0, Math.min(1, value));
const smooth = p => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const el = (tag, attrs = {}, parent = null) => {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (parent) parent.append(node);
  return node;
};
const div = (name, parent) => {
  const node = document.createElement('div');
  node.className = name;
  parent.append(node);
  return node;
};

const stage = div('wb-stage', cv);
const svg = el('svg', { class: 'wb-sheet', viewBox: '0 0 1920 1080' });
stage.append(svg);
const defs = el('defs', {}, svg);
defs.innerHTML = '<pattern id="wb-dots" width="48" height="48" patternUnits="userSpaceOnUse">'
  + '<circle cx="24" cy="24" r="2" fill="rgba(39,57,64,.11)"/></pattern>'
  + '<clipPath id="wb-writing"><rect/></clipPath><clipPath id="wb-wiped"><rect/><rect/></clipPath>';
const writing = defs.querySelector('#wb-writing rect');
const wiped = defs.querySelectorAll('#wb-wiped rect');
el('rect', { x: -4000, y: -4000, width: 12000, height: 12000, fill: 'url(#wb-dots)', class: 'wb-dots' }, svg);
const world = el('g', { class: 'wb-world' }, svg);
const marker = el('g', { class: 'wb-pen' }, svg);
marker.innerHTML = '<path d="M0 0 L16 -22 L30 -12 Z"/><path d="M16 -22 L62 -88 L78 -77 L30 -12 Z"/><path d="M62 -88 L74 -105 L90 -94 L78 -77 Z"/>';
const page = div('wb-page', stage);
const eraser = div('wb-wiper', stage);
div('wb-frame', stage);
const line = div('wb-line', stage);
const lineText = document.createElement('span');
line.append(lineText);

// ---- pen ----
// A drawn edge bends a little, the same way every time the page plays.
function noise(seed) {
  let value = 2166136261;
  for (const letter of seed) value = Math.imul(value ^ letter.charCodeAt(0), 16777619);
  return () => {
    value = Math.imul(value ^ (value >>> 15), 2246822507);
    value = Math.imul(value ^ (value >>> 13), 3266489909);
    return ((value >>> 0) % 2000) / 1000 - 1;
  };
}
function rough(id, points, amount = 2.6) {
  const random = noise(id);
  let d = `M${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const count = Math.max(1, Math.round(length / 110));
    const normal = { x: -(b.y - a.y) / length, y: (b.x - a.x) / length };
    for (let k = 1; k <= count; k++) {
      const end = { x: a.x + (b.x - a.x) * k / count, y: a.y + (b.y - a.y) * k / count };
      const off = random() * amount * Math.min(1, length / 60) * 2;
      const mid = {
        x: a.x + (b.x - a.x) * (k - 0.5) / count + normal.x * off,
        y: a.y + (b.y - a.y) * (k - 0.5) / count + normal.y * off,
      };
      d += ` Q${mid.x.toFixed(1)} ${mid.y.toFixed(1)} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
    }
  }
  return d;
}

// One scene's drawing: its group, its marks in the order they are drawn, and the boxes of what it drew.
function canvas(index, origin) {
  const group = el('g', { 'data-scene': index, class: 'wb-drawing' }, world);
  return { index, origin, group, parent: group, marks: [], linkMarks: null, solids: [], strokes: [], things: new Map() };
}
const at = (ctx, x, y) => ({ x: x + ctx.origin.x, y: y + ctx.origin.y });
function item(ctx, role, id, draw) {
  const before = ctx.parent;
  ctx.parent = el('g', { 'data-wb-role': role, 'data-wb-item': id }, before);
  const made = draw(ctx.parent);
  ctx.parent = before;
  return made;
}
function keep(ctx, mark) {
  (ctx.linkMarks || ctx.marks).push(mark);
  return mark.node;
}
function pen(ctx, id, d, color = 'teal', width = PEN, spot = null) {
  const scale = spot ? spot.scale : 1;
  const node = el('path', { d, pathLength: 1, class: 'wb-ink', 'data-wb-id': id }, ctx.parent);
  if (spot) node.setAttribute('transform', `translate(${spot.x} ${spot.y}) scale(${scale})`);
  node.style.stroke = ink(color);
  node.style.strokeWidth = width / scale;
  return keep(ctx, { node, kind: 'path', color, weight: 50 + node.getTotalLength() * scale * 0.22, spot });
}
function words(text, size) {
  const probe = el('text', { class: 'wb-hand' }, svg);
  probe.style.fontSize = size + 'px';
  const widths = String(text).split('\n').map(row => {
    probe.textContent = row;
    return probe.getComputedTextLength();
  });
  probe.remove();
  return { w: Math.max(...widths), h: widths.length * size * LEADING };
}
// Writes centered text whose rows are stacked around y, and returns its box on the sheet.
function write(ctx, id, text, x, y, size, color = 'ink', role = 'text') {
  const rows = String(text).split('\n');
  const step = size * LEADING;
  const box = words(text, size);
  rows.forEach((row, i) => {
    const p = at(ctx, x, y + (i - (rows.length - 1) / 2) * step);
    const node = el('text', { x: p.x, y: p.y, class: 'wb-hand', 'data-wb-id': id, 'data-wb-text': role, 'data-wb-size': size }, ctx.parent);
    node.style.fontSize = size + 'px';
    node.style.fill = ink(color);
    node.textContent = row;
    const w = words(row, size).w;
    keep(ctx, { node, kind: 'text', color, weight: 60 + size * 0.55 * Array.from(row).length, box: { x: p.x - w / 2, y: p.y - step / 2, w, h: step } });
  });
  const c = at(ctx, x, y);
  const out = { x: c.x - box.w / 2, y: c.y - box.h / 2, w: box.w, h: box.h };
  ctx.solids.push(out);
  return out;
}
function frame(ctx, id, box, color, width = PEN) {
  const { x, y, w, h } = box;
  const corners = [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }, { x, y: y - 3 }];
  pen(ctx, id, rough(id + ctx.index, corners, 3.4), color, width).dataset.wbFrame = '1';
  ctx.solids.push({ ...box });
}
function arrow(ctx, id, points, color = 'teal', head = true) {
  item(ctx, 'arrow', id, node => {
    pen(ctx, id, rough(id + ctx.index, points), color);
    const tip = points[points.length - 1];
    const from = points[points.length - 2];
    const angle = Math.atan2(tip.y - from.y, tip.x - from.x);
    const wing = side => `${(tip.x - Math.cos(angle + side) * 30).toFixed(1)} ${(tip.y - Math.sin(angle + side) * 30).toFixed(1)}`;
    if (head) pen(ctx, id + '-head', `M${wing(0.5)} L${tip.x} ${tip.y} L${wing(-0.5)}`, color);
    const signed = points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i].x, p.y - points[i].y), 0);
    ctx.strokes.push(...points.slice(1).map((p, i) => boxOf(points[i], p)));
    node.dataset.wbShaft = Math.round(points.length === 2 ? Math.sign(tip.x - from.x || 1) * signed : signed);
  });
}

// ---- things ----
// A thing is an icon with its name under it, or, without an icon, its name in a frame. Arrows join its body.
function measure(thing, size = ICON) {
  const name = words(thing.text, BODY);
  const note = thing.note ? words(thing.note, BODY) : { w: 0, h: 0 };
  const body = thing.icon ? { w: size, h: size } : { w: name.w + 96, h: name.h + 72 };
  const under = (thing.icon ? 16 + name.h : 0) + (thing.note ? (thing.icon ? 0 : 20) + note.h : 0);
  return { thing, body, name, note, under, w: Math.max(body.w, thing.icon ? name.w : 0, note.w), h: body.h + under };
}
// Places a measured thing with the middle of its body at (x, y).
function place(ctx, id, m, x, y, color) {
  const { thing, body } = m;
  const tone = thing.color || color || 'teal';
  const p = at(ctx, x, y);
  const out = { x: p.x - body.w / 2, y: p.y - body.h / 2, w: body.w, h: body.h };
  const key = thing.id || id;
  item(ctx, 'thing', key, () => {
    if (thing.icon) {
      item(ctx, 'icon', key + '-icon', () => icons[thing.icon].forEach((d, i) =>
        pen(ctx, `${key}-icon-${i}`, d, tone, PEN, { x: out.x, y: out.y, scale: body.w / 100 })));
      ctx.solids.push({ ...out });
      write(ctx, key + '-name', thing.text, x, y + body.h / 2 + 16 + m.name.h / 2, BODY);
    } else {
      frame(ctx, key + '-frame', out, tone);
      write(ctx, key + '-name', thing.text, x, y, BODY);
    }
    if (thing.note) write(ctx, key + '-note', thing.note, x, y + body.h / 2 + m.under - m.note.h / 2, BODY, 'sub');
  });
  const placed = { body: out, whole: { x: p.x - m.w / 2, y: out.y, w: m.w, h: m.h } };
  ctx.things.set(key, placed);
  return placed;
}
function heading(ctx, text) {
  if (text) item(ctx, 'heading', 'heading', () => write(ctx, 'heading', text, CENTER, HEADING_Y, HEADING, 'gold', 'heading'));
}
const right = (box, gap = 12) => ({ x: box.x + box.w + gap, y: box.y + box.h / 2 });
const left = (box, gap = 12) => ({ x: box.x - gap, y: box.y + box.h / 2 });
const elbow = (a, b, x) => (Math.abs(a.y - b.y) < 2 ? [a, b] : [a, { x, y: a.y }, { x, y: b.y }, b]);

// Lays measured things in one row around the center, with the free width between them.
function row(ctx, list, y, ids, widest = 300) {
  const total = list.reduce((sum, m) => sum + m.w, 0);
  const gap = Math.min(widest, (VIEW.w - SIDE * 2 - total) / Math.max(1, list.length - 1));
  let x = CENTER - (total + gap * (list.length - 1)) / 2;
  return list.map((m, i) => {
    const placed = place(ctx, ids + i, m, x + m.w / 2, y);
    x += m.w + gap;
    return placed;
  });
}
// The middle of a body, so that the body and what is written under it sit around `middle`.
const bodyY = (list, middle) => middle - Math.max(...list.map(m => m.h)) / 2 + Math.max(...list.map(m => m.body.h)) / 2;

const pictures = {
  // The chapter title large in teal, a wavy gold underline, and the question the chapter answers in gold.
  chapterDoor(ctx, data) {
    const title = item(ctx, 'heading', 'title', () => write(ctx, 'title', data.title, CENTER, 400, DOOR, 'teal', 'heading'));
    const x0 = title.x - 40;
    const width = title.w + 80;
    let d = `M${x0} 506`;
    for (let i = 0; i < 8; i++) d += ` Q${x0 + width * (i + 0.5) / 8} ${i % 2 ? 516 : 496} ${x0 + width * (i + 1) / 8} 506`;
    item(ctx, 'underline', 'underline', () => pen(ctx, 'underline', d, 'gold', 9));
    item(ctx, 'heading', 'question', () => write(ctx, 'question', data.question, CENTER, 630, 64, 'gold', 'heading'));
  },
  // What happens first, next, and last, from left to right.
  steps(ctx, data) {
    heading(ctx, data.heading);
    const list = data.things.map(thing => measure(thing, ROW_ICON));
    const placed = row(ctx, list, bodyY(list, BODY_Y), 'thing-', 320);
    placed.slice(1).forEach((to, i) => arrow(ctx, 'arrow-' + i, [right(placed[i].body), left(to.body)]));
  },
  // One thing that becomes two or three, and, when `into` is named, what they come together in.
  split(ctx, data) {
    heading(ctx, data.heading);
    const three = data.to.length > 2;
    const from = measure(data.from);
    const to = data.to.map(thing => measure(thing, three ? 104 : ICON));
    const into = data.into ? measure(data.into) : null;
    const columns = [from.w, Math.max(...to.map(m => m.w)), ...(into ? [into.w] : [])];
    const total = columns.reduce((sum, w) => sum + w, 0);
    const gap = Math.min(340, (VIEW.w - SIDE * 2 - total) / (columns.length - 1));
    let x = CENTER - (total + gap * (columns.length - 1)) / 2;
    const centers = columns.map(w => {
      const center = x + w / 2;
      x += w + gap;
      return center;
    });
    // Two ways leave from the height of a row of steps, so a link from such a row runs straight.
    const middle = three ? (data.heading ? 560 : 490) : bodyY([from], data.heading ? BODY_Y : 490) + 20;
    const pitch = three ? 250 : 290;
    const first = place(ctx, 'from', from, centers[0], middle);
    const seconds = to.map((m, i) => place(ctx, 'to-' + i, m, centers[1],
      middle + (i - (to.length - 1) / 2) * pitch - (m.h - m.body.h) / 2));
    const bend = first.whole.x + first.whole.w + gap * 0.4;
    seconds.forEach((second, i) => arrow(ctx, 'out-' + i, elbow(right(first.body), left(second.body), bend)));
    if (into) {
      const last = place(ctx, 'into', into, centers[2], middle);
      const turn = Math.max(...seconds.map(second => second.whole.x + second.whole.w)) + gap * 0.4;
      seconds.forEach((second, i) => arrow(ctx, 'in-' + i, elbow(right(second.body), left(last.body), turn), 'teal', i === 0));
    }
  },
  // The same questions asked of two sides.
  compare(ctx, data) {
    heading(ctx, data.heading);
    const top = data.heading ? 270 : 180;
    item(ctx, 'divider', 'divider', () => {
      let d = '';
      for (let y = top - 30; y < 850; y += 38) d += `M${CENTER + ctx.origin.x} ${y + ctx.origin.y} v18 `;
      pen(ctx, 'divider', d, 'line', 6);
    });
    for (const [side, x, color] of [['left', 500, 'teal'], ['right', 1420, 'vermilion']]) {
      const part = data[side];
      item(ctx, 'title', side + '-title', () => write(ctx, side + '-title', part.title, x, top, BODY, color));
      const list = part.things.map(thing => measure(thing, part.things.length > 1 ? 120 : ROW_ICON));
      const free = 870 - top - 60;
      const height = list.reduce((sum, m) => sum + m.h, 0);
      const gap = Math.min(80, (free - height) / Math.max(1, list.length));
      let y = top + 60 + (free - height - gap * (list.length - 1)) / 2;
      list.forEach((m, i) => {
        place(ctx, `${side}-${i}`, m, x, y + m.body.h / 2, color);
        y += m.h + gap;
      });
    }
  },
  // Things of one kind, in one row or two.
  grid(ctx, data) {
    heading(ctx, data.heading);
    const list = data.things.map(thing => measure(thing, data.things.length > 4 ? ICON : ROW_ICON));
    const columns = list.length > 4 ? Math.ceil(list.length / 2) : list.length;
    const widest = Math.max(...list.map(m => m.w));
    const pitch = Math.min(Math.max(widest + 90, 400), (VIEW.w - SIDE * 2 - widest) / Math.max(1, columns - 1));
    const rows = [list.slice(0, columns), list.slice(columns)].filter(part => part.length);
    const y0 = rows.length > 1 ? 340 : bodyY(list, BODY_Y);
    rows.forEach((part, r) => part.forEach((m, i) =>
      place(ctx, `thing-${r * columns + i}`, m, CENTER + (i - (part.length - 1) / 2) * pitch, y0 + r * 320)));
  },
  // A formula or a fixed number, large in a frame, with the things it is made of under it.
  formula(ctx, data) {
    heading(ctx, data.heading);
    const size = words(data.formula, HEADING);
    const y = data.terms ? 390 : BODY_Y;
    const p = at(ctx, CENTER, y);
    item(ctx, 'thing', 'formula', () => {
      frame(ctx, 'formula-frame', { x: p.x - size.w / 2 - 70, y: p.y - size.h / 2 - 44, w: size.w + 140, h: size.h + 88 }, 'teal', 9);
      write(ctx, 'formula-text', data.formula, CENTER, y, HEADING);
    });
    if (data.terms) row(ctx, data.terms.map(thing => measure(thing)), 680, 'term-', 240);
  },
  // Why it is calculated that way: one example, the result without the calculation, and the result with it.
  reason(ctx, data) {
    heading(ctx, data.heading);
    const example = place(ctx, 'example', measure(data.example), CENTER, 366);
    for (const [side, x, color] of [['without', 480, 'sub'], ['with', 1440, 'teal']]) {
      const part = data[side];
      const title = words(part.title, BODY);
      const top = 614;
      const p = at(ctx, x, top);
      const from = side === 'with' ? right(example.body) : left(example.body);
      arrow(ctx, side + '-arrow', [from, { x: p.x, y: from.y }, { x: p.x, y: p.y - title.h / 2 - 12 }], color);
      item(ctx, 'title', side + '-title', () => write(ctx, side + '-title', part.title, x, top, BODY, color));
      const m = measure({ ...part, title: undefined }, 120);
      place(ctx, side, m, x, top + title.h / 2 + 50 + m.body.h / 2, color);
    }
  },
};

// ---- sheets and views ----
const ORIGINS = {
  flow: [[[0, 0], [1920, 0]], [[0, 0], [1920, 0], [960, 1080]], [[0, 0], [1920, 0], [1920, 1080], [0, 1080]]],
  branch: [[[0, 540], [1920, 0], [1920, 1080]]],
  compare: [[[0, 0], [1920, 0]]],
  rows: [[[0, 0], [0, 1080]]],
};
const sheetOf = scene => (scene && scene.board && scene.board.sheet) || null;
const isWhole = scene => Boolean(scene.board && scene.board.view === 'whole');
const around = boxes => {
  const x = Math.min(...boxes.map(b => b.x));
  const y = Math.min(...boxes.map(b => b.y));
  return { x, y, w: Math.max(...boxes.map(b => b.x + b.w)) - x, h: Math.max(...boxes.map(b => b.y + b.h)) - y };
};
const grow = (box, by) => ({ x: box.x - by, y: box.y - by, w: box.w + by * 2, h: box.h + by * 2 });
const touch = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const inside = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
const boxOf = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
const viewOf = (x, y, w) => ({ x, y, w, h: w * 9 / 16 });

// The whole view is the smallest one that holds everything above the caption band, up to the full sheet.
function wholeView(boxes) {
  const all = grow(around(boxes), MARGIN * 2);
  const w = Math.max(VIEW.w, Math.min(SHEET.w, Math.max(all.w, all.h * VIEW.w / READ_H)));
  // The caption leaves a little room above itself, so the top edge gets the larger share.
  return viewOf(all.x + all.w / 2 - w / 2, all.y + all.h / 2 - w * READ_H / VIEW.w / 2 - 20, w);
}

// Finds right-angled ways between two things that pass no text and no icon, the shortest first. `goRound` also
// tries the ways that go around a heading, which take more bends and are needed only when no other way is free.
function routes(from, to, solids, goRound = false) {
  const doors = thing => {
    const b = thing.body;
    const whole = thing.whole;
    const c = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    return [{ x: b.x + b.w + 14, y: c.y, dx: 1, dy: 0 }, { x: b.x - 14, y: c.y, dx: -1, dy: 0 },
      { x: c.x, y: whole.y - 14, dx: 0, dy: -1 }, { x: c.x, y: whole.y + whole.h + 14, dx: 0, dy: 1 }];
  };
  const gutters = Array.from({ length: 81 }, (_, k) => k * 48);
  const found = [];
  for (const a of doors(from)) {
    for (const b of doors(to)) {
      const ways = [];
      if (goRound) {
        for (const x of gutters) for (const y of gutters) {
          if (a.dy && b.dx) ways.push([a, { x: a.x, y }, { x, y }, { x, y: b.y }, b]);
          else if (a.dx && b.dy) ways.push([a, { x, y: a.y }, { x, y }, { x: b.x, y }, b]);
        }
      } else if (a.dx && b.dx) for (const x of gutters) ways.push([a, { x, y: a.y }, { x, y: b.y }, b]);
      else if (a.dy && b.dy) for (const y of gutters) ways.push([a, { x: a.x, y }, { x: b.x, y }, b]);
      else if (a.dx) ways.push([a, { x: b.x, y: a.y }, b]);
      else ways.push([a, { x: a.x, y: b.y }, b]);
      if (!goRound && a.dx && b.dx && Math.abs(a.y - b.y) < 24) ways.push([a, { x: b.x, y: a.y }]);
      for (const raw of ways) {
        const points = raw.filter((p, i) => !i || Math.hypot(p.x - raw[i - 1].x, p.y - raw[i - 1].y) > 2).map(({ x, y }) => ({ x, y }));
        if (points.length < 2) continue;
        const next = points[1];
        const last = points[points.length - 1];
        const before = points[points.length - 2];
        if (a.dx * (next.x - a.x) + a.dy * (next.y - a.y) < 40) continue;
        if (b.dx * (before.x - last.x) + b.dy * (before.y - last.y) < 50) continue;
        const parts = points.slice(1).map((p, i) => boxOf(points[i], p));
        if (parts.some(part => solids.some(box => touch(grow(part, 13), box)))) continue;
        const length = parts.reduce((sum, part) => sum + part.w + part.h, 0);
        // A bend half way between the two ends reads better than one beside a thing.
        const bend = points.length > 3 ? Math.abs(points[1].x + points[1].y - (a.x + a.y + b.x + b.y) / 2) * 0.1 : 0;
        found.push({ points, cost: length + points.length * 160 + bend });
      }
    }
  }
  return found.sort((p, q) => p.cost - q.cost).map(way => way.points);
}
// The label sits beside the longest stretch of the arrow where nothing else is.
function labelSpot(points, size, solids) {
  const stretches = points.slice(1).map((p, i) => ({ a: points[i], b: p, length: Math.hypot(p.x - points[i].x, p.y - points[i].y) }))
    .sort((p, q) => q.length - p.length);
  for (const { a, b } of stretches) {
    for (const part of [0.5, 0.35, 0.65, 0.2, 0.8]) {
      const x = a.x + (b.x - a.x) * part;
      const y = a.y + (b.y - a.y) * part;
      const places = Math.abs(a.y - b.y) < 2 ? [[x, y - size.h / 2 - 16], [x, y + size.h / 2 + 16]]
        : [[x + size.w / 2 + 28, y], [x - size.w / 2 - 28, y]];
      for (const [cx, cy] of places) {
        const box = { x: cx - size.w / 2, y: cy - size.h / 2, w: size.w, h: size.h };
        const clear = points.slice(1).every((p, i) => !touch(grow(boxOf(points[i], p), 8), box));
        if (clear && !solids.some(other => touch(grow(box, 48), other))) return { x: cx, y: cy, box };
      }
    }
  }
  return null;
}
// The smallest view that holds the new part, the thing it links to, and the label, and cuts no text and no icon.
function linkView(need, solids, edge = MARGIN) {
  const bare = around(need);
  const least = Math.max(VIEW.w * 1.1, bare.w / (1 - edge * 2 / VIEW.w), bare.h * VIEW.w / (READ_H - edge * 2));
  const shares = [];
  for (let i = 0; i <= 12; i++) for (let k = 0; k <= 12; k++) shares.push([i / 12, k / 12]);
  shares.sort((p, q) => Math.hypot(p[0] - 0.5, p[1] - 0.5) - Math.hypot(q[0] - 0.5, q[1] - 0.5));
  for (let w = least; w <= 3560; w += 40) {
    const read = w * READ_H / VIEW.w;
    const margin = edge * w / VIEW.w;
    const must = grow(bare, margin);
    for (const [i, k] of shares) {
      const view = viewOf(must.x - (w - must.w) * i, must.y - (read - must.h) * k, w);
      const held = grow({ ...view, h: read }, -NEAR * w / VIEW.w);
      if (solids.every(box => inside(box, held) || !touch(grow(box, 14), view))) return view;
    }
  }
  return null;
}

// ---- draw every scene once ----
const plan = script.plan;
const scenes = script.scenes;
const drawings = [];
const counts = {};
for (const scene of scenes) if (sheetOf(scene) && !isWhole(scene)) counts[sheetOf(scene)] = (counts[sheetOf(scene)] || 0) + 1;
// `others` are the parts the link does not join: it stays out of their views, so nothing cut shows there.
function drawLink(ctx, scene, before, others) {
  const [area, thing] = scene.link.from.split('.');
  const source = before.find(d => d.area === area).things.get(thing);
  const target = ctx.things.get(scene.link.to);
  const solids = [...before.flatMap(d => d.solids), ...ctx.solids];
  const taken = [...solids, ...before.flatMap(d => d.lines), ...ctx.strokes, ...others(area)];
  const size = words(scene.link.text, BODY);
  for (const goRound of [false, true]) for (const points of routes(source, target, taken, goRound)) {
    const spot = labelSpot(points, size, taken);
    const tip = points[points.length - 1];
    const need = spot && [around(ctx.solids), source.whole, spot.box, { x: tip.x, y: tip.y, w: 1, h: 1 }];
    // Two tall parts above each other leave little room, so a narrower edge is tried before the next way.
    const view = spot && (linkView(need, [...solids, spot.box]) || linkView(need, [...solids, spot.box], NEAR * 1.25));
    if (!view) continue;
    ctx.linkMarks = [];
    ctx.parent = ctx.group;
    arrow(ctx, 'link', points, 'vermilion');
    item(ctx, 'label', 'link-label', () =>
      write(ctx, 'link-label', scene.link.text, spot.x - ctx.origin.x, spot.y - ctx.origin.y, BODY, 'vermilion'));
    return view;
  }
  throw new Error(`board ${area} -> ${scene.board.area}: no clear way for the link. Link things nearer to the edge the two parts share, or draw fewer things in these parts`);
}
let sheet = [];
scenes.forEach((scene, index) => {
  const name = sheetOf(scene);
  if (!name || name !== sheetOf(scenes[index - 1])) sheet = [];
  if (isWhole(scene)) {
    drawings.push({ index, name, whole: true, marks: [], linkMarks: [], view: wholeView(sheet.flatMap(d => [...d.solids, ...d.lines])) });
    return;
  }
  const spots = name && ORIGINS[script.sheets[name].arrangement].find(list => list.length === counts[name]);
  const [x, y] = name ? spots[sheet.length] : [0, 0];
  const ctx = canvas(index, { x, y });
  pictures[scene.picture](ctx, scene.data);
  const drawing = { index, name, area: name && scene.board.area, group: ctx.group, marks: ctx.marks, linkMarks: [],
    solids: ctx.solids, lines: ctx.strokes, things: ctx.things, view: viewOf(x, y, VIEW.w) };
  if (scene.link) {
    const others = area => spots.filter((spot, i) => i !== sheet.length && !(sheet[i] && sheet[i].area === area))
      .map(([left, top]) => viewOf(left, top, VIEW.w));
    Object.assign(drawing, { linkView: drawLink(ctx, scene, sheet, others), linkMarks: ctx.linkMarks });
  }
  sheet.push(drawing);
  drawings.push(drawing);
});

// ---- one moment ----
// The camera before and after each step, so every moment is found from the time alone.
let held = viewOf(0, 0, VIEW.w);
plan.forEach((entry, index) => {
  const own = drawings[index];
  if (!sheetOf(scenes[index]) || sheetOf(scenes[index]) !== sheetOf(scenes[index - 1])) held = own.view;
  for (const step of entry.steps) {
    step.from = held;
    if (step.do === 'camera') held = step.view || (step.to === 'link' ? own.linkView : own.view);
    step.camera = held;
  }
});
function onBoard(index) {
  const name = sheetOf(scenes[index]);
  if (!name) return [drawings[index]];
  return drawings.slice(0, index + 1).filter(d => d.name === name && !d.whole);
}
function show(mark, p) {
  mark.node.style.opacity = p > 0 ? 1 : 0;
  if (mark.kind === 'path') {
    mark.node.style.strokeDasharray = p < 1 ? '1 2' : 'none';
    mark.node.style.strokeDashoffset = p < 1 ? String(1 - p) : '0';
    return;
  }
  if (p > 0 && p < 1) {
    mark.node.setAttribute('clip-path', 'url(#wb-writing)');
    writing.setAttribute('x', mark.box.x - 4);
    writing.setAttribute('y', mark.box.y - 8);
    writing.setAttribute('width', (mark.box.w + 8) * p);
    writing.setAttribute('height', mark.box.h + 16);
  } else {
    mark.node.removeAttribute('clip-path');
  }
}
// Draws the marks one after another at one speed, and returns where the pen is.
function drawMarks(marks, progress) {
  const total = marks.reduce((sum, mark) => sum + mark.weight, 0);
  let cursor = 0;
  let tip = null;
  for (const mark of marks) {
    const p = progress >= 1 ? 1 : clamp((progress * total - cursor) / mark.weight);
    cursor += mark.weight;
    show(mark, p);
    if (p <= 0 || p >= 1) continue;
    if (mark.kind === 'text') {
      const beat = p * Math.max(1, Array.from(mark.node.textContent).length) * Math.PI * 2;
      tip = { x: mark.box.x + mark.box.w * p, y: mark.box.y + mark.box.h * (0.58 + 0.18 * Math.sin(beat)), color: mark.color };
    } else {
      const point = mark.node.getPointAtLength(mark.node.getTotalLength() * p);
      const spot = mark.spot || { x: 0, y: 0, scale: 1 };
      tip = { x: point.x * spot.scale + spot.x, y: point.y * spot.scale + spot.y, color: mark.color };
    }
  }
  return tip;
}
const mix = (a, b, p) => ({ x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p, w: a.w + (b.w - a.w) * p, h: a.h + (b.h - a.h) * p });

// One eraser goes back and forth row by row over everything drawn, and what it has passed is gone.
function wipe(index, progress, elapsed) {
  const drawing = drawings[index];
  const area = grow(around(drawing.solids), 44);
  const rows = Math.max(1, Math.ceil(area.h / ERASER.pitch - 0.15));
  const height = area.h / rows;
  const pass = Math.min(rows - 1, Math.floor(progress * rows));
  const local = progress * rows - pass;
  const across = clamp(local / 0.88);
  const down = pass < rows - 1 ? clamp((local - 0.88) / 0.12) : 0;
  const back = pass % 2 === 1;
  const edge = area.x + area.w * (back ? 1 - across : across);
  const set = (rect, x, y, w, h) => {
    for (const [key, value] of Object.entries({ x, y, width: Math.max(0, w), height: Math.max(0, h) })) rect.setAttribute(key, value);
  };
  set(wiped[0], back ? area.x : edge, area.y + pass * height, back ? edge - area.x : area.x + area.w - edge, height);
  set(wiped[1], area.x, area.y + (pass + 1) * height, area.w, (rows - pass - 1) * height);
  drawing.group.setAttribute('clip-path', 'url(#wb-wiped)');
  const beat = elapsed / ERASER.beat * Math.PI * 2;
  const x = edge + 5 * Math.sin(beat * 1.2);
  const y = area.y + (pass + 0.5 + down) * height + ERASER.shake * Math.sin(beat);
  eraser.style.transform = `translate(${x - ERASER.w / 2}px, ${y - ERASER.h / 2}px) rotate(${2 * Math.sin(beat)}deg)`;
}

// The sheet turns like a page of a notebook: narrow strips lift from the right and fold over to the left.
let turned = -1;
function cutPage(index) {
  page.textContent = '';
  const shown = onBoard(index - 1).map(d => d.index);
  const copy = svg.cloneNode(true);
  copy.querySelector('.wb-pen').remove();
  copy.querySelectorAll('clipPath').forEach(node => node.remove());
  copy.querySelectorAll('.wb-drawing').forEach(node => {
    if (shown.includes(+node.dataset.scene)) node.style.display = '';
    else node.remove();
  });
  const steps = plan[index - 1].steps;
  const last = steps[steps.length - 1].camera;
  copy.setAttribute('viewBox', `${last.x} ${last.y} ${last.w} ${last.h}`);
  for (let i = 0; i < STRIPS; i++) {
    const strip = div('wb-strip', page);
    strip.style.width = VIEW.w / STRIPS + 1.5 + 'px';
    const part = copy.cloneNode(true);
    part.style.left = -i * VIEW.w / STRIPS + 'px';
    strip.append(part);
    div('wb-shade', strip);
  }
  turned = index;
}
function turnPage(index, progress) {
  if (turned !== index) cutPage(index);
  const p = progress * GONE;
  const turn = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
  const base = -112 * clamp((turn - 0.1) / 0.9);
  const bend = -110 * Math.sin(Math.PI * Math.min(1, turn * 0.8)) / STRIPS;
  const width = VIEW.w / STRIPS;
  let x = 0;
  let z = 0;
  [...page.children].forEach((strip, i) => {
    const angle = Math.max(-180, base + bend * i);
    const radians = angle * Math.PI / 180;
    strip.style.transform = `translate3d(${x}px, 0, ${z}px) rotateY(${angle}deg)`;
    strip.firstChild.style.visibility = Math.cos(radians) < 0 ? 'hidden' : '';
    strip.lastChild.style.opacity = Math.min(0.34, Math.abs(Math.sin(radians)) * 0.34);
    x += width * Math.cos(radians);
    z -= width * Math.sin(radians);
  });
  page.style.background = `rgba(32,48,52,${0.22 * (1 - progress)})`;
}

function say(text) {
  if (lineText.textContent !== text) {
    lineText.textContent = text;
    line.style.fontSize = '';
    const room = 1640 / Math.max(1, lineText.offsetWidth);
    if (room < 1) line.style.fontSize = Math.max(30, Math.floor(40 * room)) + 'px';
  }
  line.toggleAttribute('data-on', Boolean(text));
}

let moment = null;
function update(time) {
  let index = plan.findIndex(entry => time < entry.end);
  if (index < 0) index = plan.length - 1;
  const entry = plan[index];
  const scene = scenes[index];
  const own = drawings[index];
  const step = entry.steps.find(each => time < each.at + each.ms) || entry.steps[entry.steps.length - 1];
  const progress = clamp((time - step.at) / step.ms);
  const shown = onBoard(index);
  for (const drawing of drawings) {
    if (!drawing.group) continue;
    const here = shown.includes(drawing);
    drawing.group.style.display = here ? '' : 'none';
    drawing.group.removeAttribute('clip-path');
    if (here && drawing.index < index) {
      drawMarks(drawing.marks, 1);
      drawMarks(drawing.linkMarks, 1);
    }
  }
  let tip = null;
  if (own.group) {
    const part = kind => {
      const found = entry.steps.find(each => each.do === kind);
      return found ? clamp((time - found.at) / found.ms) : 0;
    };
    tip = drawMarks(own.marks, part('draw'));
    tip = drawMarks(own.linkMarks, part('link')) || tip;
  }
  const camera = step.do === 'camera' ? mix(step.from, step.camera, reduce ? 1 : smooth(progress)) : step.camera;
  svg.setAttribute('viewBox', `${camera.x} ${camera.y} ${camera.w} ${camera.h}`);
  marker.style.display = tip && !reduce ? '' : 'none';
  if (tip) {
    marker.setAttribute('transform', `translate(${tip.x} ${tip.y}) scale(${camera.w / VIEW.w})`);
    marker.style.color = ink(tip.color);
  }
  eraser.toggleAttribute('data-on', step.do === 'erase' && !reduce);
  if (step.do === 'erase') wipe(index, progress, time - step.at);
  const turning = step.do === 'turn' && !reduce;
  page.toggleAttribute('data-on', turning);
  if (turning) turnPage(index, progress);
  const first = entry.steps[0];
  const from = first.do === 'turn' ? first.at + first.ms : entry.start;
  const share = Math.floor((time - from) / Math.max(1, entry.end - from) * scene.lines.length);
  say(step.do === 'turn' ? '' : scene.lines[Math.max(0, Math.min(scene.lines.length - 1, share))]);
  moment = { scene: index, step: step.do, to: step.to || '', progress, camera, whole: own.whole === true, sheet: sheetOf(scene) || '' };
}

return { END: plan[plan.length - 1].end + 300, starts: plan.map(entry => entry.start), update, state: () => moment };
};
