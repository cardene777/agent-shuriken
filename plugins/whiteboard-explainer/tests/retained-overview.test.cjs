const assert = require('node:assert/strict');
const test = require('node:test');
const {overviewEndFrame, overviewHoldProblems, overviewFrameDiff, overviewFrameProblems} =
  require('../engine/scripts/retained-overview.cjs');

test('the complete overview outlasts both the drawing and the closing speech', () => {
  assert.equal(overviewEndFrame(300, 280, 30), 390);
  assert.equal(overviewEndFrame(300, 385, 30), 415);
  assert.match(overviewHoldProblems({rest: 300, end: 303}, 280, 303, 30).join(), /less than 2.5 seconds/);
  assert.match(overviewHoldProblems({rest: 300, end: 390}, 385, 390, 30).join(), /one second after closing speech/);
  assert.match(overviewHoldProblems({rest: 300, end: 390}, 350, 389, 30).join(), /last decoded video frame/);
  assert.deepEqual(overviewHoldProblems({rest: 300, end: 390}, 350, 390, 30), []);
});

test('a late unfinished enclosure fails even when the overall board bounds match', () => {
  const width = 192, height = 128;
  const incomplete = Buffer.alloc(width * height * 3, 255);
  for (let y = 15; y < 107; y++) {
    for (const x of [12, 172]) incomplete.fill(30, (y * width + x) * 3, (y * width + x + 1) * 3);
  }
  const whole = Buffer.from(incomplete);
  for (let y = 72; y < 105; y++) whole.fill(30, (y * width + 100) * 3, (y * width + 101) * 3);
  assert.match(overviewFrameProblems(overviewFrameDiff(whole, incomplete, width, height)).join(), /ink differs/);
  assert.deepEqual(overviewFrameProblems(overviewFrameDiff(whole, whole, width, height)), []);
});

test('the pen check rejects a marker on otherwise complete ink', () => {
  const width = 128, height = 64;
  const whole = Buffer.alloc(width * height * 3, 255);
  const rendered = Buffer.from(whole);
  for (let x = 47; x < 56; x++) rendered.set([52, 141, 131], (44 * width + x) * 3);
  assert.deepEqual(overviewFrameProblems(overviewFrameDiff(whole, rendered, width, height)),
    ['pen present on the completed whole board']);
});
