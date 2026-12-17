const WIDTH = 1920, HEIGHT = 1080;
const STATES = ['read', 'pan', 'return', 'compare', 'overview'];
const inside = (camera, point) => point.x >= camera.x && point.y >= camera.y &&
  point.x <= camera.x + camera.width && point.y <= camera.y + camera.height;
const readingCamera = ({x, y}) => ({x, y, width: WIDTH, height: HEIGHT});
const boundsCamera = (areas, pad = 30) => {
  const left = Math.min(...areas.map(a => a.x)), right = Math.max(...areas.map(a => a.x + a.width));
  const top = Math.min(...areas.map(a => a.y)), bottom = Math.max(...areas.map(a => a.y + a.height));
  const width = Math.max(right - left + 2 * pad, (bottom - top + 2 * pad) * WIDTH / HEIGHT);
  const height = width * HEIGHT / WIDTH;
  return {x: (left + right - width) / 2, y: (top + bottom - height) / 2, width, height};
};

const relationArrows = Object.freeze({
  relation: 'curve', table: 'elbow', flow: 'elbow', branching: 'fan',
  repetition: 'return', merging: 'converge', continuation: 'sweep',
});
const routeKinds = new Set(Object.values(relationArrows));
function relationPath(kind, from, to) {
  if (!routeKinds.has(kind)) throw new Error('Unknown arrow kind: ' + kind);
  const dx = to.x - from.x, dy = to.y - from.y;
  const middleX = (from.x + to.x) / 2, middleY = (from.y + to.y) / 2;
  const start = `M${from.x} ${from.y}`, end = `${to.x} ${to.y}`;
  if (kind === 'curve') return `${start} Q${middleX} ${middleY - 42} ${end}`;
  if (kind === 'return') return `${start} C${from.x + dx * .21} ${from.y + 78} ${to.x - dx * .21} ${to.y + 72} ${end}`;
  if (kind === 'sweep') return `${start} C${from.x + dx * .42} ${from.y + 24} ${to.x - dx * .39} ${to.y - 70} ${end}`;
  if (kind === 'fan') return `${start} C${from.x + dx * .62} ${from.y} ${to.x} ${from.y + dy * .28} ${end}`;
  if (kind === 'converge') return `${start} C${from.x + dx * .44} ${from.y} ${to.x - dx * .48} ${to.y} ${end}`;
  if (!dx || !dy) return `${start} L${end}`;
  const sign = Math.sign(dx), rise = Math.sign(dy), radius = Math.min(30, Math.abs(dx) / 4, Math.abs(dy) / 4);
  return `${start} H${middleX - sign * radius} Q${middleX} ${from.y} ${middleX} ${from.y + rise * radius} V${to.y - rise * radius} Q${middleX} ${to.y} ${middleX + sign * radius} ${to.y} L${end}`;
}

function arrowProblems(arrow) {
  const {shaft, relation, kind, style, sourceGap, targetGap, head} = arrow;
  const problems = [];
  if (!Object.hasOwn(relationArrows, relation) || relationArrows[relation] !== kind) problems.push('arrow kind does not match relation');
  if (style !== 'pen' || !shaft) problems.push('arrow does not use board pen');
  if (!(sourceGap >= 15.9) || !(targetGap >= 12.9)) problems.push('arrow touches a bound part');
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const left = distance(head.tip, head.left), right = distance(head.tip, head.right);
  const angle = 2 * Math.asin(distance(head.left, head.right) / (left + right)) * 180 / Math.PI;
  if (![left, right, angle].every(Number.isFinite) || Math.min(left, right) < 27 ||
      Math.abs(left - right) > .5 || angle < 57 || angle > 63) problems.push('squashed or asymmetric arrowhead');
  return problems;
}

const eraserAsset = 'outlined-board-eraser';
function eraserForFrame(stop, frame, ink) {
  if (frame.moving || !(frame.erase > 0 && frame.erase < 1) || !stop.erase?.length) return null;
  const targets = stop.erase.map(id => ink[id].bounds);
  const x = Math.min(...targets.map(b => b.x)), y = Math.min(...targets.map(b => b.y));
  const maxX = Math.max(...targets.map(b => b.x + b.width)), maxY = Math.max(...targets.map(b => b.y + b.height));
  return {asset: eraserAsset, area: {x: (x + maxX) / 2, y: (y + maxY) / 2, w: maxX - x + 12, h: maxY - y + 12}};
}

