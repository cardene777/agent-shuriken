const test = require('node:test');
const assert = require('node:assert/strict');
const {arrowDesignProblems, arrowWings, measureDrawnArrow, drawnArrowProblems} = require('../engine/src/videos/whiteboard/board/arrowDesign.cjs');

test('reading-view arrow length comes from the visible shaft at the final camera scale', () => {
  const shaft = [{x: 0, y: 100}, {x: 220, y: 100}];
  const camera = {x: 40, y: 0, width: 3840, height: 2160};
  const reading = measureDrawnArrow(shaft, {x: 0, y: 0}, camera);
  assert.equal(reading.boardLength, 220);
  assert.equal(reading.length, 90);
  assert.match(drawnArrowProblems('straight', reading).join(), /120 px at reading zoom/);
  const close = measureDrawnArrow(shaft, {x: 50, y: 0}, {...camera, width: 1920});
  assert.equal(close.length, 220);
  assert.deepEqual(drawnArrowProblems('straight', close), []);
});

test('an elbow needs room for both legs even when the total shaft is long enough', () => {
  const camera = {x: 0, y: 0, width: 1920, height: 1080};
  const measure = x => measureDrawnArrow([{x: 50, y: 100}, {x, y: 100}, {x: x + 20, y: 120}, {x: x + 20, y: 300}],
    {x: 0, y: 0}, camera);
  assert.match(drawnArrowProblems('elbow', measure(100)).join(), /short leg/);
  assert.deepEqual(drawnArrowProblems('elbow', measure(175)), []);
});

test('a return arrow cannot cross an example placed beneath its loop', () => {
  const route = {id: 'return', kind: 'loop', samples: [{x: 400, y: 180}, {x: 290, y: 189}, {x: 160, y: 180}],
    width: 7, length: 241, wings: []};
  assert.match(arrowDesignProblems([route], [{id: 'example', x: 287, y: 218, w: 130, h: 65}], []).join(),
    /ink enters a box/);
  assert.deepEqual(arrowDesignProblems([route], [{id: 'example', x: 287, y: 237, w: 130, h: 65}], []), []);
});
const {brushSides, brushSeries, compareBrush} = require('../engine/src/videos/whiteboard/board/brushProfile.cjs');
const {narratedPreview, planBoard, previewFrames} = require('../engine/src/videos/whiteboard/board/accumulatingBoard.cjs');

const samples = [13, 60, 100, 150, 187].map(x => ({x, y: 0}));
const boxes = [{id: 'a', x: -30, y: 0, w: 60, h: 90}, {id: 'b', x: 230, y: 0, w: 60, h: 90}];
const route = {id: 'link', width: 7, length: 174, kind: 'straight', source: 'a', target: 'b', samples,
  wings: arrowWings(samples.at(-1), {x: 1, y: 0})};

test('arrow audit rejects stubs, style drift, collapsed or rotated heads, clipping and near labels', () => {
  assert.deepEqual(arrowDesignProblems([route], boxes, []), []);
  const wrong = {...route, length: 40, width: 5, wings: [{x: 182, y: 1}, {x: 183, y: -3}]};
  assert.match(arrowDesignProblems([wrong], boxes, []).join(), /120.*width.*wing/);
  const turned = {...route, wings: arrowWings(samples.at(-1), {x: 0, y: 1})};
  assert.match(arrowDesignProblems([turned], boxes, []).join(), /tangent/);
  assert.match(arrowDesignProblems([route], [boxes[0], {...boxes[1], x: 222}], [{x: 100, y: 30, w: 80, h: 40}]).join(), /clearance.*label/);
});

test('arrow audit rejects path crossings and permits a declared fan junction', () => {
  const from = {x: 100, y: -130}, cross = {x: 100, y: 0}, to = {x: 100, y: 130};
  const across = {id: 'across', width: 7, length: 260, kind: 'straight', samples: [from, cross, to], wings: []};
  assert.match(arrowDesignProblems([route, across], boxes, []).join(), /crossing/);
  const trunk = {...across, samples: [from, cross], length: 130, kind: 'fan'};
  const branch = {...route, source: undefined, samples: [cross, {x: 145, y: 30}, {x: 187, y: 65}],
    target: undefined, wings: [], length: 130, kind: 'fan'};
  assert.deepEqual(arrowDesignProblems([trunk, branch], [], [], [cross]), []);
});

test('the rounded edges of box and arrow traces have the same roughness and width variation', () => {
  const outline = Array.from({length: 260}, (_, i) => ({x: i * 3, y: 0}));
  const points = outline.slice(0, 101);
  const boxInk = brushSeries(outline, brushSides(outline, 7));
  assert.deepEqual(compareBrush(brushSeries(points, brushSides(points, 7)), [boxInk]).problems, []);
  const wing = points.slice(0, 10);
  assert.deepEqual(compareBrush(brushSeries(wing, brushSides(wing, 7, 7)), [boxInk]).problems, []);
  const smooth = [-1, 1].map(side => points.map(({x}) => ({x, y: side * 3.5})));
  assert.deepEqual(compareBrush(brushSeries(points, smooth), [boxInk]).problems, [
    'deviationPer100 differs from the box outline', 'widthVariance differs from the box outline',
  ]);
});

test('silent preview preserves narration gaps and extends a cue that needs more pen time', () => {
  const timings = narratedPreview([{id: 'a', start: 0, end: 40}, {id: 'b', start: 60, end: 90}], 30, ['a', 'b'], 24);
  assert.deepEqual(timings, {a: 48, b: 24});
  const stops = planBoard({base: {x: 0, y: 0}}, {}, [
    {id: 'a', area: 'base', mode: 'read'}, {id: 'b', area: 'base', mode: 'read'},
  ]);
  const frames = previewFrames(stops, stop => stop.id === 'a' ? 12 : 28, 2, timings);
  assert.equal(frames.filter(frame => frame.i === 0).length, 48);
  assert.equal(frames.filter(frame => frame.i === 1).length, 29);
  assert.equal(frames.at(-1).progress, 1);
});
