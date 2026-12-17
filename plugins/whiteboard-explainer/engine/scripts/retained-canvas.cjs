const {readFileSync} = require('node:fs');

const W = 1920, H = 1080;
const MIN_TEXT = 12, MIN_BORDER = 2, CLEARANCE = 48;
const SAFE = .90, LABEL_CLEARANCE = 24;
const EPS = .01;
const center = ({x, y, w, h}) => ({x: x + w / 2, y: y + h / 2});
const hit = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const contains = (a, b) => hit(a, b) >= b.w * b.h - EPS;
const distance = (a, b) => Math.hypot(Math.max(a.x - b.x - b.w, b.x - a.x - a.w, 0),
  Math.max(a.y - b.y - b.h, b.y - a.y - a.h, 0));
const envelope = rects => {
  const x = Math.min(...rects.map(rect => rect.x)), y = Math.min(...rects.map(rect => rect.y));
  return {x, y, w: Math.max(...rects.map(rect => rect.x + rect.w)) - x,
    h: Math.max(...rects.map(rect => rect.y + rect.h)) - y};
};
const cameraAt = ({x, y}, w) => ({x: x - w / 2, y: y - w * H / W / 2, w, h: w * H / W});
const fit = (rects, inset) => {
  const b = envelope(rects);
  return cameraAt(center(b), Math.max(b.w + 2 * inset, (b.h + 2 * inset) * W / H));
};
const safeCamera = area => cameraAt(center(area), Math.max(area.w, area.h * W / H) / SAFE);
const framing = (area, camera) => {
  const a = center(area), c = center(camera);
  return {width: area.w / (camera.w * SAFE), height: area.h / (camera.h * SAFE),
    offset: Math.max(Math.abs(a.x - c.x) / camera.w, Math.abs(a.y - c.y) / camera.h)};
};

// Largest unobstructed rectangle within each quadrant, as a share of the full camera.
function emptyQuadrants(camera, boxes) {
  const rects = [0, 1, 2, 3].map(i => ({x: camera.x + i % 2 * camera.w / 2,
    y: camera.y + Math.floor(i / 2) * camera.h / 2, w: camera.w / 2, h: camera.h / 2}));
  return rects.map(q => {
    const xEdges = [q.x, q.x + q.w], yEdges = [q.y, q.y + q.h];
    const inside = boxes.filter(b => hit(q, b) > EPS);
    for (const b of inside) {
      xEdges.push(Math.max(q.x, b.x), Math.min(q.x + q.w, b.x + b.w));
      yEdges.push(Math.max(q.y, b.y), Math.min(q.y + q.h, b.y + b.h));
    }
    const xs = [...new Set(xEdges)].sort((a, b) => a - b), ys = [...new Set(yEdges)].sort((a, b) => a - b);
    let largest = 0;
    for (let l = 0; l < xs.length - 1; l++) for (let r = l + 1; r < xs.length; r++) {
      const w = xs[r] - xs[l];
      const blockers = inside.filter(b => b.x < xs[r] - EPS && b.x + b.w > xs[l] + EPS);
      for (let t = 0; t < ys.length - 1; t++) for (let b = t + 1; b < ys.length; b++) {
        const area = w * (ys[b] - ys[t]);
        if (area > largest && !blockers.some(box => box.y < ys[b] - EPS && box.y + box.h > ys[t] + EPS)) largest = area;
      }
    }
    return largest / (camera.w * camera.h);
  });
}
function auditLabelClearance(labels, lines) {
  return Object.fromEntries(labels.map(([text, bounds]) => {
    const asRect = ([l, t, r, b]) => ({x: l, y: t, w: r - l, h: b - t});
    const clearance = Math.min(...lines.map(line => distance(asRect(bounds), asRect(line))));
    if (!Number.isFinite(clearance) || clearance < LABEL_CLEARANCE) {
      throw new Error(`Chapter label ${text} has only ${clearance.toFixed(1)} px from a line`);
    }
    return [text, Math.round(clearance * 10) / 10];
  }));
}
const ease = t => t * t * t * (t * (t * 6 - 15) + 10);
const mix = (a, b, t) => a + (b - a) * t;
const sameOrder = (a, b) => a.length === b.length && a.every((id, i) => id === b[i]);
const readingOrder = (a, b) => a.y - b.y || a.x - b.x;
const spread = values => Math.max(...values) - Math.min(...values);

