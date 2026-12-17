const assert = require('node:assert/strict');
const test = require('node:test');
const {planCanvas, auditGrid, emptyQuadrants, auditLabelClearance, cameraPreview, auditCamera} =
  require('../engine/scripts/retained-canvas.cjs');
const {verifyApprovals} = require('../engine/scripts/approved-proofs.cjs');
const config = require('../examples/knowledge-graph/chapter-three-canvas.json');
const ledger = require.resolve('../examples/knowledge-graph/approved.json');

const phrases = [...config.scenes.flatMap(scene => scene.links), ...config.chapterLinks];
const proof = {stops: [
  {id: 'opening', minText: 47},
  ...config.scenes.flatMap(scene => scene.stops.map(id => ({
    id, heading: {id: scene.id, text: scene.id}, minText: 49,
    caption: phrases.filter(link => link.caption === id).map(link => link.phrase).join(' '),
  }))),
]};

test('every stop is retained in one row-major grid, with the title first', () => {
  const canvas = planCanvas(config, proof);
  assert.equal(canvas.tiles.length, 26);
  assert.equal(canvas.tiles[0].id, 'title');
  assert.equal(canvas.tiles[1].id, 'opening');
  assert.equal(canvas.chapter.tiles.length, canvas.tiles.length);
  for (const scene of canvas.scenes) {
    assert.deepEqual(scene.block.tiles, scene.tiles);
    assert.ok(scene.block.camera.w < canvas.chapter.camera.w);
    assert.deepEqual(scene.block.textWaived ? scene.groups.flatMap(group => group.tiles) : scene.block.tiles, scene.tiles);
    assert.ok(scene.groups.every(group => group.minText >= 12 && group.tiles.length <= 4 && !group.textWaived));
  }
});

test('the grid rejects caption swaps, spacing drift, and overlapping enclosures', () => {
  const shuffled = structuredClone(config);
  const stops = shuffled.scenes[0].stops;
  [stops[0], stops[1]] = [stops[1], stops[0]];
  assert.throws(() => planCanvas(shuffled, proof), /reading order/);
  const canvas = planCanvas(config, proof);
  const audit = () => auditGrid(canvas.scenes, canvas.tiles, canvas.columns, canvas.gap);
  canvas.tiles[1].x += 18;
  assert.throws(audit, /Column x.*2 px/);
  canvas.tiles[1].x -= 18;
  canvas.tiles[1].y += 3;
  assert.throws(audit, /Row y.*2 px/);
  canvas.tiles[1].y -= 3;
  const sparse = canvas.tiles.find(tile => tile.scene === config.scenes[1].id);
  sparse.w += 2;
  assert.throws(audit, /same canvas size within 1 px/);
  sparse.w -= 2;
  canvas.scenes[1].enclosure.x = canvas.scenes[0].enclosure.x;
  assert.throws(audit, /48 px/);
});

test('arrows use the row seam without widening the chapter grid', () => {
  const canvas = planCanvas(config, proof);
  assert.ok(canvas.scenes.every(scene => scene.w === canvas.scenes[0].w));
  assert.ok(canvas.tiles.every(tile => tile.w === 1920 && tile.h === 1080));
  const tileById = new Map(canvas.tiles.map(tile => [tile.id, tile]));
  for (const link of canvas.sceneLinks) {
    const from = tileById.get(link.from), to = tileById.get(link.to);
    if (from.row !== to.row) continue;
    assert.equal(to.x - (from.x + from.w), config.gap);
    assert.ok(link.start[1] > from.y + from.h && link.start[1] < from.y + from.h + config.gap);
  }
  assert.ok(canvas.scenes.every(scene => scene.groups.every(group => group.fill.offset <= .03 &&
    Math.min(group.fill.width, group.fill.height) >= .67)));
  assert.throws(() => planCanvas({...config, gap: 840}, proof), /12–15%/);
});

test('chapter orientation checks continuous empty space in each quadrant', () => {
  const canvas = planCanvas(config, proof);
  assert.ok(canvas.chapter.emptyQuadrants.every(value => value <= .15));
  const camera = {x: 0, y: 0, w: 1920, h: 1080};
  const missingUpperRight = [{x: 0, y: 0, w: 960, h: 1080}, {x: 960, y: 540, w: 960, h: 540}];
  assert.equal(emptyQuadrants(camera, missingUpperRight)[1], .25);
});

