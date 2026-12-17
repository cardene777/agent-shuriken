const assert = require('node:assert/strict');
const {join} = require('node:path');
const test = require('node:test');
const {verifyApprovals} = require('../engine/scripts/approved-proofs.cjs');
const {colorMatch} = require('../engine/scripts/check-color-match.cjs');
const {arrowheadMetrics, missingRestInk} = require('../engine/scripts/check-arrowheads.cjs');
const {artBalance, countedItemsProblems, stillGeometry} = require('../engine/scripts/still-layout.cjs');
const {eraseEvents, eraserPixels, planFixedPen, fixedPenProblems, penPathProblems} =
  require('../engine/src/videos/whiteboard/board/presentationMotion.cjs');

test('approval phases fail closed on missing evidence', () => {
  const ledger = join(__dirname, '../examples/knowledge-graph/approved.json');
  const evidence = Object.fromEntries(require(ledger).decisions.filter(item => item.phase === 'proof').map(item => [item.check, true]));
  assert.doesNotThrow(() => verifyApprovals(ledger, evidence, 'proof'));
  assert.throws(() => verifyApprovals(ledger, {...evidence, fixedPenCadence: true}, 'video'), /browserDelivery/);
  assert.throws(() => verifyApprovals(ledger, {...evidence, fixedPenCadence: true, browserDelivery: true}, 'video'),
    /eraserEvents/);
  assert.throws(() => verifyApprovals(ledger, {...evidence, centering: false}, 'proof'), /centering/);
  assert.throws(() => verifyApprovals(ledger, {...evidence, entityColors: false}, 'proof'), /entityColors/);
});

test('board stills require both the retained canvas and the approved arrow audit', () => {
  const ledger = join(__dirname, '../examples/knowledge-graph/approved.json');
  const evidence = Object.fromEntries(require(ledger).decisions.filter(item => item.phase === 'canvas')
    .map(item => [item.check, true]));
  const options = {boardStillsOnly: true};
  assert.doesNotThrow(() => verifyApprovals(ledger, evidence, 'canvas', options));
  assert.throws(() => verifyApprovals(ledger, {...evidence, handDrawnArrows: false}, 'canvas', options), /handDrawnArrows/);
  assert.throws(() => verifyApprovals(ledger, {...evidence, continuousReview: false}, 'canvas', options), /continuousReview/);
  assert.throws(() => verifyApprovals(ledger, evidence, 'video', options), /canvas phase/);
});

test('delivery detects when one entity color disappears even if another is preserved', () => {
  const palette = Buffer.from([...Array(40).fill([153, 102, 33]), ...Array(20).fill([22, 127, 140])].flat());
  const noTeal = Buffer.from(palette);
  noTeal.fill(104, 120);
  assert.equal(colorMatch(palette, palette, 10, 0, 6), 1);
  assert.equal(colorMatch(noTeal, palette, 10, 0, 6), 0);
});

test('arrowheads require both full wings and an unobstructed tip', () => {
  const tip = {x: 60, y: 80}, left = {x: 45, y: 54}, right = {x: 75, y: 54};
  const head = {tip, left, right};
  assert.ok(arrowheadMetrics(head, () => true).pass);
  assert.equal(arrowheadMetrics({...head, left: {x: 48, y: 62}}, () => true).pass, false);
  assert.equal(arrowheadMetrics(head, x => x <= 60).pass, false);
  assert.equal(arrowheadMetrics(head, () => true, [{left: 58, right: 80, top: 51, bottom: 68}]).pass, false);
});

test('a missing banner edge fails even when the other tiles are complete', () => {
  const whole = new Uint8Array(64 * 64).fill(1);
  const cropped = whole.slice();
  cropped.fill(0, 48 * 64, 64 * 64);
  assert.equal(missingRestInk(whole, whole, 64, 0, 64).length, 0);
  assert.equal(missingRestInk(cropped, whole, 64, 0, 64).length, 4);
});

test('art balance measures both edges of the actual art region', () => {
  const art = {x: 96, y: 224, width: 1728, height: 756};
  assert.ok(artBalance(art, {x: 250, y: 302, width: 1420, height: 600}).pass);
  assert.ok(!artBalance(art, {x: 250, y: 327, width: 1420, height: 600}).pass);
});

