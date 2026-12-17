const assert = require('node:assert/strict');
const test = require('node:test');
const {markerBand, markerContrast, toolProblems} = require('../engine/src/videos/whiteboard/board/drawingTools.cjs');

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
