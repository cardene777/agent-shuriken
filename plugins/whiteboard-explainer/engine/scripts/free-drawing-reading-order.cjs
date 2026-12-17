function readingItem(groupById, selector) {
  const [group, prefix] = selector.split('/');
  return groupById.get(group)?.filter(stroke => !prefix ||
    (prefix.startsWith('=') ? stroke.id === prefix.slice(1) : stroke.id.startsWith(prefix)));
}

function resolveAnnotations(geometry, declarations) {
  const byPart = geometry.map(groups => new Map(groups.map(group => [group.id, group.strokes])));
  const used = new Set();
  const resolve = (part, selector) => {
    const ink = readingItem(byPart[part], selector)?.filter(stroke => !stroke.marker);
    if (!ink?.length) throw new Error('Missing annotation ink or subject: ' + selector);
    return ink.map(stroke => stroke.id);
  };
  const annotations = declarations.map(({part, ink, about, cue, phrase, introduction = false}) => {
    const written = (Array.isArray(ink) ? ink : [ink]).flatMap(selector => resolve(part, selector));
    const subjects = [...new Set(about.flatMap(selector => resolve(part, selector)))].filter(id => !written.includes(id));
    for (const id of written) {
      const key = part + ':' + id;
      if (used.has(key)) throw new Error('Annotation declared twice: ' + key);
      used.add(key);
    }
    if (!subjects.length || !cue || !phrase) throw new Error('Annotation needs a subject and a spoken phrase: ' + ink);
    return {part, ink: written, subjects, cue, phrase, introduction};
  });
  for (const [part, groups] of geometry.entries()) {
    for (const stroke of groups.flatMap(group => group.strokes)) {
      if (stroke.annotation && !used.has(part + ':' + stroke.id)) {
        throw new Error('Annotation has no declared subject and phrase: ' + stroke.id);
      }
    }
  }
  return annotations;
}

function checkReadingOrder(geometry, actions, series, annotations = [], cues = [], phrases = {}, fps = 30) {
  const events = new Map(actions.map(action => [action.part + ':' + action.id, action]));
  const notesByPart = new Set(annotations.flatMap(({part, ink}) => ink.map(id => part + ':' + id)));
  const problems = [];
  for (const {part, name, axis, items, pointAfterAll} of series) {
    const groupById = new Map(geometry[part].map(group => [group.id, group.strokes]));
    const entries = items.map(selector => {
      const strokes = readingItem(groupById, selector)?.filter(stroke => !stroke.marker && !stroke.connector &&
        !notesByPart.has(part + ':' + stroke.id));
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
  const notes = annotations.map(({part, ink, subjects, cue, phrase, introduction}) => {
    const strokes = ink.map(id => events.get(part + ':' + id));
    const note = strokes[0];
    const subjectEnd = Math.max(...subjects.map(id => events.get(part + ':' + id)?.end ?? Infinity));
    const voice = cues.find(line => line.id === cue);
    const [begin, finish] = phrases[cue]?.[phrase] ?? [];
    const onset = voice && voice.start + begin * fps;
    const phraseEnd = voice && voice.start + Math.ceil(finish * fps);
    if (!note || strokes.some(stroke => (stroke?.start ?? -Infinity) < subjectEnd)) {
      problems.push({part, annotation: ink[0], problem: 'Annotation appears before its subject is complete'});
    }
    if (!note || !Number.isFinite(onset) ||
        strokes.some((stroke, i) => !stroke || stroke.start < voice.start || stroke.end > voice.end ||
          (i && stroke.start < strokes[i - 1].end)) ||
        Math.abs(note.start - onset) > .15 * fps ||
        (introduction && (!Number.isFinite(phraseEnd) || note.start < onset || strokes.at(-1)?.end > phraseEnd))) {
      problems.push({part, annotation: ink[0], cue, problem: introduction
        ? 'Label appears outside its introducing phrase' : 'Annotation is outside its spoken phrase'});
    }
    return {part, id: ink[0], cue, phrase, start: note?.start,
      end: Math.max(...ink.map(id => events.get(part + ':' + id)?.end ?? 0)), subjectEnd, onset};
  });
  return {groups: series.length, annotations: notes, problems};
}

const headingKey = text => text.normalize('NFKC').replace(/[\p{P}\s]/gu, '');
const isQuestion = text => /[?\uff1f]$/u.test(text.trim());

function headingProblems(heading, leadingHeadlines, questionHeading = false) {
  const problems = [];
  if (!heading.trim() || /[\r\n]/u.test(heading)) problems.push('Use one line for the heading');
  if (/[\u3001\u3002]/u.test(heading)) problems.push('Heading contains a Japanese comma or full stop');
  if (questionHeading && !isQuestion(heading)) problems.push('Use the opening question as the heading');
  for (const line of leadingHeadlines) {
    if (headingKey(heading) === headingKey(line)) problems.push('The next headline repeats the heading');
    if (isQuestion(line)) problems.push('Use the leading question as the only headline');
  }
  return problems;
}

module.exports = {checkReadingOrder, headingProblems, readingItem, resolveAnnotations};
