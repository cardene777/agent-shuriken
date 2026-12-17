const test = require('node:test');
const assert = require('node:assert/strict');
const {pageArtworkProblems, pageTitleMetrics} = require('../engine/scripts/page-artwork.cjs');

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
