import {auditDrawingCameras, blendCamera, cameraSpans, containsBoardInk, frameIsCentered, inkEdges as edges, planDrawingCamera, readingArtIsCentered}
  from '../../engine/scripts/free-drawing-camera.cjs';
import {auditReadingWindows, auditSpokenTimeline, diagramReadingFrames, fitSpokenDrawing, inkSelection, readingFrames, spokenEndFrame}
  from '../../engine/scripts/spoken-drawing.cjs';
import {readingItem} from '../../engine/scripts/free-drawing-reading-order.cjs';

export const fps = 30;
export const settleFrames = 6;
export const finalHold = fps;
const minimumClosingRest = Math.ceil(fps * 2.5);

export const paths = [
  {lines: [['title', 'chapter-title']]},
  {lines: [['opening', 'documents', 'triple', 'extraction']]},
  {whole: true, lines: [
    ['verb-triples-1', 'quote', 'source'],
    ['verb-triples-2', 'pierre/pierre', 'radium/radium'],
    ['verb-triples-3', 'pierre', 'radium', 'discover'],
    ['verb-triples-4', 'pierre-name-link', 'radium-name-link', 'research', 'prize'],
  ]},
  {lines: [
    ['verb-triples-5', 'textrunner', 'author'], ['verb-triples-6', 'reverb', 'refinement'],
    ['verb-triples-7', 'corenlp', 'tool-link'],
  ]},
  {lines: [
    ['split-relations-1', 'question', 'radium', 'discover', 'find', 'identify'], ['split-relations-2', 'prompt'],
  ]},
  {whole: true, lines: [
    ['learn-from-facts-1', 'fact-table/fact-table', 'fact-table/column-one', 'fact-table/column-two'],
    ['learn-from-facts-2', 'fact-table'],
    ['learn-from-facts-3', 'example-0', 'collect'],
    ['learn-from-facts-4', 'example-1', 'example-2'],
    ['learn-from-facts-5', 'result', 'merge'],
    ['learn-from-facts-6', 'source-tag'],
  ]},
  {lines: [
    ['learn-from-facts-7', 'sentence', 'section-heading', 'expected-verb', 'mismatch', 'person', 'object'],
    ['score-triples-1', 'person', 'object', 'verify/verify-score*', 'verify/verify-context', 'certain', 'verify'],
  ]},
  {whole: true, lines: [
    ['score-triples-2', 'nell', 'nell-result', 'nell-flow', 'nell-loop'],
    ['score-triples-3', 'vault'], ['score-triples-4', 'vault-result', 'vault-flow'],
    ['score-triples-5', 'deepdive', 'deepdive-result', 'deepdive-flow'],
  ]},
  {lines: [['score-triples-6', 'marie', 'alias'], ['score-triples-7', 'question']]},
  {lines: [['score-triples-8', 'document', 'model', 'triple', 'model-input', 'model-output']]},
];

export const markerPhrases = {
  'verb-triples-2': {'2\u3064\u306e\u540d\u524d\u3092\u7d50\u3076\u52d5\u8a5e': ['source-verb-marker']},
  'verb-triples-3': {
    '\u30d4\u30a8\u30fc\u30eb\u30fb\u30ad\u30e5\u30ea\u30fc': ['discover-sentence-0-type-highlight-0'],
    '\u30e9\u30b8\u30a6\u30e0': ['discover-sentence-2-type-highlight-0'],
  },
  'learn-from-facts-3': {'\u3053\u306e2\u3064\u306e\u540d\u524d': ['known-person-marker', 'known-object-marker']},
  'learn-from-facts-7': {
    '\u30d4\u30a8\u30fc\u30eb\u30fb\u30ad\u30e5\u30ea\u30fc': ['lecture-example-0-type-highlight-0'],
    '\u30e9\u30b8\u30a6\u30e0': ['lecture-example-2-type-highlight-0'],
  },
  'score-triples-1': {'\u4fe1\u983c\u5ea6': ['certain-score-marker']},
};

