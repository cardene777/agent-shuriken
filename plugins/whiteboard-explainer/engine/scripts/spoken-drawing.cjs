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

function spokenInkProblems(cues, actions, clips, fps) {
  return cues.flatMap(cue => {
    const clip = clips[cue.id];
    const start = cue.start + Math.ceil((clip.speechEdit?.onset ?? 0) * fps);
    const end = cue.start + Math.floor((clip.speechEdit?.ends ?? clip.seconds) * fps);
    let first = Infinity;
    for (const action of actions) {
      if (action.start >= start && action.end <= end && isNarrationInk(action.id, cue.id)) {
        first = Math.min(first, action.start);
      }
    }
    return first <= start + fps ? [] : [{cue: cue.id, delay: Number.isFinite(first) ? (first - start) / fps : null}];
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
  checkRenderedNarration, spokenInkProblems, readingFrames, diagramReadingFrames, readingTargetsFor, auditReadingWindows};
