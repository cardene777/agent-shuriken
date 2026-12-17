const sameCamera = (a, b) => ['x', 'y', 'width', 'height'].every(key => a[key] === b[key]);
const touches = (a, b, pad) => a.x - pad < b.x + b.width && b.x < a.x + a.width + pad &&
  a.y - pad < b.y + b.height && b.y < a.y + a.height + pad;

function traceBounds({points, width}) {
  const left = Math.min(...points.map(point => point.x)), top = Math.min(...points.map(point => point.y));
  return {x: left - width / 2, y: top - width / 2,
    width: Math.max(...points.map(point => point.x)) - left + width,
    height: Math.max(...points.map(point => point.y)) - top + width};
}

function pageCameraProblems(stops, ink) {
  const byPage = new Map();
  const problems = [];
  for (const stop of stops) {
    if (['compare', 'overview'].includes(stop.mode)) continue;
    const previous = byPage.get(stop.area);
    if (previous && !sameCamera(previous, stop.camera)) {
      problems.push({id: stop.id, page: stop.area, kind: 'camera changes within page'});
      continue;
    }
    if (previous) continue;
    byPage.set(stop.area, stop.camera);
    for (const [id, item] of Object.entries(ink)) {
      if (item.area === stop.area || item.role === 'enclosure') continue;
      const {anchor, heading, bounds} = item;
      const extent = heading ? {x: anchor.x - .56 * heading.width, y: anchor.y - 45,
        width: 1.12 * heading.width, height: 105} : bounds;
      const extents = extent ? [extent] : [
        ...(item.text ?? []).map(text => text.bounds), ...(item.traces ?? []).map(traceBounds), ...(item.untraced ?? []),
      ];
      if (extents.some(box => touches(stop.camera, box, 16))) {
        problems.push({id: stop.id, page: stop.area, kind: 'foreign ink inside camera gutter', ink: id});
      }
    }
  }
  return problems;
}

module.exports = {pageCameraProblems, sameCamera};