const AREA_WIDTH = 1810, AREA_HEIGHT = 1160, CONTENT_HEIGHT = 1100;
function readingAreas(names, columns, gutter = {x: 0, y: 0}) {
  if (!Number.isInteger(columns) || columns < 1 || !names.length || new Set(names).size !== names.length) {
    throw new Error('A board needs distinct areas and a positive column count');
  }
  return Object.fromEntries(names.map((area, i) =>
    [area, {x: i % columns * (AREA_WIDTH + gutter.x), y: Math.floor(i / columns) * (AREA_HEIGHT + gutter.y)}]));
}

function boardLayoutProblems(areas, order, ink, cues, titleCenter) {
  const problems = [];
  const ordered = order.every((id, i) => {
    const point = areas[id], previous = areas[order[i - 1]];
    return point && (!previous || (point.x > previous.x ? Math.abs(point.y - previous.y) < HEIGHT / 2 : point.y > previous.y + HEIGHT / 2));
  });
  if (Object.keys(areas).length !== order.length || !ordered) {
    problems.push('Areas must read left to right, restarting at the left on each row');
  }
  const final = cues.findLast(cue => cue.mode !== 'overview');
  const firstVisits = [...new Set(cues.filter(cue => cue.mode !== 'overview').map(cue => cue.area))];
  if (firstVisits.join() !== order.join()) problems.push('New areas must be introduced in board reading order');
  const boardCenter = titleCenter ?? (Math.max(...Object.values(areas).map(p => p.x)) + AREA_WIDTH) / 2;
  for (const cue of cues) for (const id of cue.add) {
    const mark = ink[id];
    if (!mark) continue;
    if (cue.mode === 'overview' && mark.role === 'enclosure') continue;
    if (mark.area !== cue.area) {
      problems.push(cue.id + ': ' + id + ' is drawn outside its caption area');
      continue;
    }
    if (mark.role === 'title') {
      if (Math.abs(mark.anchor.x - boardCenter) > 2 || mark.anchor.y >= 0) problems.push(id + ': title must be centered above the board');
      continue;
    }
    const closingArea = cues.findLast(item => item.mode === 'overview')?.area ?? order.at(-1);
    if (mark.role === 'teaser' && (cue !== final || cue.area !== closingArea || !cue.text.includes('次の章'))) {
      problems.push(cue.id + ': teaser must be introduced in the final caption and area');
    }
    if (cue.duringPan?.includes(id)) continue;
    const area = areas[cue.area];
    const window = {...area, width: AREA_WIDTH, height: CONTENT_HEIGHT};
    const extent = mark.bounds;
    if (!area || !inside(window, mark.anchor) || extent && (
      !inside(window, extent) || !inside(window, {x: extent.x + extent.width, y: extent.y + extent.height})
    )) {
      problems.push(cue.id + ': ' + id + ' geometry leaves its caption area');
    }
  }
  return problems;
}

function labelSpacingProblems(ink, active, groups) {
  const visible = new Set(active);
  const problems = [];
  for (const group of groups) {
    const labels = group.filter(id => visible.has(id)).flatMap(id => ink[id].text.map(mark => ({id, ...mark})));
    for (const [i, a] of labels.entries()) for (const b of labels.slice(i + 1)) {
      if (a.id === b.id) continue; // Words inside the same authored sentence or part have their own typography.
      const x = a.bounds, y = b.bounds;
      const gap = Math.hypot(Math.max(0, x.x - y.x - y.width, y.x - x.x - x.width),
        Math.max(0, x.y - y.y - y.height, y.y - x.y - x.height));
      const required = Math.max(x.height, y.height);
      if (gap < required) problems.push({labels: [a.text, b.text], ids: [a.id, b.id], gap, required});
    }
  }
  return problems;
}

function boxSpacingProblems(ink, active, groups) {
  const visible = new Set(active);
  return groups.flatMap(group => {
    const ids = group.filter(id => visible.has(id));
    return ids.flatMap((id, i) => ids.slice(i + 1).flatMap(other => {
      const a = ink[id].bounds, b = ink[other].bounds;
      const gap = Math.hypot(Math.max(0, a.x - b.x - b.width, b.x - a.x - a.width),
        Math.max(0, a.y - b.y - b.height, b.y - a.y - a.height));
      const required = Math.max(a.height, b.height);
      return gap < required ? [{ids: [id, other], gap, required}] : [];
    }));
  });
}

