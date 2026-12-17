const test = require('node:test');
const assert = require('node:assert/strict');
const {afterPauseEdits, spokenEndFrame, fitSpokenDrawing, auditMeasuredSilence, auditSpokenTimeline, spokenInkProblems} =
  require('../engine/scripts/spoken-drawing.cjs');

test('each spoken line starts explanatory ink within one second of verified voice onset', () => {
  const cue = {id: 'example', start: 60};
  const clips = {example: {seconds: 4, speechEdit: {onset: .1, ends: 3.9}}};
  const actions = [{id: 'board-heading', start: 63, end: 81}, {id: 'connector', start: 94, end: 102}];
  assert.deepEqual(spokenInkProblems([cue], actions, clips, 30), [{cue: cue.id, delay: 31 / 30}]);
  assert.deepEqual(spokenInkProblems([cue], actions.slice(0, 1), clips, 30), [{cue: cue.id, delay: null}]);
  assert.deepEqual(spokenInkProblems([cue], actions.concat({id: 'point', start: 93, end: 97}), clips, 30), []);
  const timing = {begin: 0, end: 70, reservations: [], deadlines: new Map(), timed: new Map(), fps: 30,
    firstInk: {cue: cue.id}};
  const strokes = [{id: 'board-heading', duration: 45}, {id: 'connector', duration: 10}];
  assert.ok(fitSpokenDrawing(strokes, timing).find(action => action.id === 'connector').start <= 30);
});

test('quiet cuts preserve spoken boundaries by shifting later phrase times', () => {
  assert.equal(afterPauseEdits(.5, [[0, .25], [1, 2]]), .25);
  assert.equal(afterPauseEdits(3, [[0, .25], [1, 2]]), 1.75);
});

test('the closing hold starts at the end of speech rather than the clip padding', () => {
  const cue = {start: 60, end: 183};
  const clip = {seconds: 4.1, speechEdit: {ends: 4.048}};
  assert.equal(spokenEndFrame(cue, clip, 30), 182);
  assert.equal(spokenEndFrame(cue, {seconds: 4.1}, 30), 183);
});

test('strokes speed up to fit narration but cannot cross a pause or exceed the speed limit', () => {
  const options = {begin: 1, end: 12, fps: 30, reservations: [{start: 5, end: 8}],
    deadlines: new Map([['name', 5]]), timed: new Map()};
  const strokes = [{id: 'name', duration: 12}, {id: 'box', duration: 12}];
  assert.deepEqual(fitSpokenDrawing(strokes, options), [
    {id: 'name', start: 1, end: 5}, {id: 'box', start: 8, end: 12},
  ]);
  assert.equal(fitSpokenDrawing(strokes, {...options, end: 10}), null);
});

test('the default timeline rejects drawing after speech and pauses over 0.6 seconds', () => {
  const cues = [{id: 'first', start: 0, end: 60}, {id: 'next', start: 75, end: 135}];
  const clips = {first: {seconds: 2}, next: {seconds: 2}};
  assert.doesNotThrow(() => auditSpokenTimeline(cues, [{id: 'ink', start: 80, end: 90}], [], clips, 30));
  assert.throws(() => auditSpokenTimeline(cues, [{id: 'ink', start: 59, end: 63}], [], clips, 30), /outside its spoken line/);
  assert.throws(() => auditSpokenTimeline([cues[0], {...cues[1], start: 79}], [], [], clips, 30), /0.6 s/);
});

test('decoded silence thresholds catch an orphan drawing, an eraser, and an empty long pause', () => {
  const report = {duration: 10, opening: {end: 90}, fps: 30, actions: [], wipes: []};
  const log = (a, b) => `silence_start: ${a}\nsilence_end: ${b} silence_duration: ${b-a}\n`;
  assert.throws(() => auditMeasuredSilence(log(4, 4.9), {...report,
    actions: [{start: 125, end: 130}]}), /Pen or eraser/);
  assert.throws(() => auditMeasuredSilence(log(4, 4.9), {...report,
    wipes: [{start: 125, blank: 130}]}), /Pen or eraser/);
  assert.throws(() => auditMeasuredSilence(log(4, 5.1), report), /exceeds one second/);
  assert.equal(auditMeasuredSilence(log(9, 10), report).totalAt12Seconds, 0);
});
