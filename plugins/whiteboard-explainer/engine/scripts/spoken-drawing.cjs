const {spawnSync} = require('node:child_process');

function afterPauseEdits(seconds, removed) {
  return seconds - removed.reduce((sum, [a, b]) => sum + Math.max(0, Math.min(b, seconds) - a), 0);
}

function spokenEndFrame(cue, clip, fps) {
  return cue.start + Math.ceil((clip.speechEdit?.ends ?? clip.seconds) * fps);
}

function readingFrames(characters, fps) {
  return Math.ceil(fps * Math.max(.8, characters / 12));
}

function readingTargetsFor(chapter, geometry) {
  const count = words => words.join('').match(/[\p{L}\p{N}]/gu)?.length ?? 0;
  return Object.fromEntries(Object.entries(chapter.readingTargets ?? {}).map(([cue, {labels = {}, diagram = []}]) => {
    if (geometry) {
      for (const [id, text] of Object.entries(labels)) {
        const matching = geometry.flatMap(part => part.flatMap(group => group.strokes))
          .filter(stroke => stroke.id === id && stroke.text?.content === text);
        if (matching.length !== 1) throw new Error('Reading target differs from board lettering: ' + id);
      }
    }
    return [cue, {ink: Object.keys(labels), characters: count(Object.values(labels)), diagramCharacters: count(diagram)}];
  }));
}

function diagramReadingFrames(target, fps) {
  return readingFrames(target.diagramCharacters || 0, fps);
}

function auditReadingWindows(targets, rests, actions, wipes, duration, fps) {
  return Object.entries(targets).map(([id, target]) => {
    const rest = rests.find(candidate => candidate.id === id);
    if (!rest) throw new Error('Missing reading cue: ' + id);
    const wipe = wipes.find(event => event.part === rest.part);
    const until = wipe?.start ?? duration;
    const ends = target.ink.map(ink => actions.find(action => action.part === rest.part && action.id === ink)?.end);
    const minimum = readingFrames(target.characters, fps);
    const visibleFrom = target.ink.length ? Math.max(...ends) : rest.finished;
    const artFrom = rest.readingInkFinished ?? rest.finished;
    const diagramMinimum = diagramReadingFrames(target, fps);
    if (ends.some(end => !Number.isInteger(end)) || !Number.isInteger(visibleFrom) ||
        until - visibleFrom < minimum || until - artFrom < diagramMinimum || until - rest.finished < readingFrames(0, fps)) {
      throw new Error('Unreadable hold before erasing ' + id + ' (text ' + (until - visibleFrom) + '/' +
        minimum + ', diagram ' + (until - artFrom) + '/' + diagramMinimum + ' frames)');
    }
    return {id, minimum, visibleFrom, artFrom, diagramMinimum, completeFrom: rest.finished, until};
  });
}

function isNarrationInk(id, cue) {
  return cue === 'title' || !/^(?:(?:board|part|section)-)?heading(?:-|$)/u.test(id);
}

function inkSelection(groups, selectors) {
  return [...new Map(selectors.flatMap(selector => {
    const [group, id] = selector.split('/');
    const strokes = groups.find(candidate => candidate.id === group)?.strokes.filter(stroke =>
      !id || (id.endsWith('*') ? stroke.id.startsWith(id.slice(0, -1)) : stroke.id === id));
    if (!strokes?.length) throw new Error('Unknown drawing selection: ' + selector);
    return strokes.map(stroke => [stroke.id, stroke]);
  })).values()];
}

function cueInkOrder(strokes, cue, motion) {
  if (!motion || motion.authoredStrokeOrder?.includes(cue)) return strokes;
  const connectors = strokes.filter(stroke => stroke.connector);
  const routes = new Set(connectors.map(stroke => stroke.id));
  const labels = motion.connectorLabelsAfterInk ? strokes.filter(stroke =>
    stroke.text && (routes.has(stroke.id.replace(/-label$/u, '')) ||
      motion.sharedArrowLabels?.includes(stroke.id))) : [];
  const labelIds = new Set(labels.map(stroke => stroke.id));
  return strokes.filter(stroke => !stroke.connector && !labelIds.has(stroke.id))
    .concat(connectors, labels);
}

