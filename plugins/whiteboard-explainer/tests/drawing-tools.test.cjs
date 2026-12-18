const assert = require('node:assert/strict');
const test = require('node:test');
const {markerBand, markerContrast, markerPlacementProblems, toolProblems} =
  require('../engine/src/videos/whiteboard/board/drawingTools.cjs');

test('spoken markers stay on the lower half of the intended line and clear of arrows', () => {
  const text = {x: 10, y: 20, width: 100, height: 40};
  const marker = markerBand(text);
  assert.deepEqual(markerPlacementProblems(marker, text, [{x: 10, y: 62, width: 100, height: 40}], []), []);
  assert.match(markerPlacementProblems(marker, undefined, [], []).join(), /text span/);
  assert.match(markerPlacementProblems({...marker, y: 32}, text, [], []).join(), /lower half/);
  assert.match(markerPlacementProblems(marker, text, [{x: 10, y: 55, width: 100, height: 40}], []).join(), /another line/);
  assert.match(markerPlacementProblems(marker, text, [], [{x: 60, y: 50}]).join(), /connector/);
});

test('each kind uses its own drawing tool', () => {
  assert.deepEqual(toolProblems({kind: 'ink', tool: 'fine-ink'}), []);
  assert.deepEqual(toolProblems({kind: 'judgment', tool: 'red-pen'}), []);
  assert.match(toolProblems({kind: 'judgment', tool: 'fine-ink'}).join(), /drawing tool/);
});

test('the chisel marker covers the span and preserves the entity palette contrast', () => {
  const target = {x: 110, y: 140, width: 350, height: 64};
  const mark = markerBand(target);
  assert.deepEqual(mark, {x: 110, y: 172, width: 350, height: 32});
  const reference = {kind: 'reference', tool: 'highlighter', target, mark, textColor: '#996621'};
  assert.ok(markerContrast('#996621') >= 4.5);
  assert.ok(markerContrast('#617579') >= 4.5);
  assert.deepEqual(toolProblems(reference), []);
  assert.match(toolProblems({...reference, tool: 'red-pen'}).join(), /drawing tool/);
  assert.match(toolProblems({...reference, mark: {...mark, width: 343}, scale: 1.2}).join(), /span/);
  assert.match(toolProblems({...reference, textColor: '#c0bcb8'}).join(), /contrast/);
});