function auditGrid(scenes, tiles, columns, gap) {
  if (tiles.some(tile => Math.abs(tile.w - W) > 1 || Math.abs(tile.h - H) > 1) ||
      spread(tiles.map(tile => tile.w)) > 1 || spread(tiles.map(tile => tile.h)) > 1) {
    throw new Error('Every chapter tile must have the same canvas size within 1 px');
  }
  if (!sameOrder(scenes.map(scene => scene.id), [...scenes].sort(readingOrder).map(scene => scene.id))) {
    throw new Error('Scene blocks are out of reading order');
  }
  for (const scene of scenes) {
    const members = tiles.filter(tile => tile.scene === scene.id);
    if (!sameOrder(scene.tiles, members.map(tile => tile.id))) {
      throw new Error('Tiles are out of geometric reading order: ' + scene.id);
    }
    for (let col = 0; col < Math.min(columns, members.length); col++) {
      if (spread(members.filter((_, i) => i % columns === col).map(tile => tile.x)) > 2) {
        throw new Error('Column x differs by more than 2 px: ' + scene.id);
      }
    }
    for (let row = 0; row * columns < members.length; row++) {
      if (spread(members.slice(row * columns, (row + 1) * columns).map(tile => tile.y)) > 2) {
        throw new Error('Row y differs by more than 2 px: ' + scene.id);
      }
    }
    for (const [i, tile] of members.entries()) {
      const col = i % columns, row = Math.floor(i / columns);
      const dx = tile.x - (scene.tileLeft + col * (W + gap));
      const dy = tile.y - (scene.tileTop + row * (H + gap));
      if (Math.abs(dx) > 2) throw new Error('Column x differs by more than 2 px: ' + tile.id);
      if (Math.abs(dy) > 2) throw new Error('Row y differs by more than 2 px: ' + tile.id);
      const gutters = [col ? tile.x - (members[i - 1].x + members[i - 1].w) : gap,
        row ? tile.y - (members[i - columns].y + members[i - columns].h) : gap];
      if (gutters.some(gutter => gutter / tile.w < .12 || gutter / tile.w > .15)) {
        throw new Error('Tile gap falls outside 12–15%: ' + tile.id);
      }
      if (!contains(scene, tile)) throw new Error('Tile outside its scene block: ' + tile.id);
    }
  }
  if (scenes.some((a, i) => scenes.slice(i + 1).some(b => distance(a.enclosure, b.enclosure) < CLEARANCE))) {
    throw new Error('Scene enclosures are less than 48 px apart');
  }
}

