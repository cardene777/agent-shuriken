const test = require('node:test');
const assert = require('node:assert/strict');
const {pageArtworkProblems, pageTitleMetrics} = require('../engine/scripts/page-artwork.cjs');
const {freeDrawingProblems} = require('../engine/scripts/free-drawing-artwork.cjs');

const bounds = (x, y, width, height) => ({x, y, width, height});
test('label ink is checked against artwork belonging to other elements', () => {
  const ink = {
    stack: {artwork: [bounds(100, 100, 80, 50)], text: []},
    label: {text: [{text: '発見したと判断', bounds: bounds(50, 90, 75, 20)}], requires: ['stack']},
  };
  assert.match(pageArtworkProblems(ink, ['stack', 'label'], ['stack']).join(), /label .* overlaps artwork stack/);
  ink.label.text[0].bounds.y = 78;
  assert.deepEqual(pageArtworkProblems(ink, ['stack', 'label'], ['stack']), []);
});

test('raw strokes and detached pieces fail, even beside a valid main group', () => {
  const ink = {
    sentence: {artwork: [], text: [{text: '発見した', bounds: bounds(100, 100, 40, 20)}]},
    stack: {artwork: [bounds(0, 0, 20, 20)], text: []},
    stroke: {text: []},
  };
  assert.deepEqual(pageArtworkProblems(ink, Object.keys(ink), ['sentence']), [
    'stroke: stroke has no owning part or endpoints',
    'stack: disconnected from the main group',
    'stroke: disconnected from the main group',
  ]);
  ink.stroke.requires = ['sentence', 'stack'];
  assert.deepEqual(pageArtworkProblems(ink, Object.keys(ink), ['sentence']), []);
  assert.match(pageArtworkProblems(ink, ['sentence', 'stroke'], ['sentence']).join(), /attachment not visible \(stack\)/);
});

test('free drawings reject disconnected parts, remote attachments and stray strokes inside a part', () => {
  const piece = (id, x) => ({id, box: bounds(x, 0, 20, 20)});
  const table = {id: 'table', bounds: [piece('outline', 0)], attachesTo: []};
  const source = {id: 'source', bounds: [piece('paper', 200)], attachesTo: []};

  assert.deepEqual(freeDrawingProblems([table, source]), ['source: disconnected from the main group']);
  source.attachesTo = ['table'];
  assert.deepEqual(freeDrawingProblems([table, source]), ['source: ink is too far from its attachment (table)']);
  source.bounds = [piece('paper', 52), piece('stray', 300)];
  assert.deepEqual(freeDrawingProblems([table, source]), ['source: detached ink (stray)']);
  source.bounds.pop();
  assert.deepEqual(freeDrawingProblems([table, source]), []);
});

test('relation labels need 24 rendered pixels from the painted stroke bounds', () => {
  const ink = {
    stack: {artwork: [bounds(106, 0, 60, 40)], portBounds: bounds(140, 0, 30, 40), text: []},
    caption: {text: [{text: '発見したと判断', bounds: bounds(0, 0, 80, 35)}],
      relationLabel: true, requires: ['stack']},
  };
  assert.deepEqual(pageArtworkProblems(ink, ['stack', 'caption'], ['stack']), []);
  assert.match(pageArtworkProblems(ink, ['stack', 'caption'], ['stack'], {scale: .9}).join(),
    /less than 24 px clearance/);
});

test('leaders use their drawn path length and cannot cross an underline or letters', () => {
  const point = (x, y) => ({x, y});
  const ink = {
    quote: {artwork: [], text: [{text: '発見した', bounds: bounds(25, 15, 45, 15)}],
      traces: [{width: 5, points: [point(0, 38), point(100, 38)]}]},
    note: {artwork: [], text: []},
    leader: {text: [], leader: true, requires: ['quote', 'note'],
      traces: [{width: 5, points: [point(41, 10), point(40, 65), point(100, 100), point(60, 110)]}]},
  };
  const audit = () => pageArtworkProblems(ink, Object.keys(ink), ['quote']);
  assert.deepEqual(audit(), ['leader: leader exceeds 120 px at reading zoom', 'leader: leader crosses quote']);
  ink.leader.traces[0].points = [point(50, 49), point(50, 102)];
  assert.deepEqual(audit(), []);
  ink.leader.traces[0].points = [point(60, 30), point(60, 100)];
  assert.deepEqual(audit(), ['leader: leader crosses quote']);
});

test('matching cards require equal size, spacing and visible gaps to their captions', () => {
  const row = [['nell', 'nell-label'], ['vault', 'vault-label'], ['deepdive', 'deepdive-label']];
  const ink = Object.fromEntries(row.flatMap(([card, label], i) => [
    [card, {cardKind: 'paper', artwork: [], text: [], bounds: bounds(i * 150, 0, 100, 50), anchor: {x: 50 + i * 150, y: 25}}],
    [label, {text: [{text: label, bounds: bounds(i * 150, 80, 100, 20)}], bounds: bounds(i * 150, 80, 100, 20),
      anchor: {x: 50 + i * 150, y: 90}, requires: [card]}],
  ]));
  const audit = () => pageArtworkProblems(ink, Object.keys(ink), row.map(([card]) => card), {cardRows: [row]});
  assert.deepEqual(audit(), []);
  ink.deepdive.cardKind = 'robot';
  ink['nell-label'].bounds.y = 51;
  assert.deepEqual(audit(), [
    'nell: caption needs 24 px below the card and must be centered under it',
    'deepdive: card kind, size, alignment or spacing differs from the row',
    'nell: card caption gaps differ',
  ]);
});

test('rendered titles need both centered glyphs and an underline', () => {
  const width = 200, height = 160, color = [81, 71, 186];
  const pixels = Buffer.alloc(width * height * 3, 255);
  const paint = (x0, x1, y0, y1) => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      pixels.set(color, (y * width + x) * 3);
    }
  };
  paint(60, 120, 62, 87);
  assert.equal(pageTitleMetrics(pixels, width, height, 80, 1, 60, 180, color).problems.length, 2);
  paint(120, 140, 62, 87);
  paint(60, 140, 124, 129);
  assert.deepEqual(pageTitleMetrics(pixels, width, height, 80, 1, 60, 180, color).problems, []);
});
