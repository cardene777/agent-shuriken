import {execFileSync, spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createReadStream, statfsSync} from 'node:fs';
import {mkdir, readFile, readdir, rename, symlink, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {auditListBullets, cameraTimeline, connectorPhrases, fps, markerPhrases} from './free-drawing-camera.mjs';
import {approvedChapterMotion, authoredDrawingMotion, chapterMarkerPhrases, phraseAlignment} from './chapter-drawing-motion.mjs';
import {readingSeries} from './reading-series.mjs';
import {checkReadingOrder, headingProblems, resolveAnnotations} from '../../engine/scripts/free-drawing-reading-order.cjs';
import {finishScratch, startScratch} from '../../engine/scripts/scratch.mjs';
import {sharedNode} from '../../engine/scripts/shared-node.mjs';

const bundledExample = dirname(fileURLToPath(import.meta.url));
const engine = resolve(bundledExample, '../../engine');
const {voiceOption, voiceVideoName} = createRequire(import.meta.url)(join(engine, 'scripts/narration.cjs'));
const {voice: name, selection} = voiceOption(process.argv.slice(2));
const workspace = selection.find(arg => arg.startsWith('--workspace='));
const example = workspace ? resolve(workspace.slice('--workspace='.length)) : bundledExample;
const reviseFlag = selection.find(arg => arg.startsWith('--revised-parts='));
const draftFlag = '--allow-unverified-preview';
const draft = selection.includes(draftFlag);
if (draft && !workspace) throw new Error('Unverified narration is limited to a local preview workspace');
const [projectArg, previousArg, outputArg, audio, mode, flag, value] =
  selection.filter(arg => arg !== reviseFlag && arg !== workspace && arg !== draftFlag);
if (reviseFlag && (mode !== '--proof' || !/^--revised-parts=\d+(?:,\d+)*$/u.test(reviseFlag))) {
  throw new Error('Use --revised-parts=0,1 only when reviewing replacement proof images');
}
const revisedParts = reviseFlag ? reviseFlag.split('=')[1].split(',').map(Number) : [];
const number = flag === '--chapter' && /^[1-9]\d*$/u.test(value ?? '') ? Number(value) : null;
if (audio !== '--reuse-audio' || !['--audit', '--proof', '--render'].includes(mode) || (flag && !number)) {
  throw new Error('Usage: render-free-drawing.mjs <project> <verified narration.json> <output> --reuse-audio --audit|--proof|--render [--chapter number] [--voice <name>]');
}
const [project, previous, output] = [projectArg, previousArg, outputArg].map(path => resolve(path));
const concurrency = workspace ? Number(process.env.WHITEBOARD_RENDER_CONCURRENCY ?? 3) : 3;
if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 3) {
  throw new Error('WHITEBOARD_RENDER_CONCURRENCY must be between 1 and 3');
}
const requireVideoSpace = () => {
  if (!workspace) return;
  const disk = statfsSync(output);
  if (disk.bavail * disk.bsize < 10_000_000_000) throw new Error('Less than 10 GB of disk space remains');
};
requireVideoSpace();
const {require, modules} = await sharedNode(project);
const {bundle} = require('@remotion/bundler');
const {openBrowser, renderFrames, selectComposition} = require('@remotion/renderer');
const {build} = createRequire(require.resolve('@remotion/bundler'))('esbuild');
const {authoredLines, freeDrawingChapters} = require(join(engine, 'scripts/authored-chapter.cjs'));
const {requireChapterStepReview, requireIntakeStillApproval} = require(join(engine, 'scripts/review-gate.cjs'));
const {finalDrawingRests, verifyFinalDrawings} = require(join(engine, 'scripts/check-final-drawings.cjs'));
const {rgbFrame} = require(join(engine, 'scripts/check-presentation.cjs'));
const {afterPauseEdits, readingTargetsFor, spokenInkPlan, spokenInkProblems} = require(join(engine, 'scripts/spoken-drawing.cjs'));
const {narrationQuality} = require(join(engine, 'scripts/narration-quality.cjs'));
const {checkDeliveryEncode} = require(join(engine, 'scripts/check-delivery-encode.cjs'));
const {checkConnectorEnds} = require(join(engine, 'scripts/check-connector-ends.cjs'));
const {floatingNodeProblems, drawingClarityProblems} = require(join(engine, 'scripts/free-drawing-nodes.cjs'));
const {verifyApprovals} = require(join(engine, 'scripts/approved-proofs.cjs'));
const {checkProjectTerms, spokenDocumentCount} = require(join(engine, 'scripts/script-terms.cjs'));
const {auditLocal, loadIntake, validateSources} = require(join(engine, 'scripts/explainer-intake.cjs'));
const scriptTerms = checkProjectTerms(example, true);
const {boardFont, minimumBoardContrast} = require(join(engine, 'src/videos/styles-v2/board-typography.cjs'));
const {frameIsCentered, inkEdges, minimumBoardText, readingHeadingOffset, readingArt, readingArtIsCentered} = require(join(engine, 'scripts/free-drawing-camera.cjs'));
const {mainIllustrations, readingArtworkProblems} = require(join(engine, 'scripts/reading-illustrations.cjs'));
const {video: [, filter, ...encode], container} = require(join(engine, 'scripts/browser-encode.json'));
const json = async file => JSON.parse(await readFile(file, 'utf8'));
const reviewed = freeDrawingChapters(example).find(item => item.chapter.number === number);
if ((workspace || number > 3) && !reviewed) throw new Error('No reviewed drawing chapter: ' + number);
const chapterNumber = number ?? 3;
const chapterId = reviewed?.chapter.id ?? (chapterNumber < 3
  ? (await json(join(example, 'story.json'))).chapters[chapterNumber - 1].id
  : (await json(join(example, 'chapter-three.json'))).id);
