const {pageArtworkProblems, rectGap} = require('./page-artwork.cjs');

const attachmentGap = 84;
const near = (a, b) => rectGap(a, b) <= attachmentGap;

function freeDrawingProblems(parts) {
  const ids = parts.map(part => part.id);
  if (!ids.length || new Set(ids).size !== ids.length) return ['missing or repeated drawing part'];

  const ink = Object.fromEntries(parts.map(({id, bounds, attachesTo}) =>
    [id, {artwork: bounds.map(piece => piece.box), text: [], requires: attachesTo}]));
  const problems = pageArtworkProblems(ink, ids, [ids[0]]);
  for (const {id, bounds, attachesTo} of parts) {
    if (!bounds.length) problems.push(id + ': part owns no ink');
    const remaining = new Set(bounds.slice(1));
    const pending = bounds.slice(0, 1);
    while (pending.length) {
      const from = pending.pop();
      for (const piece of remaining) {
        if (near(from.box, piece.box)) {
          remaining.delete(piece);
          pending.push(piece);
        }
      }
    }
    for (const piece of remaining) problems.push(id + ': detached ink (' + piece.id + ')');
    for (const target of attachesTo) {
      if (!Object.hasOwn(ink, target)) continue;
      const nearby = bounds.some(piece => ink[target].artwork.some(subject => near(piece.box, subject)));
      if (!nearby) problems.push(id + ': ink is too far from its attachment (' + target + ')');
    }
  }
  return problems;
}

module.exports = {freeDrawingProblems};
