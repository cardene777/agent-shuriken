const LIMITS = Object.freeze({
  safeInset: .05, fillMin: 60, fillMax: 80, centreOffset: .05,
  clearance: 24, arrowLength: 120, comparisonArrowLength: 150,
  edgeBand: 120, edgeRun: 150, mirrorY: 2, mirrorSize: 3, labelOffset: 4,
  groupAspect: 4, rowItems: 4, textLevels: 3, minText: 43,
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

function pairGaps(items, required = (a, b) => Math.max(a.height, b.height)) {
  const pairs = items.flatMap((a, i) => items.slice(i + 1)
    .map(b => ({distance: boxGap(a, b), required: required(a, b), ids: [a.id, b.id]})));
  return {min: pairs.length ? Math.min(...pairs.map(pair => pair.distance)) : null,
    failed: pairs.filter(pair => pair.distance < pair.required)};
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
function stillProblems(m, {comparison = false, minHeight = 50, minWidth = 60} = {}) {
  const p = [];
  const fail = (condition, message) => { if (condition) p.push(message); };
  fail(m.clipped, 'ink outside the safe area');
  fail(m.fill && (m.fill[0] < minWidth || m.fill[1] < minHeight ||
    (!comparison && (m.fill[0] > LIMITS.fillMax || m.fill[1] > LIMITS.fillMax))), 'fill outside the limits');
  fail(m.centre && m.centre.some(fraction => Math.abs(fraction) > LIMITS.centreOffset), 'content off centre');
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

module.exports = {LIMITS, RELATIONS, boxGap, pairGaps, edgeParallelRun, stillProblems, stillSemantics};
