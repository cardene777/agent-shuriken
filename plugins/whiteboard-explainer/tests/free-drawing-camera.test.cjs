const test = require('node:test');
const assert = require('node:assert/strict');
const {auditDrawingCameras, blendCamera, cameraSpans, containsBoardInk, frameIsCentered, planDrawingCamera} =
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
  const plan = planDrawingCamera([heading, ink], [heading]);
  assert.ok(plan.fixed);
  assert.ok(containsBoardInk(plan.fixed, plan.complete));
  assert.equal(plan.fixed.x + plan.fixed.width / 2, 550);
});

test('settled ink centers on the whole frame and zooms out for the caption clearance', () => {
  const tall = stroke(315, 150, 450, 900, 52);
  const plan = planDrawingCamera([tall], [tall]);
  const shot = plan.fixed;
  assert.ok(shot);
  assert.equal(shot.y + shot.height / 2, 600);
  assert.ok((plan.complete.bottom - shot.y) * 1920 / shot.width <= 956);
  assert.equal(frameIsCentered(shot, plan.complete), true);
  const centeredAboveCaption = {...shot, y: shot.y + 57 * shot.width / 1920};
  assert.equal(frameIsCentered(centeredAboveCaption, plan.complete), false);
  const tooCloseToCaption = {...shot, y: shot.y - 14 * shot.width / 1920};
  assert.equal(frameIsCentered(tooCloseToCaption, plan.complete), false);
});

test('a finished camera locks every intermediate state despite an older reframe reason', () => {
  const plan = planDrawingCamera([heading, ink], [heading]);
  const shifted = {...plan.fixed, x: plan.fixed.x + 40};
  const spans = cameraSpans([
    {camera: plan.fixed, time: 0, part: 0}, {camera: shifted, time: 1, part: 0},
  ], [1, 1]);
  assert.throws(() => auditDrawingCameras(spans, [plan], []), /Camera moved within drawing/u);
  assert.throws(() => auditDrawingCameras(spans, [plan], [
    {part: 0, start: 1, end: 2, reason: 'Center expanded ink', kind: 'settled-composition'},
  ]), /declared pull-back reason/u);
});

test('an oversized step may pull back once before drawing the new ink', () => {
  const head = stroke(440, 180, 140, 42, 40);
  const left = stroke(390, 305, 300, 255, 40);
  const right = stroke(1150, 345, 525, 215, 40);
  const reason = 'The new branch is outside the initial frame';
  const plan = planDrawingCamera([head, left, right], [head], {strokes: [left], reason});
  assert.ok(plan.initial.width < plan.fixed.width);
  assert.ok(containsBoardInk(plan.fixed, plan.complete));
  assert.ok(!containsBoardInk(plan.initial, plan.complete));
  const middle = blendCamera(plan.initial, plan.fixed, .5);
  const spans = cameraSpans([plan.initial, middle, plan.fixed, plan.fixed]
    .map((camera, time) => ({camera, part: 0, time})), [1, 1, 1, 10]);
  const moves = [{part: 0, start: 1, end: 3, kind: 'pull-back', reason}];
  assert.deepEqual(auditDrawingCameras(spans, [plan], moves),
    {checkedFrames: 13, fixedDrawings: 0, pullBacks: 1});
  assert.throws(() => auditDrawingCameras(spans, [plan], moves, [{part: 0, start: 1, end: 3}]),
    /pull-back overlaps a drawing stroke/u);
  assert.throws(() => auditDrawingCameras(spans, [plan], moves.concat(moves)), /declared pull-back reason/u);
  assert.throws(() => planDrawingCamera([head, left], [head], {strokes: [left], reason}), /does not make room/u);
});

test('the frame audit checks the first stroke and rejects zoom changes and cropped headings', () => {
  const plan = planDrawingCamera([heading, ink], [heading]);
  const camera = plan.fixed;
  const spans = cameraSpans([camera, camera].map((camera, time) => ({camera, time, part: 0})), [1, 9]);
  assert.deepEqual(auditDrawingCameras(spans, [plan], []), {checkedFrames: 10, fixedDrawings: 1, pullBacks: 0});
  for (const [delta, error] of [
    [{width: camera.width + 1}, /Camera moved/u],
    [{x: camera.x + 1}, /Camera moved/u],
    [{y: 90}, /Heading is cut/u],
  ]) {
    assert.throws(() => auditDrawingCameras([{...spans[0], camera: {...camera, ...delta}}], [plan], []), error);
  }
});
