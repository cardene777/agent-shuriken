const assert = require('node:assert/strict');
const test = require('node:test');
const {compactGroupChecks, pairGaps, edgeParallelRun, stillGeometry, stillProblems, stillSemantics} = require('../engine/scripts/still-layout.cjs');

const part = (id, left, top, right, bottom) => ({id, left, top, right, bottom});

test('both old mismatch stills fail stretched-row and unattached-cross checks', () => {
  for (const fixture of [
    {id: 'fill-the-pattern-caption-3', source: [306, 308, 1616, 359], patternY: 831, crossY: 546},
    {id: 'where-patterns-stop-caption-4', source: [293, 798, 1600, 859], patternY: 368, crossY: 513},
  ]) {
    const {id, source, patternY, crossY} = fixture;
    const phrase = ['source'];
    const pattern = ['person', 'particle', 'thing', 'verb'];
    const parts = [
      part('source', ...source),
      part('person', 457, patternY - 60, 583, patternY + 60),
      part('particle', 706, patternY - 24, 756, patternY + 24),
      part('thing', 913, patternY - 60, 1047, patternY + 60),
      part('verb', 1219, patternY - 25, 1501, patternY + 25),
      part(id, 907, crossY, 1013, crossY + 66),
    ];
    const rows = source[1] < patternY ? [phrase, pattern] : [pattern, phrase];
    const report = compactGroupChecks({parts, groups: [{rows, text: ['source', 'particle', 'verb']}], judgments: [{id}]});
    assert.ok(report.problems.stretchedRows.length, id);
    assert.ok(report.problems.stretchedRelations.length, id);
    assert.equal(report.problems.floatingMarks.length, 1, id);
  }
});

test('compact proportions survive uniform enlargement and a mark can sit on its own connector', () => {
  const parts = [part('sentence', 0, 0, 240, 40), part('slot', 0, 100, 75, 170),
    part('verb', 92, 110, 240, 150), part('cross', 154, 55, 185, 90)];
  const groups = [{rows: [['sentence'], ['slot', 'verb']], text: ['sentence', 'verb']}];
  const report = compactGroupChecks({parts, groups, judgments: [{id: 'cross', points: [{x: 165, y: 73}]}]});
  assert.deepEqual(report.problems, {stretchedRows: [], stretchedRelations: [], floatingMarks: []});
  const scaled = parts.map(({id, left, top, right, bottom}) => part(id, left * 2, top * 2, right * 2, bottom * 2));
  const bigger = compactGroupChecks({parts: scaled, groups});
  assert.deepEqual(bigger.rowGaps, report.rowGaps);
  assert.deepEqual(bigger.relatedGaps, report.relatedGaps);
});
const points = (...segments) => segments.flatMap(([x1, y1], i) => {
  if (i === 0) return [{x: x1, y: y1}];
  const [x0, y0] = segments[i - 1];
  const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 3);
  return Array.from({length: steps}, (_, j) => ({
    x: x0 + (x1 - x0) * (j + 1) / steps, y: y0 + (y1 - y0) * (j + 1) / steps,
  }));
});

test('DIPRE and Snowball sheets cannot crowd a person or the name boxes', () => {
  const subjects = [
    part('brin', 328, 435, 478, 672), part('brin-name', 281, 702, 524, 827),
    part('dipre-paper', 507, 398, 783, 710), part('snowball-paper', 1020, 398, 1372, 710),
    part('gravano-name', 1300, 702, 1656, 827),
  ];
  assert.deepEqual(stillGeometry({parts: subjects, arrows: []}).problems.partClearance.map(pair => pair.ids),
    [['brin-name', 'dipre-paper'], ['snowball-paper', 'gravano-name']]);
  subjects[2] = part('dipre-paper', 502, 414, 724, 678);
  subjects[3] = part('snowball-paper', 977, 414, 1303, 678);
  assert.deepEqual(stillGeometry({parts: subjects, arrows: []}).problems.partClearance, []);
  const containing = part('slot', 0, 0, 100, 100);
  const contained = part('glyph', 10, 10, 90, 90);
  assert.equal(stillGeometry({parts: [containing, contained], arrows: []}).partGap, 0);
  assert.equal(stillGeometry({parts: [containing, contained], arrows: [],
    containment: [['slot', 'glyph']]}).partGap, null);
  assert.equal(stillGeometry({parts: [containing, {...contained, left: -1}], arrows: [],
    containment: [['slot', 'glyph']]}).partGap, 0);
  const paper = {...part('paper', 0, 0, 100, 100), kind: 'paper'};
  const person = {...part('person', 123, 0, 200, 100), kind: 'person'};
  assert.equal(stillGeometry({parts: [paper, person], arrows: []}).problems.partClearance[0].required, 24);
  assert.deepEqual(stillGeometry({parts: [paper, {...person, left: 124}], arrows: []}).problems.partClearance, []);
});

test('both mirrored frames reject a relation routed under a label or behind a shoulder', () => {
  const parts = [part('person', 595, 375, 770, 652), part('label', 98, 447, 574, 558)];
  const edge = {id: 'left-edge', targets: ['person', 'label']};
  const covered = stillGeometry({parts, arrows: [{...edge, points: points([620, 552], [572, 552], [510, 552], [336, 558])}]});
  assert.deepEqual(covered.problems.arrowObstructions.map(item => item.ids), [
    ['left-edge', 'person'], ['left-edge', 'label'],
  ]);
  const clear = {...edge, points: points([597, 550], [587, 580], [412, 585], [412, 558])};
  assert.deepEqual(stillGeometry({parts, arrows: [clear]}).problems.arrowObstructions, []);
  const strayArrowhead = {...clear, paint: [...clear.points, {x: 552, y: 549}]};
  assert.deepEqual(stillGeometry({parts, arrows: [strayArrowhead]}).problems.arrowObstructions.map(item => item.ids),
    [['left-edge', 'label']]);
});

test('the wrong-pair tree rejects overlapping levels and an upward branch', () => {
  const one = part('turn-1', 835, 429, 1085, 533);
  const two = part('turn-2-left', 443, 456, 693, 560);
  const rising = {id: 'branch-1', points: points([835, 481], [568, 456])};
  const failed = stillGeometry({parts: [one, two], arrows: [rising], levels: [[one.id], [two.id]]});
  assert.deepEqual(failed.treeGaps, [-77]);
  assert.equal(failed.problems.treeClearance.length, 1);
  assert.equal(failed.problems.treeDirection.length, 1);
  const descending = {...rising, points: points([855, 533], [568, 573])};
  const valid = stillGeometry({parts: [one, {...two, top: 573, bottom: 677}], arrows: [descending],
    levels: [[one.id], [two.id]]});
  assert.deepEqual(valid.treeGaps, [40]);
  assert.deepEqual(valid.problems.treeClearance, []);
  assert.deepEqual(valid.problems.treeDirection, []);
});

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