function teaserIndex(lines, cue, emphasis) {
  if (typeof cue !== 'string') throw new Error('Declare a single chapter teaser cue');
  const index = lines.findIndex(line => line.id === cue);
  const text = lines[index]?.text ?? '';
  const teaser = /^(?:\u6b21\u306e\u7ae0\u3067\u306f|\u7b2c[0-9０-９]+\u7ae0\u3067\u898b\u307e\u3059)|(?:\u6b21\u306e\u7ae0\u3067\u306f|\u7b2c[0-9０-９]+\u7ae0\u3067\u898b\u307e\u3059)[。！？]?$/u;
  if (index < 1 || !teaser.test(text) ||
      (index !== lines.length - 1 && emphasis[cue]?.carryFrom !== lines[index - 1].id)) {
    throw new Error('A chapter teaser must end the chapter or carry the preceding emphasis: ' + cue);
  }
  return index;
}

function spokenInkPlan(geometry, paths, markers, annotations, emphasis = {}, {closingTeaser, lines = []} = {}) {
  const missing = [], windows = {}, cues = new Set();
  const teaserAt = closingTeaser === undefined ? -1 : teaserIndex(lines, closingTeaser, emphasis);
  let teaser;
  for (const [part, path] of paths.entries()) {
    const groups = geometry[part];
    const seen = new Map();
    let previousCue;
    const notes = new Map(annotations.filter(note => note.part === part).flatMap(note =>
      note.ink.map(id => [id, note.cue])));
    for (const [id, ...selectors] of path.lines) {
      cues.add(id);
      const alreadyDrawn = [...seen.keys()];
      let draws = false;
      const strokes = inkSelection(groups, selectors).filter(stroke => !stroke.marker && !notes.has(stroke.id));
      for (const stroke of strokes) {
        if (!seen.has(stroke.id)) draws ||= isNarrationInk(stroke.id, id);
        seen.set(stroke.id, stroke);
      }
      for (const note of annotations.filter(note => note.part === part && note.cue === id)) {
        for (const stroke of inkSelection(groups, note.ink.map(key => {
          const group = groups.find(item => item.strokes.some(candidate => candidate.id === key));
          return group?.id + '/' + key;
        }))) seen.set(stroke.id, stroke);
        draws = true;
      }
      const marked = Object.values(markers[id] ?? {}).some(items => items.length);
      if (Object.hasOwn(emphasis, id)) {
        const record = emphasis[id];
        if (!Array.isArray(record?.targets) || !record.targets.length || !record.reason?.trim()) {
          throw new Error('Emphasis needs named existing targets and a reason: ' + id);
        }
        const ink = inkSelection(groups, record.targets.flatMap(selector => {
          if (selector.includes('/')) return [selector];
          return inkSelection(groups, [selector]).filter(stroke => !stroke.marker)
            .map(stroke => selector + '/' + stroke.id);
        }));
        if (!ink.length || ink.some(stroke => stroke.marker || stroke.headingInk || !alreadyDrawn.includes(stroke.id))) {
          throw new Error('Emphasis must use already drawn board content: ' + id + ' (' +
            ink.filter(stroke => stroke.marker || stroke.headingInk || !alreadyDrawn.includes(stroke.id))
              .map(stroke => stroke.id).join(', ') + ')');
        }
        const ids = ink.map(stroke => stroke.id);
        const carryFrom = record.carryFrom;
        const phrase = record.phrase;
        if (phrase !== undefined && (typeof phrase !== 'string' || !phrase.trim() || carryFrom)) {
          throw new Error('A timed emphasis needs one phrase and cannot carry between cues: ' + id);
        }
        if (carryFrom !== undefined && (carryFrom !== previousCue ||
            windows[carryFrom]?.phrase ||
            JSON.stringify(windows[carryFrom]?.ids) !== JSON.stringify(ids))) {
          throw new Error('Continued emphasis must keep the immediately preceding targets: ' + id);
        }
        windows[id] = {part, ids, bounds: ink.map(stroke => stroke.bounds),
          ...(carryFrom && {carryFrom}), ...(phrase && {phrase})};
      }
      if (teaserAt !== -1 && id === closingTeaser) {
        const needs = groups.flatMap(group => group.strokes)
          .filter(stroke => !stroke.marker && !stroke.headingInk).map(stroke => stroke.id);
        if (previousCue !== lines[teaserAt - 1].id || !needs.length ||
            needs.some(stroke => !alreadyDrawn.includes(stroke)) || draws || marked) {
          throw new Error('A chapter teaser needs the preceding completed drawing: ' + id);
        }
        teaser = {cue: id, part, needs};
      }
      if (!draws && !marked && !windows[id] && teaser?.cue !== id) missing.push({part, id, alreadyDrawn});
      previousCue = id;
    }
  }
  if (Object.keys(emphasis).some(id => !cues.has(id))) throw new Error('Emphasis refers to an unknown narration cue');
  if (teaserAt !== -1 && !teaser) throw new Error('The chapter teaser has no drawing visit');
  return {missing, windows, cues: cues.size, ...(teaser && {teaser})};
}

