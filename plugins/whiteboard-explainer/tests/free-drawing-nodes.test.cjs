const assert = require('node:assert/strict');
const test = require('node:test');
const {drawingClarityProblems, floatingNodeProblems} = require('../engine/scripts/free-drawing-nodes.cjs');
const {detachedPunctuation} = require('../engine/src/videos/styles-v2/board-typography.cjs');

function piece(id, x, attributes = {}) {
  return {id, bounds: {x, y: 0, width: 50, height: 30}, ...attributes};
}

test('a nearby box declaration cannot excuse an unconnected box', () => {
  const geometry = [[
    {strokes: [piece('origin-rim', 0), piece('result-rim', 126), piece('path', 50, {connector: true})]},
    {attachesTo: ['origin'], strokes: [piece('note-rim', 65)]},
    {strokes: [piece('document-rim', 300), piece('document-quote-0', 307)]},
  ]];
  const bindings = {0: {path: ['origin-rim', 'result-rim']}};
  assert.deepEqual(floatingNodeProblems(geometry, bindings).problems.map(({id}) => id), ['note-rim']);
  assert.match(floatingNodeProblems(geometry, bindings, [[0, 'note-rim', 'label', 'origin-rim']]).problems[0].message,
    /drawn grouping bracket/);
});

test('an undrawn connector or a remote subject cannot justify a box', () => {
  const geometry = [[{strokes: [piece('note-rim', 0), piece('subject', 500)]}]];
  const bindings = {0: {missing: ['note-rim', 'subject']}};
  assert.match(floatingNodeProblems(geometry, bindings, [[0, 'note-rim', 'label', 'subject']]).problems[0].message,
    /drawn grouping bracket/);
});

test('a drawn bracket groups multiple boxes only when it spans the members', () => {
  const first = piece('first-rim', 0);
  const second = piece('second-rim', 150);
  const bracket = piece('brace', 0, {groupScope: true, bounds: {x: 0, y: 50, width: 200, height: 19}});
  const declarations = [[0, first.id, 'scope', bracket.id], [0, second.id, 'scope', bracket.id]];
  const groups = [[{strokes: [first, second, bracket]}]];
  assert.deepEqual(floatingNodeProblems(groups, {}, declarations).problems, []);
  bracket.bounds.width = 75;
  assert.match(floatingNodeProblems(groups, {}, declarations).problems[0].message, /grouping bracket/);
  bracket.bounds.width = 200;
  groups[0][0].strokes.pop();
  assert.match(floatingNodeProblems(groups, {}, declarations).problems[0].message, /grouping bracket/);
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

test('adjacent illustrated tools need drawn links and independent boxed statements cannot excuse each other', () => {
  const paper = piece('paper', 0, {paperFor: 'method'});
  const tool = piece('wrench', 70, {iconName: 'tool'});
  const groups = [[{id: 'paper', strokes: [paper]}, {id: 'tool', attachesTo: ['paper'], strokes: [tool]}]];
  assert.match(drawingClarityProblems(groups).problems[0].message, /drawn connection/);
  groups[0].push({id: 'link', strokes: [piece('link', 32, {connector: true})]});
  assert.deepEqual(drawingClarityProblems(groups, {0: {link: ['paper', 'wrench']}}).problems, []);
  const paired = [[{id: 'first', strokes: [piece('first-rim', 0)]}, {id: 'second', strokes: [piece('second-rim', 100)]}]];
  const declarations = [[0, 'first-rim', 'heading', 'second-rim'], [0, 'second-rim', 'label', 'first-rim']];
  assert.equal(floatingNodeProblems(paired, {}, declarations).problems.length, 4);
});

test('all ink labels use digits and normal spacing, and a score is distinct from its action', () => {
  const geometry = [[{id: 'group', strokes: [
    piece('heading', 0, {text: {content: '\u4e00\u3064\u306e\u6587', size: 40}}),
    piece('loose', 75, {text: {content: '\u7269 \u3092 \u767a\u898b\u3057\u305f\u3002', size: 40}}),
    piece('score', 140, {text: {content: '\u8981\u78ba\u8a8d', size: 40}}),
    piece('split', 300, {text: {content: '\u5834\u6240\uff1a\u5927\u5b66', size: 40}}),
    piece('name', 500, {text: {content: '\u30de\u30ea\u30fc\u30fb\u30ad\u30e5\u30ea\u30fc', size: 40}}),
  ]}]];
  assert.deepEqual(drawingClarityProblems(geometry).problems.map(problem => problem.id),
    ['heading', 'loose', 'score', 'split']);
});

test('a sentence period belongs in the final phrase, not an independent SVG text run', () => {
  assert.equal(detachedPunctuation(['\u30e9\u30b8\u30a6\u30e0', '\u3092', '\u767a\u898b\u3057\u305f', '\u3002']), true);
  assert.equal(detachedPunctuation(['\u30e9\u30b8\u30a6\u30e0', '\u3092\u767a\u898b\u3057\u305f\u3002']), false);
});
