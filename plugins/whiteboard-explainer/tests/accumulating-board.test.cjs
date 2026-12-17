const assert = require('node:assert/strict');
const test = require('node:test');
const {boardLayoutProblems, labelSpacingProblems, boxSpacingProblems, drawingClearanceProblems, readingAreas, arrowProblems, eraserForFrame, fitRest, planBoard, previewFrames, relationArrows, relationPath} = require('../engine/src/videos/whiteboard/board/accumulatingBoard.cjs');
const {maximumEmptyQuadrant} = require('../engine/scripts/board-overview-layout.cjs');

test('a label box leaves a full text height between its outline and a separate drawing', () => {
  const label = {bounds: {x: 20, y: 50, width: 40, height: 60}, text: [{bounds: {height: 45}}]};
  const drawing = y => ({bounds: {x: 20, y, width: 40, height: 180}});
  const group = [{labels: ['label'], drawings: ['person']}];
  assert.equal(drawingClearanceProblems({label, person: drawing(151)}, ['label', 'person'], group)[0].gap, 41);
  assert.deepEqual(drawingClearanceProblems({label, person: drawing(155)}, ['label', 'person'], group), []);
});

test('a family of neighboring boxes leaves one full box height between outlines', () => {
  const box = x => ({bounds: {x, y: 200, width: 300, height: 115}});
  const ink = {a: box(0), b: box(320)};
  const groups = [['a', 'b']];
  assert.deepEqual(boxSpacingProblems(ink, ['a', 'b'], groups), [{ids: ['a', 'b'], gap: 20, required: 115}]);
  assert.deepEqual(boxSpacingProblems(ink, ['a'], groups), []);
  assert.deepEqual(boxSpacingProblems({...ink, b: box(415)}, ['a', 'b'], groups), []);
});

const areas = {left: {x: 0, y: 0}, right: {x: 1660, y: 0}};
const ink = {
  person: {anchor: {x: 525, y: 390}},
  draft: {anchor: {x: 800, y: 450}, discardable: true},
  example: {anchor: {x: 2590, y: 420}},
  match: {anchor: {x: 630, y: 510}},
  outline: {anchor: {x: 120, y: 100}},
};
const cues = [
  {id: 'a', mode: 'read', area: 'left', add: ['person', 'draft']},
  {id: 'b', mode: 'pan', area: 'right', add: ['example']},
  {id: 'c', mode: 'return', area: 'left', reuse: ['person'], erase: ['draft'], add: ['match']},
  {id: 'd', mode: 'compare', area: 'left', compare: ['left', 'right'], text: 'Compare both', evidence: 'Compare',
    reuse: ['person', 'example'], add: []},
  {id: 'end', mode: 'overview', area: 'left', add: ['outline']},
];

test('coordinates do not change when an earlier picture is revisited', () => {
  const stops = planBoard(areas, ink, cues);
  assert.deepEqual(stops[2].camera, stops[0].camera);
  assert.deepEqual(stops[2].active, ['person', 'example', 'match']);
  assert.deepEqual(stops[3].active, stops[2].active);
  assert.ok(stops[3].camera.width > 1920);
  assert.ok(previewFrames(stops, () => 12, 4).some(frame => frame.erase && frame.erase < 1));
});

test('a reused mark cannot be drawn twice, framed or erased without a discard', () => {
  const modify = fields => cues.map((cue, i) => i === 2 ? {...cue, ...fields} : cue);
  assert.throws(() => planBoard(areas, ink, modify({add: ['person']})), /uniquely/);
  assert.throws(() => planBoard(areas, {...ink, person: {...ink.person, frame: true}}, cues), /no view frame/);
  assert.throws(() => planBoard(areas, ink, modify({erase: ['person']})), /discarded/);
  assert.throws(() => planBoard(areas, ink, modify({reuse: ['outline']})), /already exist/);
});

