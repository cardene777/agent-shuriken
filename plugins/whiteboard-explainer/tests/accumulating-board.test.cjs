const assert = require('node:assert/strict');
const test = require('node:test');
const {planBoard, previewFrames} = require('../engine/src/videos/whiteboard/board/accumulatingBoard.cjs');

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