function planCanvas(spec, proof, labelMetrics = {}) {
  const {columns, gap, title} = spec;
  const blockColumns = spec.blockColumns ?? 2;
  if (!Number.isInteger(columns) || columns < 2 || columns > 4 ||
      ![1, 2].includes(blockColumns) || gap / W < .12 || gap / W > .15 ||
      !(spec.blockGap?.[0] >= CLEARANCE && spec.blockGap?.[1] >= CLEARANCE)) {
    throw new Error('Canvas gutters must be 12–15% of a tile before label clearance');
  }
  const narration = proof.stops.filter(stop => stop.heading);
  const byId = new Map(proof.stops.map(stop => [stop.id, stop]));
  const ids = spec.scenes.flatMap(scene => scene.stops);
  if (!ids.length || new Set(ids).size !== ids.length ||
      !sameOrder(ids, narration.map(stop => stop.id)) ||
      spec.scenes.some(scene => !scene.stops.length || scene.stops.some(id => byId.get(id)?.heading.id !== scene.id))) {
    throw new Error('Caption stops must follow the approved reading order in their scenes');
  }
  const intro = spec.intro ?? [];
  const beforeFirstScene = proof.stops.slice(0, proof.stops.findIndex(stop => stop.heading))
    .map(stop => stop.id).filter(id => id !== 'title');
  if (intro[0] !== 'title' || !sameOrder(intro.slice(1), beforeFirstScene) ||
      new Set([...intro, ...ids]).size !== ids.length + intro.length) {
    throw new Error('The title must be the first tile of the first block');
  }
  const byScene = new Map();
  const tiles = [];
  const headingSpace = 360, outlinePad = 114;
  const labelWidth = link => labelMetrics.chapter?.[link.label ?? link.phrase] ??
    Array.from(link.label ?? link.phrase).length * 185;
  const blockWidth = columns * W + (columns - 1) * gap;
  const sizes = spec.scenes.map((scene, i) => {
    const sceneIds = i === 0 ? [...intro, ...scene.stops] : scene.stops;
    const rows = Math.ceil(sceneIds.length / columns);
    const occupiedColumns = Math.min(columns, sceneIds.length);
    const w = occupiedColumns * (W + gap) - gap;
    const lastRowHasLink = (scene.links ?? []).some(link => [link.from, link.to]
      .every(id => Math.floor(sceneIds.indexOf(id) / columns) === rows - 1));
    return {scene, sceneIds, w, occupiedColumns, h: headingSpace + rows * (H + gap) - (lastRowHasLink ? 0 : gap)};
  });
  const rowHeights = Array.from({length: Math.ceil(sizes.length / blockColumns)}, (_, row) =>
    Math.max(...sizes.slice(row * blockColumns, (row + 1) * blockColumns).map(d => d.h)));
  const rowGap = spec.blockGap[1];
  const totalHeight = rowHeights.reduce((sum, h) => sum + h, rowGap * (rowHeights.length - 1));
  let columnGap = spec.blockGap[0];
  if (blockColumns > 1 && spec.chapterLinks?.length) {
    const widest = Math.max(...spec.chapterLinks.map(labelWidth));
    // Solve for the screen-space clearance after the chapter camera fits the row.
    const fixedWidth = blockColumns * blockWidth + 2 * outlinePad;
    const room = 2 * (LABEL_CLEARANCE + 4) / (W * SAFE);
    const horizontal = (widest + 2 * outlinePad + room * fixedWidth) / (1 - room * (blockColumns - 1));
    const vertical = widest + 2 * outlinePad + room * (totalHeight + 2 * outlinePad) * W / H;
    columnGap = Math.max(columnGap, Math.ceil(Math.max(horizontal, vertical)));
  }
  for (const [i, {scene, sceneIds, w, occupiedColumns, h}] of sizes.entries()) {
    const row = Math.floor(i / blockColumns);
    const x = i % blockColumns * (blockWidth + columnGap);
    const y = rowHeights.slice(0, row).reduce((sum, height) => sum + height + rowGap, 0);
    const artTop = y + (rowHeights[row] - h) / 2;
    const tileLeft = x + Math.floor((columns - occupiedColumns) / 2) * (W + gap);
    const tileTop = artTop + headingSpace;
    const block = {
      id: scene.id, title: byId.get(scene.stops[0]).heading.text, headingTile: scene.stops[0],
      tiles: sceneIds, index: i, x, y, w: blockWidth, h: rowHeights[row], tileTop, tileLeft, artTop,
      art: {x: tileLeft, y: artTop, w, h},
      enclosure: {x: x - outlinePad, y: y - outlinePad, w: blockWidth + 2 * outlinePad, h: rowHeights[row] + 2 * outlinePad},
    };
    byScene.set(scene.id, block);
    tiles.push(...sceneIds.map((id, j) => ({
      id, scene: scene.id, row: Math.floor(j / columns), col: j % columns, index: j,
      x: tileLeft + j % columns * (W + gap),
      y: tileTop + Math.floor(j / columns) * (H + gap),
      w: W, h: H, minText: id === 'title' ? spec.titleMinText : byId.get(id).minText,
      screenHeading: Boolean(byId.get(id)?.heading),
    })));
  }
  const scenes = [...byScene.values()];
  auditGrid(scenes, tiles, columns, gap);
  if (tiles.some(tile => !(tile.minText > 0))) throw new Error('A tile is missing rendered text evidence');
  const tileIndex = new Map(tiles.map(tile => [tile.id, tile]));

  function links(rows, objects, scopes, level) {
    return (rows ?? []).map(({from, to, caption, phrase, label = phrase}) => {
      const a = objects.get(from), b = objects.get(to), source = byId.get(caption);
      const ifWhole = level === 'chapter';
      const cues = ifWhole ? [spec.scenes[a?.index]?.stops.at(-1), spec.scenes[b?.index]?.stops[0]] : [from, to];
      if (!a || !b || a.index >= b.index || !scopes.includes(from) || !scopes.includes(to) ||
          !cues.includes(caption) || !label || Array.from(label).length > 8 ||
          !source?.caption?.includes(phrase) ||
          (label !== phrase && label !== phrase.replace(/(し|え)ました$/u, '$1た'))) {
        throw new Error('Link needs a forward target and an exact caption phrase: ' + from + ' to ' + to);
      }
      if (/(?:ます|ました|です)$/u.test(label)) throw new Error('Use a short plain caption label: ' + label);
      const direct = ifWhole ? b.index === a.index + 1
        : (b.row === a.row && b.col === a.col + 1) || (b.row === a.row + 1 && b.col === a.col);
      const horizontal = direct && a.y === b.y && b.x > a.x;
      const vertical = direct && a.x === b.x && b.y > a.y;
      if (!horizontal && !vertical) throw new Error('Link needs a straight corridor between adjacent tiles or blocks: ' + from + ' to ' + to);
      const left = ifWhole ? a.enclosure : a, right = ifWhole ? b.enclosure : b;
      const near = horizontal ? left.x + left.w : left.y + left.h;
      const far = horizontal ? right.x : right.y;
      const mid = (near + far) / 2, half = Math.min(240, (far - near - 48) / 2);
      if (half < 60) throw new Error('No room for a short link in the gutter');
      const axis = horizontal ? (ifWhole ? (Math.max(a.y, b.y) + Math.min(a.y + a.h, b.y + b.h)) / 2 : a.y + a.h + gap * .72)
        : (Math.max(a.x, b.x) + Math.min(a.x + a.w, b.x + b.w)) / 2;
      const start = horizontal ? [mid - half, axis] : [axis, mid - half];
      const end = horizontal ? [mid + half, axis] : [axis, mid + half];
      const angle = Math.atan2(Math.min(Math.abs(end[0] - start[0]), Math.abs(end[1] - start[1])),
        Math.max(Math.abs(end[0] - start[0]), Math.abs(end[1] - start[1]))) * 180 / Math.PI;
      const corridor = {x: start[0] - 15, y: start[1] - 15, w: end[0] - start[0] + 30, h: end[1] - start[1] + 30};
      if (angle > 10 || tiles.some(tile => hit(tile, corridor) > EPS)) throw new Error('Link leaves its gutter or exceeds 10 degrees');
      return {from, to, caption, phrase, label, start, end, angle, corridor, level};
    });
  }
  const sceneLinks = spec.scenes.flatMap(scene => links(scene.links, tileIndex, byScene.get(scene.id).tiles, 'scene'));
  const chapterLinks = links(spec.chapterLinks, byScene, scenes.map(scene => scene.id), 'chapter');
  function view(id, tileIds, bounds, extra) {
    const area = envelope(bounds);
    const camera = safeCamera(area);
    const visible = tiles.filter(tile => hit(tile, camera) > EPS);
    if (visible.length !== tileIds.length || visible.some(tile => !tileIds.includes(tile.id) || !contains(camera, tile))) {
      return null;
    }
    const fill = framing(area, camera);
    if (fill.offset > .03 || Math.max(fill.width, fill.height) < .97 ||
        extra.kind === 'group' && Math.min(fill.width, fill.height) < .67) return null;
    return {
      id, camera, fill, tiles: tileIds, minText: Math.min(...visible.map(tile => tile.minText * tile.w)) / camera.w,
      border: MIN_BORDER, ...extra,
    };
  }
  for (const scene of scenes) {
    const block = view(scene.id, scene.tiles, [scene.art], {kind: 'scene', scene: scene.id});
    if (!block) throw new Error('Scene pull-back clips another block: ' + scene.id);
    scene.block = block;
    scene.groups = [];
    if (block.minText < MIN_TEXT || Math.min(block.fill.width, block.fill.height) < .67) {
      block.textWaived = block.minText < MIN_TEXT;
      for (let i = 0; i < scene.tiles.length;) {
        let group;
        for (let count = Math.min(4, scene.tiles.length - i); count > 0; count--) {
          const selected = scene.tiles.slice(i, i + count);
          const candidate = view(scene.id + '-' + (scene.groups.length + 1), selected,
            selected.map(id => tileIndex.get(id)), {kind: 'group', scene: scene.id, first: i + 1, last: i + count});
          if (candidate?.minText >= MIN_TEXT) {
            group = candidate;
            break;
          }
        }
        if (!group) throw new Error('Cannot frame a readable consecutive group: ' + scene.tiles[i]);
        scene.groups.push(group);
        i = group.last;
      }
    }
  }
  const chapter = view('chapter', tiles.map(tile => tile.id), scenes.map(scene => scene.enclosure),
    {title, kind: 'chapter', textWaived: true});
  if (!chapter || scenes.some(scene => scene.block.camera.w >= chapter.camera.w)) {
    throw new Error('The chapter pull-back must include every complete scene block at a wider scale');
  }
  chapter.emptyQuadrants = emptyQuadrants(chapter.camera, tiles);
  if (Math.max(...chapter.emptyQuadrants) > .15) throw new Error('A chapter quadrant has more than 15% clear space');
  const discards = spec.discards ?? [];
  if (discards.some(({tile, parts, kind, reused}) => !tileIndex.has(tile) || reused !== false ||
      !['draft', 'wrong-example'].includes(kind) || !Array.isArray(parts) || !parts.length ||
      parts.some(part => typeof part !== 'string' || !part.trim()))) {
    throw new Error('An eraser event must identify withdrawn ink and leave every reused drawing in place');
  }
  return {width: W, height: H, tiles, scenes, chapter, sceneLinks, chapterLinks, minimum: MIN_TEXT,
    columns, gap, discards, map: chapter.camera};
}