test('small counts must be carried by distinct drawn items', () => {
  const drawings = ['sheet-1', 'sheet-2', 'sheet-3'];
  assert.deepEqual(countedItemsProblems({count: 3, drawings, labels: ['1\u4e07']}), []);
  assert.equal(countedItemsProblems({count: 3, drawings, labels: ['\uff13\u3064']}).length, 1);
  assert.equal(countedItemsProblems({count: 3, drawings: ['sheet-1'], labels: []}).length, 1);
});

test('tree ports fail when a connector leaves the corner of the parent', () => {
  const parts = [{id: 'parent', left: 10, right: 110, top: 0, bottom: 60},
    {id: 'child', left: 0, right: 100, top: 138, bottom: 190}];
  const arrow = {id: 'branch', facing: 'down', points: [{x: 60, y: 60}, {x: 50, y: 138}], targets: ['parent', 'child']};
  const check = arrow => stillGeometry({parts, arrows: [arrow], levels: [['parent'], ['child']]}).problems.facingPorts;
  assert.deepEqual(check(arrow), []);
  assert.equal(check({...arrow, points: [{x: 106, y: 60}, arrow.points[1]]}).length, 1);
});

test('pen audit distinguishes a source corner from a corner introduced by sampling', () => {
  const straight = [{x: 0, y: 0}, {x: 12, y: 0}, {x: 24, y: 0}];
  const jog = [straight[0], {x: 12, y: 10}, straight[2]];
  assert.ok(penPathProblems(jog, straight).some(issue => issue.reason === 'pen adds a sharp corner'));
  assert.deepEqual(penPathProblems(jog, jog), []);
});

test('wipes have a visible midpoint and stop before the next view', () => {
  const views = [{id: 'first', end: 120, rest: 67}, {id: 'second', end: 250, rest: 190}];
  assert.deepEqual(eraseEvents(views, 30), [{id: 'first', start: 97, end: 120, sample: 108}]);
  assert.equal(eraserPixels(Uint8Array.of(71, 125, 146, 255, 254, 248)), 1);
  assert.throws(() => eraseEvents([{...views[0], rest: 115}, views[1]], 30), /leave time/);
  assert.throws(() => eraseEvents([{...views[0], spokenThrough: 110}, views[1]], 30), /narration/);
});

test('a short cue gets silence after its speech without compressing the drawing', () => {
  const cues = [{id: 'first', start: 4, end: 60}, {id: 'next', start: 68, end: 160}];
  const views = [{id: 'first', start: 0, end: 68, cueIndex: 0, naturalFrames: 55, headingFrames: 0},
    {id: 'next', start: 68, end: 165, cueIndex: 1, naturalFrames: 80, headingFrames: 0}];
  const result = planFixedPen(views, cues, 30);
  assert.deepEqual(result.cues, [cues[0], {id: 'next', start: 88, end: 180}]);
  assert.deepEqual(result.pauses, [{after: 'first', at: 60, outputAt: 60, frames: 20}]);
  assert.deepEqual(fixedPenProblems(result.views), []);
  assert.match(fixedPenProblems([{...result.views[0], rest: 44}])[0], /pen speed/);
  assert.match(fixedPenProblems([{...result.views[0], end: 44}]).at(-1), /cuts/);
});

test('a long line remains visible through speech even when drawing finishes early', () => {
  const cues = [{id: 'first', start: 0, end: 120}, {id: 'next', start: 120, end: 200}];
  const views = [{id: 'first', start: 0, end: 120, cueIndex: 0, naturalFrames: 20, headingFrames: 0},
    {id: 'next', start: 120, end: 210, cueIndex: 1, naturalFrames: 55, headingFrames: 0}];
  const {views: result, pauses} = planFixedPen(views, cues, 30);
  assert.equal(result[0].rest, 20);
  assert.equal(eraseEvents(result, 30)[0].start, 120);
  assert.equal(pauses[0].frames, 23);
});

test('preservation evidence applies only to explicitly inherited legacy decisions', () => {
  const ledger = join(__dirname, '../examples/knowledge-graph/approved.json');
  const evidence = Object.fromEntries(require(ledger).decisions.map(item =>
    [item.check, item.legacyBaseline ? 'baseline' : true]));
  assert.doesNotThrow(() => verifyApprovals(ledger, evidence, 'video', {legacy: true, preserved: true}));
  assert.throws(() => verifyApprovals(ledger, evidence, 'video', {legacy: true}), /headings/);
  assert.throws(() => verifyApprovals(ledger, {...evidence, pen: 'baseline'}, 'video',
    {legacy: true, preserved: true}), /pen/);
});
