const {createHash} = require('node:crypto');
const {join} = require('node:path');
const {rgbFrame} = require('./check-presentation.cjs');

function finalDrawingRests(rests) {
  return [...new Map(rests.map(rest => [rest.part, rest])).values()];
}

function verifyFinalDrawings(folder, rests, expected, frame = rgbFrame) {
  const finals = finalDrawingRests(rests);
  if (!expected || Object.keys(expected).length !== finals.length) {
    throw new Error('Approved final drawing list does not cover every part');
  }
  for (const {id} of finals) {
    const hash = createHash('sha256').update(frame(join(folder, id + '.png'))).digest('hex');
    if (expected[id] !== hash) throw new Error('Settled drawing differs from its approved final frame: ' + id);
  }
  return finals.length;
}

module.exports = {finalDrawingRests, verifyFinalDrawings};