export function auditListBullets(geometry, actions) {
  const lists = new Map();
  for (const [part, groups] of geometry.entries()) {
    for (const {list, strokes} of groups) {
      if (!list) continue;
      const [bullet, firstWord] = strokes;
      if (firstWord?.sourceText && strokes.filter(stroke => stroke.sourceText).length !== 1) {
        throw new Error('Write an unmarked Japanese source sentence as one continuous line: ' + list);
      }
      const bulletAction = actions.find(action => action.part === part && action.id === bullet?.id);
      const wordAction = actions.find(action => action.part === part && action.id === firstWord?.id);
      if (!firstWord?.text || bullet?.bulletFor !== firstWord.id ||
          !bulletAction || !wordAction || wordAction.start - bulletAction.end !== 1 ||
          firstWord.bounds.x <= bullet.bounds.x + bullet.bounds.width) {
        throw new Error('List item needs a leading bullet drawn immediately before its first word: ' + list);
      }
      const dot = bullet.bounds;
      const line = firstWord.bounds;
      const {capHeight, firstCharacterWidth} = firstWord.text;
      const gap = line.x - (dot.x + dot.width);
      if (![dot.width, dot.height].every(diameter => diameter >= .4 * capHeight && diameter <= .5 * capHeight) ||
          Math.abs(dot.width - dot.height) > .05 * capHeight ||
          Math.abs(dot.y + dot.height / 2 - (line.y + line.height / 2)) > 1 ||
          !(gap >= .43 * firstCharacterWidth && gap <= .57 * firstCharacterWidth)) {
        throw new Error('List bullet must be round, centered, 40–50% of cap height, and half a character from the text: ' + list);
      }
      const key = part + ':' + list;
      const rows = lists.get(key) ?? [];
      rows.push({dotX: bullet.bounds.x, textX: firstWord.bounds.x, y: firstWord.bounds.y});
      lists.set(key, rows);
    }
  }
  for (const [id, rows] of lists) {
    const [first] = rows;
    if (rows.length < 2 || rows.some((row, i) => Math.abs(row.dotX - first.dotX) > 1 ||
        Math.abs(row.textX - first.textX) > 1 || (i && row.y <= rows[i - 1].y))) {
      throw new Error('List bullets and words must align in top-to-bottom rows: ' + id);
    }
  }
  return [...lists.values()].map(rows => rows.length);
}

export const connectorPhrases = {
  'learn-from-facts-5': {'\u300c\u767a\u898b\u3057\u305f\u300d\u3060\u3068\u898b\u5206\u3051\u3089\u308c\u307e\u3059': ['learn-merge-0', 'learn-merge-1', 'learn-merge-2']},
  'score-triples-4': {'\u7d44\u3054\u3068\u306b\u4fe1\u983c\u5ea6\u3092\u6c42\u3081\u307e\u3057\u305f': ['merge-reading-0', 'merge-reading-1', 'merge-reading-2']},
};

function markerWindows(activePhrases, phrases, chapterMotion, speechBegin, delay) {
  const windows = [];
  for (const [phrase, ids] of Object.entries(activePhrases).sort(([a], [b]) => phrases[a][0] - phrases[b][0])) {
    const [onset, latest] = phrases[phrase].map(seconds => seconds * fps);
    const earliest = chapterMotion || ids.length > 2 ? Math.round(onset) : Math.ceil(onset);
    const first = Math.max(earliest + delay, speechBegin, windows.at(-1)?.end ?? 0);
    const minimum = chapterMotion || ids.length > 2 ? 2 : 3;
    const slot = Math.min(ids.length > 2 ? 2 : ids.length > 1 ? 3 : 8,
      Math.floor((latest - first) / ids.length));
    if (slot < minimum) throw new Error('Too little verified pointing time: ' + phrase);
    for (const [i, id] of ids.entries()) {
      const start = first + i * slot;
      if (Math.abs(start - onset) > .15 * fps) throw new Error('Mark falls outside its spoken phrase: ' + phrase + ' ' + id);
      windows.push({id, start, end: start + slot, onset, latest});
    }
  }
  return windows;
}

