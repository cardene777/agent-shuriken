function pageArtworkProblems(ink, active, mainGroup, {scale = 1, cardRows = []} = {}) {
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
        const artwork = ink[other].artwork ?? [];
        if (artwork.some(art => overlaps(label.bounds, art))) {
          problems.push(id + ': label "' + label.text + '" overlaps artwork ' + other);
        } else if ((element.relationLabel || element.arrow) &&
          artwork.some(art => rectGap(label.bounds, art) * scale < 24)) {
          problems.push(id + ': label "' + label.text + '" has less than 24 px clearance from ' + other);
        }
      }
    }
    if (element.leader) problems.push(...leaderProblems(id, ink, active, scale));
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
  return [...problems, ...cardRows.flatMap(row => cardRowProblems(ink, visible, row, scale))];
}

function overlaps(a, b) {
  return a.x < b.x + b.width && b.x < a.x + a.width &&
    a.y < b.y + b.height && b.y < a.y + a.height;
}

function rectGap(a, b) {
  const dx = Math.max(a.x - b.x - b.width, b.x - a.x - a.width, 0);
  const dy = Math.max(a.y - b.y - b.height, b.y - a.y - a.height, 0);
  return Math.hypot(dx, dy);
}

function segments(points) {
  return points.slice(1).map((point, index) => [points[index], point]);
}

function lineGap([a, b], [c, d]) {
  const distance = (p, q, r) => {
    const dx = r.x - q.x, dy = r.y - q.y;
    const lengthSquared = dx * dx + dy * dy;
    const t = lengthSquared ? Math.max(0, Math.min(1, ((p.x - q.x) * dx + (p.y - q.y) * dy) / lengthSquared)) : 0;
    return Math.hypot(p.x - q.x - t * dx, p.y - q.y - t * dy);
  };
  const side = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return 0;
  return Math.min(distance(a, c, d), distance(b, c, d), distance(c, a, b), distance(d, a, b));
}

function hitsRect(segment, rect, padding) {
  const left = rect.x - padding, right = rect.x + rect.width + padding;
  const top = rect.y - padding, bottom = rect.y + rect.height + padding;
  if (segment.some(({x, y}) => x >= left && x <= right && y >= top && y <= bottom)) return true;
  const corners = [{x: left, y: top}, {x: right, y: top}, {x: right, y: bottom}, {x: left, y: bottom}];
  return segments([...corners, corners[0]]).some(edge => lineGap(segment, edge) < .01);
}

function leaderProblems(id, ink, active, scale) {
  const leader = ink[id];
  const route = (leader.traces ?? []).flatMap(trace => segments(trace.points).map(segment => ({
    segment, width: trace.width, length: Math.hypot(segment[0].x - segment[1].x, segment[0].y - segment[1].y),
  })));
  const length = route.reduce((sum, part) => sum + part.length, 0);
  if (!length) return [id + ': missing sampled leader stroke'];
  const problems = [];
  if (length * scale > 120) problems.push(id + ': leader exceeds 120 px at reading zoom');
  for (const other of active.filter(other => other !== id)) {
    const target = ink[other];
    const endpoint = leader.requires?.indexOf(other) ?? -1;
    let travelled = 0;
    for (const {segment, width, length: step} of route) {
      const start = endpoint === 0 ? Math.max(0, 8 - travelled) : 0;
      const end = endpoint === 1 ? Math.min(step, length - 8 - travelled) : step;
      travelled += step;
      const hitsText = target.text.some(label => hitsRect(segment, label.bounds, width / 2));
      const artSegment = end > start && [start, end].map(distance => ({
        x: segment[0].x + (segment[1].x - segment[0].x) * distance / step,
        y: segment[0].y + (segment[1].y - segment[0].y) * distance / step,
      }));
      const hitsArt = artSegment && (target.untraced?.some(art => hitsRect(artSegment, art, width / 2)) ||
        target.traces?.some(trace => segments(trace.points).some(line =>
          lineGap(artSegment, line) < (trace.width + width) / 2)));
      if (hitsText || hitsArt) {
        problems.push(id + ': leader crosses ' + other);
        break;
      }
    }
  }
  return problems;
}

function cardRowProblems(ink, visible, row, scale) {
  const shown = row.filter(([card]) => visible.has(card));
  if (!shown.length) return [];
  const problems = [];
  const reference = ink[shown[0][0]];
  const gaps = [];
  const step = row.length >= 2 ? ink[row[1][0]].anchor.x - ink[row[0][0]].anchor.x : 0;
  for (const [i, [id, labelId]] of row.entries()) {
    if (!visible.has(id)) continue;
    const card = ink[id], label = ink[labelId];
    if (!visible.has(labelId) || card.cardKind !== reference.cardKind ||
      Math.abs(card.bounds.width - reference.bounds.width) * scale > 2 ||
      Math.abs(card.bounds.height - reference.bounds.height) * scale > 2 ||
      Math.abs(card.anchor.y - reference.anchor.y) * scale > 2 ||
      Math.abs(card.anchor.x - ink[row[0][0]].anchor.x - i * step) * scale > 2) {
      problems.push(id + ': card kind, size, alignment or spacing differs from the row');
    }
    const gap = (label.bounds.y - card.bounds.y - card.bounds.height) * scale;
    if (gap < 24 || Math.abs(label.anchor.x - card.anchor.x) * scale > 2) {
      problems.push(id + ': caption needs 24 px below the card and must be centered under it');
    }
    gaps.push(gap);
  }
  if (Math.max(...gaps) - Math.min(...gaps) > 2) problems.push(row[0][0] + ': card caption gaps differ');
  return problems;
}

function pageTitleMetrics(pixels, width, height, anchorY, scale, titleWidth, safeWidth, color) {
  const y0 = Math.max(0, Math.floor(anchorY - 38 * scale));
  const y1 = Math.min(height, Math.ceil(anchorY + 63 * scale));
  const title = {left: width, right: 0, top: y1, bottom: y0};
  let underlineWidth = 0, underlineBottom = 0;
  for (let y = y0; y < y1; y++) {
    let left = width, right = 0;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3;
      if (!color.every((channel, c) => Math.abs(pixels[i + c] - channel) < 34)) continue;
      left = Math.min(left, x);
      right = Math.max(right, x + 1);
    }
    if (right <= left) continue;
    if (y >= anchorY + 36 * scale) {
      underlineWidth = Math.max(underlineWidth, right - left);
      if (right - left > titleWidth * scale * .4) underlineBottom = y + 1;
    } else {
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
  return {offset, underlineWidth, underlineBottom, problems};
}

module.exports = {pageArtworkProblems, pageTitleMetrics, rectGap};