test('chapter label clearance measures enclosure lines and the arrow itself', () => {
  const labels = [['bridge', [44, 0, 90, 14]]];
  const shaft = [40, 41, 94, 43];
  assert.deepEqual(auditLabelClearance(labels, [shaft, [16, 0, 18, 62]]), {bridge: 26});
  assert.throws(() => auditLabelClearance(labels, [shaft, [20, 0, 22, 62]]), /22.0 px/);
});

test('pull-backs cannot skip a set of tiles that is too small to read', () => {
  const small = structuredClone(proof);
  small.stops.find(stop => stop.id === config.scenes[0].stops[1]).minText = 10;
  assert.throws(() => planCanvas(config, small), /readable consecutive group/);
});

test('links need a phrase from a connected caption, a straight gutter, and forward order', () => {
  const make = edit => {
    const spec = structuredClone(config);
    edit(spec.scenes[0].links[0], spec);
    return () => planCanvas(spec, proof);
  };
  assert.throws(make(link => { link.phrase = 'invented'; }), /exact caption phrase/);
  assert.throws(make(link => { link.label = 'invented'; }), /exact caption phrase/);
  assert.throws(make(link => { [link.from, link.to] = [link.to, link.from]; }), /forward target/);
  assert.throws(make(link => { link.from = 'opening'; }), /straight corridor/);
  assert.throws(make((link, spec) => { spec.chapterLinks[0].to = spec.scenes[2].id; }), /forward target|adjacent/);
  assert.throws(make((link, spec) => { delete spec.scenes[0].links[2].label; }), /short plain/);
  const canvas = planCanvas(config, proof);
  assert.ok([...canvas.sceneLinks, ...canvas.chapterLinks].every(link => link.angle <= 10));
});

test('the camera cannot expose unfinished ink or stop on a clipped view', () => {
  const canvas = planCanvas(config, proof);
  const preview = cameraPreview(canvas, config.preview);
  assert.ok(auditCamera(canvas, preview).seconds <= 30);
  assert.throws(() => auditCamera(canvas, preview, (_id, n) => n > 0), /unfinished areas.*frame 0/);
  const badView = {
    ...preview.frames[0], camera: {...preview.frames[0].camera, x: preview.frames[0].camera.x + 20},
  };
  assert.throws(() => auditCamera(canvas, {...preview, frames: [badView, ...preview.frames.slice(1)]}), /entire tile/);
  const empty = {moving: true, camera: {x: -6000, y: -6000, w: 1920, h: 1080}};
  const blankPause = [preview.frames[0], ...Array(13).fill(empty), ...preview.frames.slice(1)];
  assert.throws(() => auditCamera(canvas, {...preview, frames: blankPause}), /more than 0.5 seconds/);
  const outOfOrder = preview.frames.filter(frame => frame.stop !== 'opening');
  assert.throws(() => auditCamera(canvas, {...preview, frames: outOfOrder}), /reading order/);
  const revisited = [...preview.frames, preview.frames[0]];
  assert.throws(() => auditCamera(canvas, {...preview, frames: revisited}), /reading order/);
});

test('ordinary wipes reject reused art while explicit discards are accepted', () => {
  const discard = {tile: config.scenes[0].stops[0], kind: 'draft', reused: false, parts: ['example']};
  assert.throws(() => planCanvas({...config, discards: [{...discard, reused: true}]}, proof), /withdrawn ink/);
  assert.deepEqual(planCanvas({...config, discards: [discard]}, proof).discards, [discard]);
});

test('retained-canvas approval uses the passed stills and its own evidence', () => {
  const stills = Object.fromEntries(require(ledger).decisions.filter(row => row.phase === 'proof').map(row => [row.check, true]));
  assert.doesNotThrow(() => verifyApprovals(ledger, stills, 'proof'));
  assert.throws(() => verifyApprovals(ledger, stills, 'canvas'), /retainedCanvas/);
  assert.doesNotThrow(() => verifyApprovals(ledger, {...stills, retainedCanvas: true}, 'canvas'));
});
