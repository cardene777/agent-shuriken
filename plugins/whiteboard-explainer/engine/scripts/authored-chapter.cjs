const {existsSync, readFileSync} = require('node:fs');
const {join} = require('node:path');
const {narrationTiming, sidecar, trackDuration} = require('./narration.cjs');
const {fixedPenProblems, eraseEvents} = require('../src/videos/whiteboard/board/presentationMotion.cjs');

const project = join(__dirname, '..');
const configFile = join(project, 'authored-chapter.json');
const json = file => JSON.parse(readFileSync(file, 'utf8'));

function freeDrawingChapters(root = project) {
  const manifest = join(root, 'free-drawing-chapters.json');
  if (!existsSync(manifest)) return [];
  const configs = json(manifest);
  if (!Array.isArray(configs)) throw new Error('The free-drawing chapter manifest must be a list');
  return configs.map(config => {
    for (const key of ['story', 'plan', 'artwork', 'motion', 'reviewLog']) {
      if (typeof config[key] !== 'string' || !/^[a-z0-9][a-z0-9.-]+$/u.test(config[key])) {
        throw new Error('Invalid free-drawing chapter filename: ' + key);
      }
    }
    const chapter = json(join(root, config.story));
    if (!Number.isSafeInteger(chapter.number) || chapter.number < 1 || !chapter.id) {
      throw new Error('Invalid free-drawing chapter number or ID');
    }
    return {...config, freeDrawing: true, chapter: {...chapter, approvedStills: `ch${chapter.number}-free-motion`}};
  });
}

function legacyAuthoredChapter() {
  if (!existsSync(configFile)) return null;
  const config = json(configFile);
  if (![config.story, config.source, config.stills, config.proof].every(name =>
    typeof name === 'string' && /^[A-Za-z0-9][A-Za-z0-9.-]+$/.test(name))) throw new Error('Invalid authored chapter filenames');
  const chapter = json(join(project, config.story));
  if (!Number.isSafeInteger(chapter.number) || chapter.number < 1) throw new Error('Missing authored chapter number');
  return {...config, chapter: {...chapter, approvedStills: config.stills}};
}

function authoredChapter(id) {
  const legacy = legacyAuthoredChapter();
  if (!id || legacy?.chapter.id === id) return legacy;
  return freeDrawingChapters().find(entry => entry.chapter.id === id) ?? null;
}

function withAuthoredChapter(story) {
  const chapters = [...story.chapters];
  for (const {chapter} of [legacyAuthoredChapter(), ...freeDrawingChapters()].filter(Boolean)) {
    if (chapter.number !== chapters.length + 1 || chapters.some(existing => existing.id === chapter.id)) {
      throw new Error('An authored chapter must follow the chapters already in the story');
    }
    chapters.push(chapter);
  }
  return {...story, chapters};
}

function authoredLines(chapter) {
  const {expected} = json(join(__dirname, 'voice-readings.json'));
  const names = chapter.sources.map(source => source.shortName)
    .filter(name => /^[A-Za-z]/.test(name) && expected[name]).sort((a, b) => b.length - a.length);
  const lines = [
    ...chapter.openingCaptions.map((text, i) => ({id: i ? 'opening' : 'title', text})),
    ...chapter.scenes.flatMap(scene => scene.captions.map(cue => ({...cue, scene: scene.id}))),
  ];
  const seen = new Set();
  return lines.map(({id, text, narration = text, scene}, i) => {
    if (!id || seen.has(id) || !text || text !== narration || /[\r\n]/u.test(text)) {
      throw new Error('Authored caption must be one line of verbatim speech: ' + id);
    }
    seen.add(id);
    const speech = names.reduce((line, name) => line.replaceAll(name, expected[name]), text);
    return {id, text, scene, gap: lines[i + 1]?.scene === scene ? .03 : .15,
      ...(speech !== text ? {speechInput: speech} : {})};
  });
}

function authoredArtwork(authored) {
  require('./board-model.cjs');
  return require(join(project, 'src', authored.source));
}

function checkAuthoredBoards(authored, review) {
  const proof = json(join(review, authored.proof));
  const {chapter} = authored;
  const lines = authoredLines(chapter);
  const {boardStops} = authoredArtwork(authored);
  const {requireCompositionReview} = require('./composition-review.cjs');
  requireCompositionReview(boardStops.map(view => view.id), proof.stops);
  const cues = proof.stops.slice(0, -1);
  if (!proof.approved || proof.chapter !== chapter.id ||
      JSON.stringify(cues.map(view => [view.id, view.caption])) !== JSON.stringify(lines.slice(1).map(line => [line.id, line.text])) ||
      ![...proof.stops.map(stop => stop.id), 'title'].every(id => existsSync(join(review, authored.stills, id + '.png')))) {
    throw new Error('The authored panels do not match the approved storyboard');
  }
  require('./approved-proofs.cjs').verifyApprovals(join(project, 'approved.json'), proof.approvals, 'proof');
  return proof;
}

