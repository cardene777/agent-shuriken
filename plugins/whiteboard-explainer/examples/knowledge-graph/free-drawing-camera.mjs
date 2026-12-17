export const fps = 30;
export const settleFrames = 18;
export const finalHold = 75;
const panFrames = 36;
const width = 1920;
const height = 1080;
const usableHeight = 960;

// Consecutive cues share a camera until the explanation moves to another area of the drawing.
export const paths = [
  [{lines: [
    ['title', 'chapter-title'], ['opening', 'documents', 'extraction', 'triple'],
  ]}],
  [{focus: ['quote', 'source', 'pierre', 'radium', 'discover'], lines: [
    ['verb-triples-1', 'quote', 'source'],
    ['verb-triples-2', 'discover', 'pierre/pierre', 'radium/radium'],
    ['verb-triples-3', 'pierre', 'radium'],
  ]}, {focus: ['pierre', 'radium', 'discover', 'research', 'prize'], minY: 140, lines: [
    ['verb-triples-4', 'research', 'prize'],
  ]}, {recap: true}],
  [{lines: [
    ['verb-triples-5', 'textrunner', 'author'], ['verb-triples-6', 'refinement', 'reverb'],
    ['verb-triples-7', 'tool-link', 'corenlp'],
  ]}],
  [{lines: [
    ['split-relations-1', 'question/questioner', 'junction', 'discover', 'find', 'identify'],
    ['split-relations-2', 'question'],
  ]}],
  [{focus: ['fact-table', 'heading', 'source-tag'], lines: [
    ['learn-from-facts-1', 'heading', 'fact-table/fact-table', 'fact-table/column-one', 'fact-table/column-two'],
    ['learn-from-facts-2', 'fact-table'],
  ]}, {focus: ['fact-table', 'collect', 'example-0', 'example-1', 'example-2'], lines: [
    ['learn-from-facts-3', 'collect', 'example-0'],
    ['learn-from-facts-4', 'example-1', 'example-2'],
  ]}, {focus: ['fact-table', 'collect', 'example-0', 'example-1', 'example-2', 'merge', 'result'], minY: 105, lines: [
    ['learn-from-facts-5', 'merge', 'result'],
  ]}, {recap: true, lines: [['learn-from-facts-6', 'source-tag']]}],
  [{lines: [
    ['learn-from-facts-7', 'sentence', 'mismatch', 'expected-verb'],
    ['score-triples-1', 'person', 'object', 'certain', 'verify'],
  ]}],
  [{focus: ['nell', 'nell-flow', 'nell-result', 'nell-loop'], lines: [
    ['score-triples-2', 'nell', 'nell-flow', 'nell-result', 'nell-loop'],
  ]}, {focus: ['nell', 'nell-flow', 'nell-result', 'nell-loop', 'vault', 'vault-flow', 'vault-result'], lines: [
    ['score-triples-3', 'vault', 'vault-flow'], ['score-triples-4', 'vault-result'],
  ]}, {shiftX: 45, lines: [
    ['score-triples-5', 'deepdive', 'deepdive-flow', 'deepdive-result'],
  ]}, {recap: true}],
  [{lines: [['score-triples-6', 'marie'], ['score-triples-7', 'alias', 'question']]}],
  [{lines: [['score-triples-8', 'document', 'model-input', 'model', 'model-output', 'triple']]}],
];

export const markerPhrases = {
  'verb-triples-2': {'\u540d\u524d\u3068\u540d\u524d\u306e\u9593\u306b\u3042\u308b\u52d5\u8a5e': ['discover-edge-marker']},
  'learn-from-facts-3': {'\u3053\u306e2\u3064\u306e\u540d\u524d': ['known-person-marker', 'known-object-marker']},
  'score-triples-1': {'\u78ba\u304b\u3055': ['certain-score-marker']},
};

const edges = boxes => ({
  left: Math.min(...boxes.map(box => box.x)),
  top: Math.min(...boxes.map(box => box.y)),
  right: Math.max(...boxes.map(box => box.x + box.width)),
  bottom: Math.max(...boxes.map(box => box.y + box.height)),
});
const fit = ({left, top, right, bottom}, fill) => {
  const span = Math.max((right - left) / fill, (bottom - top) * width / (usableHeight * fill));
  return {x: (left + right - span) / 2, y: (top + bottom) / 2 - usableHeight / 2 * span / width,
    width: span, height: span * height / width};
};
const intersections = (camera, box) => camera.x < box.x + box.width && camera.x + camera.width > box.x &&
  camera.y < box.y + box.height && camera.y + camera.height > box.y;

