const {readFileSync} = require('node:fs');

const W = 1920, H = 1080;
const EPSILON = .001;
const center = ({x, y, w, h}) => ({x: x + w / 2, y: y + h / 2});
const hit = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const contains = (a, b) => hit(a, b) >= b.w * b.h - EPSILON;
const gap = (a, b) => Math.hypot(Math.max(a.x - b.x - b.w, b.x - a.x - a.w, 0),
  Math.max(a.y - b.y - b.h, b.y - a.y - a.h, 0));
const envelope = rects => {
  const x = Math.min(...rects.map(rect => rect.x)), y = Math.min(...rects.map(rect => rect.y));
  return {x, y, w: Math.max(...rects.map(rect => rect.x + rect.w)) - x,
    h: Math.max(...rects.map(rect => rect.y + rect.h)) - y};
};
const cameraAt = ({x, y}, w) => ({x: x - w / 2, y: y - w * H / W / 2, w, h: w * H / W});
const fit = (rects, inset) => {
  const bound = envelope(rects);
  return cameraAt(center(bound), Math.max(bound.w + 2 * inset, (bound.h + 2 * inset) * W / H));
};
const ease = t => t * t * t * (t * (t * 6 - 15) + 10);
const between = (a, b, t) => a + (b - a) * t;
const rect = ([x, y]) => ({x, y, w: W, h: H});

function route(from, to, verb, diagonal) {
  const a = center(from), b = center(to);
  if (a.y === b.y) {
    const direction = Math.sign(b.x - a.x);
    return {from: [a.x + direction * (W / 2 + 10), a.y], to: [b.x - direction * (W / 2 + 10), b.y], verb};
  }
  if (a.x !== b.x && !diagonal) throw new Error('Scene links must stay in a straight tile corridor');
  const direction = Math.sign(b.y - a.y);
  return {from: [a.x, a.y + direction * (H / 2 + 10)], to: [b.x, b.y - direction * (H / 2 + 10)], verb};
}

function planCanvas(spec, proof) {
  const minimum = spec.minText ?? 14;
  if (!(minimum >= 14) || !(spec.minGap > 0)) throw new Error('Canvas needs a 14 px minimum and positive tile clearance');
  const byId = new Map(proof.stops.map(stop => [stop.id, stop]));
  const tiles = spec.scenes.flatMap(scene => scene.tiles.map(([id, c, r]) => ({
    id, scene: scene.id, ...rect([scene.origin[0] + c * spec.pitch[0], scene.origin[1] + r * spec.pitch[1]]),
    minText: byId.get(id)?.minText, heading: scene.heading,
  }))).concat((spec.extra ?? []).map(([id, x, y, minText]) => ({id, ...rect([x, y]), minText})));
  const index = new Map(tiles.map(tile => [tile.id, tile]));
  const list = ids => ids.map(id => {
    if (!index.has(id)) throw new Error('Unknown canvas tile ' + id);
    return index.get(id);
  });
  const expected = proof.stops.filter(stop => stop.heading).map(stop => stop.id);
  if (index.size !== tiles.length || expected.some(id => !index.has(id)) ||
      tiles.filter(tile => tile.scene).some(tile => byId.get(tile.id)?.heading?.id !== tile.scene)) {
    throw new Error('Place each approved scene stop exactly once, in its scene');
  }
  for (const [i, tile] of tiles.entries()) {
    if (!(tile.minText > 0) || tiles.slice(i + 1).some(other => gap(tile, other) < spec.minGap)) {
      throw new Error('Canvas tiles overlap, lack clearance or lack text evidence: ' + tile.id);
    }
  }
  function pullback(id, title, ids, links, enclosure) {
    const featured = list(ids), camera = fit(featured, 140);
    const area = envelope(featured), mid = center(camera), focal = center(area);
    const height = Math.min(...featured.map(tile => tile.minText)) * W / camera.w;
    if (height < minimum || Math.hypot(mid.x - focal.x, mid.y - focal.y) > EPSILON ||
        featured.some(tile => !contains(camera, tile)) || tiles.some(tile => !ids.includes(tile.id) && hit(tile, camera) > EPSILON)) {
      throw new Error('Unreadable, off-centre or clipped pull-back: ' + id + ' (' + height.toFixed(2) + ' px)');
    }
    const enclosures = enclosure ? featured.map(tile => ({x: tile.x - 24, y: tile.y - 24, w: tile.w + 48, h: tile.h + 48})) : [];
    if (enclosures.some((outline, i) => !contains(camera, outline) ||
        enclosures.slice(i + 1).some(other => hit(outline, other)))) throw new Error('Overlapping or clipped scene enclosures');
    const edges = links.map(([from, to, verb]) => {
      if (!ids.includes(from) || !ids.includes(to) || !verb) throw new Error('Pull-back link needs two visible stops and a verb');
      const arrow = route(index.get(from), index.get(to), verb, enclosure);
      const corridor = {x: Math.min(arrow.from[0], arrow.to[0]) - 12, y: Math.min(arrow.from[1], arrow.to[1]) - 12,
        w: Math.abs(arrow.from[0] - arrow.to[0]) + 24, h: Math.abs(arrow.from[1] - arrow.to[1]) + 24};
      const shaft = Array.from({length: 81}, (_, i) => ({
        x: between(arrow.from[0], arrow.to[0], i / 80) - 12,
        y: between(arrow.from[1], arrow.to[1], i / 80) - 12, w: 24, h: 24,
      }));
      if (!contains(camera, corridor) || tiles.some(tile =>
        ![from, to].includes(tile.id) && shaft.some(point => hit(tile, point) > 0))) {
        throw new Error('An arrow crosses another tile or leaves its pull-back');
      }
      return arrow;
    });
    return {id, title, tiles: ids, camera, minText: height, links: edges, enclosures};
  }
  const scenes = spec.scenes.map(scene => pullback(scene.id, scene.heading, scene.featured, scene.links, false));
  const chapter = pullback('chapter', spec.title, spec.scenes.map(scene => scene.key), spec.chapterLinks ?? [], true);
  if (scenes.some(scene => scene.camera.w >= chapter.camera.w)) throw new Error('The chapter camera must pull back further than every scene');
  const discards = spec.discards ?? [];
  if (discards.some(({tile, parts, kind, reused}) => !index.has(tile) || reused !== false ||
      !['draft', 'wrong-example'].includes(kind) || !Array.isArray(parts) || !parts.length ||
      parts.some(part => typeof part !== 'string' || !part.trim()))) {
    throw new Error('An eraser event must identify withdrawn ink and leave every reused drawing in place');
  }
  return {width: W, height: H, tiles, scenes, chapter, minimum, discards, map: fit(tiles, 420)};
}