function drawingClearanceProblems(ink, active, groups) {
  const visible = new Set(active);
  return groups.flatMap(({labels, drawings}) => labels.filter(id => visible.has(id)).flatMap(id => {
    const label = ink[id].bounds;
    const required = Math.max(...ink[id].text.map(mark => mark.bounds.height));
    return drawings.filter(other => visible.has(other)).flatMap(other => {
      const art = ink[other].bounds;
      const gap = Math.hypot(Math.max(0, label.x - art.x - art.width, art.x - label.x - label.width),
        Math.max(0, label.y - art.y - art.height, art.y - label.y - label.height));
      return gap < required ? [{ids: [id, other], clearance: 'label to drawing', gap, required}] : [];
    });
  }));
}

function planBoard(areas, ink, cues) {
  const used = new Set();
  const active = new Set();
  const seen = new Set();
  return cues.map((cue, i) => {
    if (!STATES.includes(cue.mode) || !areas[cue.area]) throw new Error('Unknown board destination: ' + cue.id);
    const compare = cue.mode === 'compare', overview = cue.mode === 'overview';
    if (compare && (new Set(cue.compare).size !== 2 || !cue.compare.includes(cue.area) ||
        cue.compare.some(id => !seen.has(id)) || !cue.evidence || !cue.text.includes(cue.evidence))) {
      throw new Error('A comparison must reference two previously drawn areas and its caption: ' + cue.id);
    }
    if (overview && i !== cues.length - 1) throw new Error('Whole board is reserved for the ending');
    if (cue.mode === 'return' && (!seen.has(cue.area) || !cue.reuse?.length &&
        (!cue.revisit || [...active].some(id => ink[id].area === cue.area)))) {
      throw new Error('A return must reuse existing ink or reclaim an erased area');
    }
    if (cue.mode === 'pan' && seen.has(cue.area)) throw new Error('Use a return when revisiting an area');
    if (cue.mode === 'pan' && i) {
      const prior = areas[cues[i - 1].area], next = areas[cue.area];
      const rowReset = next.x < prior.x && next.y >= prior.y + HEIGHT / 2;
      if (!rowReset && (Math.abs(prior.x - next.x) > WIDTH * 1.36 || Math.abs(prior.y - next.y) > HEIGHT * 1.12)) {
        throw new Error('New drawing must be in adjacent free space: ' + cue.id);
      }
    }
    if (cue.duringPan?.some(id => !['pan', 'compare', 'return'].includes(cue.mode) ||
        !cue.add?.includes(id) || ink[id]?.arrow?.kind !== 'sweep' ||
        !cue.evidence || !cue.text?.includes(cue.evidence))) {
      throw new Error('A drawn continuation needs a camera move, a sweep and a caption phrase: ' + cue.id);
    }
    const camera = overview ? boundsCamera(cue.extent ? [cue.extent] : Object.values(areas).map(readingCamera), 86) :
      compare ? boundsCamera(cue.extent ? [cue.extent] : cue.compare.map(id => ({x: areas[id].x + 190, y: areas[id].y + 110,
        width: 1500, height: 845})), 50) : readingCamera(cue.focus ?? areas[cue.area]);
    for (const key of cue.reuse ?? []) {
      if (!active.has(key) || !inside(camera, ink[key].anchor)) throw new Error('Reused ink must already exist in the view: ' + key);
    }
    const before = [...active];
    for (const claim of cue.onDemand ?? []) {
      if (!cue.text.includes(claim.phrase) || claim.ids.some(id => active.has(id) || !cue.add.includes(id))) {
        throw new Error('New ink belongs to the cue that introduces it: ' + cue.id);
      }
    }
    for (const point of cue.pointsTo ?? []) {
      if (!cue.text.includes(point.phrase) || !active.has(point.target) || ink[point.target]?.area !== cue.area ||
          !point.markIds.every(id => cue.add.includes(id))) throw new Error('Pointing mark must name visible ink during its own caption: ' + cue.id);
    }
    const erased = new Set(cue.erase ?? []);
    for (const key of erased) {
      if (!active.has(key) || !ink[key].discardable) throw new Error('Only discarded ink can be erased: ' + key);
    }
    let size;
    do {
      size = erased.size;
      for (const key of active) if (ink[key].requires?.some(id => erased.has(id))) erased.add(key);
    } while (size !== erased.size);
    for (const key of erased) active.delete(key);
    for (const key of cue.add ?? []) {
      if (!ink[key] || used.has(key) || ink[key].frame || !inside(camera, ink[key].anchor)) {
        throw new Error('Ink must be uniquely written on the board with no view frame: ' + key);
      }
      used.add(key);
      active.add(key);
    }
    seen.add(cue.area);
    for (const key of active) if (ink[key].requires?.some(id => !active.has(id))) {
      throw new Error('Ink has a missing endpoint or anchor: ' + cue.id + ': ' + key);
    }
    return {...cue, erase: erased.size ? [...erased] : cue.erase, camera, before, active: [...active]};
  });
}

