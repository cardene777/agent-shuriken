const assert = require('node:assert/strict');
const {test} = require('node:test');
const {comparisonMarks, checkComparisonMarks} = require('../engine/scripts/board-comparison.cjs');
const {checkEvidenceSequence, repeatedDrawingShapes} = require('../engine/scripts/research-evidence.cjs');

test('two bars draw proportional widths from a common origin', () => {
  const chart = {kind: 'bars', title: 'Error rate', rows: [['Graph', 11.3], ['Search', 2.7]], maximum: 15, width: 900};
  const marks = comparisonMarks(chart, 510, 200, chart.width);
  assert.equal(marks[2][1], 'M 510 200 H 1188 v 64 H 510 Z');
  assert.equal(marks[5][1], 'M 510 374 H 672 v 64 H 510 Z');
  assert.doesNotThrow(() => checkComparisonMarks(chart, marks));
  marks[5][1] = marks[5][1].replace('672', '690');
  assert.throws(() => checkComparisonMarks(chart, marks), /proportional/);
});

test('bar title clearance, fill and numeric bounds are guarded even at the axis maximum', () => {
  const chart = {kind: 'bars', title: 'Indexing cost', rows: [['Full index', 100], ['On demand', 0.1]],
    maximum: 100, unit: '%', width: 960};
  const marks = () => comparisonMarks(chart, 600, 250, chart.width);
  assert.doesNotThrow(() => checkComparisonMarks(chart, marks()));
  const closeTitle = marks();
  closeTitle[0][3] += 45;
  assert.throws(() => checkComparisonMarks(chart, closeTitle), /twice/);
  const empty = marks();
  empty[2][0] = 'scope';
  assert.throws(() => checkComparisonMarks(chart, empty), /filled bars/);
  const outside = marks();
  outside[3][2] += 20;
  assert.throws(() => checkComparisonMarks(chart, outside), /inside the axis/);
});

test('an interval and its zero, bounds and estimate use the same axis', () => {
  const chart = {kind: 'interval', title: 'Difference', minimum: -2, maximum: 7, lower: -0.8, upper: 6, mean: 2.6, width: 900};
  const marks = comparisonMarks(chart, 0, 300, chart.width);
  assert.match(marks[2][1], /^M 200 /);
  assert.match(marks[4][1], /^M 120 300 H 800$/);
  assert.doesNotThrow(() => checkComparisonMarks(chart, marks));
  marks[2][1] = marks[2][1].replace('200', '50');
  assert.throws(() => checkComparisonMarks(chart, marks), /linear scale/);
});

test('evidence is adjacent and repeated units differ by more than the copy', () => {
  const evidence = [{part: 2, after: 'mechanism', qualitative: 'Product example'}];
  const scenes = [{id: 'mechanism'}, {id: 'source'}];
  assert.doesNotThrow(() => checkEvidenceSequence({evidence, scenes}, [null, {}, {}], []));
  assert.throws(() => checkEvidenceSequence({evidence, scenes: scenes.slice().reverse()}, [null, {}, {}], []), /directly after/);
  const page = (name, icon = 'paper') => [['result', [], ['text', name], ['illustration', icon]]];
  assert.deepEqual(repeatedDrawingShapes([null, page('Before'), page('After', 'person')]), [[1, 2]]);
  assert.deepEqual(repeatedDrawingShapes([null, page('Before'), [['result', [], ['illustration', 'person']]]]), []);
});
