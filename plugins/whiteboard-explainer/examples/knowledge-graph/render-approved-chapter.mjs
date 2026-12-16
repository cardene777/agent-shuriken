import {execFileSync} from 'node:child_process';
import {copyFile, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';

const [projectPath, outputPath, voice, replacementsPath] = process.argv.slice(2);
if (!projectPath || !outputPath || !['female', 'male'].includes(voice)) {
  throw new Error('Pass the scaffolded project, output directory, female or male, and optional replacement clips JSON.');
}
const project = resolve(projectPath), out = resolve(outputPath);
const replacements = replacementsPath ? JSON.parse(await readFile(replacementsPath, 'utf8')) : {};
process.chdir(project);
const require = createRequire(join(project, 'package.json'));
const {bundle} = require('@remotion/bundler');
const {openBrowser, renderFrames, selectComposition} = require('@remotion/renderer');
const narr = require('./scripts/narration.cjs');
const {FPS, timeNarration, videoBoards} = require('./scripts/board-model.cjs');
const {continuousCaption} = require('./src/videos/whiteboard/board/ContinuousChapter');
const {animatedPlan} = require('./scripts/check-animated-chapter.cjs');
const {checkAudioSilence} = require('./scripts/check-video.cjs');
const {openingReport, openingReportPath} = require('./scripts/check-titles.cjs');
const story = require('./scripts/story.cjs').readStory();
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
const {cues} = timed;
const overviewStart = animatedPlan(board, timed, FPS).find(beat => beat.whole).start;
for (const file of ['chapterTwoCompositionSample.tsx', 'chapterTwoCaptionDesigns.ts']) {
  await copyFile(new URL('./src/' + file, import.meta.url), join(project, 'src', file));
}
const {chapterSamples} = require('./src/chapterTwoCompositionSample');
const frames = timed.timeline.duration;
const titleEnd = Math.min(3 * FPS, cues[0].end - 3 * FPS);
if (titleEnd < FPS) throw new Error('The opening cue needs time for the title and opening artwork');
const title = {start: 0, rest: Math.round(titleEnd * .6), end: titleEnd};
const views = [...cues.map((cue, i) => ({id: i ? cue.id : 'opening', start: i ? cue.start : titleEnd})),
  {id: 'whole-captioned', start: overviewStart}].map((view, i, all) => {
  const end = all[i + 1]?.start ?? frames;
  const heading = chapterSamples[i].heading;
  const newHeading = heading && chapterSamples[i - 1]?.heading?.id !== heading.id;
  const bodyStart = view.start + (newHeading ? Math.round(.7 * FPS) : 0);
  const rest = Math.min(end - FPS / 2, bodyStart + 2 * FPS);
  const restAt = Math.max(view.start, Math.floor(rest));
  if (restAt <= bodyStart) throw new Error(view.id + ': the cue has no time to draw from empty');
  return {...view, end, rest: restAt, heading, bodyStart, checkpoint: Math.min(end - 1, i ? (cues[Math.min(i, cues.length - 1)].end - 1) : cues[0].end - 1)};
});
if (views.map(view => view.id).join() !== chapterSamples.map(sample => sample.id).join()) {
  throw new Error('Narration cue order and storyboard order differ');
}
const pictures = [];
const holds = [];
const captions = [];
let previousCaption = '';
for (const [sample, view] of [[-1, {...title, bodyStart: 0}], ...views.entries()]) {
  for (let frame = view.start; frame < view.end; frame++) {
    const caption = continuousCaption(frame, cues, timing, FPS) ?? '';
    if (caption && caption !== previousCaption) captions.push({frame, text: caption});
    previousCaption = caption;
    const progress = frame >= view.rest ? 1 :
      Math.floor(Math.max(0, frame - view.bodyStart) / 3) * 3 / (view.rest - view.bodyStart);
    const headingProgress = view.bodyStart === view.start ? 1 :
      Math.min(1, (frame - view.start) / (view.bodyStart - view.start));
    const picture = {sample, caption, progress, headingProgress};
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
  await renderFrames({...renderer, composition, inputProps, muted: true, concurrency: 3,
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
  if (!unchanged) {
    const mix = join(work, 'mix.json');
    await writeFile(mix, JSON.stringify({fps: FPS, frames, cues: cues.map(cue => ({
      id: cue.id, start: cue.start, file: clips[cue.id].file,
    }))}));
    execFileSync('python3', [join(project, 'scripts/voice_mix.py'), mix, audio], {stdio: 'inherit'});
  }
  const output = join(work, name);
  const encode = unchanged ? ['-c:a', 'copy'] : ['-af',
    `loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,atrim=end_sample=${Math.round(frames * 48000 / FPS)}`,
    '-c:a', 'aac', '-b:a', '160k'];
  execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', concat, '-i', audio,
    '-map', '0:v:0', '-map', '1:a:0', '-vf', `fps=${FPS},format=yuv420p`, '-frames:v', String(frames),
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '17', ...encode, '-movflags', '+faststart', output], {stdio: 'inherit'});
  if (Math.abs(narr.trackDuration(output, 'v:0') - frames / FPS) > 1 / FPS) throw new Error('Picture duration differs from cues');
  checkAudioSilence(output, lines, cues, FPS);
  await writeFile(narr.sidecar(output), JSON.stringify({voice, clips, cues, fps: FPS, duration: frames / FPS,
    storyboard: {views, captions, title}}, null, 2) + '\n');
  await writeFile(openingReportPath(output), JSON.stringify(openingReport(output, story, chapter)) + '\n');
  await rename(output, join(out, name));
  await rename(narr.sidecar(output), narr.sidecar(join(out, name)));
  await rename(openingReportPath(output), openingReportPath(join(out, name)));
} finally {
  await browser?.close({silent: true});
  await Promise.all([serveUrl, work, entry].filter(Boolean).map(path => rm(path, {recursive: true, force: true})));
}
