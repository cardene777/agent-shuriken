import {auditDrawingCameras, blendCamera, frameIsCentered, inkEdges as edges, planDrawingCamera, viewport, visibleInkBounds}
  from '../../engine/scripts/free-drawing-camera.cjs';
import {readingItem} from '../../engine/scripts/free-drawing-reading-order.cjs';

export const fps = 30;
export const settleFrames = 18;
export const finalHold = 75;
const {width} = viewport;

export const paths = [
  {lines: [['title', 'chapter-title']]},
  {lines: [['opening', 'documents', 'triple', 'extraction']]},
  {path: 'source sentence, extracted edge, example pairs', whole: true, lines: [
    ['verb-triples-1', 'quote', 'source'],
    ['verb-triples-2', 'pierre/pierre', 'radium/radium', 'discover'],
    ['verb-triples-3', 'pierre', 'radium'],
    ['verb-triples-4', 'research', 'prize'],
  ]},
  {path: 'left-to-right method history', lines: [
    ['verb-triples-5', 'textrunner', 'author'], ['verb-triples-6', 'reverb', 'refinement'],
    ['verb-triples-7', 'corenlp', 'tool-link'],
  ]},
  {lines: [
    ['split-relations-1', 'question', 'discover', 'find', 'identify'], ['split-relations-2'],
  ]},
  {path: 'fact table, sentences, convergence', whole: true, lines: [
    ['learn-from-facts-1', 'heading', 'fact-table/fact-table', 'fact-table/column-one', 'fact-table/column-two'],
    ['learn-from-facts-2', 'fact-table'],
    ['learn-from-facts-3', 'example-0', 'collect'],
    ['learn-from-facts-4', 'example-1', 'example-2'],
    ['learn-from-facts-5', 'result', 'merge'],
    ['learn-from-facts-6', 'source-tag'],
  ]},
  {path: 'mismatch, then confidence on the same pair', lines: [
    ['learn-from-facts-7', 'sentence', 'section-heading', 'expected-verb', 'mismatch'],
    ['score-triples-1', 'person', 'object', 'certain', 'verify'],
  ]},
  {path: 'three systems from left to right', whole: true, lines: [
    ['score-triples-2', 'nell', 'nell-result', 'nell-flow', 'nell-loop'],
    ['score-triples-3', 'vault'], ['score-triples-4', 'vault-result', 'vault-flow'],
    ['score-triples-5', 'deepdive', 'deepdive-result', 'deepdive-flow'],
  ]},
  {lines: [['score-triples-6', 'marie', 'alias'], ['score-triples-7', 'question']]},
  {lines: [['score-triples-8', 'document', 'model', 'triple', 'model-input', 'model-output']]},
];