const round = requireChapterStepReview(example, reviewed?.reviewLog ?? `ch${chapterNumber}.md`, chapterId,
  mode === '--render' ? 5 : mode === '--proof' ? 4 : 3);
if (workspace) {
  const intake = loadIntake(example);
  if (intake.mode === 'local' && (project !== example || output !== example)) {
    throw new Error('Keep local dependencies and output in the reviewed workspace');
  }
  if (mode !== '--audit') requireIntakeStillApproval(example, reviewed.reviewLog, chapterId, round);
  if (mode !== '--audit') {
    execFileSync(process.execPath, [resolve(engine, '../render-explainer-stills.mjs'), example,
      '--check', '--chapter=' + chapterNumber], {stdio: 'inherit'});
  }
}
const hash = async path => {
  const digest = createHash('sha256');
  for await (const chunk of createReadStream(path)) digest.update(chunk);
  return digest.digest('hex');
};

const voice = await json(previous);
if (voice.voice !== name) throw new Error('Verified source belongs to a different voice');
const cache = join(output, 'audio', voiceVideoName(`ch${number ?? 3}.mp4`, name).slice(0, -4));
await mkdir(cache, {recursive: true});
const motion = reviewed ? await authoredDrawingMotion(example, reviewed, authoredLines(reviewed.chapter), voice.clips,
  {local: Boolean(workspace)})
  : number && number < 3 ? await approvedChapterMotion(example, engine, number, voice, cache) : null;
