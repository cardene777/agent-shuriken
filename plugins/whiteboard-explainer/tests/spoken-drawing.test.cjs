const test = require('node:test');
const assert = require('node:assert/strict');
const {narrationQuality} = require('../engine/scripts/narration-quality.cjs');
const {afterPauseEdits, spokenEndFrame, fitSpokenDrawing, auditMeasuredSilence, auditSpokenTimeline, spokenInkProblems,
  spokenInkPlan, readingFrames, readingTargetsFor, auditReadingWindows, cueInkOrder} =
  require('../engine/scripts/spoken-drawing.cjs');

test('a declared explanation order completes each pair with its arrow before the next pair', () => {
  const ink = [
    {id: 'source'}, {id: 'first'}, {id: 'route-first', connector: true},
    {id: 'route-first-label', text: {content: 'First'}}, {id: 'second'}, {id: 'route-second', connector: true},
  ].map(stroke => ({...stroke, duration: 6}));
  const motion = {connectorLabelsAfterInk: true, authoredStrokeOrder: ['paired']};
  const timing = {begin: 0, end: 40, reservations: [], deadlines: new Map(), timed: new Map(), fps: 30};
  assert.deepEqual(fitSpokenDrawing(cueInkOrder(ink, 'paired', motion), timing).map(action => action.id),
    ['source', 'first', 'route-first', 'route-first-label', 'second', 'route-second']);
  assert.deepEqual(cueInkOrder(ink, 'other', motion).map(stroke => stroke.id),
    ['source', 'first', 'second', 'route-first', 'route-second', 'route-first-label']);
});

test('one final next-chapter teaser can hold completed ink without exempting a teaching cue', () => {
  const lines = [{id: 'recap', text: '\u307e\u3068\u3081\u3092\u898b\u307e\u3059。'}, {id: 'hint', text: '\u6b21\u306e\u7ae0\u3067\u306f、\u5225\u306e\u4f8b\u3092\u898b\u307e\u3059。'}];
  const geometry = [[{id: 'board', strokes: [{id: 'drawing'}]}]];
  const paths = [{lines: [['recap', 'board'], ['hint']]}];
  const plan = spokenInkPlan(geometry, paths, {}, [], {}, {closingTeaser: 'hint', lines});
  assert.deepEqual(plan.missing, []);
  assert.deepEqual(plan.teaser, {cue: 'hint', part: 0, needs: ['drawing']});
  const cues = [{id: 'recap', start: 0}, {id: 'hint', start: 60}];
  const clips = Object.fromEntries(lines.map(line => [line.id, {...line, seconds: 2}]));
  const drawing = [{part: 0, id: 'drawing', start: 1, end: 58}];
  assert.deepEqual(spokenInkProblems(cues, drawing, clips, 30, [], {}, plan.teaser), []);
  assert.throws(() => spokenInkProblems(cues, [{...drawing[0], end: 61}], clips, 30, [], {}, plan.teaser),
    /preceding completed drawing/u);
  assert.throws(() => spokenInkPlan(geometry, paths, {}, [], {}, {closingTeaser: ['recap', 'hint'], lines}),
    /single chapter teaser/u);
  assert.throws(() => spokenInkPlan(geometry, paths, {}, [], {},
    {closingTeaser: 'hint', lines: [...lines, {id: 'extra', text: '\u8aac\u660e\u306b\u623b\u308a\u307e\u3059。'}]}), /must end the chapter/u);
  assert.throws(() => spokenInkPlan(geometry, paths, {}, [], {},
    {closingTeaser: 'hint', lines: [lines[0], {...lines[1], text: '\u3053\u306e\u8aac\u660e\u3092\u7d9a\u3051\u307e\u3059。'}]}), /must end the chapter/u);
  assert.throws(() => spokenInkProblems(cues, drawing.concat({part: 0, id: 'extra', start: 72, end: 78}),
    clips, 30, [], {}, plan.teaser), /preceding completed drawing/u);
});

test('a nonfinal chapter teaser must continue the preceding emphasis on the same drawing', () => {
  const geometry = [[{id: 'board', strokes: [{id: 'drawing'}]}]];
  const paths = [{lines: [['intro', 'board'], ['recap'], ['hint'], ['final']]}];
  const emphasis = {recap: {targets: ['board'], reason: 'Explain the diagram'},
    hint: {targets: ['board'], reason: 'Continue the same diagram', carryFrom: 'recap'}};
  const lines = [{id: 'intro', text: '\u56f3\u3092\u63cf\u304d\u307e\u3059。'}, {id: 'recap', text: '\u540c\u3058\u56f3\u3092\u632f\u308a\u8fd4\u308a\u307e\u3059。'},
    {id: 'hint', text: '\u3053\u306e\u4f7f\u3044\u65b9\u306f\u7b2c3\u7ae0\u3067\u898b\u307e\u3059。'}, {id: 'final', text: '\u6700\u5f8c\u306b\u78ba\u304b\u3081\u307e\u3059。'}];
  const plan = spokenInkPlan(geometry, paths, {}, [], emphasis, {closingTeaser: 'hint', lines});
  assert.deepEqual(plan.teaser, {cue: 'hint', part: 0, needs: ['drawing']});
  assert.deepEqual(plan.missing.map(({id}) => id), ['final']);
});

