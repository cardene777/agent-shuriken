const LIMITS = Object.freeze({
  safeInset: .05, fillMin: 60, fillMax: 80, centreOffset: .05,
  clearance: 24, arrowLength: 120, comparisonArrowLength: 150,
  edgeBand: 120, edgeRun: 150, mirrorY: 2, mirrorSize: 3, labelOffset: 4,
  groupAspect: 4, rowItems: 4, textLevels: 3, minText: 43,
  partGap: 16, treeGap: 40,
});

const RELATIONS = Object.freeze({
  correspondence: ['slots'], growth: ['tree'], separation: ['mirror'],
  comparison: ['mirror'], flow: ['horizontal', 'vertical', 'cycle'],
  cause: ['horizontal', 'vertical', 'branch'],
});

function stillSemantics({parts, text, attachments = [], subjects = []}) {
  const byId = new Map(parts.map(part => [part.id, part]));
  const centreX = box => (box.left + box.right) / 2;
  const holds = (outer, inner) => outer.left <= inner.left && outer.right >= inner.right &&
    outer.top <= inner.top && outer.bottom >= inner.bottom;
  const labelAttachments = attachments.map(({drawing, label}) => {
    const art = byId.get(drawing), box = byId.get(label);
    return {ids: [drawing, label], gap: art && box ? box.top - art.bottom : null,
      offset: art && box ? Math.abs(centreX(art) - centreX(box)) : null};
  });
  const mainSubjects = subjects.map(({id, kind}) => {
    const part = byId.get(id);
    return {id, kind, height: part ? part.bottom - part.top : null, required: kind === 'person' ? 220 : 140};
  });
  const containers = parts.filter(part => part.container);
  const freeText = text.filter(mark => {
    if (mark.role === 'title' || mark.role === 'source' || mark.role === 'pattern' || mark.role === 'symbol') return false;
    if (mark.arrow) {
      const arrow = byId.get(mark.arrow);
      const midpoint = arrow?.midpoint;
      const start = arrow?.from, end = arrow?.to;
      if (midpoint && start && end) {
        const dx = end.x - start.x, dy = end.y - start.y;
        const length = Math.hypot(dx, dy);
        const x = centreX(mark) - midpoint.x, y = (mark.top + mark.bottom) / 2 - midpoint.y;
        const along = Math.abs(x * dx + y * dy) / length;
        const across = Math.abs(x * dy - y * dx) / length;
        if (along <= Math.min(60, length / 4) && across <= 120) return false;
      }
    }
    return !containers.some(part => holds(part, mark));
  }).map(({id}) => ({id}));
  return {labelAttachments, mainSubjects, problems: {
    detachedLabels: labelAttachments.filter(item => item.gap === null || item.gap < 0 || item.gap > 32 || item.offset > 8),
    freeText,
    smallSubjects: mainSubjects.filter(item => item.height === null || item.height < item.required),
  }};
}

function boxGap(a, b) {
  return Math.hypot(Math.max(0, a.left - b.right, b.left - a.right),
    Math.max(0, a.top - b.bottom, b.top - a.bottom));
}

function compactGroupChecks({groups = [], parts, judgments = []}) {
  const boxes = new Map(parts.map(part => [part.id, part]));
  const rowGaps = [], relatedGaps = [], markGaps = [];
  for (const {rows, text} of groups) {
    const textHeight = Math.max(...text.map(id => {
      const box = boxes.get(id);
      return box ? box.bottom - box.top : Infinity;
    }));
    const measured = rows.map(ids => ids.map(id => boxes.get(id)));
    if (measured.some(row => row.some(box => !box)) || !Number.isFinite(textHeight) || textHeight <= 0) {
      rowGaps.push({ids: rows.flat(), ratio: Infinity});
      continue;
    }
    for (const row of measured) for (let i = 1; i < row.length; i++) {
      rowGaps.push({ids: [row[i - 1].id, row[i].id],
        ratio: Math.max(0, row[i].left - row[i - 1].right) / textHeight});
    }
    for (let i = 1; i < measured.length; i++) {
      const above = measured[i - 1], below = measured[i];
      relatedGaps.push({ids: [above[0].id, below[0].id], ratio:
        Math.max(0, Math.min(...below.map(box => box.top)) - Math.max(...above.map(box => box.bottom))) / textHeight});
    }
  }
  for (const {id, target, points = []} of judgments) {
    const mark = boxes.get(id);
    const part = boxes.get(target);
    const distance = mark ? Math.min(part ? boxGap(mark, part) : Infinity,
      ...points.map(({x, y}) => boxGap(mark, {left: x, right: x, top: y, bottom: y}))) : Infinity;
    markGaps.push({ids: [id, target].filter(Boolean), distance});
  }
  return {rowGaps, relatedGaps, markGaps, problems: {
    stretchedRows: rowGaps.filter(({ratio}) => ratio > 1),
    stretchedRelations: relatedGaps.filter(({ratio}) => ratio > 2),
    floatingMarks: markGaps.filter(({distance}) => distance > 24),
  }};
}

