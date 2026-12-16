const assert = require('node:assert/strict');
const test = require('node:test');
const {planCanvas, cameraPreview, auditCamera} = require('../engine/scripts/retained-canvas.cjs');
const {verifyApprovals} = require('../engine/scripts/approved-proofs.cjs');
const config = require('../examples/knowledge-graph/chapter-three-canvas.json');
const ledger = require.resolve('../examples/knowledge-graph/approved.json');

const proof = {
  stops: config.scenes.flatMap(scene => scene.tiles.map(([id]) => ({
    id, heading: {id: scene.id}, minText: 50,
  }))),
};

test('the retained scene and chapter cameras frame the original stops at readable scales', () => {
  const canvas = planCanvas(config, proof);
  assert.equal(canvas.tiles.length, 26);
  assert.equal(canvas.chapter.enclosures.length, config.scenes.length);
  assert.equal(canvas.chapter.tiles.length, config.scenes.length);
  assert.ok(canvas.scenes.every(scene => scene.minText >= 14 && scene.camera.w < canvas.chapter.camera.w));
});

test('a retained canvas rejects crossed tiles and unreadable pull-backs', () => {
  const overlapping = structuredClone(config);
  overlapping.scenes[0].tiles[1].splice(1, 2, ...overlapping.scenes[0].tiles[0].slice(1));
  assert.throws(() => planCanvas(overlapping, proof), /overlap/);
  const small = structuredClone(proof);
  small.stops.find(stop => stop.id === config.scenes[0].key).minText = 28;
  assert.throws(() => planCanvas(config, small), /Unreadable/);
  assert.throws(() => planCanvas({...config, minText: 13}, proof), /14 px/);
});

test('the camera cannot expose unfinished ink or stop on a clipped view', () => {
  const canvas = planCanvas(config, proof);
  const preview = cameraPreview(canvas, config.preview.stops, config.preview.scene);
  assert.ok(auditCamera(canvas, preview).seconds <= 30);
  assert.throws(() => auditCamera(canvas, preview, (_id, n) => n > 0), /unfinished areas at frame 0/);
  const badView = {
    ...preview.frames[0], camera: {...preview.frames[0].camera, x: preview.frames[0].camera.x + 20},
  };
  assert.throws(() => auditCamera(canvas, {...preview, frames: [badView]}), /entire tile/);
});

test('ordinary wipes reject reused art while explicit discards are accepted', () => {
  const discard = {tile: config.scenes[0].key, kind: 'draft', reused: false, parts: ['example']};
  assert.throws(() => planCanvas({...config, discards: [{...discard, reused: true}]}, proof), /withdrawn ink/);
  assert.deepEqual(planCanvas({...config, discards: [discard]}, proof).discards, [discard]);
});

test('retained-canvas approval uses the passed stills and its own evidence', () => {
  const stills = Object.fromEntries(require(ledger).decisions.filter(row => row.phase === 'proof').map(row => [row.check, true]));
  assert.doesNotThrow(() => verifyApprovals(ledger, stills, 'proof'));
  assert.throws(() => verifyApprovals(ledger, stills, 'canvas'), /retainedCanvas/);
  assert.doesNotThrow(() => verifyApprovals(ledger, {...stills, retainedCanvas: true}, 'canvas'));
});
