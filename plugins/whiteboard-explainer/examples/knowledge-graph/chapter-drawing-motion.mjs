import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';

const authoredJSON = async file => JSON.parse((await readFile(file, 'utf8')).split('~~~json\n')[1].split('\n~~~')[0]);
const digest = async file => createHash('sha256').update(await readFile(file)).digest('hex');

function resolvedArt(art, quotes) {
  return art?.map(([id, attached, ...marks]) => [id, attached, ...marks.map(mark => {
    const field = mark[0] === 'doc' ? 2 : mark[0] === 'quote' ? 1 : -1;
    if (field < 0 || typeof mark[field] !== 'string') return mark;
    const quote = quotes[mark[field].slice(1)];
    if (!quote) throw new Error('Unknown drawing quote: ' + mark[field]);
    return mark.map((value, i) => i === field ? quote : value);
  })]) ?? null;
}

export async function authoredDrawingMotion(example, entry, lines, clips, {local = false} = {}) {
  const plan = await authoredJSON(join(example, entry.plan));
  const art = await authoredJSON(join(example, entry.artwork));
  const quotes = local ? {} : await authoredJSON(join(example, 'chapter-document-drawings.ja.md'));
  const {cues, markers, connectorEnds, series, annotations = [], readingHolds = {}, spokenConnectors = {},
    readingTargets, emphasis = {}, authoredStrokeOrder = [], closingTeaser} =
    JSON.parse(await readFile(join(example, entry.motion), 'utf8'));
  const ids = plan.flatMap(drawing => drawing.lines);
  if (art.length !== plan.length || JSON.stringify(ids) !== JSON.stringify(lines.map(line => line.id)) ||
      ids.some(id => !Array.isArray(cues[id])) || Object.keys(cues).length !== lines.length ||
      !Array.isArray(authoredStrokeOrder) || authoredStrokeOrder.some(id => !ids.includes(id)) ||
      Object.entries(readingHolds).some(([id, seconds]) => !ids.includes(id) || !Number.isFinite(seconds) || seconds <= 0)) {
    throw new Error('The drawing and motion must cover every reviewed caption in order');
  }
  return {
    chapter: local && readingTargets ? {...entry.chapter, readingTargets} : entry.chapter,
    lines, clips, plan, chapterArt: art.map(part => resolvedArt(part, quotes)),
    headings: plan.map(part => part.title),
    paths: plan.map(part => ({lines: part.lines.map(id => [id, ...cues[id]])})),
    headlines: plan.map(({questionHeading}) => ({questionHeading})),
    markers, connectorEnds, series, annotations, readingHolds, spokenConnectors, emphasis, authoredStrokeOrder, closingTeaser,
  };
}

// Each row is one approved drawing. Space-separated groups enter on the indicated
// pre-existing recorded cue, including the sentence breaks in the narration sidecar.
const entranceOrder = {
  1: [
    ['chapter-title'], ['docs person join answer result'],
    ['documents', '', ''],
    ['documents/documents-0* names/names-0* left', 'documents/documents-1* names/names-1* right', 'names/names-2* names/names-3*'],
    ['source-top marie place matter', 'research-place research-thing source-bottom wife prize award-edge', ''],
    ['names person combine place award', 'pierre radium discovery', 'place-link award-link'],
    ['prize person reverse', 'place where'],
    ['extract types a merge b read c', 'stalled', ''], ['documents names handoff'],
  ],
  2: [
    ['chapter-title'], ['source pattern read result extract'],
    ['small large more', 'reader/reader-0-screen* reader/reader-0-stand* reader/reader-0-face* delegate', 'reader/reader-0-question* reader/reader-1*'],
    ['example', '', 'slots person place thing type'],
    ['source person place thing', 'place-edge thing-edge'],
    ['source mismatch/mismatch-1*', 'mismatch/mismatch-0*', 'mismatch/mismatch-3* pattern pair-person pair-object read-out'],
    ['author proposal author-paper', 'tool try method-tool'],
    ['manual', 'known/known-0-rim* known/known-1-rim*', 'known', '', 'example search'],
    ['top pattern', 'new-source pair-person pair-object left right relation'],
    ['known pattern discover again', 'dipre', 'snowball', 'source-rule'],
    ['wrong first first-link left right grow-left grow-right'],
    ['source', 'slots person time award'],
    ['marie paris matter meet-place meet-thing', 'wife prize award', 'pierre radium discovery question/question-0* question/question-1*', 'question/question-2*'],
    ['sentence pattern different', 'next'],
  ],
};

export function phraseAlignment(engine, clip, query) {
  return JSON.parse(execFileSync(process.env.WHITEBOARD_PHONEME_PYTHON ?? 'python3',
    [join(engine, 'scripts/retained-voice-boundary.py'),
      process.env.WHITEBOARD_VOICE_HOME ?? join(homedir(), '.local/share/whiteboard-explainer/voices')],
    {input: JSON.stringify({...clip, ...query}), encoding: 'utf8',
      env: {...process.env, HF_HUB_OFFLINE: '1', HF_HUB_DISABLE_IMPLICIT_TOKEN: '1'}}));
}

