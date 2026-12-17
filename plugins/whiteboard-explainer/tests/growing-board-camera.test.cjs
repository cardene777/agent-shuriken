const test = require('node:test');
const assert = require('node:assert/strict');
const {inkEdges, containsBoardInk, frameBoardInk, growingBoardCamera} = require('../engine/scripts/growing-board-camera.cjs');

test('a large drawing starts centered and gradually widens around ink already on the board', () => {
  const strokes = [
    {start: 0, bounds: {x: 200, y: 100, width: 460, height: 50}},
    {start: 36, bounds: {x: 250, y: 225, width: 520, height: 100}},
    {start: 64, bounds: {x: 100, y: 400, width: 790, height: 420}},
  ];
  const allInk = inkEdges(strokes.map(stroke => stroke.bounds));
  const finished = frameBoardInk(allInk);
  const entry = frameBoardInk(inkEdges([strokes[0].bounds]), .58 * finished.width);
  const cameraAt = growingBoardCamera({before: [], strokes, entry, finished, start: 0, end: 94,
    markers: [{start: 42, end: 49}]});

  assert.deepEqual(cameraAt(0), entry);
  assert.ok(cameraAt(8).width < cameraAt(56).width);
  assert.deepEqual(cameraAt(41), cameraAt(49), 'keep the highlighted word stationary during the swipe');
  for (let frame = 0; frame <= 94; frame++) {
    const bounds = inkEdges(strokes.filter(stroke => stroke.start <= frame).map(stroke => stroke.bounds));
    assert.ok(containsBoardInk(cameraAt(frame), bounds), 'ink is clipped at frame ' + frame);
  }
  assert.deepEqual(cameraAt(94), finished);
});