function cameraPreview(canvas, sceneId, fps = 24) {
  const scene = canvas.scenes.find(group => group.id === sceneId);
  if (!scene) throw new Error('Unknown preview scene: ' + sceneId);
  const tiles = canvas.tiles.filter(tile => tile.scene === sceneId);
  const shots = tiles.map(tile => ({camera: {x: tile.x, y: tile.y, w: tile.w, h: tile.h}, stop: tile.id}));
  shots.push(...[...scene.groups, scene.block].map(view => ({camera: view.camera, pullback: view.id})));
  const frames = [];
  for (const [i, shot] of shots.entries()) {
    if (i) {
      const from = shots[i - 1].camera, to = shot.camera;
      const a = center(from), b = center(to);
      const cover = fit([from, to], 0).w;
      const count = Math.round((shot.pullback ? .62 : .8) * fps);
      for (let f = 1; f < count; f++) {
        const t = ease(f / count);
        const spread = Math.sin(Math.PI * t) ** 2;
        const w = mix(from.w, to.w, t) + Math.max(0, cover - Math.max(from.w, to.w)) * spread;
        const camera = cameraAt({x: mix(a.x, b.x, t), y: mix(a.y, b.y, t)}, w);
        const overlay = Math.max(0, Math.min(1, 1 - (w / W - 1) * 5));
        const heading = overlay && (t < .5 ? shots[i - 1].stop : shot.stop);
        frames.push({camera, moving: true, heading, overlay});
      }
    }
    const hold = shot.stop ? .62 : shot.pullback === scene.id ? 2.1 : .7;
    for (let f = 0; f < Math.round(hold * fps); f++) frames.push(shot);
  }
  return {scene: sceneId, fps, frames};
}

