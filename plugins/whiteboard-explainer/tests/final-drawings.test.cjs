const test = require('node:test');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {basename} = require('node:path');
const {verifyFinalDrawings} = require('../engine/scripts/check-final-drawings.cjs');

test('every part matches its approved final image, without freezing intermediate frames', () => {
  const rests = [{part: 0, id: 'first-draft'}, {part: 0, id: 'first-final'}, {part: 1, id: 'second-final'}];
  const digest = frame => createHash('sha256').update(frame).digest('hex');
  const pixels = file => Buffer.from(basename(file));
  const expected = {'first-final': digest('first-final.png'), 'second-final': digest('second-final.png')};
  assert.equal(verifyFinalDrawings('/proof', rests, expected, pixels), 2);
  assert.throws(() => verifyFinalDrawings('/proof', rests, expected, file =>
    basename(file) === 'second-final.png' ? Buffer.from('changed') : pixels(file)), /second-final/u);
  const revised = file => basename(file) === 'second-final.png' ? Buffer.from('changed') : pixels(file);
  assert.equal(verifyFinalDrawings('/proof', rests, expected, revised, [1]), 1);
  assert.throws(() => verifyFinalDrawings('/proof', rests, expected, revised, [0]), /second-final/u);
  assert.throws(() => verifyFinalDrawings('/proof', rests, expected, revised, [2]), /absent/u);
  assert.throws(() => verifyFinalDrawings('/proof', rests, {'first-final': expected['first-final']}, pixels), /every part/u);
});