function planAuthoredVideo(authored, clips, fps) {
  const {title, boardStops, drawingFor} = authoredArtwork(authored);
  const {drawSchedule} = require('../src/videos/whiteboard/board/boardInk');
  const {sectionHeading} = require('../src/videos/whiteboard/board/PresentationChrome');
  const lines = authoredLines(authored.chapter);
  const timing = narrationTiming(lines, clips);
  const sketches = [{id: 'title'}, ...boardStops];
  if (JSON.stringify(sketches.slice(0, -1).map(view => view.id)) !== JSON.stringify(lines.map(line => line.id))) {
    throw new Error('The narrated stops do not match the storyboard');
  }
  const natural = strokes => drawSchedule(strokes, 0, fps).at(-1)?.end ?? 0;
  const cues = [], pauses = [], captions = [];
  let cursor = 0, speechCursor = 0;
  const views = sketches.map((view, i) => {
    const newHeading = view.scene && view.scene.id !== sketches[i - 1]?.scene?.id;
    const headingFrames = newHeading ? natural(sectionHeading(view.scene)) : 0;
    const naturalFrames = natural(i === 0 ? title.strokes : drawingFor(i - 1));
    const start = cursor;
    const bodyStart = start + headingFrames;
    const rest = bodyStart + naturalFrames;
    const line = lines[i];
    const cueIndex = line ? i : undefined;
    let spokenThrough;
    if (line) {
      const speechFrames = Math.ceil(timing[line.id].seconds * fps);
      spokenThrough = start + speechFrames;
      cues.push({id: line.id, start, end: spokenThrough});
      captions.push({frame: start, text: line.text});
      const wipe = Math.round(.75 * fps), gap = Math.round(line.gap * fps);
      const nextStart = Math.max(rest + Math.floor(fps / 3), spokenThrough) + wipe;
      cursor = Math.max(nextStart, spokenThrough + gap);
      const extra = cursor - spokenThrough - gap;
      if (extra) pauses.push({after: line.id, at: speechCursor + speechFrames, outputAt: spokenThrough, frames: extra});
      speechCursor += speechFrames + gap;
    } else {
      cursor = rest + fps;
    }
    return {id: view.id, start, end: cursor, bodyStart, rest, naturalFrames, headingFrames,
      heading: view.scene, cueIndex, spokenThrough, checkpoint: rest + Math.floor(fps / 6)};
  });
  const errors = fixedPenProblems(views);
  if (errors.length) throw new Error(errors.join('\n'));
  return {lines, cues, duration: cursor / fps, storyboard: {title: views[0], views: views.slice(1), captions,
    wipes: eraseEvents(views, fps), pauses}};
}

function checkAuthoredVideo(authored, file, review, voice, checkAudioSilence) {
  checkAuthoredBoards(authored, review);
  const report = json(sidecar(file));
  const {FPS} = require('./board-model.cjs');
  const {lines, ...expected} = planAuthoredVideo(authored, report.clips, FPS);
  if (report.voice !== voice || report.fps !== FPS ||
      JSON.stringify({cues: report.cues, duration: report.duration, storyboard: report.storyboard}) !== JSON.stringify(expected) ||
      ['a:0', 'v:0'].some(stream => Math.abs(trackDuration(file, stream) - expected.duration) > 1 / FPS) ||
      lines.some(line => {
        const verdict = report.clips[line.id].trials.at(-1);
        return verdict.status !== 'match' || !['whole', 'split'].includes(verdict.method);
      })) throw new Error('The authored video report does not match the verified speech and stroke schedule');
  const story = withAuthoredChapter(require('./story.cjs').readStory());
  require('./check-titles.cjs').verifyRenderedOpening(file, story, story.chapters.find(chapter => chapter.id === authored.chapter.id));
  checkAudioSilence(file, lines, report.cues, FPS, report.storyboard.pauses);
  return require('./check-approved-storyboard.cjs').checkApprovedStoryboard(file, review, report, undefined, authored);
}

module.exports = {authoredChapter, freeDrawingChapters, withAuthoredChapter, authoredLines, authoredArtwork, checkAuthoredBoards,
  planAuthoredVideo, checkAuthoredVideo};