export function cameraTimeline(geometry, lines, clips, phrases, chapterMotion, annotations = [], extraMarkers, readingTargets = {}) {
  const visits = chapterMotion?.paths ?? paths;
  const pointingPhrases = extraMarkers ?? chapterMotion?.markers ?? markerPhrases;
  const spokenConnectors = chapterMotion ? (chapterMotion.spokenConnectors ?? {}) : connectorPhrases;
  const frames = [], counts = [], actions = [], cues = [], rests = [], pathSamples = [], markers = [], moves = [], wipes = [], plans = [];
  const emphasis = [];
  const byLine = new Map(lines.map(line => [line.id, line.text]));
  let index = 0, lastCamera, lastBounds;
  const add = (camera, part, caption = '', count = 1, wipe, highlight) => {
    frames.push({camera, part, time: index, caption, ...(wipe ? {wipe} : {}), ...(highlight ? {emphasis:highlight.ids} : {})});
    counts.push(count);
    index += count;
  };
  for (const [part, {pullBack, whole, lines: visitLines}] of visits.entries()) {
    const art = geometry[part];
    const strokeGroups = new Map(art.map(group => [group.id, group.strokes]));
    const completeBeforePointing = (chapterMotion?.series ?? []).filter(group => group.part === part && group.pointAfterAll)
      .map(group => group.items.flatMap(item => readingItem(strokeGroups, item)));
    const all = art.flatMap(group => group.strokes);
    const byId = new Map(all.map(stroke => [stroke.id, stroke]));
    const partNotes = annotations.filter(note => note.part === part);
    const noteIds = new Set(partNotes.flatMap(note => note.ink));
    const scheduled = new Map();
    const headings = art.filter(group => ['heading', 'section-heading', 'chapter-title'].includes(group.id))
      .flatMap(group => group.strokes);
    const select = selectors => inkSelection(art, selectors);
    if (pullBack && !visitLines.slice(1).some(([id]) => id === pullBack.at)) {
      throw new Error('Pull-back cue must follow the start of the same drawing');
    }
    const plan = planDrawingCamera(all, headings, pullBack && {
      reason: pullBack.reason, strokes: select(pullBack.before),
    }, part === 0);
    plans.push(plan);
    let camera = plan.initial ?? plan.fixed;
    if (part) {
      const {left, right, top, bottom} = lastBounds;
      const area = {x: (left + right) / 2, y: (top + bottom) / 2, w: right - left + 14, h: bottom - top + 14};
      const start = index;
      const wipeFrames = 9;
      let sample;
      for (let t = 1; t < wipeFrames; t++) {
        if (t === Math.floor(wipeFrames / 2)) sample = frames.length;
        add(lastCamera, part - 1, '', 1, {area, progress: t / wipeFrames});
      }
      const blankFrame = frames.length;
      add(camera, part);
      wipes.push({start, blank: index - 1, end: index, part: part - 1,
        ...(chapterMotion && {reason: 'Erase the completed explanation before framing the next drawing'})});
      pathSamples.push({id: 'wipe-' + part, frame: sample}, {id: 'blank-' + part, frame: blankFrame});
    } else add(camera, part);
    for (const [lineIndex, [id, ...selectors]] of visitLines.entries()) {
      const caption = byLine.get(id);
      if (!caption) throw new Error('Unknown narration cue: ' + id);
      const selection = !lineIndex && !selectors.includes('section-heading') && art.some(group => group.id === 'section-heading')
        ? ['section-heading', ...selectors] : selectors;
      const strokes = select(selection).filter(stroke => !stroke.marker && !noteIds.has(stroke.id) && !scheduled.has(stroke.id));
      // Allow both endpoints to be drawn before any connector enters this cue.
      const connectors = strokes.filter(stroke => stroke.connector);
      const currentRoutes = new Set(connectors.map(stroke => stroke.id));
      const attachedLabels = chapterMotion?.connectorLabelsAfterInk ? strokes.filter(stroke =>
        stroke.text && (currentRoutes.has(stroke.id.replace(/-label$/u, '')) ||
          chapterMotion.sharedArrowLabels?.includes(stroke.id))) : [];
      const attachedIds = new Set(attachedLabels.map(stroke => stroke.id));
      const selected = chapterMotion ? strokes.filter(stroke => !stroke.connector && !attachedIds.has(stroke.id))
        .concat(connectors, attachedLabels) : strokes;
      const before = [...scheduled.keys()].map(key => byId.get(key).bounds);
      const cueNotes = partNotes.filter(note => note.cue === id);
      const noteStrokes = cueNotes.flatMap(note => note.ink.map(key => byId.get(key)));
      const activePhrases = pointingPhrases[id] ?? {};
      const pointing = Object.values(activePhrases).flat().map(key => byId.get(key));
      const incoming = selected.concat(pointing, noteStrokes);
      const painted = before.concat(incoming.map(stroke => stroke.bounds));
      const completeBounds = edges(painted);
      if (pullBack?.at === id) {
        const start = index;
        const duration = 9;
        for (let t = 1; t <= duration; t++) {
          const x = t / duration;
          add(blendCamera(camera, plan.fixed, x * x * (3 - 2 * x)), part);
          if (t === Math.floor(duration / 2)) pathSamples.push({id: 'pull-back-' + id, frame: frames.length - 1});
        }
        moves.push({id, part, reason: plan.reason, kind: 'pull-back', start, end: index});
        camera = plan.fixed;
      }
      if (!containsBoardInk(camera, completeBounds)) throw new Error('New ink needs room before drawing in ' + id);
      const bounds = completeBounds;
      const clip = clips[id];
      const start = index, speechEnd = start + Math.ceil(clip.seconds * fps);
      const begin = Math.ceil((clip.speechEdit?.onset ?? 0) * fps);
      const readingTarget = readingTargets[id];
      if (readingTarget && lineIndex !== visitLines.length - 1) throw new Error('Reading hold must end its drawing: ' + id);
      const minComplete = readingTarget ? readingFrames(0, fps) : 0;
      const readingHold = Math.max(minComplete - settleFrames, Math.ceil((chapterMotion?.readingHolds?.[id] ?? 0) * fps));
      const closingEnd = id === lines.at(-1).id ? spokenEndFrame({start}, clip, fps) + finalHold : null;
      const ends = Math.min(Math.floor((clip.speechEdit?.ends ?? clip.seconds) * fps),
        speechEnd - start - readingHold,
        closingEnd === null ? Infinity : closingEnd - start - minimumClosingRest);
      const bodyEnds = readingTarget ? Math.min(ends, speechEnd - start + settleFrames - diagramReadingFrames(readingTarget, fps)) : ends;
      const pauses = (clip.speechEdit?.pauses ?? []).map(([a, b]) =>
        ({start: Math.floor(a * fps), end: Math.ceil(b * fps)}));
      const timed = new Map();
      for (const [phrase, ids] of Object.entries(spokenConnectors[id] ?? {})) {
        const [onset, latest] = phrases[id][phrase];
        for (const arrow of ids) timed.set(arrow, {at: Math.ceil(onset * fps), until: Math.min(ends, Math.ceil(latest * fps))});
      }
      const annotationWindows = cueNotes.flatMap(note => {
        const onset = phrases[id][note.phrase][0] * fps;
        let time = Math.max(begin, note.introduction ? Math.ceil(onset) : Math.round(onset));
        return note.ink.map(key => {
          const duration = Math.max(2, Math.floor(byId.get(key).duration * .5));
          for (const pause of pauses) {
            if (time < pause.end && time + duration > pause.start) time = pause.end;
          }
          const window = {id: key, start: time, end: time + duration};
          time = window.end;
          return window;
        });
      });
      let fitted;
      for (let delay = 0; delay <= 4 && !fitted; delay++) {
        let windows;
        try {
          windows = markerWindows(activePhrases, phrases[id], chapterMotion, begin, delay);
        } catch {
          continue;
        }
        const reservations = [...windows, ...annotationWindows].sort((a, b) => a.start - b.start);
        if (reservations.some((window, i) => window.end > ends || (i && window.start < reservations[i - 1].end) ||
            pauses.some(pause => window.start < pause.end && window.end > pause.start))) continue;
        const blocked = [...pauses, ...reservations].sort((a, b) => a.start - b.start);
        const deadlines = new Map(windows.map(window => [byId.get(window.id).highlightFor, window.start]));
        for (const ink of readingTarget?.ink ?? []) {
          const deadline = speechEnd - start + settleFrames - readingFrames(readingTarget.characters, fps);
          deadlines.set(ink, Math.min(deadlines.get(ink) ?? deadline, deadline));
        }
        for (const note of cueNotes) {
          const deadline = annotationWindows.find(window => window.id === note.ink[0]).start;
          for (const stroke of note.subjects) {
            if (!scheduled.has(stroke)) deadlines.set(stroke, Math.min(deadlines.get(stroke) ?? deadline, deadline));
          }
        }
        for (const peers of completeBeforePointing) {
          const starts = windows.filter(window => peers.some(stroke => stroke.id === window.id)).map(window => window.start);
          if (!starts.length) continue;
          const last = Math.min(...starts);
          for (const stroke of peers.filter(stroke => !stroke.marker && !stroke.connector)) {
            if (!scheduled.has(stroke.id)) deadlines.set(stroke.id, Math.min(deadlines.get(stroke.id) ?? last, last));
          }
        }
        const regular = fitSpokenDrawing(selected, {begin, end: bodyEnds, reservations: blocked, deadlines, timed, fps,
          firstInk: reservations.some(window => window.start <= begin + fps) ? null : {cue: id}});
        if (regular) fitted = {regular, windows, reservations};
      }
      if (!fitted) throw new Error('Drawing exceeds spoken span at the readable speed limit: ' + id +
        ' (' + selected.length + ' strokes, ' + begin + '–' + ends + ' frames; ' + JSON.stringify(activePhrases) + ')');
      for (const window of [...fitted.regular, ...fitted.reservations]) {
        if (scheduled.has(window.id)) throw new Error('Stroke scheduled twice: ' + window.id);
        const action = {part, id: window.id, start: start + window.start, end: start + window.end};
        actions.push(action);
        scheduled.set(action.id, action);
      }
      for (const window of fitted.windows) {
        const stroke = byId.get(window.id);
        const action = scheduled.get(window.id);
        if (!stroke?.marker || !(scheduled.get(stroke.highlightFor)?.end <= action.start)) {
          throw new Error('Marker precedes its text: ' + window.id);
        }
        markers.push({...action, onset: start + window.onset, latest: start + window.latest, camera,
          bounds: stroke.bounds, tint: window.id.includes('-type-highlight-')});
      }
      const finished = Math.max(start, ...[...fitted.regular, ...fitted.reservations].map(action => start + action.end));
      const readingInkFinished = readingTarget ? Math.max(start,
        ...[...fitted.regular, ...annotationWindows].map(action => start + action.end)) : undefined;
      const end = closingEnd ?? speechEnd + (whole && lineIndex === visitLines.length - 1 ? 3 : settleFrames);
      const target = chapterMotion?.emphasis?.[id];
      const highlight = target && {cue:id, part, ...target,
        start:start + Math.ceil((clip.speechEdit?.onset ?? 0) * fps),
        end:start + Math.floor((clip.speechEdit?.ends ?? clip.seconds) * fps)};
      if (highlight) emphasis.push(highlight);
      const nextCue = visitLines[lineIndex + 1]?.[0];
      const continued = highlight && chapterMotion?.emphasis?.[nextCue]?.carryFrom === id ? highlight : null;
      const spotlightSample = highlight && Math.floor((highlight.start + highlight.end) / 2);
      if (closingEnd !== null && end - finished < minimumClosingRest) {
        throw new Error('Closing drawing cannot remain complete for 2.5 seconds');
      }
      const sampleAnnotations = () => {
        for (const note of cueNotes) {
          const first = scheduled.get(note.ink[0]);
          const last = scheduled.get(note.ink.at(-1));
          if (index === first.start - 1 || index === last.end) {
            pathSamples.push({id: 'draw-annotation-' + first.id + '-' + index, frame: frames.length, decoded: index});
          }
        }
      };
      const drawFrame = text => {
        const age = index - start;
        if ([8, Math.floor((finished - start) / 2)].includes(age)) {
          pathSamples.push({id: 'draw-' + id + '-' + age, frame: frames.length, decoded: index});
        }
        sampleAnnotations();
        if (index === spotlightSample) {
          pathSamples.push({id: 'emphasis-' + id, frame: frames.length, decoded: index});
        }
        const active = highlight && (highlight.carryFrom || index >= highlight.start) &&
          (continued || index < highlight.end);
        add(camera, part, text, 1, undefined, active ? highlight : null);
      };
      while (index < Math.min(speechEnd, finished)) drawFrame(caption);
      sampleAnnotations();
      if (readingHold) {
        pathSamples.push({id: 'completed-' + id, frame: frames.length, decoded: index});
      }
      if (highlight && index < highlight.start) add(camera, part, caption, highlight.start - index,
        undefined, highlight.carryFrom ? highlight : null);
      if (highlight && index < highlight.end) {
        if (index <= spotlightSample) {
          if (index < spotlightSample) add(camera, part, caption, spotlightSample - index, undefined, highlight);
          pathSamples.push({id: 'emphasis-' + id, frame: frames.length, decoded: index});
        }
        add(camera, part, caption, highlight.end - index, undefined, highlight);
      }
      if (index < speechEnd) add(camera, part, caption, speechEnd - index, undefined, continued);
      const crossStrokes = selected.filter(stroke => /-cross-(down|up)$/u.test(stroke.id));
      const cross = crossStrokes.length ? edges(crossStrokes.map(stroke => stroke.bounds)) : undefined;
      if (cross) {
        const ratio = (cross.right - cross.left) / (cross.bottom - cross.top);
        if (crossStrokes.length !== 2 || ratio < .9 || ratio > 1.1) throw new Error('Uneven red cross: ' + id);
      }
      rests.push({id, decoded: index, frame: frames.length, part, camera, end, finished, bounds, cross, readingInkFinished});
      add(camera, part, '', end - index, undefined, continued);
      cues.push({id, start, end: speechEnd});
      lastBounds = completeBounds;
    }
    const centered = plan.body ? readingArtIsCentered(camera, plan.body) : frameIsCentered(camera, plan.complete);
    if (!centered) throw new Error('Off-center completed drawing: ' + part);
    if (whole) {
      // The final cue already shares this camera with the entire drawing.
      rests.push({id: 'part-' + part + '-whole', decoded: index, frame: frames.length, part, camera,
        end: index + 3, bounds: plan.complete});
      add(camera, part, '', 3);
    }
    lastCamera = camera;
    if (scheduled.size !== all.length) throw new Error('Unscheduled strokes: ' + all.filter(s => !scheduled.has(s.id)).map(s => s.id));
  }
  if (cues.map(cue => cue.id).join() !== lines.map(line => line.id).join()) throw new Error('Wrong narration order');
  auditSpokenTimeline(cues, actions, wipes, clips, fps);
  const readingWindows = auditReadingWindows(readingTargets, rests, actions, wipes, index, fps);
  const cameraProof = {spans: cameraSpans(frames, counts), plans, actions};
  const cameraAudit = auditDrawingCameras(cameraProof.spans, plans, moves, actions);
  return {frames, counts, actions, cues, rests, pathSamples, markers, moves, wipes, cameraAudit, cameraProof, length: index, emphasis,
    ...(readingWindows.length && {readingWindows})};
}