function narratedPreview(cues, fps, ids, targetFps) {
  if (!(fps > 0)) throw new Error('Preview narration needs a frame rate');
  return Object.fromEntries(ids.map(id => {
    const index = cues.findIndex(cue => cue.id === id);
    const cue = cues[index];
    if (!cue || !(cue.end > cue.start)) throw new Error('Preview narration missing: ' + id);
    const last = id === ids.at(-1);
    const end = last ? cue.end : Math.max(cue.end, cues[index + 1]?.start ?? cue.end);
    return [id, Math.round(end / fps * targetFps) - Math.round(cue.start / fps * targetFps)];
  }));
}

function previewFrames(stops, penFrames, limit, cueFrames) {
  const frames = [];
  for (const [i, stop] of stops.slice(0, limit).entries()) {
    const start = frames.length;
    const previous = stops[i - 1]?.camera;
    const moving = previous && Object.keys(previous).some(k => previous[k] !== stop.camera[k]);
    const width = previous?.width ?? stop.camera.width;
    const move = moving ? Math.min(13, Math.max(11,
      Math.ceil(Math.hypot(previous.x - stop.camera.x, previous.y - stop.camera.y) / 94))) : 0;
    const eraseAtSource = move && stop.eraseBeforePan;
    if (eraseAtSource && stop.erase?.length) for (let j = 1; j <= 14; j++) {
      frames.push({i, camera: previous, progress: 0, erase: j / 14, sourceWipe: true});
    }
    for (let tick = 1; tick <= move; tick++) {
      const t = tick / move, ease = t * t * (3 - 2 * t);
      const camera = Object.fromEntries(Object.keys(previous).map(key => [key, previous[key] + (stop.camera[key] - previous[key]) * ease]));
      frames.push({i, camera, progress: 0, moving: true, transition: ease, sourceWipe: !!eraseAtSource});
    }
    if (!eraseAtSource && stop.erase?.length) for (let j = 1; j <= 14; j++) frames.push({i, camera: stop.camera, progress: 0, erase: j / 14});
    const draw = Math.max(1, penFrames(stop, width));
    for (let j = 1; j <= draw; j++) frames.push({i, camera: stop.camera, progress: j / draw, readingFrame: j - 1});
    const hold = cueFrames ? Math.max(1, cueFrames[stop.id] - (frames.length - start)) : 13;
    for (let j = 0; j < hold; j++) frames.push({i, camera: stop.camera, progress: 1, readingFrame: draw + j});
  }
  return frames;
}

function fitRest(camera, art, bounds, comparison = false) {
  const w = bounds.right - bounds.left, h = bounds.bottom - bounds.top;
  const min = Math.max(.603 * art.width / w, .505 * art.height / h);
  const max = comparison ? Math.min(.989 * art.width / w, .90 * art.height / h)
    : Math.min(.795 * art.width / w, .795 * art.height / h);
  const factor = min <= max ? Math.max(min, Math.min(1, max)) : max;
  const map = camera.width / WIDTH;
  const width = camera.width / factor;
  const scale = width / WIDTH;
  return {width, height: width * HEIGHT / WIDTH,
    x: camera.x + ((bounds.left + bounds.right) / 2) * map - (art.x + art.width / 2) * scale,
    y: camera.y + ((bounds.top + bounds.bottom) / 2) * map - (art.y + art.height / 2) * scale};
}

function readingHeadingY(anchor, bounds, camera, titleGap) {
  if (!bounds.length) return anchor;
  const top = Math.min(...bounds.map(box => box.y));
  const bottom = Math.max(...bounds.map(box => box.y + box.height));
  const scale = WIDTH / camera.width;
  if (titleGap !== undefined) return top - 52 - titleGap / scale;
  // Allow focused stops to tighten the space above the part of the page drawn so far.
  const near = Math.min(top - 75, bottom - 525 / scale + 29);
  const far = bottom - 650 / scale + 29;
  return Math.min(near, Math.max(anchor, far));
}

module.exports = {readingHeadingY, readingAreas, boardLayoutProblems, labelSpacingProblems, boxSpacingProblems, drawingClearanceProblems, planBoard, previewFrames, fitRest, relationArrows, relationPath, arrowProblems, eraserForFrame, narratedPreview};