test('wiping an endpoint removes its connector and the connector label together', () => {
  const marks = {...ink,
    edge: {anchor: {x: 650, y: 420}, requires: ['person', 'draft']},
    edgeLabel: {anchor: {x: 650, y: 400}, requires: ['edge']},
  };
  const timeline = cues.map((cue, i) => i === 0 ? {...cue, add: [...cue.add, 'edgeLabel', 'edge']} : cue);
  const stops = planBoard(areas, marks, timeline);
  assert.deepEqual(stops[2].erase, ['draft', 'edge', 'edgeLabel']);
  assert.deepEqual(stops[2].active, ['person', 'example', 'match']);
  assert.throws(() => planBoard(areas, marks,
    timeline.map((cue, i) => i === 2 ? {...cue, add: ['match', 'edge']} : cue)), /uniquely/);
  assert.throws(() => planBoard(areas, {...marks, match: {...marks.match, requires: ['draft']}}, timeline),
    /missing endpoint or anchor/);
});

test('the overview flags an empty corner even when the total ink is centered', () => {
  const frame = {x: 0, y: 0, width: 1000, height: 600};
  const group = (x, y) => ({x, y, width: 240, height: 180});
  const diagonal = [group(120, 45), group(640, 375)];
  assert.equal(maximumEmptyQuadrant(frame, diagonal), .25);
  const balanced = [...diagonal, group(640, 45), group(120, 375)];
  assert.equal(maximumEmptyQuadrant(frame, balanced), .06);
});

test('pull-backs require two already drawn areas and explicit caption evidence', () => {
  const modify = fields => cues.map((cue, i) => i === 3 ? {...cue, ...fields} : cue);
  assert.throws(() => planBoard(areas, ink, modify({mode: 'overview'})), /ending/);
  assert.throws(() => planBoard(areas, ink, modify({evidence: 'different'})), /caption/);
  assert.throws(() => planBoard(areas, ink, modify({compare: ['left', 'left']})), /two/);
});

test('the rest camera centres the ink and fits it above the caption without moving board marks', () => {
  const area = {x: 96, y: 54, width: 1728, height: 883};
  const camera = {x: 200, y: 50, width: 1920, height: 1080};
  const ink = {left: 350, top: 85, right: 1510, bottom: 900};
  const result = fitRest(camera, area, ink);
  const scale = 1920 / result.width;
  const top = (ink.top + camera.y - result.y) * scale;
  const bottom = (ink.bottom + camera.y - result.y) * scale;
  assert.ok(Math.abs((top + bottom) / 2 - (area.y + area.height / 2)) < .01);
  assert.ok(bottom < 937);
  assert.ok((bottom - top) / area.height < .8);
});

test('a wipe over multiple discards yields one moving copy of the outlined eraser', () => {
  const stop = {erase: ['draft', 'cross']};
  const marks = {draft: {bounds: {x: 40, y: 70, width: 90, height: 40}},
    cross: {bounds: {x: 170, y: 65, width: 30, height: 65}}};
  const wipe = eraserForFrame(stop, {erase: .5}, marks);
  assert.deepEqual(wipe, {asset: 'outlined-board-eraser', area: {x: 120, y: 97.5, w: 172, h: 77}});
  assert.equal(eraserForFrame(stop, {erase: 0}, marks), null);
  assert.equal(eraserForFrame(stop, {erase: 1}, marks), null);
  assert.equal(eraserForFrame(stop, {erase: .5, moving: true}, marks), null);
});