export async function approvedChapterMotion(example, engine, number, voice, cache) {
  const chapter = JSON.parse(await readFile(join(example, 'story.json'), 'utf8')).chapters[number - 1];
  const drawings = await authoredJSON(join(example, `chapter-${number === 1 ? 'one' : 'two'}-drawings.ja.md`));
  const quotes = await authoredJSON(join(example, 'chapter-document-drawings.ja.md'));
  const references = await authoredJSON(join(example, 'chapter-marker-phrases.ja.md'));
  const headings = drawings.map(drawing => drawing.title);
  const chapterArt = drawings.map(drawing => resolvedArt(drawing.art, quotes));
  const clips = {...voice.clips};
  const boundary = chapter.openingNarration.indexOf('\u3002') + 1;
  const openingCaptions = [chapter.openingNarration.slice(0, boundary), chapter.openingNarration.slice(boundary)];
  const openingIds = ['title', 'title-part-2'];
  if (clips.title.text === chapter.openingNarration) {
    const origin = clips.title;
    if (origin.trials.at(-1)?.status !== 'match' || await digest(origin.file) !== origin.sha256) {
      throw new Error('Unverified opening source');
    }
    const cut = phraseAlignment(engine, origin, {boundary});
    for (const [i, [start, end]] of [[0, cut], [cut, origin.seconds]].entries()) {
      const file = join(cache, openingIds[i] + '.wav');
      execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-i', origin.file, '-ss', String(start),
        '-t', String(end - start), '-c:a', 'pcm_s16le', file]);
      clips[openingIds[i]] = {...origin, text: openingCaptions[i], file, sha256: await digest(file),
        seconds: Number(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'a:0',
          '-show_entries', 'stream=duration', '-of', 'csv=p=0', file], {encoding: 'utf8'})),
        source: {file: origin.file, sha256: origin.sha256, text: origin.text, start, end}};
    }
  }
  const used = new Set();
  const expand = (sceneNo, from, to) => {
    const scene = chapter.scenes[sceneNo - 1];
    return scene.captions.slice(from - 1, to).flatMap((caption, i) => {
      if (caption.narration !== caption.text) throw new Error('Caption differs from speech');
      const id = scene.id + '-caption-' + (i + from);
      const ids = Object.keys(clips).filter(key => key === id || key.startsWith(id + '-part-'));
      if (ids.map(key => clips[key].text).join('') !== caption.narration) throw new Error('Recorded segments differ: ' + id);
      return ids;
    });
  };
  const paths = drawings.map((drawing, part) => {
    const ids = drawing.lines.flatMap(cue => {
      if (cue === 'title' || cue === 'opening') return [openingIds[cue === 'title' ? 0 : 1]];
      const [, scene, from, to] = /^(\d+):(\d+)(?:-(\d+))?$/u.exec(cue);
      return expand(Number(scene), Number(from), Number(to ?? from));
    });
    const steps = entranceOrder[number][part];
    if (ids.length !== steps.length) throw new Error('Wrong number of drawing steps for part ' + (part + 1) + ': ' + ids);
    return {lines: ids.map((id, i) => {
      if (used.has(id)) throw new Error('Repeated audio cue: ' + id);
      used.add(id);
      return [id, ...steps[i].split(' ').filter(Boolean)];
    })};
  });
  if (Object.keys(clips).some(id => id !== 'overview' && !used.has(id))) throw new Error('Drawing omitted approved speech');
  const headlines = drawings.map(({art, questionHeading}) => {
    const firstMark = art?.[0]?.[2];
    return {questionHeading, leading: firstMark?.[0] === 'text' ? [firstMark[1]] : []};
  });
  return {chapter: {...chapter, number, openingCaptions}, chapterArt, headings, paths, clips, references, headlines,
    lines: [...used].map(id => ({id, text: clips[id].text}))};
}

export function chapterMarkerPhrases(number, geometry, {paths, references}, clips) {
  const markers = {};
  for (const [part, groups] of geometry.entries()) {
    const {lines} = paths[part];
    for (const group of groups) for (const mark of group.strokes.filter(stroke => stroke.marker && !stroke.id.startsWith('narration-point-'))) {
      const word = group.strokes.find(stroke => stroke.id === mark.highlightFor);
      if (!word) throw new Error('Missing highlight text: ' + mark.id);
      const first = lines.findIndex(([, ...selectors]) => selectors.some(selector => {
        const [name, prefix] = selector.split('/');
        return name === group.id && (!prefix || word.id.startsWith(prefix.slice(0, -1)));
      }));
      if (first < 0) throw new Error('No drawing cue for ' + word.id);
      const override = references.deferred?.[lines[first][0]]?.find(entry => word.id.startsWith(entry.prefix))?.cue;
      const eligible = lines.slice(first).map(([id]) => id).filter(id => !override || id === override);
      const exact = eligible.find(id => clips[id].text.includes(word.text.content));
      const id = exact ?? eligible[0];
      if (!id) throw new Error('No eligible marker cue for ' + word.id);
      const reference = Object.entries(references[id] ?? {}).find(([prefix]) => word.id.startsWith(prefix))?.[1]
        ?? references[number].find(phrase => clips[id].text.includes(phrase));
      const forced = Object.entries(references.forced?.[id] ?? {}).find(([prefix]) => word.id.startsWith(prefix))?.[1];
      const phrase = forced ?? (exact ? word.text.content : reference ??
        clips[id].text.split(/[\u3001\u3002]/u).find(fragment => fragment.length >= 5));
      if (!phrase) throw new Error('No spoken reference for ' + word.id);
      const cue = markers[id] ??= {};
      (cue[phrase] ??= []).push(mark.id);
    }
  }
  return markers;
}
