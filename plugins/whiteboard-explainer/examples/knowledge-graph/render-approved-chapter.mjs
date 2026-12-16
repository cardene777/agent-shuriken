import {execFileSync} from 'node:child_process';
import {copyFile, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {dirname, join, resolve} from 'node:path';

const restStills = process.argv.includes('--rest-stills');
const [projectPath, outputPath, voice, replacementsPath] = process.argv.slice(2).filter(arg => arg !== '--rest-stills');
if (!projectPath || !outputPath || !['female', 'male'].includes(voice)) {
  throw new Error('Pass the scaffolded project, output directory, female or male, and optional replacement clips JSON.');
}
const project = resolve(projectPath), out = resolve(outputPath);
const review = resolve(process.env.WHITEBOARD_APPROVAL_REVIEW ?? join(dirname(out), 'review'));
const replacements = replacementsPath ? JSON.parse(await readFile(replacementsPath, 'utf8')) : {};
process.chdir(project);
const require = createRequire(join(project, 'package.json'));
const {bundle} = require('@remotion/bundler');
const {openBrowser, renderFrames, renderStill, selectComposition} = require('@remotion/renderer');
const narr = require('./scripts/narration.cjs');
const encoding = require('./scripts/browser-encode.json');
const [filterOption, videoFilters, ...videoEncoding] = encoding.video;
const {checkDeliveryEncode} = require('./scripts/check-delivery-encode.cjs');
const {FPS, timeNarration, videoBoards} = require('./scripts/board-model.cjs');
const {continuousCaption} = require('./src/videos/whiteboard/board/ContinuousChapter');
const {writingProgress} = require('./src/videos/whiteboard/board/PresentationChrome');
const {drawSchedule} = require('./src/videos/whiteboard/board/boardInk');
const {eraseEvents, planFixedPen, fixedPenProblems} = require('./src/videos/whiteboard/board/presentationMotion.cjs');
const {verifyApprovals} = require('./scripts/approved-proofs.cjs');
const {reviewPageEvidence} = require('./scripts/make-pages.cjs');
const story = require('./scripts/story.cjs').readStory();
const ledger = new URL('./approved.json', import.meta.url);
verifyApprovals(ledger, {...JSON.parse(await readFile(join(review, 'ch2-approval-evidence.json'), 'utf8')),
  ...reviewPageEvidence(await readFile(join(review, 'index.html'), 'utf8'), story)}, 'proof');
await copyFile(ledger, join(project, 'approved.json'));
const {animatedPlan} = require('./scripts/check-animated-chapter.cjs');
const {checkAudioSilence} = require('./scripts/check-video.cjs');
const {openingReport, openingReportPath} = require('./scripts/check-titles.cjs');
const chapter = story.chapters.find(chapter => chapter.id === 'extract-with-rules');
const lines = narr.narrationLines(story, chapter);
const name = narr.videoName(story, chapter, undefined, voice);
const oldFile = join(project, 'out/video', name);
const old = JSON.parse(await readFile(narr.sidecar(oldFile), 'utf8'));
if (old.voice !== voice) throw new Error('The narration report belongs to another voice');
const changed = lines.filter(line => {
  const clip = old.clips[line.id];
  return !clip || clip.text !== line.text || (clip.speechInput ?? line.text) !== (line.speechInput ?? line.text);
}).map(line => line.id);
if (Object.keys(replacements).sort().join() !== changed.sort().join()) {
  throw new Error('Supply verified replacement audio only for: ' + changed.join(', '));
}
const clips = {...old.clips, ...replacements};
const timing = narr.narrationTiming(lines, clips);
const board = videoBoards.find(board => board.id === chapter.id);
const timed = timeNarration(board.timeline, timing, FPS);
const sourceCues = timed.cues;
const overviewStart = animatedPlan(board, timed, FPS).find(beat => beat.whole).start;
for (const file of ['chapterTwoCompositionSample.tsx', 'chapterTwoCaptionDesigns.ts', 'chapterTwoApprovedInk.json']) {
  await copyFile(new URL('./src/' + file, import.meta.url), join(project, 'src', file));
}
const {chapterSamples, sampleStrokes, titleCard} = require('./src/chapterTwoCompositionSample');
const {sectionHeading} = require('./src/videos/whiteboard/board/PresentationChrome');
const naturalLength = strokes => drawSchedule(strokes, 0, FPS).at(-1)?.end ?? 1;
const titleEnd = Math.min(3 * FPS, sourceCues[0].end - 3 * FPS);
if (titleEnd < FPS) throw new Error('The opening cue needs time for the title and opening artwork');
const draft = [...sourceCues.map((cue, i) => ({id: i ? cue.id : 'opening', start: i ? cue.start : titleEnd, cueIndex: i})),
  {id: 'whole-captioned', start: overviewStart, cueIndex: sourceCues.length - 1}].map((view, i, all) => {
  const end = all[i + 1]?.start ?? timed.timeline.duration;
  const heading = chapterSamples[i].heading;
  const newHeading = heading && chapterSamples[i - 1]?.heading?.id !== heading.id;
  const art = chapterSamples[i];
  return {...view, end, heading, headingFrames: newHeading ? naturalLength(sectionHeading(heading)) : 0,
    naturalFrames: naturalLength([...art.groups.flatMap(sampleStrokes), ...art.links ?? []])};
});
const plan = planFixedPen([{id: 'title', start: 0, end: titleEnd, cueIndex: 0,
  naturalFrames: naturalLength(titleCard.strokes), headingFrames: 0}, ...draft], sourceCues, FPS);
const {cues, pauses, frames} = plan;
const slate = plan.views;
const [title, ...views] = slate;
const speedIssues = fixedPenProblems(slate);
if (speedIssues.length) throw new Error(speedIssues.join('\n'));
console.log(JSON.stringify({voice, frames, pauses, draws: slate.length}));
if (views.map(view => view.id).join() !== chapterSamples.map(sample => sample.id).join()) {
  throw new Error('Narration cue order and storyboard order differ');
}
const wipes = eraseEvents(slate, FPS);
const pictures = [];
const holds = [];
const captions = [];
let previousCaption = '';
for (const [index, view] of slate.entries()) {
  const sample = index - 1;
  const wipe = wipes[index];
  if (sample >= 0 && wipe) views[sample].checkpoint = Math.min(views[sample].checkpoint, wipe.start - 1);
  for (let frame = view.start; frame < view.end; frame++) {
    const caption = continuousCaption(frame, cues, timing, FPS) ?? '';
    if (caption && caption !== previousCaption) captions.push({frame, text: caption});
    previousCaption = caption;
    const progress = writingProgress(frame, view.bodyStart, view.rest);
    const headingProgress = view.bodyStart === view.start ? 1 : writingProgress(frame, view.start, view.bodyStart);
    const erase = wipe && frame >= wipe.start && (frame - wipe.start + 1) / (wipe.end - wipe.start);
    const picture = {sample, caption, progress, headingProgress, erase: erase || undefined, legacyPace: true};
    if (JSON.stringify(pictures.at(-1)) === JSON.stringify(picture)) holds[holds.length - 1]++;
    else {
      pictures.push(picture);
      holds.push(1);
    }
  }
}

await mkdir(out, {recursive: true});
const work = await mkdtemp(join(out, '.approved-'));
const entry = await mkdtemp(join(project, 'src/.approved-chapter-'));
let browser, serveUrl;
try {
  const entryPoint = join(entry, 'index.ts');
  await writeFile(entryPoint, "import {registerRoot} from 'remotion';\nimport {SampleRoot} from '../chapterTwoCompositionSample';\nregisterRoot(SampleRoot);\n");
  serveUrl = await bundle({entryPoint});
  browser = await openBrowser('chrome', {browserExecutable: process.env.WHITEBOARD_CHROME || null});
  const renderer = {serveUrl, puppeteerInstance: browser};
  const inputProps = {pictures};
  const composition = await selectComposition({...renderer, id: 'chapter-two-approved', inputProps});
  if (restStills) {
    const requested = new Set(['bootstrap-patterns-caption-7', 'where-patterns-stop-caption-3']);
    const proof = [];
    for (const view of views.filter(view => requested.has(view.id))) {
      const lastRest = (wipes.find(wipe => wipe.id === view.id)?.start ?? view.end) - 1;
      for (const [position, at] of [['checkpoint', view.checkpoint], ['last-rest', lastRest]]) {
        let end = 0;
        const frame = holds.findIndex(hold => (end += hold) > at);
        const name = voice + '-' + view.id + '-' + position + '.png';
        await renderStill({...renderer, composition, inputProps, frame, imageFormat: 'png', output: join(out, name)});
        proof.push({id: view.id, position, at, seconds: at / FPS, name});
      }
    }
    await writeFile(join(out, voice + '.json'), JSON.stringify(proof, null, 2) + '\n');
  } else {
    await renderFrames({...renderer, composition, inputProps, muted: true, concurrency: 2,
      outputDir: work, imageFormat: 'png', onStart: () => console.log(`Drawing ${pictures.length} distinct frames (${voice})`),
      onFrameUpdate: count => { if (count % 100 === 0) console.log(`Drawn ${count}/${pictures.length}`); }});
    const files = (await readdir(work)).filter(file => file.endsWith('.png')).sort();
    if (files.length !== pictures.length) throw new Error('Missing rendered frames');
    const concat = join(work, 'pictures.txt');
    await writeFile(concat, files.map((file, i) =>
      `file ${file}\noption framerate ${FPS}\nduration ${(holds[i] / FPS).toFixed(9)}\n`).join('') +
      `file ${files.at(-1)}\noption framerate ${FPS}\n`);
    const unchanged = !changed.length && JSON.stringify(old.cues) === JSON.stringify(cues);
    const audio = unchanged ? oldFile : join(work, 'narration.wav');
    if (!unchanged && !changed.length) {
      execFileSync('python3', [join(project, 'scripts/insert-narration-pauses.py'), oldFile, audio,
        JSON.stringify({fps: FPS, previous: old.cues, cues, frames})], {stdio: 'inherit'});
    } else if (!unchanged) {
      const mix = join(work, 'mix.json');
      await writeFile(mix, JSON.stringify({fps: FPS, frames, cues: cues.map(cue => ({
        id: cue.id, start: cue.start, file: clips[cue.id].file,
      }))}));
      execFileSync('python3', [join(project, 'scripts/voice_mix.py'), mix, audio], {stdio: 'inherit'});
    }
    const output = join(work, name);
    const encode = [
      ...(changed.length ? ['-af', `loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,atrim=end_sample=${Math.round(frames * 48000 / FPS)}`] : []),
      '-c:a', 'aac', '-b:a', '160k'];
    // Limit the picture frames before muxing existing AAC so the frame limit cannot drop its last packet.
    const picture = unchanged ? join(work, 'picture.mp4') : output;
    const audioInput = unchanged ? [] : ['-i', audio];
    const audioStream = unchanged ? ['-an'] : ['-map', '1:a:0', ...encode];
    execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', concat, ...audioInput,
      '-map', '0:v:0', ...audioStream,
      filterOption, `fps=${FPS},${videoFilters}`, '-frames:v', String(frames),
      ...videoEncoding, ...encoding.container, picture], {stdio: 'inherit'});
    if (unchanged) {
      execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-i', picture, '-i', audio,
        '-map', '0:v:0', '-map', '1:a:0', '-c', 'copy', ...encoding.container, output], {stdio: 'inherit'});
    }
    checkDeliveryEncode(output);
    if (Math.abs(narr.trackDuration(output, 'v:0') - frames / FPS) > 1 / FPS) throw new Error('Picture duration differs from cues');
    checkAudioSilence(output, lines, cues, FPS, pauses);
    const report = {voice, clips, cues, fps: FPS, duration: frames / FPS, storyboard: {views, captions, title, wipes, pauses}};
    await writeFile(narr.sidecar(output), JSON.stringify(report, null, 2) + '\n');
    await writeFile(openingReportPath(output), JSON.stringify(openingReport(output, story, chapter)) + '\n');
    await rename(output, join(out, name));
    await rename(narr.sidecar(output), narr.sidecar(join(out, name)));
    await rename(openingReportPath(output), openingReportPath(join(out, name)));
    if (!changed.length && oldFile !== join(out, name)) execFileSync('python3',
      [join(project, 'scripts/check-narration-pauses.py'), oldFile, join(out, name)], {stdio: 'inherit'});
    require('./scripts/check-approved-storyboard.cjs').checkApprovedStoryboard(join(out, name), review, report);
  }
} finally {
  await browser?.close({silent: true});
  await Promise.all([serveUrl, work, entry].filter(Boolean).map(path => rm(path, {recursive: true, force: true})));
}