function auditCamera(canvas, preview, isComplete = () => true) {
  const scene = canvas.scenes.find(group => group.id === preview.scene);
  const views = new Map([...scene.groups, scene.block].map(view => [view.id, view]));
  const sequence = key => preview.frames.map(frame => frame[key]).filter(Boolean)
    .filter((value, i, values) => value !== values[i - 1]);
  const visited = sequence('stop'), pulledBack = sequence('pullback');
  if (!sameOrder(visited, scene.tiles) || !sameOrder(pulledBack, [...views.keys()])) {
    throw new Error('Camera stops and pull-backs must follow reading order');
  }
  let lowestTileCoverage = 1, blankFrames = 0, longestBlank = 0;
  for (const [n, frame] of preview.frames.entries()) {
    const {camera} = frame;
    const visible = canvas.tiles.filter(tile => hit(camera, tile) > EPS);
    const coverage = visible.reduce((sum, tile) => sum + hit(camera, tile), 0) / (camera.w * camera.h);
    lowestTileCoverage = Math.min(lowestTileCoverage, coverage);
    if (Math.abs(camera.w / camera.h - W / H) > EPS || visible.some(tile => !isComplete(tile.id, n))) {
      throw new Error('Camera unexpectedly exposes unfinished areas or nonuniform scale at frame ' + n);
    }
    blankFrames = coverage < .15 ? blankFrames + 1 : 0;
    longestBlank = Math.max(blankFrames, longestBlank);
    if (longestBlank > preview.fps / 2) throw new Error('Camera crosses empty canvas for more than 0.5 seconds');
    if (frame.stop && (visible.length !== 1 || visible[0].id !== frame.stop || !contains(camera, visible[0]))) {
      throw new Error('Close view does not frame its entire tile: ' + frame.stop);
    }
    if (frame.pullback) {
      const view = views.get(frame.pullback);
      if (!view || !sameOrder(visible.map(tile => tile.id), view.tiles) ||
          visible.some(tile => !contains(camera, tile)) ||
          ['x', 'y', 'w', 'h'].some(key => Math.abs(camera[key] - view.camera[key]) > EPS)) {
        throw new Error('Camera does not show the declared pull-back: ' + frame.pullback);
      }
    }
  }
  return {frames: preview.frames.length, seconds: preview.frames.length / preview.fps,
    lowestTileCoverage, longestBlankSeconds: longestBlank / preview.fps};
}