const chapter = motion?.chapter ?? await json(join(example, 'chapter-three.json'));
const lines = motion?.lines ?? authoredLines(chapter);
let clips = {};
for (const {id, text} of lines) {
  const clip = (motion?.clips ?? voice.clips)[id];
  // Kanji and Arabic digits in this count have the same reading.
  if (!clip || spokenDocumentCount(clip.text) !== text ||
      await hash(clip.file) !== clip.sha256) throw new Error('Incorrect verified clip for ' + id);
  clips[id] = {...clip, text};
}
const audioQuality = narrationQuality(clips, {allowUnverified: draft});
const outline = motion ? '' : await readFile(join(example, 'free-drawing.ja.md'), 'utf8');
const words = motion ? {} : JSON.parse(outline.split('\n```json\n')[1].split('\n```')[0]);
const headings = motion?.headings ?? [...outline.matchAll(/^## (.+)$/gmu)].map(([, text]) => text);
const chapterLabel = '\u7b2c' + chapter.number + '\u7ae0';
const entry = join(bundledExample, 'freeDrawingVideo.tsx');
const pointFile = workspace ? null : await readFile(join(example, 'narration-pointing.ja.md'), 'utf8');
const points = workspace ? (await json(join(example, 'pointing.json')))[chapter.number] ?? [] :
  (JSON.parse(pointFile.split('~~~json\n')[1].split('\n~~~')[0])[chapter.number] ?? [])
  .map(([part, cue, phrase, target, emphasis], i) => ({part, cue, phrase, target,
    ...(emphasis && {emphasis}), id: 'narration-point-' + i}));
if (workspace) {
  validateSources(example, chapter, motion.plan, motion.chapterArt);
  if (loadIntake(example).mode === 'local') {
    auditLocal({points, motion: {paths: motion.paths, annotations: motion.annotations, markers: motion.markers}},
      await json(join(example, 'privacy.json')));
  }
}
const proofName = voiceVideoName(`ch${chapter.number}-free-motion.mp4`, name).slice(0, -4);
const proof = join(output, 'review', proofName);
await mkdir(proof, {recursive: true});
const scratch = await startScratch(output);
let browser;
try {
  await symlink(modules, join(scratch, 'node_modules'), 'dir');
  const module = join(scratch, 'geometry.cjs');
  await build({entryPoints: [entry], outfile: module, bundle: true, platform: 'node',
    packages: 'external', jsx: 'automatic'});
  const geometry = require(module).drawingGeometry(words, chapter.title, chapterLabel, headings, motion?.chapterArt, points);
  const declarations = motion?.annotations ? null : await readFile(join(example, 'board-annotations.ja.md'), 'utf8');
  const annotations = resolveAnnotations(geometry, motion?.annotations ??
    JSON.parse(declarations.split('~~~json\n')[1].split('\n~~~')[0])[chapter.number]);
  const markers = structuredClone(reviewed ? motion.markers : motion ?
    chapterMarkerPhrases(number, geometry, motion, clips) : markerPhrases);
  for (const {cue, phrase, id} of points) {
    if (!clips[cue]?.text.includes(phrase)) throw new Error('Pointing phrase is missing from ' + cue);
    ((markers[cue] ??= {})[phrase] ??= []).push(id);
  }
  const inkPlan = motion ? spokenInkPlan(geometry, motion.paths, markers, annotations, motion.emphasis,
    {closingTeaser: motion.closingTeaser, lines}) : {windows: {}};
  const emphasis = inkPlan.windows;
  const phrases = {};
  const phraseCache = join(cache, 'phrases.json');
  const cached = await json(phraseCache).catch(error => { if (error.code === 'ENOENT') return {}; throw error; });
  const spoken = structuredClone(markers);
  for (const [id, target] of Object.entries(emphasis)) {
    if (!target.phrase) continue;
    if (!clips[id]?.text.includes(target.phrase)) throw new Error('Emphasis phrase is absent from ' + id);
    (spoken[id] ??= {})[target.phrase] ??= [];
  }
  for (const [id, phrases] of Object.entries(motion ? (motion.spokenConnectors ?? {}) : connectorPhrases)) {
    Object.assign(spoken[id] ??= {}, phrases);
  }
  for (const {cue, phrase} of annotations) {
    if (!clips[cue]?.text.includes(phrase)) throw new Error('Annotation phrase is missing from ' + cue);
    (spoken[cue] ??= {})[phrase] ??= [];
  }
  for (const [id, wanted] of Object.entries(spoken)) {
    const key = JSON.stringify([clips[id].sha256, Object.keys(wanted)]);
    const available = voice.freeDrawing?.phraseRanges?.[id] ?? voice.retainedBoard?.phraseRanges?.[id] ?? {};
    try {
      phrases[id] = Object.keys(wanted).every(phrase => available[phrase]) ? available : cached[key] ?? (motion
      ? phraseAlignment(engine, clips[id], {phrases: Object.keys(wanted)}) : JSON.parse(
      execFileSync(process.env.WHITEBOARD_PHONEME_PYTHON ?? 'python3',
        [join(engine, 'scripts/retained-voice-boundary.py'), process.env.WHITEBOARD_VOICE_HOME ?? ''],
        {input: JSON.stringify({...clips[id], phrases: Object.keys(wanted)}),
          encoding: 'utf8', env: {...process.env, HF_HUB_OFFLINE: '1'}})));
    } catch (error) {
      throw new Error('Cannot align verified phrases on ' + id, {cause: error});
    }
    cached[key] = phrases[id];
  }
  await writeFile(phraseCache, JSON.stringify(cached));
  const unpaced = clips;
  clips = JSON.parse(execFileSync('python3', [join(engine, 'scripts/reuse-spoken-audio.py'), join(cache, 'paced')],
    {input: JSON.stringify(clips), encoding: 'utf8', maxBuffer: 4 * 1024 * 1024}));
  const aligned = Object.fromEntries(Object.entries(phrases).map(([id, wanted]) => [id,
    Object.fromEntries(Object.entries(wanted).map(([phrase, range]) =>
      [phrase, range.map(seconds => afterPauseEdits(seconds, unpaced[id].speechEdit ? [] : clips[id].speechEdit?.removed ?? []))]))]));
  const series = motion?.series ?? readingSeries(chapter.number);
  const timeline = cameraTimeline(geometry, lines, clips, aligned,
    motion && {paths: motion.paths, markers, series, emphasis, readingHolds: motion.readingHolds,
      spokenConnectors: motion.spokenConnectors, authoredStrokeOrder: motion.authoredStrokeOrder,
      ...(workspace && {connectorLabelsAfterInk: true, sharedArrowLabels: motion.plan.flatMap(part =>
        (part.arrowLabels ?? []).filter(group => group.placement === 'shared').flatMap(group => group.labels))})},
    annotations, markers, readingTargetsFor(chapter, geometry));
  const idleLines = spokenInkProblems(timeline.cues, timeline.actions, clips, fps, timeline.emphasis, aligned, inkPlan.teaser);
  const bindings = motion?.connectorEnds ?? (await json(join(example, 'connector-ends.json')))[chapter.number];
  const roles = await json(join(example, 'box-roles.json'));
  const nodeAudit = floatingNodeProblems(geometry, bindings, roles[chapter.number]);
  if (nodeAudit.problems.length) throw new Error(JSON.stringify(nodeAudit));
  const clarity = drawingClarityProblems(geometry, bindings);
  if (clarity.problems.length) throw new Error(JSON.stringify(clarity));
  const connectorEnds = checkConnectorEnds(geometry, timeline.actions, bindings);
  if (workspace) {
    const actions = new Map(timeline.actions.map(action => [action.part + ':' + action.id, action]));
    for (const [part, groups] of geometry.entries()) {
      const action = id => actions.get(part + ':' + id);
      const requireDrawnBefore = (arrow, label) => {
        if (!(action(arrow)?.end <= action(label)?.start)) throw new Error('Arrow label precedes its ink: ' + label);
      };
      for (const stroke of groups.flatMap(group => group.strokes)) {
        if (stroke.connector && action(stroke.id + '-label')) requireDrawnBefore(stroke.id, stroke.id + '-label');
      }
      for (const group of motion.plan[part]?.arrowLabels ?? []) {
        if (group.placement === 'shared') {
          for (const arrow of group.arrows) requireDrawnBefore(arrow, group.labels[0]);
        }
      }
    }
  }
  const artworkReview = finalDrawingRests(timeline.rests).filter(rest => rest.part !== 0).map(({part, camera}) => {
    const strokes = geometry[part].flatMap(group => group.strokes);
    const heading = strokes.find(stroke => stroke.pageHeading !== undefined);
    return {part, headingOffset: heading ? readingHeadingOffset(camera, heading.pageHeading) : null,
      illustrations: mainIllustrations(strokes, camera)};
  });
  const fixedHeadings = artworkReview.length === geometry.length - 1 &&
    artworkReview.every(({headingOffset}) => headingOffset !== null && headingOffset <= 2);
  const mainPictures = !readingArtworkProblems(artworkReview, new Set(geometry.slice(1).map((_, i) => i + 1))).length;
  const readingOrder = checkReadingOrder(geometry, timeline.actions, series, annotations, timeline.cues, aligned, fps);
  const headingsAudit = headings.flatMap((heading, i) => {
    const {leading = [], questionHeading} = motion?.headlines[i] ?? {};
    return headingProblems(heading, leading, questionHeading).map(problem => ({heading, problem}));
  });
  const failing = readingOrder.problems.length || headingsAudit.length || connectorEnds.problems.length ||
    connectorEnds.shapeProblems.length || idleLines.length || !fixedHeadings || !mainPictures;
  if (mode === '--audit') {
    const closing = timeline.rests.at(-1);
    console.log(JSON.stringify({chapter: chapter.number, voice: name, readingOrder, headingsAudit, connectorEnds, nodeAudit,
      clarity, idleLines, fixedHeadings, mainPictures, artworkReview,
      closingFrames: timeline.length - closing.finished,
      actionHash: createHash('sha256').update(JSON.stringify(timeline.actions)).digest('hex')}));
    if (failing) process.exitCode = 1;
  } else {
    if (failing) {
      throw new Error(JSON.stringify({chapter: chapter.number, readingOrder, headingsAudit, connectorEnds, nodeAudit, clarity,
        idleLines, fixedHeadings, mainPictures, artworkReview}));
    }
    await render(timeline, clips, readingOrder, headingsAudit, connectorEnds);
  }

  async function render(timeline, clips, readingOrder, headingsAudit, connectorEnds) {
  const listBullets = auditListBullets(geometry, timeline.actions);
  const expectedFinals = (await json(join(example, 'approved-final-frames.json')).catch(error => {
    if (workspace && mode === '--proof' && error.code === 'ENOENT') return {};
    throw error;
  }))[chapter.number];
  const typography = {
    family: boardFont,
    minimumContrast: Math.min(...geometry.flatMap(page => page.flatMap(group =>
      group.strokes.flatMap(stroke => stroke.text ? [stroke.text.contrast] : [])))),
    minimumSize: Math.min(...timeline.rests.flatMap(rest => geometry[rest.part].flatMap(group =>
      group.strokes.flatMap(stroke => stroke.text ? [stroke.text.size * 1920 / rest.camera.width] : [])))),
  };
  verifyApprovals(join(example, 'approved.json'), {
    boardLettering: typography.family === 'system-ui, sans-serif' && typography.minimumContrast >= minimumBoardContrast &&
      typography.minimumSize >= minimumBoardText,
    spokenDrawing: true,
    spokenInkOnset: idleLines.length === 0,
    completedReadingWindows: true,
    definedFieldTerms: scriptTerms.terms > 0,
    fixedDrawingFrame: timeline.cameraAudit.checkedFrames === timeline.length,
    noFloatingNodes: nodeAudit.problems.length === 0,
    readableDrawingLabels: clarity.problems.length === 0,
    boundDrawnConnectors: connectorEnds.connectors > 0 && !connectorEnds.problems.length,
    fullFrameCentering: finalDrawingRests(timeline.rests).every(({part, camera, bounds}) => part === 0
      ? frameIsCentered(camera, bounds) : readingArtIsCentered(camera,
        inkEdges(geometry[part].flatMap(group => group.strokes.filter(stroke => !stroke.headingInk).map(stroke => stroke.bounds))))),
    stackedLists: motion ? true : listBullets.length > 0,
    visibleReadingOrder: readingOrder.problems.length === 0,
    spokenAnnotations: readingOrder.annotations.length === annotations.length && readingOrder.problems.every(problem => !problem.annotation),
    singleNaturalHeading: headingsAudit.length === 0,
    fixedReadingHeading: fixedHeadings,
    mainReadingIllustration: mainPictures,
    facingConnectorPorts: !connectorEnds.shapeProblems.length,
    chapterStepReview: true,
    ...(mode === '--render' && {ownerStillHandoff: true}),
  }, 'sample', {features: ['free-drawing-delivery', 'step-reviewed-delivery',
    ...(mode === '--render' ? ['reviewed-still-handoff'] : [])]});
  const base = {words, title: chapter.title, chapterLabel, headings, actions: timeline.actions, points,
    ...(motion && {chapterArt: motion.chapterArt})};
  const drawingComponent = await hash(entry);
  const proofKey = createHash('sha256').update(JSON.stringify({base, geometry, timeline, typography, connectorEnds,
    drawingComponent,
    clips: Object.values(clips).map(clip => clip.sha256)})).digest('hex');
  const review = await readFile(join(example, `review/ch${chapter.number}-free-drawing.html`), 'utf8');
  const approvalArt = [...review.matchAll(/<img src="([^"]+\.svg)"/gu)].map(([, file]) => file);
  if (approvalArt.length !== geometry.length) throw new Error('Missing reviewed drawings');
  if (mode === '--render') {
    const proofFile = join(proof, 'plan.json');
    const approvedPlan = await json(proofFile);
    if (approvedPlan.key !== proofKey) throw new Error('Regenerate and inspect the contact sheet after changing the plan');
    const count = verifyFinalDrawings(proof, timeline.rests, expectedFinals);
    if (approvedPlan.unchangedFinals !== count) {
      await writeFile(proofFile, JSON.stringify({...approvedPlan, unchangedFinals: count}, null, 2));
    }
  }
  console.log(`${timeline.frames.length} unique frames, ${(timeline.length / fps).toFixed(2)} seconds`);
  const serveUrl = await bundle({entryPoint: entry, outDir: join(scratch, 'bundle'),
    enableCaching: false, webpackOverride: config => ({
    ...config, resolve: {...config.resolve, modules: [modules, 'node_modules']},
  })});
  browser = await openBrowser('chrome', {browserExecutable: process.env.WHITEBOARD_CHROME || null});
  const browserArgs = {serveUrl, puppeteerInstance: browser};
  const draw = async (frames, directory, imageFormat) => {
    const inputProps = {...base, frames};
    const composition = await selectComposition({...browserArgs, id: 'free-drawing', inputProps});
    await mkdir(directory, {recursive: true});
    await renderFrames({...browserArgs, composition, inputProps, outputDir: directory, muted: true,
      concurrency, imageFormat, ...(imageFormat === 'jpeg' ? {jpegQuality: 97} : {}),
      onFrameUpdate: n => {
        if (n % 240 !== 0) return;
        requireVideoSpace();
        console.log('Rendered ' + n);
      }});
    return (await readdir(directory)).filter(file => /\.(?:png|jpeg)$/u.test(file)).sort().map(file => join(directory, file));
  };
  if (mode === '--proof') {
    const samples = [...timeline.rests, ...timeline.pathSamples].sort((a, b) => a.frame - b.frame);
    const files = await draw(samples.map(sample => timeline.frames[sample.frame]), join(scratch, 'stills'), 'png');
    const {copyFile} = await import('node:fs/promises');
    const all = [];
    for (const [i, sample] of samples.entries()) {
      const file = join(proof, sample.id + '.png');
      await copyFile(files[i], file);
      all.push(file);
    }
    for (let i = 0; i < all.length; i += 16) {
      const thumbnails = all.slice(i, i + 16).flatMap((file, j) =>
        ['-label', String(i + j + 1) + ' ' + samples[i + j].id, file]);
      const font = execFileSync('fc-match', ['-f', '%{file}', 'sans-serif'], {encoding: 'utf8'}).trim();
      execFileSync('magick', ['montage', '-font', font, '-pointsize', '14', ...thumbnails,
        '-tile', '4x', '-geometry', '320x180+6+11', '-background', '#e8e8e8',
        join(proof, 'contact-' + (i / 16 + 1) + '.png')]);
    }
    if ((reviewed && !expectedFinals) || revisedParts.length) {
      if (revisedParts.length) verifyFinalDrawings(proof, timeline.rests, expectedFinals, rgbFrame, revisedParts);
      const candidates = Object.fromEntries(finalDrawingRests(timeline.rests).map(({id}) =>
        [id, createHash('sha256').update(rgbFrame(join(proof, id + '.png'))).digest('hex')]));
      await writeFile(join(proof, 'candidate-finals.json'), JSON.stringify(candidates, null, 2) + '\n');
    }
    const unchangedFinals = reviewed && !expectedFinals ? 0 :
      verifyFinalDrawings(proof, timeline.rests, expectedFinals, rgbFrame, revisedParts);
    await writeFile(join(proof, 'plan.json'), JSON.stringify({key: proofKey, rests: timeline.rests, samples,
      moves: timeline.moves, wipes: timeline.wipes, markers: timeline.markers, emphasis: timeline.emphasis,
      ...(inkPlan.teaser && {teaser: inkPlan.teaser}),
      cameraAudit: timeline.cameraAudit, cameraProof: timeline.cameraProof, unchangedFinals, typography, listBullets,
      readingOrder, headingsAudit, connectorEnds, clarity, nodeAudit, artworkReview, readingArt,
      readingWindows: timeline.readingWindows}, null, 2));
  } else {
    const files = await draw(timeline.frames, join(scratch, 'frames'), 'jpeg');
    if (files.length !== timeline.frames.length) throw new Error('Incomplete free-drawing frames');
    const entries = files.map(file => "file '" + file.replaceAll("'", "'\\''") + "'\noption framerate " + fps + '\n');
    const concat = join(scratch, 'video.txt'), mix = join(scratch, 'mix.json'), wav = join(scratch, 'mix.wav');
    await writeFile(concat, entries.map((entry, i) =>
      entry + 'duration ' + (timeline.counts[i] / fps).toFixed(9) + '\n').join('') + entries.at(-1));
    await writeFile(mix, JSON.stringify({fps, frames: timeline.length,
      cues: timeline.cues.map(cue => ({...cue, file: clips[cue.id].file}))}));
    execFileSync('python3', [join(engine, 'scripts/voice_mix.py'), mix, wav]);
    await mkdir(join(output, 'video'), {recursive: true});
    const file = join(output, 'video', voiceVideoName('ch' + chapter.number + '.mp4', name));
    const encoded = join(scratch, 'delivery.mp4');
    await new Promise((ok, fail) => {
      const ffmpeg = spawn('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', concat,
        '-i', wav, '-vf', `fps=${fps},${filter}`, '-frames:v', String(timeline.length), ...encode,
        ...(concurrency === 1 ? ['-threads:v', '2'] : []),
        '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000', '-c:a', 'aac', '-b:a', '160k', ...container, encoded],
      {stdio: 'inherit'});
      ffmpeg.once('error', fail);
      ffmpeg.once('exit', code => code === 0 ? ok() : fail(new Error('Video encoding failed: ' + code)));
    });
    checkDeliveryEncode(encoded);
    await writeFile(encoded + '.opening.json', JSON.stringify({
      opening: [chapterLabel, chapter.title], caption: lines[0].text, sha256: await hash(encoded),
    }) + '\n');
    const {cues, rests, length, markers, moves, wipes, cameraAudit, cameraProof} = timeline;
    const cameraProofHash = createHash('sha256').update(JSON.stringify(cameraProof)).digest('hex');
    await writeFile(encoded + '.narration.json', JSON.stringify({voice: name, fps, duration: length / fps, clips, cues,
      ...(audioQuality.transcription.length || audioQuality.unverified.length ? {audioQuality} : {}),
      freeDrawing: {chapter: chapter.id, proof: proofName, key: proofKey, rests, markers, moves, wipes, emphasis: timeline.emphasis,
        ...(inkPlan.teaser && {teaser: inkPlan.teaser}),
        ...(motion && !reviewed && {cueTexts: lines.map(line => line.text)}),
        cameraAudit, cameraProofHash, typography, listBullets, readingOrder, headingsAudit, connectorEnds, clarity, nodeAudit, artworkReview, readingArt,
        phraseRanges: aligned}}, null, 2) + '\n');
    await rename(encoded + '.opening.json', file + '.opening.json');
    await rename(encoded + '.narration.json', file + '.narration.json');
    await rename(encoded, file);
    console.log(file);
  }
  }
} finally {
  try {
    await browser?.close({silent: true});
  } finally {
    await finishScratch(scratch);
  }
}
