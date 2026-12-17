const assert = require('node:assert/strict');
const test = require('node:test');
const {arrowProblems, eraserForFrame, fitRest, planBoard, previewFrames, relationArrows, relationPath} = require('../engine/src/videos/whiteboard/board/accumulatingBoard.cjs');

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