function emphasisRange(cue, clip, fps, phrase, phraseRanges) {
  const first = clip.speechEdit?.onset ?? 0;
  const last = clip.speechEdit?.ends ?? clip.seconds;
  const range = phrase ? phraseRanges?.[cue.id]?.[phrase] : [first, last];
  if (!Array.isArray(range) || range.length !== 2 || (phrase && !clip.text?.includes(phrase)) ||
      range.some(value => !Number.isFinite(value))) {
    throw new Error('Temporary emphasis has no verified phrase timing: ' + cue.id);
  }
  return {start: cue.start + Math.ceil(Math.max(first, range[0]) * fps),
    end: cue.start + Math.floor(Math.min(last, range[1]) * fps)};
}

function spokenInkProblems(cues, actions, clips, fps, emphasis = [], phraseRanges = {}, teaser) {
  if (teaser !== undefined) {
    const index = teaserIndex(cues.map(cue => ({...cue, text: clips[cue.id]?.text})), teaser.cue,
      Object.fromEntries(emphasis.map(record => [record.cue, record])));
    const start = cues[index].start;
    const next = cues[index + 1]?.start ?? Infinity;
    if (!Array.isArray(teaser.needs) || !teaser.needs.length ||
        teaser.needs.some(id => !actions.some(action =>
          action.part === teaser.part && action.id === id && action.end <= start)) ||
        actions.some(action => action.start >= start && action.start < next)) {
      throw new Error('A chapter teaser needs the preceding completed drawing: ' + teaser.cue);
    }
  }
  return cues.flatMap((cue, index) => {
    const clip = clips[cue.id];
    const start = cue.start + Math.ceil((clip.speechEdit?.onset ?? 0) * fps);
    const end = cue.start + Math.floor((clip.speechEdit?.ends ?? clip.seconds) * fps);
    let first = Infinity;
    for (const action of actions) {
      if (action.start >= start && action.end <= end && isNarrationInk(action.id, cue.id)) {
        first = Math.min(first, action.start);
      }
    }
    const active = emphasis.find(window => window.cue === cue.id);
    if (active?.carryFrom) {
      const previous = emphasis.find(window => window.cue === active.carryFrom);
      if (previous?.cue !== cues[index - 1]?.id || previous?.part !== active.part ||
          JSON.stringify(previous?.ids) !== JSON.stringify(active.ids)) {
        throw new Error('Continued emphasis changes targets or skips a line: ' + cue.id);
      }
    }
    const interval = active && emphasisRange(cue, clip, fps, active.phrase, phraseRanges);
    if (active && (!active.ids.length || active.start !== interval.start || active.end !== interval.end ||
        active.end <= active.start || active.ids.some(id => !actions.some(action =>
          action.part === active.part && action.id === id && action.end <= interval.start)))) {
      throw new Error('Emphasis is outside speech or precedes its target: ' + cue.id);
    }
    return first <= start + fps || active || teaser?.cue === cue.id ? [] :
      [{cue: cue.id, delay: Number.isFinite(first) ? (first - start) / fps : null}];
  });
}

function fitSpokenDrawing(strokes, {begin, end, reservations, deadlines, timed, fps, firstInk}) {
  if (!strokes.length) return [];
  // Keep each authored stroke on screen for at least two frames. Reveal speed
  // is reduced only as far as needed, with a hard cap of four times normal.
  const attempt = factor => {
    const spans = strokes.map(stroke => Math.min(stroke.duration, Math.max(2, Math.floor(stroke.duration * factor),
      Math.ceil([...(stroke.text?.content ?? '')].length * fps / 65))));
    let now = begin;
    const actions = [];
    for (const [i, stroke] of strokes.entries()) {
      const phrase = timed.get(stroke.id);
      let start = Math.max(now, phrase?.at ?? now);
      const next = strokes[i + 1];
      const bullet = stroke.bulletFor === next?.id && Boolean(next);
      const allocation = spans[i] + (bullet ? 1 + spans[i + 1] : 0);
      for (const block of reservations) {
        if (start < block.end && start + allocation > block.start) start = block.end;
      }
      const finish = start + spans[i];
      if (finish > Math.min(end, deadlines.get(stroke.id) ?? end, phrase?.until ?? end)) return null;
      actions.push({id: stroke.id, start, end: finish});
      now = finish + Number(bullet);
    }
    if (firstInk && actions.find(action => isNarrationInk(action.id, firstInk.cue))?.start > begin + fps) {
      return null;
    }
    return actions;
  };
  for (let percent = 100; percent >= 25; percent--) {
    const actions = attempt(percent / 100);
    if (actions) return actions;
  }
  return null;
}

