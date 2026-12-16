const assert = require('node:assert/strict');
const test = require('node:test');
const {pairGaps, edgeParallelRun, stillProblems, stillSemantics} = require('../engine/scripts/still-layout.cjs');

test('relation arrows have bound endpoints, a minimum length, and a clear route', () => {
  const bbox = {left: 100, right: 1800, top: 80, bottom: 900};
  assert.equal(edgeParallelRun([[{x: 110, y: 120}, {x: 110, y: 300}]], bbox), 180);
  assert.equal(edgeParallelRun([[{x: 110, y: 120}, {x: 330, y: 300}]], bbox), 0);
  assert.deepEqual(stillProblems({relationLengths: {example: 119}, edgeRun: 180, unbound: ['example']}), [
    'arrow follows an outer edge', 'relation arrow too short', 'relation arrow has an unbound end',
  ]);
  assert.deepEqual(stillProblems({relationLengths: {example: 120}, edgeRun: 150}), []);
});

test('gap checks use output pixels and the taller neighbour', () => {
  const a = {id: 'first', left: 0, right: 80, top: 0, bottom: 45, height: 45};
  const b = {id: 'second', left: 124, right: 180, top: 0, bottom: 48, height: 48};
  assert.deepEqual(pairGaps([a, b]), {
    min: 44, failed: [{distance: 44, required: 48, ids: ['first', 'second']}],
  });
  assert.deepEqual(pairGaps([a, {...b, left: 128}]).failed, []);
  assert.ok(stillProblems({clearance: 23}).includes('line clearance below 24 px'));
});

test('comparison tolerances, safe area and wrap checks are independent', () => {
  const m = {fill: [98, 88], centre: [0, .05], comparison: {
    maxYDiff: 2, maxSizeDiff: 3, maxMirrorOffset: 4, maxLabelOffset: 4,
    sameFontSize: true, wraps: [],
  }};
  assert.deepEqual(stillProblems(m, {comparison: true}), []);
  assert.ok(stillProblems(m).includes('fill outside the limits'));
  assert.deepEqual(stillProblems({...m, clipped: true, comparison: {
    ...m.comparison, maxYDiff: 3, maxSizeDiff: 4, maxLabelOffset: 5, wraps: ['title'],
  }}, {comparison: true}), ['ink outside the safe area', 'mirrored y differs by more than 2 px',
    'mirrored size differs by more than 3%', 'label off centre by more than 4 px', 'wrapped comparison label']);
});

test('the relation selects the picture shape and the subject sets the image scale', () => {
  assert.deepEqual(stillProblems({relation: 'growth', shape: 'tree',
    supportingHeight: 144, bodyHeight: 48, accentSubjects: 1, textLevels: 3, rows: [4], ratios: [4]}), []);
  assert.deepEqual(stillProblems({relation: 'growth', shape: 'mirror',
    supportingHeight: 145, bodyHeight: 48, accentSubjects: 2, textLevels: 4, rows: [5], ratios: [5]}), [
    'group exceeds 4:1', 'row has more than 4 items', 'more than 3 text levels', 'red marks more than one subject',
    'supporting icon exceeds three text lines', 'picture shape does not match the caption relation',
  ]);
});

test('entity labels must sit below and centred on their drawing', () => {
  const person = {id: 'person', left: 200, right: 400, top: 110, bottom: 330};
  const label = {id: 'name', left: 175, right: 425, top: 362, bottom: 462, container: true};
  const options = {text: [], attachments: [{drawing: 'person', label: 'name'}]};
  assert.deepEqual(stillSemantics({...options, parts: [person, label]}).problems.detachedLabels, []);
  const shifted = {...label, top: 363, left: 184, right: 434};
  const result = stillSemantics({...options, parts: [person, shifted]});
  assert.deepEqual(result.problems.detachedLabels, [{ids: ['person', 'name'], gap: 33, offset: 9}]);
  assert.equal(stillSemantics({...options, parts: [label]}).problems.detachedLabels.length, 1);
});

test('unboxed text is allowed on an arrow midpoint or in an authored sentence or title', () => {
  const parts = [
    {id: 'paper', left: 10, right: 460, top: 450, bottom: 700, container: true},
    {id: 'edge', from: {x: 200, y: 400}, to: {x: 700, y: 400}, midpoint: {x: 450, y: 400}},
  ];
  const ink = {left: 400, right: 500, top: 303, bottom: 353};
  const text = [
    {...ink, id: 'relation', arrow: 'edge'},
    {...ink, id: 'off-edge', arrow: 'edge', left: 570, right: 670},
    {...ink, id: 'floating'},
    {...ink, id: 'source', role: 'source'},
    {...ink, id: 'title', role: 'title'},
    {id: 'paper-year', left: 200, right: 300, top: 550, bottom: 602},
  ];
  assert.deepEqual(stillSemantics({parts, text}).problems.freeText, [{id: 'off-edge'}, {id: 'floating'}]);
});

test('main subjects use separate height thresholds for people and objects', () => {
  const subjects = [{id: 'person', kind: 'person'}, {id: 'object', kind: 'object'}];
  const parts = [{id: 'person', top: 1, bottom: 220}, {id: 'object', top: 4, bottom: 144}];
  assert.deepEqual(stillSemantics({parts, text: [], subjects}).problems.smallSubjects,
    [{id: 'person', kind: 'person', height: 219, required: 220}]);
  assert.deepEqual(stillSemantics({parts: [{...parts[0], bottom: 221}, parts[1]], text: [], subjects})
    .problems.smallSubjects, []);
});
