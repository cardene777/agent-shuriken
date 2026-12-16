const assert = require('node:assert/strict');
const test = require('node:test');
const {captionMetrics, captionProblems, headingMetrics, presentationPixels, presentationProblems} = require('../engine/scripts/check-presentation.cjs');
const {captionLayout, captionRegion} = require('../engine/src/videos/whiteboard/board/captionLayout.cjs');
const {caption: style} = require('../engine/src/videos/whiteboard/board/presentation-layout.json');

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

test('two rendered caption lines keep the ink height, padding, contrast and bottom margin', () => {
  const frame = canvas();
  paint(frame, 460, captionRegion.y, 1000, captionRegion.height, [104, 116, 124]);
  paint(frame, 492, captionRegion.y + style.padY, 936, 41, [255, 255, 255]);
  paint(frame, 660, captionRegion.y + style.padY + style.linePitch, 600, 41, [255, 255, 255]);
  paint(frame, 5, captionRegion.y, 3, 107, [104, 116, 124]);
  const measured = captionMetrics(frame);
  assert.equal(measured.count, 2);
  assert.equal(measured.padding, 32);
  assert.deepEqual(captionProblems(measured), []);
  assert.match(captionProblems({...measured, padding: 35})[0], /padding/);
  assert.match(captionProblems({...measured, count: 3})[0], /two/);
  assert.match(captionProblems({...measured, lines: [{height: 39, width: 936}]})[0], /glyph height/);
  assert.match(captionProblems({...measured, contrast: 4.49})[0], /4.5/);
  assert.match(captionProblems({...measured, lines: [{height: 41, width: 1502}]})[0], /1500/);
});

test('caption wrapping preserves Japanese phrasing and the exact cue text', () => {
  const measure = text => ({left: 0, right: [...text].length * 80, ascent: 36, descent: 5});
  const text = '最初の質問に戻ります。次に文書を順番に読みます。';
  const result = captionLayout(text, measure);
  assert.deepEqual(result.lines.map(line => line.text), ['最初の質問に戻ります。', '次に文書を順番に読みます。']);
  assert.equal(result.lines.map(line => line.text).join(''), text);
  const short = captionLayout('文書を読みます。', measure);
  assert.equal(short.y + short.height, result.y + result.height);
  assert.equal(short.lines.length, 1);
  assert.throws(() => captionLayout('unbreakableword'.repeat(5), measure), /cannot fit/);
});
