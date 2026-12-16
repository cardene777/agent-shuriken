const assert = require('node:assert/strict');
const test = require('node:test');
const {captionMetrics, headingMetrics, presentationPixels, presentationProblems} = require('../engine/scripts/check-presentation.cjs');

const canvas = () => Buffer.alloc(1920 * 1080 * 3, 255);
function paint(frame, x, y, width, height, rgb) {
  for (let row = y; row < y + height; row++) for (let col = x; col < x + width; col++) {
    frame.set(rgb, 3 * (1920 * row + col));
  }
}

test('a rendered chapter needs the approved title as well as opening metadata', () => {
  const expectedOpening = {number: 'Chapter 2', title: 'Patterns'};
  assert.deepEqual(presentationProblems({expectedOpening, opening: expectedOpening}), []);
  for (const opening of [null, {...expectedOpening, title: 'Graphs'}]) {
    assert.match(presentationProblems({expectedOpening, opening})[0], /opening title card/);
  }
});

test('the scene heading needs both purple text and a visible underline', () => {
  const frame = canvas();
  paint(frame, 700, 136, 520, 56, [81, 71, 186]);
  assert.match(presentationProblems({expectedHeading: true, still: presentationPixels(frame)})[0], /heading or underline/);
  paint(frame, 685, 205, 552, 13, [81, 71, 186]);
  assert.deepEqual(presentationProblems({expectedHeading: true, still: presentationPixels(frame)}), []);
});

test('heading placement compares glyphs separately from the underline', () => {
  const reference = {centerX: 963, top: 136, glyphHeight: 56};
  const underline = {x: 685, y: 205, width: 552, height: 13};
  const heading = {x: 713, y: 136, width: 500, height: 56};
  const check = heading => presentationProblems({expectedHeading: true, headingReference: reference,
    still: {heading, underline}});
  assert.deepEqual(headingMetrics(heading), reference);
  assert.deepEqual(check({...heading, x: 715, y: 138, height: 54}), []);
  for (const drift of [{x: 716}, {y: 133}, {height: 59}]) {
    assert.match(check({...heading, ...drift})[0], /differs from chapter 1 by more than 2 px/);
  }
});

test('body ink cannot precede the drawing, and drawing samples must show a pen', () => {
  const frame = canvas();
  assert.deepEqual(presentationProblems({start: presentationPixels(frame)}), []);
  paint(frame, 450, 350, 200, 6, [41, 49, 52]);
  assert.deepEqual(presentationProblems({start: presentationPixels(frame), drawing: presentationPixels(frame)}),
    ['View starts with visible body ink', 'No visible pen while the view is drawn']);
  paint(frame, 646, 347, 16, 12, [52, 141, 131]);
  assert.deepEqual(presentationProblems({drawing: presentationPixels(frame)}), []);
});

test('the caption must match the reference band and glyph metrics to one pixel', () => {
  const frame = canvas();
  paint(frame, 60, 976, 1800, 64, [83, 97, 103]);
  paint(frame, 500, 992, 920, 34, [255, 255, 249]);
  const reference = captionMetrics(frame);
  assert.deepEqual(reference, {x: 60, y: 976, width: 1800, height: 64, textY: 992, textHeight: 34});
  assert.deepEqual(presentationProblems({reference, caption: {...reference, textHeight: 33}}), []);
  assert.match(presentationProblems({reference, caption: {...reference, textHeight: 32}})[0], /more than 1 px/);
  assert.match(presentationProblems({reference, caption: {...reference, y: 978}})[0], /more than 1 px/);
});