if (require.main === module) {
  const [specFile, proofFile, ledgerFile, labelFile] = process.argv.slice(2);
  if (specFile === '--check-label-clearance') {
    const {labels, lines} = JSON.parse(readFileSync(0, 'utf8'));
    console.log(JSON.stringify(auditLabelClearance(labels, lines)));
    process.exit(0);
  }
  const read = path => JSON.parse(readFileSync(path, 'utf8'));
  const spec = read(specFile), proof = read(proofFile);
  if (!proof.approved || proof.stops.some(stop => stop.invalid)) throw new Error('The full-zoom storyboard must pass first');
  const labelMetrics = labelFile === '-' ? JSON.parse(readFileSync(0, 'utf8')) : {};
  const canvas = planCanvas(spec, proof, labelMetrics);
  const preview = cameraPreview(canvas, spec.preview);
  const motion = auditCamera(canvas, preview);
  if (motion.seconds > 30) throw new Error('The camera sample exceeds 30 seconds');
  require('./approved-proofs.cjs').verifyApprovals(ledgerFile, {...proof.approvals, retainedCanvas: true}, 'canvas');
  console.log(JSON.stringify({canvas, preview, motion}));
}

module.exports = {planCanvas, auditGrid, emptyQuadrants, auditLabelClearance, cameraPreview, auditCamera};
