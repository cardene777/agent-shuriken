const assert = require('node:assert/strict');
const test = require('node:test');
const {checkReadingOrder, headingProblems} = require('../engine/scripts/free-drawing-reading-order.cjs');

const geometry = [[{id: 'docs', strokes: [
  ...[1, 2, 3].map((id, i) => ({id: 'page-' + id, bounds: {x: 10, y: i * 80, width: 90, height: 75}})),
  {id: 'page-2-marker', marker: true},
]}]];
const order = [{part: 0, name: 'numbered papers', axis: 'y',
  items: ['docs/page-1', 'docs/page-2', 'docs/page-3'], pointAfterAll: true}];
const actions = ids => ids.map((id, i) => ({id, part: 0, start: i * 5, end: (i + 1) * 5}));

test('reports the 1, 3, 2 inversion independently of which item the voice points at', () => {
  const result = checkReadingOrder(geometry, actions(['page-1', 'page-3', 'page-2', 'page-2-marker']), order);
  assert.deepEqual(result.problems[0].actual, ['docs/page-1', 'docs/page-3', 'docs/page-2']);
  assert.deepEqual(checkReadingOrder(geometry, actions(['page-1', 'page-2', 'page-3', 'page-2-marker']), order).problems, []);
});

test('rejects pointing before completion when the narration differs from the visible sequence', () => {
  const result = checkReadingOrder(geometry, actions(['page-1', 'page-2', 'page-2-marker', 'page-3']), order);
  assert.equal(result.problems[0].marker, 'page-2-marker');
});

test('the opening question works as a single headline and repeats or a second headline fail', () => {
  const question = 'Where did they work?';
  assert.deepEqual(headingProblems(question, [], true), []);
  assert.ok(headingProblems('A clue in three papers', [question]).length);
  assert.ok(headingProblems(question, [question]).length);
});