function auditSpokenTimeline(cues, actions, wipes, clips, fps) {
  const speech = cues.map(cue => {
    const clip = clips[cue.id];
    return {start: cue.start + Math.ceil((clip.speechEdit?.onset ?? 0) * fps),
      end: cue.start + Math.floor((clip.speechEdit?.ends ?? clip.seconds) * fps),
      pauses: (clip.speechEdit?.pauses ?? []).map(([a, b]) =>
        [cue.start + Math.floor(a * fps), cue.start + Math.ceil(b * fps)])};
  });
  for (const action of actions) {
    if (!speech.some(cue => action.start >= cue.start && action.end <= cue.end &&
      cue.pauses.every(([a, b]) => action.end <= a || action.start >= b))) {
      throw new Error('Pen moves outside its spoken line: ' + action.id);
    }
  }
  for (let i = 1; i < cues.length; i++) {
    const current = clips[cues[i].id], previous = clips[cues[i - 1].id];
    const actualPause = (cues[i].start - cues[i - 1].start) / fps + (current.speechEdit?.onset ?? 0) -
      (previous.speechEdit?.ends ?? previous.seconds);
    if (actualPause > .600001) {
      throw new Error('Pause between lines exceeds 0.6 s before ' + cues[i].id + ' (' + actualPause.toFixed(3) + ' s)');
    }
  }
  for (const wipe of wipes) {
    const next = cues.findIndex(cue => cue.start >= wipe.start);
    if (next < 1 || wipe.start < cues[next - 1].end ||
        wipe.end > cues[next].start + Math.ceil(.3 * fps)) {
      throw new Error('Eraser falls outside the transition to the next line');
    }
  }
}

function auditMeasuredSilence(log, {duration, fps, opening, actions, wipes}) {
  const ranges = [...log.matchAll(/silence_start: ([-\d.]+)[^]*?silence_end: ([-\d.]+)(?=\s|$)/gu)]
    .map(([, a, b]) => [Math.max(0, Number(a)), Number(b)]);
  const relevant = ranges.filter(([a, b]) => b - a >= .8);
  const movement = actions.concat(wipes.map(({start, blank}) => ({id: 'eraser', start, end: blank})));
  for (const [a, b] of relevant) {
    if (b - a >= .8 && movement.some(({start, end}) => Math.min(b * fps, end) - Math.max(a * fps, start) >= 1)) {
      throw new Error('Pen or eraser moves during silence at ' + a.toFixed(3) + ' s');
    }
    const title = opening && a < opening.end / fps && b <= opening.end / fps + 1 / fps;
    // The closing hold is one video second. AAC framing and the near-quiet
    // boundary before the final cue expires can add up to two frames.
    const closing = a >= duration - 1 - 2 / fps && Math.abs(b - duration) <= 2 / fps;
    if (b - a > 1 && !title && !closing) throw new Error('Silence exceeds one second at ' + a.toFixed(3) + ' s');
  }
  const comparable = ranges.filter(([a, b]) => b - a >= 1.2);
  const sum = list => +list.reduce((seconds, [a, b]) => seconds + b - a, 0).toFixed(3);
  return {spansAt08Seconds: relevant.length, totalAt08Seconds: sum(relevant),
    longestSeconds: +Math.max(0, ...relevant.map(([a, b]) => b - a)).toFixed(3),
    spansAt12Seconds: comparable.length, totalAt12Seconds: sum(comparable)};
}

function checkRenderedNarration(file, report) {
  const result = spawnSync('ffmpeg', ['-nostdin', '-hide_banner', '-i', file, '-vn',
    '-af', 'silencedetect=n=-40dB:d=0.79', '-f', 'null', '-'],
  {encoding: 'utf8', maxBuffer: 4 * 1024 * 1024});
  if (result.error || result.status !== 0) throw new Error('Cannot measure the decoded narration', {cause: result.error});
  return auditMeasuredSilence(result.stderr, report);
}

module.exports = {afterPauseEdits, spokenEndFrame, fitSpokenDrawing, auditSpokenTimeline, auditMeasuredSilence,
  checkRenderedNarration, emphasisRange, spokenInkProblems, spokenInkPlan, inkSelection, readingFrames, diagramReadingFrames,
  readingTargetsFor, auditReadingWindows, cueInkOrder};
