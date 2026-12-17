const assert = require('node:assert/strict');
const test = require('node:test');
const {drawingClarityProblems, floatingNodeProblems} = require('../engine/scripts/free-drawing-nodes.cjs');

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

test('a warning or judgment uses its own subject, not another nearby box', () => {
  const geometry = [[
    {id: 'target', strokes: [piece('target-rim', 300)]},
    {id: 'other', strokes: [piece('other-rim', 40)]},
    {id: 'warning', attachesTo: ['target'], strokes: [piece('warning', 100,
      {text: {content: '\u5225\u306e\u8a18\u9332\u304c\u6df7\u3056\u308b', size: 36}})]},
    {id: 'cross', attachesTo: ['target'], strokes: [piece('cross', 80, {judgment: true})]},
  ]];
  assert.deepEqual(drawingClarityProblems(geometry).problems.map(item => item.id), ['warning', 'cross']);
  geometry[0][2].strokes[0].bounds.x = 249;
  geometry[0][3].strokes[0].bounds.x = 361;
  assert.deepEqual(drawingClarityProblems(geometry).problems, []);
});

test('a relation label measures the actual ink rather than empty space inside the curve bounds', () => {
  const geometry = [[{id: 'path', strokes: [
    piece('edge', 100, {connector: true, routeSamples: [{x: 100, y: 200}, {x: 140, y: 200}]}),
    piece('edge-label', 100, {text: {content: '\u767a\u898b\u3057\u305f', size: 36}}),
  ]}]];
  assert.match(drawingClarityProblems(geometry).problems[0].message, /too far/);
  geometry[0][0].strokes[1].bounds.y = 140;
  assert.deepEqual(drawingClarityProblems(geometry).problems, []);
});

test('board text checks catch unfinished wording, count spelling, and gaps in quoted Japanese', () => {
  function text(id, content, x, sourceText) {
    return piece(id, x, {text: {content, size: 40}, sourceText});
  }
  const geometry = [[{id: 'board', strokes: [
    text('warning', '\u95a2\u4fc2\u304c\u629c\u3051\u308b\u3068\u8aa4\u7b54\u3082', 0),
    text('three', '\u6559\u6750\u306e3\u6587\u66f8', 120),
    text('quote-0', '1903\u5e74\u306b\u3000', 240, true),
    text('quote-1', '\u53d7\u8cde\u3057\u305f\u3002', 330, true),
  ]}]];
  assert.deepEqual(drawingClarityProblems(geometry).problems.map(item => item.id),
    ['warning', 'three', 'quote-0', 'quote-1']);
});