test('relation arrows use distinct routes with a pen trace, visible symmetric heads and clearance', () => {
  const from = {x: 0, y: 0}, to = {x: 240, y: 170};
  const shafts = new Set(Object.values(relationArrows).map(kind => relationPath(kind, from, to)));
  assert.equal(shafts.size, 6);
  const arrow = {relation: 'relation', kind: 'curve', shaft: relationPath('curve', from, to), style: 'pen',
    sourceGap: 16, targetGap: 13, head: {tip: {x: 124, y: 0}, left: {x: 100, y: -14}, right: {x: 100, y: 14}}};
  assert.deepEqual(arrowProblems(arrow), []);
  assert.match(arrowProblems({...arrow, kind: 'elbow'}).join(), /kind/);
  assert.match(arrowProblems({...arrow, style: 'vector', sourceGap: 0}).join(), /pen.*touches/);
  assert.match(arrowProblems({...arrow, head: {...arrow.head, right: {x: 100, y: 2}}}).join(), /arrowhead/);
});

test('a sweeping continuation needs to be new ink on a camera move justified by the caption', () => {
  const drafted = {...ink, example: {...ink.example, arrow: {kind: 'sweep'}}};
  const linked = cues.map((cue, i) => i === 1 ? {...cue, duringPan: ['example'], text: 'Continue here', evidence: 'Continue'} : cue);
  assert.doesNotThrow(() => planBoard(areas, drafted, linked));
  assert.throws(() => planBoard(areas, ink, linked), /continuation/);
  assert.throws(() => planBoard(areas, drafted, linked.map((cue, i) => i === 1 ? {...cue, evidence: 'unspoken'} : cue)), /caption phrase/);
});

test('board order restarts from the left and reveals the next authored area', () => {
  const order = ['a', 'b', 'c', 'd'];
  const grid = readingAreas(order, 2);
  const views = order.map(area => ({id: area, area, text: area, mode: 'read', add: [area]}));
  const marks = Object.fromEntries(order.map(area => [area, {area, anchor: grid[area]}]));
  assert.deepEqual(grid.c, {x: 0, y: 1160});
  assert.deepEqual(boardLayoutProblems(grid, order, marks, views), []);
  assert.match(boardLayoutProblems(grid, ['a', 'b', 'd', 'c'], marks, views).join(), /left to right/);
  assert.match(boardLayoutProblems(grid, order, marks, [views[0], views[2], views[1], views[3]]).join(), /reading order/);
});

test('new marks belong to their cues and a teaser belongs to the spoken ending', () => {
  const order = ['a', 'b'];
  const grid = readingAreas(order, 2);
  const views = [
    {id: 'open', area: 'a', text: '最初', mode: 'read', add: ['title', 'first']},
    {id: 'last', area: 'b', text: '次の章へ', mode: 'read', add: ['teaser']},
  ];
  const marks = {
    title: {area: 'a', role: 'title', anchor: {x: 1810, y: -205}},
    first: {area: 'a', anchor: {x: 610, y: 640}},
    teaser: {area: 'b', role: 'teaser', anchor: {x: 2700, y: 860}},
  };
  assert.deepEqual(boardLayoutProblems(grid, order, marks, views), []);
  assert.match(boardLayoutProblems(grid, order, {...marks, first: {...marks.first, area: 'b'}}, views).join(),
    /outside its caption area/);
  assert.match(boardLayoutProblems(grid, order, {...marks, title: {...marks.title, anchor: {x: 910, y: -205}}}, views).join(),
    /title must be centered/);
  assert.match(boardLayoutProblems(grid, order, marks, [views[0], {...views[1], text: 'まとめ'}]).join(), /final caption/);
  const edge = {...marks.first, bounds: {x: 600, y: 1050, width: 80, height: 70}};
  assert.match(boardLayoutProblems(grid, order, {...marks, first: edge}, views).join(), /geometry leaves/);
});

test('label groups reject less than a text height of clear space', () => {
  const label = (text, y) => ({text: [{text, bounds: {x: 40, y, width: 200, height: 51}}]});
  const groups = [['a', 'b']];
  assert.equal(labelSpacingProblems({a: label('A', 0), b: label('B', 86)}, ['a', 'b'], groups)[0].gap, 35);
  assert.deepEqual(labelSpacingProblems({a: label('A', 0), b: label('B', 102)}, ['a', 'b'], groups), []);
});
