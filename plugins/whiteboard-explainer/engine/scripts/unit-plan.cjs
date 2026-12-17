const {frameRegions} = require('../src/videos/whiteboard/board/compositionLayout.cjs');
const {densityProblems} = require('./page-density.cjs');

function pageThreadProblems(unit, pages = unit.pageThreads) {
  const points = new Map(unit.points?.map(point => [point.id, point]));
  const cuePoints = new Map();
  const problems = [];
  for (const point of points.values()) {
    if (!point.statement?.trim() || !point.cues?.length) problems.push('point needs a statement and cue references');
    for (const cue of point.cues ?? []) {
      if (cuePoints.has(cue)) problems.push('cue assigned to multiple points: ' + cue);
      cuePoints.set(cue, point.id);
    }
  }
  if (!points.size || cuePoints.size !== unit.cues.length || unit.cues.some(cue => !cuePoints.has(cue))) {
    problems.push('points must cover the unit cues exactly');
  }
  if (!pages?.length) return [...problems, 'pages must declare one point each'];
  const shown = new Set(), drawn = new Set();
  for (const page of pages) {
    if (!page.point || !points.has(page.point) || !page.elements?.length) {
      problems.push('page needs one point and referenced elements');
      continue;
    }
    shown.add(page.point);
    for (const element of page.elements) {
      if (!element.id || drawn.has(element.id) || cuePoints.get(element.cue) !== page.point) {
        problems.push('element outside the page point: ' + element.id);
      }
      drawn.add(element.id);
    }
  }
  if ([...points.keys()].some(id => !shown.has(id))) problems.push('separately explained point needs its own page');
  return problems;
}

function planEvidence({expectedCues, units, chapterPullback, requireDensity = false, requireThreads = false}) {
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
      if (unit.points?.length === unit.pages) return unit.pageFits?.length === unit.pages && unit.pageFits.every(fits);
      // Every smaller count was tried, including one page. Keep the failed
      // measurements so a split can be compared with the attempt that caused it.
      const attempts = [[unit.fit], ...(unit.smallerAttempts ?? [])];
      return attempts.length === unit.pages - 1 && attempts.every((a, i) =>
        a.length === i + 1 && a.every(Boolean) &&
        (a.some(fit => !fits(fit)) || (unit.points?.length ?? 0) > i + 1)) &&
        unit.pageFits?.length === unit.pages && unit.pageFits.every(fits);
    });
  const unitRedraws = units.every(unit => unit.redraws.every(redraw => unit.cues.includes(redraw.cue) &&
    redraw.page >= 1 && redraw.page <= unit.pages && redraw.erase?.length > 0 && redraw.replacement?.length > 0 &&
    redraw.camera === 'still-until-replaced'));
  const unitPullbacks = units.every(unit => unit.pages === 1 ? !unit.pullback.length
    : JSON.stringify(unit.pullback) === JSON.stringify(Array.from({length: unit.pages}, (_, i) => i + 1))) &&
    (chapterPullback === null || Boolean(chapterPullback?.explains?.trim()));
  const result = {unitPageFit, unitRedraws, unitPullbacks};
  if (requireThreads || units.some(unit => unit.pageThreads)) {
    result.unitPageThreads = units.every(unit =>
      unit.pageThreads?.length === unit.pages && !pageThreadProblems(unit).length);
  }
  return result;
}

module.exports = {planEvidence, pageThreadProblems};
