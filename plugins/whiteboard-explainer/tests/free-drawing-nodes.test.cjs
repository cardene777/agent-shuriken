const assert = require('node:assert/strict');
const test = require('node:test');
const {floatingNodeProblems} = require('../engine/scripts/free-drawing-nodes.cjs');

function piece(id, x, attributes = {}) {
  return {id, bounds: {x, y: 0, width: 50, height: 30}, ...attributes};
}

test('a loose note is a floating node even with a nearby group attachment', () => {
  const geometry = [[
    {strokes: [piece('origin-rim', 0), piece('result-rim', 126), piece('path', 50, {connector: true})]},
    {attachesTo: ['origin'], strokes: [piece('note-rim', 65)]},
    {strokes: [piece('document-rim', 300), piece('document-quote-0', 307)]},
  ]];
  const bindings = {0: {path: ['origin-rim', 'result-rim']}};
  assert.deepEqual(floatingNodeProblems(geometry, bindings).problems.map(({id}) => id), ['note-rim']);
  assert.deepEqual(floatingNodeProblems(geometry, bindings, [[0, 'note-rim', 'label', 'origin-rim']]).problems, []);
});

test('an undrawn connector or a remote subject cannot justify a box', () => {
  const geometry = [[{strokes: [piece('note-rim', 0), piece('subject', 500)]}]];
  const bindings = {0: {missing: ['note-rim', 'subject']}};
  assert.match(floatingNodeProblems(geometry, bindings, [[0, 'note-rim', 'label', 'subject']]).problems[0].message,
    /no bound connection/);
});
