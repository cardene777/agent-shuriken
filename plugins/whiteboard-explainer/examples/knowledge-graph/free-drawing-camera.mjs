import {blendCamera, containsBoardInk, frameBoardInk as fit, growingBoardCamera, inkEdges as edges, viewport}
  from '../../engine/scripts/growing-board-camera.cjs';

export const fps = 30;
export const settleFrames = 18;
export const finalHold = 75;
const {width, height, usableHeight} = viewport;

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

const fits = (bounds, camera) => {
  const scale = camera.width / width;
  return bounds.left >= camera.x + 40 * scale && bounds.right <= camera.x + camera.width - 40 * scale &&
    bounds.top >= camera.y + 30 * scale && bounds.bottom <= camera.y + (usableHeight - 30) * scale;
};
const balanced = (b, c) => Math.abs((b.left + b.right) / 2 - c.x - c.width / 2) <= c.width * .045 &&
  Math.abs((b.top + b.bottom) / 2 - c.y - usableHeight * c.width / (2 * width)) <= c.width * .032;
const shift = (a, b) => Math.max(...Object.keys(a).map(key => Math.abs(a[key] - b[key]))) * width / a.width;

export function cameraTimeline(geometry, lines, clips, phrases) {
  const frames = [], counts = [], actions = [], cues = [], rests = [], pathSamples = [], markers = [], moves = [], wipes = [], grows = [];
  const byLine = new Map(lines.map(line => [line.id, line.text]));
  let index = 0, lastCamera, lastBounds;
  const add = (camera, part, caption = '', count = 1, wipe) => {
    frames.push({camera, part, time: index, caption, ...(wipe ? {wipe} : {})});
    counts.push(count);
    index += count;
  };
  for (const [part, {path, whole, lines: visitLines}] of paths.entries()) {
    const art = geometry[part];
    const all = art.flatMap(group => group.strokes);
    const byId = new Map(all.map(stroke => [stroke.id, stroke]));
    const scheduled = new Map();
    const full = edges(all.map(stroke => stroke.bounds));
    const fixedCamera = part === 0 ? {x: 0, y: 0, width, height} : fit(full);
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
      add(fixedCamera, part);
      wipes.push({start, blank: index - 1, end: index, part: part - 1});
      pathSamples.push({id: 'wipe-' + part, frame: sample}, {id: 'blank-' + part, frame: blankFrame});
    } else add(fixedCamera, part);
    let camera;
    for (const [id, ...selectors] of visitLines) {
      const caption = byLine.get(id);
      if (!caption) throw new Error('Unknown narration cue: ' + id);
      const selection = !camera && !selectors.includes('section-heading') && art.some(group => group.id === 'section-heading')
        ? ['section-heading', ...selectors] : selectors;
      const selected = [...new Map(selection.flatMap(selector => {
        const [group, strokeId] = selector.split('/');
        const strokes = art.find(item => item.id === group)?.strokes.filter(stroke => !strokeId || stroke.id === strokeId);
        if (!strokes?.length) throw new Error('Unknown drawing selection: ' + selector);
        return strokes.map(stroke => [stroke.id, stroke]);
      })).values()].filter(stroke => !stroke.marker && !scheduled.has(stroke.id));
      const before = [...scheduled.keys()].map(key => byId.get(key).bounds);
      const bounds = edges(before.concat(selected.map(stroke => stroke.bounds)));
      let target = path ? fit(bounds) : fixedCamera;
      if (camera && fits(bounds, camera) && balanced(bounds, camera)) target = camera;
      const growing = Boolean(path && selected.length);
      const seed = growing ? edges(before.concat(selected.slice(0, 2).map(stroke => stroke.bounds))) : bounds;
      const entry = growing ? camera && containsBoardInk(camera, seed)
        ? camera : fit(seed, target.width * .58) : target;
      if (camera && shift(camera, entry) >= 4) {
        if (!path) throw new Error('A separate illustration cannot pan: ' + id);
        const reason = fits(seed, camera) ? path : 'next ink lies outside the current safe area';
        const start = index;
        const duration = Math.max(15, Math.min(30, Math.ceil(shift(camera, entry) / 32)));
        for (let t = 1; t <= duration; t++) {
          const x = t / duration, ease = x * x * (3 - 2 * x);
          add(blendCamera(camera, entry, ease), part);
          if (t === Math.floor(duration / 2)) pathSamples.push({id: 'pan-' + id, frame: frames.length - 1});
        }
        moves.push({id, part, reason, start, end: index});
      } else if (camera && !growing) target = camera;
      camera = target;
      const start = index, speechEnd = start + Math.ceil(clips[id].seconds * fps);
      const reserved = [], timed = new Map(), drawing = [], phraseMarks = [];
      const schedule = action => { actions.push(action); scheduled.set(action.id, action); };
      for (const [phrase, ids] of Object.entries(markerPhrases[id] ?? {})) {
        const [onset, latest] = phrases[id][phrase];
        const first = start + Math.ceil(onset * fps);
        const slot = Math.min(ids.length > 1 ? 3 : 8, Math.floor((start + latest * fps - first) / ids.length));
        if (slot < 3) throw new Error('Too little verified pointing time: ' + id + ' ' + phrase);
        for (const [i, marker] of ids.entries()) {
          const stroke = byId.get(marker);
          if (!stroke?.marker || scheduled.has(marker)) throw new Error('Invalid marker: ' + marker);
          const action = {part, id: marker, start: first + i * slot, end: first + (i + 1) * slot};
          schedule(action);
          reserved.push(action);
          phraseMarks.push({...action, onset: start + onset * fps, latest: start + latest * fps,
            bounds: stroke.bounds, tint: marker.includes('-type-highlight-')});
        }
      }
      for (const [phrase, ids] of Object.entries(connectorPhrases[id] ?? {})) {
        const [onset, latest] = phrases[id][phrase];
        for (const arrow of ids) timed.set(arrow, {at: start + Math.ceil(onset * fps), until: start + latest * fps});
      }
      let cursor = start;
      for (const stroke of selected) {
        const phrase = timed.get(stroke.id);
        cursor = Math.max(cursor, phrase?.at ?? cursor);
        for (const marker of reserved.sort((a, b) => a.start - b.start)) {
          if (cursor <= marker.end && cursor + stroke.duration >= marker.start - 1) cursor = marker.end + 1;
        }
        const ends = required[stroke.id];
        if (stroke.connector && !ends?.length) throw new Error('Missing connector endpoints: ' + stroke.id);
        for (const end of ends ?? []) {
          if (!(scheduled.get(end)?.end <= cursor)) throw new Error(stroke.id + ': endpoint not yet written: ' + end);
        }
        if (phrase && cursor >= phrase.until) throw new Error('Connector misses its spoken phrase: ' + stroke.id);
        schedule({part, id: stroke.id, start: cursor, end: cursor + stroke.duration});
        drawing.push({start: cursor, bounds: stroke.bounds});
        cursor += stroke.duration + 1;
      }
      for (const marker of reserved) {
        const text = byId.get(marker.id).highlightFor;
        if (!(scheduled.get(text)?.end <= marker.start)) throw new Error('Marker precedes its text: ' + marker.id);
      }
      const finished = Math.max(cursor, ...reserved.map(marker => marker.end));
      const hold = id === lines.at(-1).id ? finalHold : settleFrames;
      const end = Math.max(speechEnd, finished) + hold;
      const viewAt = growing ? growingBoardCamera({before, strokes: drawing, entry, finished: camera,
        start, end: finished, markers: reserved}) : () => camera;
      for (const marker of phraseMarks) markers.push({...marker, camera: viewAt(marker.start)});
      if (growing && entry.width < camera.width * .94) {
        grows.push({id, start, end: finished, fromWidth: entry.width, toWidth: camera.width});
      }
      const drawFrame = text => {
        const age = index - start;
        if (growing && [8, Math.floor((finished - start) / 2)].includes(age)) {
          pathSamples.push({id: 'grow-' + id + '-' + age, frame: frames.length, decoded: index});
        }
        try {
          add(viewAt(index), part, text);
        } catch (error) {
          throw new Error(id + ': ' + error.message);
        }
      };
      while (index < Math.min(speechEnd, finished)) drawFrame(caption);
      if (index < speechEnd) add(camera, part, caption, speechEnd - index);
      while (index < finished) drawFrame('');
      const crossStrokes = selected.filter(stroke => /-cross-(down|up)$/u.test(stroke.id));
      const cross = crossStrokes.length ? edges(crossStrokes.map(stroke => stroke.bounds)) : undefined;
      if (cross) {
        const ratio = (cross.right - cross.left) / (cross.bottom - cross.top);
        if (crossStrokes.length !== 2 || ratio < .9 || ratio > 1.1) throw new Error('Uneven red cross: ' + id);
      }
      rests.push({id, decoded: index, frame: frames.length, part, camera, end, finished, bounds, cross});
      add(camera, part, '', end - index);
      cues.push({id, start, end: speechEnd});
      lastBounds = bounds;
    }
    if (whole) {
      // The final cue already shares this camera with the entire drawing.
      rests.push({id: 'part-' + part + '-whole', decoded: index, frame: frames.length, part, camera,
        end: index + 35, bounds: full});
      add(camera, part, '', 35);
    }
    lastCamera = camera;
    if (scheduled.size !== all.length) throw new Error('Unscheduled strokes: ' + all.filter(s => !scheduled.has(s.id)).map(s => s.id));
  }
  if (cues.map(cue => cue.id).join() !== lines.map(line => line.id).join()) throw new Error('Wrong narration order');
  return {frames, counts, actions, cues, rests, pathSamples, markers, moves, wipes, grows, length: index};
}