function pairGaps(items, required = (a, b) => Math.max(a.height, b.height)) {
  const pairs = items.flatMap((a, i) => items.slice(i + 1)
    .map(b => ({distance: boxGap(a, b), required: required(a, b), ids: [a.id, b.id]})));
  return {min: pairs.length ? Math.min(...pairs.map(pair => pair.distance)) : null,
    failed: pairs.filter(pair => pair.distance < pair.required)};
}

function stillGeometry({parts, arrows, containment = [], levels = [], neighbouringGroups = []}) {
  const byId = new Map(parts.map(part => [part.id, part]));
  const contains = (a, b) => a.left <= b.left && a.right >= b.right && a.top <= b.top && a.bottom >= b.bottom;
  const nested = (a, b) => containment.some(([outer, inner]) =>
    outer === a.id && inner === b.id && contains(a, b) || outer === b.id && inner === a.id && contains(b, a));
  const spacing = parts.flatMap((a, i) => parts.slice(i + 1).filter(b => !nested(a, b))
    .map(b => {
      const paperAndPerson = a.kind === 'paper' && b.kind === 'person' || a.kind === 'person' && b.kind === 'paper';
      return {ids: [a.id, b.id], distance: boxGap(a, b), required: paperAndPerson ? 24 : LIMITS.partGap};
    }));
  const arrowObstructions = arrows.flatMap(({id, points, paint = points, targets}) => {
    const first = points[0], last = points.at(-1);
    const endDistance = (p, end) => Math.hypot(p.x - end.x, p.y - end.y);
    return parts.flatMap(box => {
      const touches = (p, pad) => p.x >= box.left - pad && p.x <= box.right + pad &&
        p.y >= box.top - pad && p.y <= box.bottom + pad;
      const from = (targets ? targets[0] === box.id : touches(first, 10));
      const to = (targets ? targets[1] === box.id : touches(last, 10));
      // Paths are sampled every 3 px. Include the width of the pen at each sample.
      const crossed = paint.some(p => touches(p, 3) && (!box.crosses || box.crosses(p)) &&
        !(from && endDistance(p, first) <= 22) && !(to && endDistance(p, last) <= 22));
      return crossed ? [{ids: [id, box.id]}] : [];
    });
  });
  const rows = levels.map(ids => ids.map(id => byId.get(id)));
  const treeGaps = rows.slice(1).map((row, i) => {
    const previous = rows[i];
    const distance = [...row, ...previous].some(box => !box) ? null :
      Math.min(...row.map(box => box.top)) - Math.max(...previous.map(box => box.bottom));
    return {ids: [...levels[i], ...levels[i + 1]], distance};
  });
  const nonDescending = levels.length ? arrows.filter(({points}) =>
    points.at(-1).y <= points[0].y || points.some((point, i) => i && point.y < points[i - 1].y - .1)) : [];
  const isPort = (box, point, direction, leaving) => {
    if (!box || !point) return false;
    if (direction === 'down') return Math.hypot(point.x - (box.left + box.right) / 2,
      point.y - (leaving ? box.bottom : box.top)) <= 8;
    const right = (direction === 'right') === leaving;
    return Math.hypot(point.x - (right ? box.right : box.left), point.y - (box.top + box.bottom) / 2) <= 8;
  };
  const groupBounds = neighbouringGroups.map(ids => {
    const boxes = ids.map(id => byId.get(id));
    if (boxes.some(box => !box)) return null;
    return {left: Math.min(...boxes.map(box => box.left)), right: Math.max(...boxes.map(box => box.right)),
      top: Math.min(...boxes.map(box => box.top)), bottom: Math.max(...boxes.map(box => box.bottom))};
  });
  return {
    partGap: spacing.length ? Math.min(...spacing.map(pair => pair.distance)) : null,
    paperGap: spacing.filter(pair => pair.required === 24).reduce((min, pair) => Math.min(min ?? Infinity, pair.distance), null),
    treeGaps: treeGaps.map(pair => pair.distance),
    problems: {
      partClearance: spacing.filter(pair => pair.distance < pair.required),
      arrowObstructions,
      treeClearance: treeGaps.filter(pair => pair.distance === null || pair.distance < LIMITS.treeGap),
      treeDirection: nonDescending.map(({id}) => ({id})),
      facingPorts: arrows.filter(({targets, facing, points}) => (levels.length || facing) &&
        (!targets || !facing || !isPort(byId.get(targets[0]), points[0], facing, true) ||
          !isPort(byId.get(targets[1]), points.at(-1), facing, false))).map(({id}) => ({id})),
      neighbouringGroups: groupBounds.slice(1).flatMap((box, i) => {
        const previous = groupBounds[i];
        const gap = box && previous ? box.left - previous.right : null;
        return gap !== null && gap >= 48 ? [] : [{ids: [...neighbouringGroups[i], ...neighbouringGroups[i + 1]], gap}];
      }),
    },
  };
}