function cameraPreview(canvas, ids, sceneId, fps = 24) {
  const index = new Map(canvas.tiles.map(tile => [tile.id, tile]));
  const scene = canvas.scenes.find(group => group.id === sceneId);
  const shots = ids.map(id => {
    const tile = index.get(id);
    if (tile?.scene !== sceneId) throw new Error('Preview stop is outside its scene');
    return {camera: {x: tile.x, y: tile.y, w: W, h: H}, stop: id};
  });
  shots.push({camera: scene.camera, pullback: sceneId});
  const frames = [];
  for (const [i, shot] of shots.entries()) {
    if (i) {
      const from = shots[i - 1].camera, to = shot.camera;
      const a = center(from), b = center(to);
      const cover = fit([from, to], 0).w;
      const count = Math.round((shot.pullback ? 2.4 : 1.55) * fps);
      for (let f = 1; f <= count; f++) {
        const t = ease(f / count);
        const spread = Math.sin(Math.PI * t) ** 2;
        const w = between(from.w, to.w, t) + (shot.pullback ? 0 : Math.max(0, cover - W) * spread * .76);
        frames.push({camera: cameraAt({x: between(a.x, b.x, t), y: between(a.y, b.y, t)}, w), moving: true});
      }
    }
    for (let f = 0; f < Math.round((shot.pullback ? 2.5 : .9) * fps); f++) frames.push(shot);
  }
  return {fps, frames};
}

function auditCamera(canvas, preview, isComplete = () => true) {
  let lowestTileCoverage = 1;
  for (const [n, frame] of preview.frames.entries()) {
    const {camera} = frame;
    const visible = canvas.tiles.filter(tile => hit(camera, tile) > EPSILON);
    const coverage = visible.reduce((sum, tile) => sum + hit(camera, tile), 0) / (camera.w * camera.h);
    lowestTileCoverage = Math.min(lowestTileCoverage, coverage);
    if (Math.abs(camera.w / camera.h - W / H) > EPSILON || coverage < .42 || visible.some(tile => !isComplete(tile.id, n))) {
      throw new Error('Camera unexpectedly exposes empty or unfinished areas at frame ' + n);
    }
    if (!frame.moving && frame.stop && (visible.length !== 1 || !contains(camera, visible[0]))) {
      throw new Error('Close view does not frame its entire tile: ' + frame.stop);
    }
    if (frame.pullback) {
      const pullback = canvas.scenes.find(scene => scene.id === frame.pullback);
      if (!pullback || visible.length !== pullback.tiles.length ||
          visible.some(tile => !pullback.tiles.includes(tile.id) || !contains(camera, tile))) {
        throw new Error('Camera does not show the declared pull-back: ' + frame.pullback);
      }
    }
  }
  return {frames: preview.frames.length, seconds: preview.frames.length / preview.fps, lowestTileCoverage};
}

if (require.main === module) {
  const [specFile, proofFile] = process.argv.slice(2);
  const read = path => JSON.parse(readFileSync(path, 'utf8'));
  const spec = read(specFile), proof = read(proofFile);
  if (!proof.approved || proof.stops.some(stop => stop.invalid)) throw new Error('The full-zoom storyboard must pass first');
  const canvas = planCanvas(spec, proof);
  const preview = cameraPreview(canvas, spec.preview.stops, spec.preview.scene);
  const motion = auditCamera(canvas, preview);
  if (motion.seconds > 30) throw new Error('The camera sample exceeds 30 seconds');
  require('./approved-proofs.cjs').verifyApprovals(process.argv[4], {...proof.approvals, retainedCanvas: true}, 'canvas');
  console.log(JSON.stringify({canvas, preview, motion}));
}

module.exports = {planCanvas, cameraPreview, auditCamera};