test('unverified takes require explicit preview permission and remain distinguishable from transcription', () => {
  const clip = {text: '\u6587\u7ae0\u3092\u8aad\u307f\u307e\u3059。', trials: [{status: 'mismatch'}], acoustic: {status: 'mismatch'}};
  assert.throws(() => narrationQuality({cue: clip}), /Incorrect verified clip/u);
  assert.deepEqual(narrationQuality({cue: clip}, {allowUnverified: true}),
    {transcription: [], unverified: ['cue']});
  const transcript = {...clip, acoustic: {status: 'transcription', transcription: {
    source: 'offline', transcription: '\u6587\u7ae0\u3092\u8aad\u307f\u307e\u3059', targets: ['\u6587\u7ae0'], accepted: true}}};
  assert.deepEqual(narrationQuality({cue: transcript}), {transcription: ['cue'], unverified: []});
  transcript.acoustic.transcription.targets = ['\u5225\u306e\u8a9e'];
  assert.throws(() => narrationQuality({cue: transcript}), /Incorrect verified clip/u);
});

test('completed drawings and their reading labels must remain on screen before wiping', () => {
  const targets = readingTargetsFor({readingTargets: {
    score: {labels: {judgment: '\u8981\u78ba\u8a8d', note: '\u767a\u898b\u306e\u6839\u62e0\u306f\u5225\u306b\u78ba\u8a8d'}},
    opening: {},
  }});
  assert.equal(targets.score.characters, 13);
  assert.equal(readingFrames(targets.score.characters, 30), 33);
  const rests = [{id: 'score', part: 6, finished: 156}, {id: 'opening', part: 1, finished: 65}];
  const actions = [{id: 'judgment', part: 6, end: 143}, {id: 'note', part: 6, end: 147}];
  const wipes = [{part: 1, start: 89}, {part: 6, start: 180}];
  assert.equal(auditReadingWindows(targets, rests, actions, wipes, 200, 30).length, 2);
  assert.throws(() => auditReadingWindows(targets, rests, actions,
    [wipes[0], {...wipes[1], start: 179}], 200, 30), /Unreadable hold before erasing score/u);
  assert.throws(() => auditReadingWindows(targets, rests, actions,
    [{...wipes[0], start: 73}, wipes[1]], 200, 30), /Unreadable hold before erasing opening/u);
  assert.throws(() => auditReadingWindows(targets, rests, actions.slice(0, 1), wipes, 200, 30), /Unreadable hold/u);
  const diagram = {opening: {...targets.opening, diagramCharacters: 16}};
  assert.throws(() => auditReadingWindows(diagram, rests, actions, wipes, 200, 30), /diagram 24\/40 frames/u);
  const ready = [rests[0], {...rests[1], readingInkFinished: 49}];
  assert.doesNotThrow(() => auditReadingWindows(diagram, ready, actions, wipes, 200, 30));
});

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

test('temporary emphasis names completed existing ink and lasts only for the spoken line', () => {
  const geometry = [[{id: 'paper', strokes: [
    {id: 'rim', bounds: {x: 20}}, {id: 'marker', marker: true}, {id: 'title', headingInk: true},
  ]}]];
  const path = [{lines: [['show', 'paper/rim'], ['recall']]}];
  const focus = {recall: {targets: ['paper/rim'], reason: 'Refer to the document.'}};
  assert.deepEqual(spokenInkPlan(geometry, path, {}, [], {}).missing.map(entry => entry.id), ['recall']);
  const {missing, windows} = spokenInkPlan(geometry, path, {}, [], focus);
  assert.deepEqual(missing, []);
  assert.deepEqual(windows.recall.ids, ['rim']);
  for (const target of ['paper/marker', 'paper/title', 'paper/missing']) {
    assert.throws(() => spokenInkPlan(geometry, path, {}, [], {
      recall: {...focus.recall, targets: [target]},
    }), /already drawn|Unknown drawing selection/u);
  }
  assert.throws(() => spokenInkPlan(geometry, path, {}, [], {show: focus.recall}), /already drawn/u);
  const action = {part: 0, id: 'rim', start: 20, end: 50};
  const window = {cue: 'recall', ...windows.recall, start: 63, end: 147};
  const cues = [{id: 'recall', start: 60}];
  const clips = {recall: {seconds: 3, speechEdit: {onset: .1, ends: 2.9}}};
  assert.deepEqual(spokenInkProblems(cues, [action], clips, 30, [window]), []);
  assert.throws(() => spokenInkProblems(cues, [action], clips, 30, [{...window, end: 148}]), /outside speech/u);
  assert.throws(() => spokenInkProblems(cues, [{...action, end: 64}], clips, 30, [window]), /precedes its target/u);
  const text = {recall: {...clips.recall, text: '\u4e00\u65b9、\u691c\u7d22\u3060\u3051\u3068\u6bd4\u3079\u307e\u3059。'}};
  const exact = {recall: {'\u691c\u7d22\u3060\u3051': [1.5, 2.3]}};
  const phrase = {...window, phrase: '\u691c\u7d22\u3060\u3051', start: 105, end: 129};
  assert.deepEqual(spokenInkProblems(cues, [action], text, 30, [phrase], exact), []);
  assert.throws(() => spokenInkProblems(cues, [action], text, 30, [phrase]), /no verified phrase timing/u);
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
