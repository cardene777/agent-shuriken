function pageArtworkProblems(ink, active, mainGroup) {
  const visible = new Set(active);
  const connections = new Map(active.map(id => [id, new Set()]));
  const problems = [];
  const join = (a, b) => {
    connections.get(a).add(b);
    connections.get(b).add(a);
  };
  const group = mainGroup.filter(id => visible.has(id));
  for (const id of group.slice(1)) join(group[0], id);
  for (const id of active) {
    const element = ink[id];
    for (const endpoint of element.requires ?? []) {
      if (!visible.has(endpoint)) problems.push(id + ': attachment not visible (' + endpoint + ')');
      else join(id, endpoint);
    }
    if (!element.heading && !element.artwork && !element.text.length && !element.requires?.length) {
      problems.push(id + ': stroke has no owning part or endpoints');
    }
    for (const label of (element.heading ? [] : element.text)) {
      for (const other of active.filter(other => other !== id)) {
        if (ink[other].artwork?.some(art => overlaps(label.bounds, art))) {
          problems.push(id + ': label "' + label.text + '" overlaps artwork ' + other);
        }
      }
    }
  }
  const reachable = new Set();
  const pending = group.slice(0, 1);
  while (pending.length) {
    const id = pending.pop();
    if (reachable.has(id)) continue;
    reachable.add(id);
    pending.push(...connections.get(id));
  }
  for (const id of active) {
    if (!ink[id].heading && !reachable.has(id)) problems.push(id + ': disconnected from the main group');
  }
  return problems;
}

function overlaps(a, b) {
  return a.x < b.x + b.width && b.x < a.x + a.width &&
    a.y < b.y + b.height && b.y < a.y + a.height;
}

function pageTitleMetrics(pixels, width, height, anchorY, scale, titleWidth, safeWidth, color) {
  const y0 = Math.max(0, Math.floor(anchorY - 38 * scale));
  const y1 = Math.min(height, Math.ceil(anchorY + 63 * scale));
  const title = {left: width, right: 0, top: y1, bottom: y0};
  let underlineWidth = 0;
  for (let y = y0; y < y1; y++) {
    let left = width, right = 0;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3;
      if (!color.every((channel, c) => Math.abs(pixels[i + c] - channel) < 34)) continue;
      left = Math.min(left, x);
      right = Math.max(right, x + 1);
    }
    if (right <= left) continue;
    if (y >= anchorY + 36 * scale) underlineWidth = Math.max(underlineWidth, right - left);
    else {
      title.left = Math.min(title.left, left);
      title.right = Math.max(title.right, right);
      title.top = Math.min(title.top, y);
      title.bottom = Math.max(title.bottom, y + 1);
    }
  }
  const offset = ((title.left + title.right) / 2 - width / 2) / safeWidth;
  const problems = [];
  if (title.right <= title.left || title.bottom <= title.top) problems.push('page title glyphs missing');
  if (Math.abs(offset) > .03) problems.push('page title is off center by more than 3%');
  if (underlineWidth < titleWidth * scale * .68) problems.push('hand-drawn page title underline missing or clipped');
  return {offset, underlineWidth, problems};
}

module.exports = {pageArtworkProblems, pageTitleMetrics};
