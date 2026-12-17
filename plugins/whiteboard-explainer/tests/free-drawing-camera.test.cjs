const test = require('node:test');
const assert = require('node:assert/strict');
const {auditDrawingCameras, blendCamera, containsBoardInk, planDrawingCamera} =
  require('../engine/scripts/free-drawing-camera.cjs');

const stroke = (x, y, width, height, size) => ({bounds: {x, y, width, height}, text: {size}});
const heading = stroke(340, 80, 100, 42, 32);
const ink = stroke(100, 240, 900, 560, 32);

test('stacked list bullets must align and finish immediately before their own line', async () => {
  const {auditListBullets} = await import('../examples/knowledge-graph/free-drawing-camera.mjs');
  const rows = [80, 120].map((y, i) => ({list: 'parallel-lines', strokes: [
    {id: 'bullet-' + i, bulletFor: 'word-' + i, bounds: {x: 16, y: y + 10, width: 10, height: 10}},
    {id: 'word-' + i, ...stroke(40, y, 90, 30, 28), text: {size: 28, capHeight: 22.4, firstCharacterWidth: 28}},
  ]}));
  const actions = rows.flatMap(({strokes}, i) => strokes.map(({id}, j) =>
    ({part: 0, id, start: i * 10 + j * 2, end: i * 10 + j * 2 + 1})));
  assert.deepEqual(auditListBullets([rows], actions), [2]);
  assert.throws(() => auditListBullets([rows], actions.map(action => action.id === 'word-0'
    ? {...action, start: action.start + 3} : action)), /immediately before/);
  rows[1].strokes[0].bounds.width = 4;
  assert.throws(() => auditListBullets([rows], actions), /must be round/);
  rows[1].strokes[0].bounds.width = 10;
  rows[1].strokes[0].bounds.x += 3;
  rows[1].strokes[1].bounds.x += 3;
  assert.throws(() => auditListBullets([rows], actions), /must align/);
});

test('a finished drawing that fits at reading size has one centered camera including its heading', () => {
  const plan = planDrawingCamera([heading, ink], [heading], 'declared path');
  assert.ok(plan.fixed);
  assert.equal(plan.view([heading]), plan.view([ink]));
  assert.ok(containsBoardInk(plan.fixed, plan.complete));
  assert.equal(plan.fixed.x + plan.fixed.width / 2, 550);
});

test('an oversized drawing pans along its declared path between steps at constant zoom', () => {
  const head = stroke(1430, 80, 110, 42, 32);
  const left = stroke(40, 260, 700, 380, 32);
  const right = stroke(2190, 240, 700, 410, 32);
  assert.throws(() => planDrawingCamera([head, left, right], [head]), /no declared path/u);
  const plan = planDrawingCamera([head, left, right], [head], 'two branches');
  assert.equal(plan.fixed, null);
  const a = plan.view([left]), b = plan.view([right], a);
  assert.notEqual(a.x, b.x);
  assert.equal(a.width, b.width);
  for (const ratio of [0, .25, .5, .75, 1]) {
    assert.ok(containsBoardInk(blendCamera(a, b, ratio), plan.heading));
  }
  const frames = [a, b].map((camera, time) => ({camera, time, part: 0}));
  const moves = [{part: 0, start: 1, end: 2}];
  assert.doesNotThrow(() => auditDrawingCameras(frames, [1, 1], [plan], moves));
  assert.throws(() => auditDrawingCameras(frames, [1, 1], [plan], moves, [{part: 0, start: 1, end: 3}]),
    /pan overlaps a drawing stroke/u);
});

test('the frame audit rejects zoom changes, pen-following pans and cropped headings', () => {
  const plan = planDrawingCamera([heading, ink], [heading], 'declared path');
  const camera = plan.fixed;
  const frames = [camera, camera].map((camera, time) => ({camera, time, part: 0}));
  assert.deepEqual(auditDrawingCameras(frames, [1, 9], [plan], []),
    {checkedFrames: 10, fixedDrawings: 1, panningDrawings: 0});
  for (const [delta, error] of [
    [{width: camera.width + 1}, /Zoom changes/u],
    [{x: camera.x + 1}, /Fixed camera differs/u],
    [{y: 90}, /Heading is cut/u],
  ]) {
    const altered = [frames[0], {...frames[1], camera: {...camera, ...delta}}];
    assert.throws(() => auditDrawingCameras(altered, [1, 1], [plan], []), error);
  }
});
