const test = require('node:test');
const assert = require('node:assert/strict');
const {pageCameraProblems} = require('../engine/scripts/page-camera.cjs');

test('a late stroke uses the same camera as the page opening and the nearest foreign ink stays outside its gutter', () => {
  const camera = {x: 0, y: 0, width: 1920, height: 1080};
  const stops = [{id: 'question', area: 'pair', camera}, {id: 'documents', area: 'pair', camera: {...camera, x: -60}}];
  const ink = {
    corner: {area: 'opening', bounds: {x: -120, y: 430, width: 110, height: 100}},
    lateStack: {area: 'pair', bounds: {x: 120, y: 320, width: 180, height: 130}},
  };
  assert.deepEqual(pageCameraProblems(stops, ink).map(problem => problem.kind), [
    'foreign ink inside camera gutter', 'camera changes within page',
  ]);
  stops[1].camera = camera;
  ink.corner.bounds.x -= 30;
  assert.deepEqual(pageCameraProblems(stops, ink), []);
});
