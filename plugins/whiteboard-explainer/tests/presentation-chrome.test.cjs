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

test('one rendered caption line keeps the shared ink height, padding, contrast and bottom margin', () => {
  const frame = canvas();
  paint(frame, 460, captionRegion.y, 1000, captionRegion.height, [104, 116, 124]);
  paint(frame, 492, captionRegion.y + Math.floor(style.padY), 936, style.glyphHeight, [255, 255, 255]);
  paint(frame, 5, captionRegion.y, 3, 70, [104, 116, 124]);
  paint(frame, 500, captionRegion.y - 38, 400, 4, [104, 116, 124]);
  const measured = captionMetrics(frame);
  assert.equal(measured.count, 1);
  assert.equal(measured.padding, 32);
  assert.deepEqual(captionProblems(measured), []);
  assert.match(captionProblems({...measured, padding: 35})[0], /padding/);
  assert.equal(measured.padTop, 13);
  assert.equal(measured.padBottom, 14);
  assert.match(captionProblems({...measured, count: 2})[0], /one line/);
  assert.match(captionProblems({...measured, lines: [{height: 39, width: 936}]})[0], /glyph height/);
  assert.match(captionProblems({...measured, contrast: 4.49})[0], /4.5/);
  assert.match(captionProblems({...measured, lines: [{height: 33, width: 1665}]})[0], /1664/);
  paint(frame, 460, captionRegion.y, 1000, 2, [255, 255, 255]);
  assert.deepEqual(captionProblems(captionMetrics(frame)), []);
  paint(frame, 492, captionRegion.y + 27, 936, 4, [104, 116, 124]);
  assert.equal(captionMetrics(frame).count, 2);
  assert.match(captionProblems(captionMetrics(frame))[0], /one line/);
});

test('captions share one scale and an oversize cue is rejected without wrapping', () => {
  const measure = text => ({left: 0, right: [...text].length * 80, ascent: 36, descent: 5});
  const text = '最初の質問に戻ります。次に文書を順番に読みます。';
  const result = captionLayout(text, measure);
  assert.deepEqual(result.lines.map(line => line.text), [text]);
  const short = captionLayout('文書を読みます。', measure);
  assert.equal(short.y + short.height, result.y + result.height);
  assert.equal(short.lines.length, 1);
  assert.equal(result.lines[0].scale, short.lines[0].scale);
  assert.throws(() => captionLayout(text.repeat(2), measure), /one-line caption/);
  assert.throws(() => captionLayout('前の行\n次の行', measure), /one-line caption/);
  const longestAt48 = 2079.9604058265686;
  assert.ok(longestAt48 * result.lines[0].scale <= 1664);
  assert.ok(longestAt48 * (style.glyphHeight + 1) / style.referenceInkHeight > 1664);
});
