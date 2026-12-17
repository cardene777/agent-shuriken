const test = require('node:test');
const assert = require('node:assert/strict');
const {boardFont, boardContrast, minimumBoardContrast} = require('../engine/src/videos/styles-v2/board-typography.cjs');

test('board lettering uses the original system Gothic and measures contrast without recoloring', () => {
  assert.equal(boardFont, 'system-ui, sans-serif');
  assert.ok(boardContrast('#617579', '#fffef8') >= minimumBoardContrast);
  assert.ok(boardContrast('#999999', '#fffef8') < minimumBoardContrast);
});