function edgeParallelRun(paths, bbox) {
  let longest = 0;
  for (const points of paths) for (const [edge, axis] of [
    [bbox.left, 'x'], [bbox.right, 'x'], [bbox.top, 'y'], [bbox.bottom, 'y'],
  ]) {
    const along = axis === 'x' ? 'y' : 'x';
    let run = 0;
    for (let i = 1; i < points.length; i++) {
      const first = points[i - 1], last = points[i];
      const advance = Math.abs(last[along] - first[along]);
      const near = Math.max(Math.abs(first[axis] - edge), Math.abs(last[axis] - edge)) <= LIMITS.edgeBand;
      run = near && Math.abs(last[axis] - first[axis]) <= .21 * advance ? run + advance : 0;
      longest = Math.max(longest, run);
    }
  }
  return longest;
}

// Numbers are in output pixels. An evidence field may be absent when the input
// is a legacy bitmap, which cannot identify individual parts or their roles.
function stillProblems(m, {comparison = false, minHeight = 50, minWidth = 60, maxWidth = LIMITS.fillMax,
  maxHeight = LIMITS.fillMax, centreLimit = LIMITS.centreOffset} = {}) {
  const p = [];
  const fail = (condition, message) => { if (condition) p.push(message); };
  fail(m.clipped, 'ink outside the safe area');
  fail(m.fill && (m.fill[0] < minWidth || m.fill[1] < minHeight ||
    (!comparison && (m.fill[0] > maxWidth || m.fill[1] > maxHeight))), 'fill outside the limits');
  fail(m.centre && m.centre.some(fraction => Math.abs(fraction) > centreLimit), 'content off centre');
  fail(m.minText < LIMITS.minText, 'text below 43 px');
  fail(m.clearance < LIMITS.clearance, 'line clearance below 24 px');
  fail(m.edgeRun > LIMITS.edgeRun, 'arrow follows an outer edge');
  fail(Object.values(m.relationLengths ?? {}).some(length =>
    length < (comparison ? LIMITS.comparisonArrowLength : LIMITS.arrowLength)), 'relation arrow too short');
  fail(m.unbound?.length, 'relation arrow has an unbound end');
  fail(m.ratios?.some(ratio => ratio > LIMITS.groupAspect), 'group exceeds 4:1');
  fail(m.rows?.some(count => count > LIMITS.rowItems), 'row has more than 4 items');
  fail(m.textLevels > LIMITS.textLevels, 'more than 3 text levels');
  fail(m.accentSubjects > 1, 'red marks more than one subject');
  fail(m.wraps?.length, 'wrapped label');
  fail(m.supportingHeight > m.bodyHeight * 3, 'supporting icon exceeds three text lines');
  fail(m.relation && !RELATIONS[m.relation]?.includes(m.shape), 'picture shape does not match the caption relation');
  for (const [kind, values] of Object.entries(m.problems ?? {})) {
    if (values.length) p.push(kind + ': ' + values.map(value => (value.ids ?? [value.mark ?? value.id]).join(' / ')).join(', '));
  }
  const mirror = m.comparison;
  if (mirror) {
    fail(mirror.maxYDiff > LIMITS.mirrorY, 'mirrored y differs by more than 2 px');
    fail(mirror.maxSizeDiff > LIMITS.mirrorSize, 'mirrored size differs by more than 3%');
    fail(mirror.maxMirrorOffset > LIMITS.labelOffset, 'mirrored parts off axis');
    fail(mirror.maxLabelOffset > LIMITS.labelOffset, 'label off centre by more than 4 px');
    fail(!mirror.sameFontSize, 'comparison label font sizes differ');
    fail(mirror.wraps.length, 'wrapped comparison label');
  }
  return p;
}

function artBalance(art, box) {
  const horizontal = (box.x + box.width / 2 - art.x - art.width / 2) / art.width;
  const topGap = box.y - art.y;
  const bottomGap = art.y + art.height - box.y - box.height;
  const vertical = (topGap - bottomGap) / (2 * art.height);
  return {horizontal, vertical, topGap, bottomGap,
    pass: Math.abs(horizontal) <= .03 && Math.abs(vertical) <= .03 &&
      Math.abs(topGap - bottomGap) <= .05 * art.height};
}

function countedItemsProblems({count, drawings, labels}) {
  if (!Number.isInteger(count) || count < 1 || count > 5) return ['Illustrated counts must be between one and five'];
  if (new Set(drawings).size !== count || drawings.length !== count) return ['Draw each counted item exactly once'];
  if (labels.some(label => new RegExp('^' + count + '(?:\\s|[個枚つ本冊])?$').test(label.normalize('NFKC')))) {
    return ['The drawing already shows this count'];
  }
  return [];
}

module.exports = {LIMITS, RELATIONS, artBalance, countedItemsProblems, boxGap, compactGroupChecks, pairGaps, edgeParallelRun, stillGeometry, stillProblems, stillSemantics};
