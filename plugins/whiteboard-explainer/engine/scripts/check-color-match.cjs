// Compare each reference hue separately so a large colored region cannot hide a missing small one.
function colorMatch(actual, reference, width, top, bottom) {
  const hues = new Map();
  for (let i = width * top * 3; i < width * bottom * 3; i += 3) {
    const [r, g, b] = reference.subarray(i, i + 3);
    const rg = r - g, bg = b - g;
    if (Math.max(r, g, b) - Math.min(r, g, b) < 18) continue;
    const hue = Math.floor((Math.atan2(bg, rg) + Math.PI) / (Math.PI / 4));
    const counts = hues.get(hue) ?? {total: 0, matched: 0};
    counts.total++;
    const ar = actual[i] - actual[i + 1], ab = actual[i + 2] - actual[i + 1];
    if (Math.hypot(ar - rg, ab - bg) <= 12 + .6 * Math.hypot(rg, bg)) counts.matched++;
    hues.set(hue, counts);
  }
  const coverage = [...hues.values()].filter(({total}) => total >= 16).map(({total, matched}) => matched / total);
  return coverage.length ? Math.min(...coverage) : 1;
}

module.exports = {colorMatch};