export function cameraTimeline(geometry, lines, clips, phrases) {
  const pathsWithCameras = paths.map((path, part) => {
    const art = geometry[part];
    return path.map(view => {
      const parts = view.focus ? art.filter(item => view.focus.includes(item.id)) : art;
      if (!parts.length || (view.focus && view.focus.length !== parts.length)) throw new Error('Unknown focus part');
      const camera = fit(edges(parts.flatMap(item => item.strokes.map(stroke => stroke.bounds))), .81);
      return {...view, camera: {...camera, x: camera.x + (view.shiftX ?? 0),
        y: Math.max(camera.y, view.minY ?? -Infinity)}};
    });
  });
  const offsets = [];
  let space = 0;
  for (const path of pathsWithCameras) {
    const boundary = edges(path.map(view => view.camera));
    offsets.push(space - boundary.left);
    space += boundary.right - boundary.left + 140;
  }
  const frames = [], counts = [], actions = [], cues = [], rests = [], pathSamples = [], markers = [];
  const timeByLine = new Map(lines.map(line => [line.id, line.text]));
  const scheduled = new Set();
  let index = 0, lastCamera;
  const add = (camera, part, time, caption, count = 1) => {
    frames.push({camera, part, time, caption});
    counts.push(count);
    index += count;
  };
  for (const [part, path] of pathsWithCameras.entries()) {
    const art = geometry[part];
    const key = id => part + ':' + id;
    for (const [visit, {camera: local, lines: visitLines = [], recap}] of path.entries()) {
      const camera = {...local, x: local.x + offsets[part]};
      for (const [other, groups] of geometry.entries()) {
        if (other !== part && groups.some(group => group.strokes.some(({bounds}) =>
          intersections(camera, {...bounds, x: bounds.x + offsets[other]})))) {
          throw new Error('Foreign ink in settled camera: ' + part + '/' + visit);
        }
      }
      if (lastCamera) {
        const from = lastCamera;
        for (let t = 1; t <= panFrames; t++) {
          const x = t / panFrames, ease = x * x * (3 - 2 * x);
          add(Object.fromEntries(Object.entries(camera).map(([name, value]) =>
            [name, from[name] + (value - from[name]) * ease])), part, index, '');
          if (path.length > 1 && visit && [9, 18, 27].includes(t)) {
            pathSamples.push({id: `${part + 1}-${visit}-pan-${t}`, frame: frames.length - 1});
          }
        }
      } else add(camera, part, index, '');
      lastCamera = camera;
      for (const [id, ...selectors] of visitLines) {
        const caption = timeByLine.get(id);
        if (!caption) throw new Error('Unknown narration cue: ' + id);
        const start = index, speechEnd = start + Math.ceil(clips[id].seconds * fps);
        const reserved = [];
        let cursor = start;
        for (const [phrase, strokeIds] of Object.entries(markerPhrases[id] ?? {})) {
          const [onset, end] = phrases[id][phrase];
          const first = start + Math.ceil(onset * fps);
          const slot = Math.min(strokeIds.length > 1 ? 3 : 9,
            Math.floor((start + end * fps - first) / strokeIds.length));
          if (slot < 3) throw new Error('Too little verified marker time: ' + id);
          for (const [i, marker] of strokeIds.entries()) {
            const stroke = art.flatMap(group => group.strokes).find(stroke => stroke.id === marker && stroke.marker);
            if (!stroke || scheduled.has(key(marker))) throw new Error('Invalid marker: ' + marker);
            const begin = first + i * slot;
            const action = {part, id: marker, start: begin, end: begin + slot};
            scheduled.add(key(marker));
            actions.push(action);
            reserved.push(action);
            markers.push({...action, onset: start + onset * fps, latest: start + end * fps,
              camera, bounds: {...stroke.bounds, x: stroke.bounds.x + offsets[part]}});
          }
        }
        for (const selector of selectors) {
          const [group, strokeId] = selector.split('/');
          const strokes = art.find(item => item.id === group)?.strokes.filter(stroke => !strokeId || stroke.id === strokeId);
          if (!strokes?.length) throw new Error('Unknown drawing selection: ' + selector);
          for (const stroke of strokes) {
            if (stroke.marker || scheduled.has(key(stroke.id))) continue;
            for (const marker of reserved) {
              if (cursor < marker.end && cursor + stroke.duration > marker.start) cursor = marker.end;
            }
            scheduled.add(key(stroke.id));
            actions.push({part, id: stroke.id, start: cursor, end: cursor + stroke.duration});
            cursor += stroke.duration + 1;
          }
        }
        for (const marker of reserved) {
          const label = actions.find(action => action.part === part && action.id + '-marker' === marker.id);
          if (!label || label.end > marker.start) throw new Error('Marker precedes its text: ' + marker.id);
        }
        const finished = Math.max(cursor, ...reserved.map(marker => marker.end));
        const hold = id === lines.at(-1).id ? finalHold : settleFrames;
        const end = Math.max(speechEnd, finished) + hold;
        for (; index < Math.min(speechEnd, finished);) add(camera, part, index, caption);
        if (index < speechEnd) add(camera, part, index, caption, speechEnd - index);
        for (; index < finished;) add(camera, part, index, '');
        rests.push({id, decoded: index, frame: frames.length, part, camera, end, finished});
        add(camera, part, index, '', end - index);
        cues.push({id, start, end: speechEnd});
      }
      if (recap) {
        rests.push({id: `part-${part + 1}-whole`, decoded: index, frame: frames.length, part, camera, end: index + 45});
        add(camera, part, index, '', 45);
      }
    }
  }
  if (cues.map(cue => cue.id).join() !== lines.map(line => line.id).join() ||
      scheduled.size !== geometry.flatMap(part => part.flatMap(group => group.strokes)).length) {
    throw new Error('Camera path must use all narration cues and drawing strokes');
  }
  return {frames, counts, actions, cues, rests, pathSamples, offsets, markers, length: index};
}
