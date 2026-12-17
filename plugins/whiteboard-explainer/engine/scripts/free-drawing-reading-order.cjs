function readingItem(groupById, selector) {
  const [group, prefix] = selector.split('/');
  return groupById.get(group)?.filter(stroke => !prefix || stroke.id.startsWith(prefix));
}

function checkReadingOrder(geometry, actions, series) {
  const events = new Map(actions.map(action => [action.part + ':' + action.id, action]));
  const problems = [];
  for (const {part, name, axis, items, pointAfterAll} of series) {
    const groupById = new Map(geometry[part].map(group => [group.id, group.strokes]));
    const entries = items.map(selector => {
      const strokes = readingItem(groupById, selector)?.filter(stroke => !stroke.marker && !stroke.connector);
      if (!strokes?.length) throw new Error(name + ': empty reading-order item ' + selector);
      const frames = strokes.map(stroke => events.get(part + ':' + stroke.id));
      if (frames.some(frame => !frame)) throw new Error(name + ': unscheduled reading-order item ' + selector);
      const dimension = axis === 'x' ? 'width' : 'height';
      const min = Math.min(...strokes.map(stroke => stroke.bounds[axis]));
      const max = Math.max(...strokes.map(stroke => stroke.bounds[axis] + stroke.bounds[dimension]));
      return {id: selector, center: (min + max) / 2,
        start: Math.min(...frames.map(frame => frame.start)), end: Math.max(...frames.map(frame => frame.end))};
    });
    if (entries.some((item, i) => i && item.center <= entries[i - 1].center)) {
      throw new Error(name + ': requested order does not match the positions on the board');
    }
    if (entries.some((item, i) => i && item.start < entries[i - 1].end)) {
      problems.push({part, name, expected: items, actual: [...entries].sort((a, b) => a.start - b.start).map(item => item.id)});
    }
    if (pointAfterAll) {
      const last = Math.max(...entries.map(item => item.end));
      for (const stroke of items.flatMap(selector => readingItem(groupById, selector)).filter(stroke => stroke.marker)) {
        const marker = events.get(part + ':' + stroke.id);
        if (!marker || marker.start < last) problems.push({part, name, marker: stroke.id, problem: 'Pointing before the series is complete'});
      }
    }
  }
  return {groups: series.length, problems};
}

const headingKey = text => text.normalize('NFKC').replace(/[\p{P}\s]/gu, '');
const isQuestion = text => /[?\uff1f]$/u.test(text.trim());

function headingProblems(heading, leadingHeadlines, questionHeading = false) {
  const problems = [];
  if (!heading.trim() || /[\r\n]/u.test(heading)) problems.push('Use one line for the heading');
  if (questionHeading && !isQuestion(heading)) problems.push('Use the opening question as the heading');
  for (const line of leadingHeadlines) {
    if (headingKey(heading) === headingKey(line)) problems.push('The next headline repeats the heading');
    if (isQuestion(line)) problems.push('Use the leading question as the only headline');
  }
  return problems;
}

module.exports = {checkReadingOrder, headingProblems, readingItem};
