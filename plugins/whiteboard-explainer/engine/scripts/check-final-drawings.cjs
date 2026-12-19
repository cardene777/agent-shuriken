const {createHash} = require('node:crypto');
const {join} = require('node:path');
const {rgbFrame} = require('./check-presentation.cjs');

function finalDrawingRests(rests) {
  return [...new Map(rests.map(rest => [rest.part, rest])).values()];
}

function verifyFinalDrawings(folder, rests, expected, frame = rgbFrame, revised = []) {
  const finals = finalDrawingRests(rests);
  if (!expected || Object.keys(expected).length !== finals.length) {
    throw new Error('Approved final drawing list does not cover every part');
  }
  if (revised.some(part => !finals.some(rest => rest.part === part))) {
    throw new Error('Revised part is absent from the proof');
  }
  const untouched = finals.filter(rest => !revised.includes(rest.part));
  for (const {id} of untouched) {
    const hash = createHash('sha256').update(frame(join(folder, id + '.png'))).digest('hex');
    if (expected[id] !== hash) throw new Error('Settled drawing differs from its approved final frame: ' + id);
  }
  return untouched.length;
}

module.exports = {finalDrawingRests, verifyFinalDrawings};