export const markerPhrases = {
  'verb-triples-2': {'\u540d\u524d\u3068\u540d\u524d\u306e\u9593\u306b\u3042\u308b\u52d5\u8a5e': ['source-verb-marker']},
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

const required = {
  'intro-result': ['intro-docs-label', 'intro-person'],
  'extract-discover': ['pierre', 'radium'],
  'research-relation': ['research-subject', 'research-object'],
  'prize-relation': ['prize-subject', 'prize-object'],
  'reverb-follows': ['textrunner-title', 'reverb-title'],
  'corenlp-follows': ['reverb-title', 'corenlp-tool'],
  'variant-one': ['ambiguous-question', 'discovered-variant'],
  'variant-two': ['ambiguous-question', 'found-variant'],
  'variant-three': ['ambiguous-question', 'identified-variant'],
  'fact-to-examples': ['fact-table', 'example-0-5'],
  'learn-merge-0': ['example-0-5', 'learned-relation'],
  'learn-merge-1': ['example-1-5', 'learned-relation'],
  'learn-merge-2': ['example-2-5', 'learned-relation'],
  'certain-arrow': ['scored-person', 'scored-object'],
  'verify-arrow': ['scored-person', 'scored-object'],
  'read-to-certain': ['read-web', 'certain-examples'],
  'iterate-nell': ['certain-examples', 'read-web'],
  'merge-reading-0': ['reading-0-top', 'vault-confidence'],
  'merge-reading-1': ['reading-1-top', 'vault-confidence'],
  'merge-reading-2': ['reading-2-top', 'vault-confidence'],
  'calculate-confidence': ['rules-label', 'deepdive-confidence'],
  'model-input': ['whole-document-label', 'next-model-screen'],
  'model-output': ['next-model-screen', 'output-subject'],
};

function markerWindows(activePhrases, phrases, chapterMotion) {
  const windows = [];
  for (const [phrase, ids] of Object.entries(activePhrases).sort(([a], [b]) => phrases[a][0] - phrases[b][0])) {
    const [onset, latest] = phrases[phrase].map(seconds => seconds * fps);
    const earliest = chapterMotion ? Math.round(onset) : Math.ceil(onset);
    const first = Math.max(earliest, chapterMotion ? (windows.at(-1)?.end ?? 0) : 0);
    const minimum = chapterMotion ? 2 : 3;
    const slot = Math.min(ids.length > 2 && chapterMotion ? 2 : ids.length > 1 ? 3 : 8,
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

function clearOfMarker(cursor, span, windows) {
  for (const marker of windows) {
    if (cursor <= marker.end && cursor + span >= marker.start - 1) cursor = marker.end + 1;
  }
  return cursor;
}

export function cameraTimeline(geometry, lines, clips, phrases, chapterMotion, annotations = []) {
  const visits = chapterMotion?.paths ?? paths;
  const pointingPhrases = chapterMotion?.markers ?? markerPhrases;
  const spokenConnectors = chapterMotion ? {} : connectorPhrases;
  const frames = [], counts = [], actions = [], cues = [], rests = [], pathSamples = [], markers = [], moves = [], wipes = [], plans = [];
  const byLine = new Map(lines.map(line => [line.id, line.text]));
  let index = 0, lastCamera, lastBounds;
  const add = (camera, part, caption = '', count = 1, wipe) => {
    frames.push({camera, part, time: index, caption, ...(wipe ? {wipe} : {})});
    counts.push(count);
    index += count;
  };
  for (const [part, {path, whole, lines: visitLines}] of visits.entries()) {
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
    const plan = planDrawingCamera(all, headings, path, part === 0);
    plans.push({...plan, reframe: Boolean(plan.settled)});
    const select = selectors => [...new Map(selectors.flatMap(selector => {
      const [group, strokeId] = selector.split('/');
      const strokes = art.find(item => item.id === group)?.strokes.filter(stroke => !strokeId ||
        (strokeId.endsWith('*') ? stroke.id.startsWith(strokeId.slice(0, -1)) : stroke.id === strokeId));
      if (!strokes?.length) throw new Error('Unknown drawing selection: ' + selector);
      return strokes.map(stroke => [stroke.id, stroke]);
    })).values()];
    let camera = plan.view(select(visitLines[0].slice(1)));
    if (part) {
      const {left, right, top, bottom} = lastBounds;
      const area = {x: (left + right) / 2, y: (top + bottom) / 2, w: right - left + 14, h: bottom - top + 14};
      const start = index;
      const wipeFrames = part === 1 ? 20 : 32;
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
      const selected = chapterMotion ? strokes.filter(stroke => !stroke.connector)
        .concat(strokes.filter(stroke => stroke.connector)) : strokes;
      const before = [...scheduled.keys()].map(key => byId.get(key).bounds);
      const cueNotes = partNotes.filter(note => note.cue === id);
      const noteStrokes = cueNotes.flatMap(note => note.ink.map(key => byId.get(key)));
      const activePhrases = pointingPhrases[id] ?? {};
      const pointing = Object.values(activePhrases).flat().map(key => byId.get(key));
      const incoming = selected.concat(pointing, noteStrokes);
      const painted = before.concat(incoming.map(stroke => stroke.bounds));
      const completeBounds = edges(painted);
      const target = plan.settled ? plan.settled(completeBounds, camera) : plan.view(incoming, camera);
      const bounds = plan.settled ? completeBounds : visibleInkBounds(target, painted);
      if (target !== camera && !lineIndex) {
        // Set the first composition on the blank frame before any ink exists.
        frames.at(-1).camera = target;
      } else if (target !== camera) {
        const start = index;
        const offset = Math.hypot(camera.x - target.x, camera.y - target.y) * width / camera.width;
        const duration = Math.max(15, Math.min(30, Math.ceil(offset / 32)));
        for (let t = 1; t <= duration; t++) {
          const x = t / duration, ease = x * x * (3 - 2 * x);
          add(blendCamera(camera, target, ease), part);
          if (t === Math.floor(duration / 2)) pathSamples.push({id: 'pan-' + id, frame: frames.length - 1});
        }
        moves.push({id, part, reason: plan.settled ? 'Center the expanded explanation before the next drawing begins' : path,
          ...(plan.settled && {kind: 'settled-composition'}), start, end: index});
      }
      camera = target;
      const speechFrames = Math.ceil(clips[id].seconds * fps);
      const pace = strokes => strokes.reduce((duration, stroke) => duration + stroke.duration + 1, 0);
      const lastConnector = selected.findLastIndex(stroke => stroke.connector);
      let lead = chapterMotion ? Math.max(0, lastConnector < 0 ? 0 : pace(selected.slice(0, lastConnector)) - speechFrames + 12,
        ...Object.entries(activePhrases).flatMap(([phrase, ids]) =>
        ids.map(key => {
          const position = selected.findIndex(stroke => stroke.id === byId.get(key).highlightFor);
          return position < 0 ? 0 : pace(selected.slice(0, position + 1)) - Math.ceil(phrases[id][phrase][0] * fps) + 3;
        }))) : 0;
      const windows = markerWindows(activePhrases, phrases[id], chapterMotion);
      const annotationWindows = cueNotes.flatMap(note => {
        let start = Math.round(phrases[id][note.phrase][0] * fps);
        return note.ink.map(key => {
          const window = {id: key, start, end: start + byId.get(key).duration};
          start = window.end + 1;
          return window;
        });
      });
      const protectedWindows = [...windows, ...annotationWindows].sort((a, b) => a.start - b.start);
      if (protectedWindows.some((window, i) => i && window.start < protectedWindows[i - 1].end)) {
        throw new Error('Two spoken drawing actions compete for the pen in ' + id);
      }
      if ((chapterMotion && windows.length) || cueNotes.length) {
        const targets = new Map(windows.map(window => [byId.get(window.id).highlightFor, window.start]));
        for (const note of cueNotes) {
          const deadline = annotationWindows.find(window => window.id === note.ink[0]).start;
          for (const stroke of note.subjects) {
            if (!scheduled.has(stroke)) targets.set(stroke, Math.min(targets.get(stroke) ?? deadline, deadline));
          }
        }
        for (const peers of completeBeforePointing) {
          const starts = windows.filter(window => peers.some(stroke => stroke.id === window.id)).map(window => window.start);
          if (!starts.length) continue;
          const last = Math.min(...starts);
          for (const stroke of peers.filter(stroke => !stroke.marker && !stroke.connector)) {
            if (!scheduled.has(stroke.id)) targets.set(stroke.id, Math.min(targets.get(stroke.id) ?? last, last));
          }
        }
        // A preceding swipe can occupy the pen when the next word was meant to
        // be written. Move spoken playback back only as far as these windows need.
        while (true) {
          let cursor = -lead, deficit = 0;
          for (const stroke of selected) {
            if (stroke.connector) break;
            const end = clearOfMarker(cursor, stroke.duration, protectedWindows) + stroke.duration;
            if (targets.has(stroke.id)) deficit = Math.max(deficit, end - targets.get(stroke.id));
            cursor = end + 1;
          }
          if (!deficit) break;
          lead += deficit + 1;
        }
      }
      const start = index + lead, speechEnd = start + speechFrames;
      const reserved = [], timed = new Map(), phraseMarks = [];
      const schedule = action => { actions.push(action); scheduled.set(action.id, action); };
      for (const window of windows) {
        const stroke = byId.get(window.id);
        if (!stroke?.marker || scheduled.has(window.id)) throw new Error('Invalid marker: ' + window.id);
        const action = {part, id: window.id, start: start + window.start, end: start + window.end};
        schedule(action);
        reserved.push(action);
        phraseMarks.push({...action, onset: start + window.onset, latest: start + window.latest,
          bounds: stroke.bounds, tint: window.id.includes('-type-highlight-')});
      }
      for (const window of annotationWindows) {
        const action = {part, id: window.id, start: start + window.start, end: start + window.end};
        schedule(action);
        reserved.push(action);
      }
      reserved.sort((a, b) => a.start - b.start);
      for (const [phrase, ids] of Object.entries(spokenConnectors[id] ?? {})) {
        const [onset, latest] = phrases[id][phrase];
        for (const arrow of ids) timed.set(arrow, {at: start + Math.ceil(onset * fps), until: start + latest * fps});
      }
      let cursor = index;
      for (const [i, stroke] of selected.entries()) {
        const phrase = timed.get(stroke.id);
        cursor = Math.max(cursor, phrase?.at ?? cursor);
        if (chapterMotion && stroke.connector) cursor = Math.max(cursor, start);
        // Keep the dot and first word together when a marker has reserved part of the cue.
        const next = selected[i + 1];
        const span = stroke.duration + (stroke.bulletFor === next?.id && next ? 1 + next.duration : 0);
        cursor = clearOfMarker(cursor, span, reserved);
        const group = chapterMotion && art.find(item => item.strokes.includes(stroke));
        const ends = group && stroke.connector
          ? group.attachesTo.flatMap(key => {
            const members = art.find(item => item.id === key).strokes;
            const written = members.filter(item => !item.marker && !item.connector && !noteIds.has(item.id) &&
              (scheduled.has(item.id) || selected.includes(item))).map(item => item.id);
            if (!written.length) throw new Error(stroke.id + ': missing endpoint ' + key);
            return written;
          }) : required[stroke.id];
        if (stroke.connector && !ends?.length && !chapterMotion) throw new Error('Missing connector endpoints: ' + stroke.id);
        for (const end of ends ?? []) {
          if (!(scheduled.get(end)?.end <= cursor)) throw new Error(stroke.id + ': endpoint not yet written: ' + end);
        }
        if (phrase && cursor >= phrase.until) throw new Error('Connector misses its spoken phrase: ' + stroke.id);
        if (chapterMotion && stroke.connector && cursor >= speechEnd) {
          throw new Error(stroke.id + ': connector falls after ' + id);
        }
        schedule({part, id: stroke.id, start: cursor, end: cursor + stroke.duration});
        cursor += stroke.duration + 1;
      }
      for (const marker of phraseMarks) {
        const text = byId.get(marker.id).highlightFor;
        if (!(scheduled.get(text)?.end <= marker.start)) throw new Error('Marker precedes its text: ' + marker.id);
      }
      const finished = Math.max(cursor, ...reserved.map(marker => marker.end));
      const hold = id === lines.at(-1).id ? finalHold : settleFrames;
      const end = Math.max(speechEnd, finished) + hold;
      for (const marker of phraseMarks) markers.push({...marker, camera});
      const drawFrame = text => {
        const age = index - start;
        if ([8, Math.floor((finished - start) / 2)].includes(age)) {
          pathSamples.push({id: 'draw-' + id + '-' + age, frame: frames.length, decoded: index});
        }
        for (const note of cueNotes) {
          const first = scheduled.get(note.ink[0]);
          const last = scheduled.get(note.ink.at(-1));
          if (index === first.start - 1 || index === last.end) {
            pathSamples.push({id: 'draw-annotation-' + first.id + '-' + index, frame: frames.length, decoded: index});
          }
        }
        add(camera, part, text);
      };
      while (index < start) drawFrame('');
      while (index < Math.min(speechEnd, finished)) drawFrame(caption);
      if (index < speechEnd) add(camera, part, caption, speechEnd - index);
      while (index < finished) drawFrame('');
      const crossStrokes = selected.filter(stroke => /-cross-(down|up)$/u.test(stroke.id));
      const cross = crossStrokes.length ? edges(crossStrokes.map(stroke => stroke.bounds)) : undefined;
      if (cross) {
        const ratio = (cross.right - cross.left) / (cross.bottom - cross.top);
        if (crossStrokes.length !== 2 || ratio < .9 || ratio > 1.1) throw new Error('Uneven red cross: ' + id);
      }
      if (!frameIsCentered(camera, bounds)) throw new Error('Off-center settled drawing: ' + id);
      rests.push({id, decoded: index, frame: frames.length, part, camera, end, finished, bounds, cross});
      add(camera, part, '', end - index);
      cues.push({id, start, end: speechEnd});
      lastBounds = completeBounds;
    }
    if (whole && plan.fixed) {
      // The final cue already shares this camera with the entire drawing.
      rests.push({id: 'part-' + part + '-whole', decoded: index, frame: frames.length, part, camera,
        end: index + 35, bounds: plan.complete});
      add(camera, part, '', 35);
    }
    lastCamera = camera;
    if (scheduled.size !== all.length) throw new Error('Unscheduled strokes: ' + all.filter(s => !scheduled.has(s.id)).map(s => s.id));
  }
  if (cues.map(cue => cue.id).join() !== lines.map(line => line.id).join()) throw new Error('Wrong narration order');
  const cameraAudit = auditDrawingCameras(frames, counts, plans, moves, actions);
  return {frames, counts, actions, cues, rests, pathSamples, markers, moves, wipes, cameraAudit, length: index};
}
