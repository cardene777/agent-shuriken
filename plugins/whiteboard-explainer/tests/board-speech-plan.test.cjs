const assert = require('node:assert/strict');
const test = require('node:test');
const {speechBoardTiming} = require('../engine/scripts/board-speech-plan.cjs');
const {planBoard, previewFrames} = require('../engine/src/videos/whiteboard/board/accumulatingBoard.cjs');

test('a reference draws its two underlines within the verified phrase and holds after speech', () => {
  const stops = [{id: 'cue', text: 'two names', pointsTo: [{phrase: 'two names', markIds: ['a', 'b']}]}];
  const clips = {cue: {text: 'two names', seconds: 2, trials: [{status: 'match'}]}};
  const shots = Array.from({length: 20}, (_, i) => ({i: 0, readingFrame: i < 5 ? undefined : i - 5}));
  const plan = speechBoardTiming(stops, shots, clips, {cue: {'two names': [.2, 1.2]}}, [14], 30);
  assert.equal(plan.budgets.cue, 83);
  assert.equal(plan.pointing.a.start, 6);
  assert.equal(plan.pointing.b.start + plan.pointing.b.frames, 36);
  assert.throws(() => speechBoardTiming(stops, shots, clips, {}, [14], 30), /Missing spoken interval/);
});

test('old ink can be wiped before the pan and the same element cannot be introduced again', () => {
  const areas = {left: {x: 0, y: 0}, right: {x: 1810, y: 0}};
  const ink = {note: {anchor: {x: 300, y: 300}, discardable: true}};
  const cues = [{id: 'one', area: 'left', mode: 'read', text: 'note', add: ['note']},
    {id: 'two', area: 'right', mode: 'pan', text: 'next', add: [], erase: ['note'], eraseBeforePan: true}];
  const stops = planBoard(areas, ink, cues);
  const move = previewFrames(stops, () => 1, 2).filter(shot => shot.i === 1);
  assert.equal(move[0].erase, 1 / 14);
  assert.deepEqual(move[0].camera, stops[0].camera);
  assert.equal(move[14].moving, true);
  assert.throws(() => planBoard(areas, ink, [cues[0], {...cues[1], onDemand: [{phrase: 'next', ids: ['note']}]}]),
    /belongs to the cue/);
});
