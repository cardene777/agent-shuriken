const {frameRegions} = require('../src/videos/whiteboard/board/compositionLayout.cjs');
const {densityProblems} = require('./page-density.cjs');

function planEvidence({expectedCues, units, chapterPullback, requireDensity = false}) {
  const {art} = frameRegions();
  const fits = fit => !!fit &&
    [fit.width, fit.height, fit.body, fit.gap].every(Number.isFinite) &&
    fit.width > 0 && fit.width <= art.width && fit.height > 0 && fit.height <= art.height &&
    fit.body >= 48 && fit.gap >= 48 &&
    (fit.density ? densityProblems(fit.density).length === 0 : !requireDensity);
  const unitPageFit = units.length > 0 && new Set(expectedCues).size === expectedCues.length &&
    JSON.stringify(units.flatMap(unit => unit.cues)) === JSON.stringify(expectedCues) &&
    units.every(unit => {
      if (!Number.isInteger(unit.pages) || unit.pages < 1 || !unit.cues.length) return false;
      if (unit.pages === 1) return fits(unit.fit);
      // Every smaller count was tried, including one page. Keep the failed
      // measurements so a split can be compared with the attempt that caused it.
      const attempts = [[unit.fit], ...(unit.smallerAttempts ?? [])];
      return attempts.length === unit.pages - 1 && attempts.every((a, i) =>
        a.length === i + 1 && a.every(Boolean) && a.some(fit => !fits(fit))) &&
        unit.pageFits?.length === unit.pages && unit.pageFits.every(fits);
    });
  const unitRedraws = units.every(unit => unit.redraws.every(redraw => unit.cues.includes(redraw.cue) &&
    redraw.page >= 1 && redraw.page <= unit.pages && redraw.erase?.length > 0 && redraw.replacement?.length > 0 &&
    redraw.camera === 'still-until-replaced'));
  const unitPullbacks = units.every(unit => unit.pages === 1 ? !unit.pullback.length
    : JSON.stringify(unit.pullback) === JSON.stringify(Array.from({length: unit.pages}, (_, i) => i + 1))) &&
    (chapterPullback === null || Boolean(chapterPullback?.explains?.trim()));
  return {unitPageFit, unitRedraws, unitPullbacks};
}

module.exports = {planEvidence};
