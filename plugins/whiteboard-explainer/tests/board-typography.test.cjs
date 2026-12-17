const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {boardFont, boardContrast, boardTextInk} = require('../engine/src/videos/styles-v2/board-typography.cjs');

test('board lettering uses bundled regular Yomogi and preserves readable type colors', () => {
  const assets = join(__dirname, '../engine/public');
  assert.equal(boardFont.family, 'Yomogi');
  assert.equal(boardFont.weight, 400);
  assert.ok(boardFont.sizeScale > 1);
  assert.equal(readFileSync(join(assets, boardFont.asset)).readUInt32BE(), 0x00010000);
  assert.match(readFileSync(join(assets, 'fonts/Yomogi-OFL.txt'), 'utf8'), /SIL OPEN FONT LICENSE Version 1\.1/u);
  assert.equal(boardTextInk('#273940'), '#273940');
  for (const color of ['#9c6a4e', '#5b52e0', '#6c8e84', '#999999']) {
    assert.ok(boardContrast(boardTextInk(color), boardFont.darkestBoard) >= 4.5);
  }
});
