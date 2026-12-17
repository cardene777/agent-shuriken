import {execFileSync} from 'node:child_process';
import {access, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';

const [projectPath, ...voiceInputs] = process.argv.slice(2);
if (!projectPath) {
  throw new Error('Pass the scaffolded project and female=VERIFIED_CLIPS_JSON');
}
const project = resolve(projectPath);
const match = /^female=(.+)$/.exec(voiceInputs[0] ?? '');
if (!match || voiceInputs.length !== 1) throw new Error('Pass one verified narration input as female=<report.json>');
const input = JSON.parse(await readFile(resolve(match[1]), 'utf8'));
if (input.voice && input.voice !== 'female') throw new Error('The report uses an unsupported reference voice');
const voiceInput = {voice: 'female', clips: input.clips ?? input};
process.chdir(project);
const require = createRequire(join(project, 'package.json'));
const {authoredChapter, authoredArtwork, authoredLines, checkAuthoredBoards, planAuthoredVideo, withAuthoredChapter} =
  require('./scripts/authored-chapter.cjs');
const {FPS} = require('./scripts/board-model.cjs');
const {sectionHeading, writingProgress} = require('./src/videos/whiteboard/board/PresentationChrome');
const {drawSchedule} = require('./src/videos/whiteboard/board/boardInk');
const {compositionRevision} = require('./scripts/scene-hashes.cjs');
const {checkDeliveryEncode} = require('./scripts/check-delivery-encode.cjs');
const {openingReport, openingReportPath} = require('./scripts/check-titles.cjs');
const {checkAudioSilence} = require('./scripts/check-video.cjs');
const {readStory, chapterVideoName} = require('./scripts/story.cjs');
const encoding = require('./scripts/browser-encode.json');
const {sidecar} = require('./scripts/narration.cjs');
const {bundle} = require('@remotion/bundler');
const {openBrowser, renderFrames, selectComposition} = require('@remotion/renderer');
const authored = authoredChapter();
if (!authored) throw new Error('Install the authored chapter definition in the scaffolded project');
const story = withAuthoredChapter(readStory());
const chapter = story.chapters.at(-1);
const out = join(project, 'out', 'video');
checkAuthoredBoards(authored, join(project, 'out', 'review'));
await mkdir(out, {recursive: true});
const work = await mkdtemp(join(out, '.authored-'));
const revision = createHash('sha256').update(compositionRevision())
  .update(await readFile(join(project, authored.story))).digest('hex');
const cache = join(project, 'out', '.authored-frames-' + revision.slice(0, 16));
const entry = await mkdtemp(join(project, 'src/.authored-'));
let browser, serveUrl;

const shots = [];
const shotIds = new Map();
function dedupe(shot) {
  const key = JSON.stringify(shot);
  if (!shotIds.has(key)) {
    shotIds.set(key, shots.length);
    shots.push(shot);
  }
  return shotIds.get(key);
}

function prepare({voice, clips}) {
  const plan = planAuthoredVideo(authored, clips, FPS);
  const {title, views, wipes} = plan.storyboard;
  const takes = [title, ...views].flatMap((view, i) => {
    const wipe = wipes[i];
    const cue = plan.cues[view.cueIndex];
    const text = plan.lines[view.cueIndex]?.text;
    return Array.from({length: view.end - view.start}, (_, local) => {
      const frame = view.start + local;
      const image = dedupe({
        index: i - 1,
        progress: writingProgress(frame, view.bodyStart, view.rest),
        headingProgress: view.headingFrames ? writingProgress(frame, view.start, view.bodyStart) : 1,
        caption: '',
        erase: wipe && frame >= wipe.start ? (frame - wipe.start + 1) / (wipe.end - wipe.start) : undefined,
      });
      const caption = cue && cue.start <= frame && frame < cue.end ? text : '';
      return {image, caption: captionShot(caption)};
    });
  });
  const holds = [];
  for (const take of takes) {
    if (holds.at(-1)?.image === take.image && holds.at(-1)?.caption === take.caption) holds.at(-1).frames++;
    else holds.push({...take, frames: 1});
  }
  return {voice, clips, holds, ...plan};
}

const captionShot = caption => dedupe({index: -1, progress: 0, caption, captionOnly: true});
function prepareArtwork() {
  const {title, boardStops, drawingFor} = authoredArtwork(authored);
  const natural = strokes => drawSchedule(strokes, 0, FPS).at(-1)?.end ?? 0;
  const boards = [{id: 'title'}, ...boardStops];
  const wipe = Math.round(.75 * FPS);
  for (const [i, board] of boards.entries()) {
    const headingFrames = board.scene && board.scene.id !== boards[i - 1]?.scene?.id ? natural(sectionHeading(board.scene)) : 0;
    const rest = headingFrames + natural(i === 0 ? title.strokes : drawingFor(i - 1));
    const index = i - 1;
    const motion = frame => ({
      index, progress: writingProgress(frame, headingFrames, rest),
      headingProgress: headingFrames ? writingProgress(frame, 0, headingFrames) : 1, caption: '',
    });
    for (let frame = 0; frame <= rest; frame++) dedupe(motion(frame));
    if (i < boards.length - 1) {
      for (let frame = 0; frame < wipe; frame++) dedupe({...motion(rest), erase: (frame + 1) / wipe});
    }
  }
  for (const caption of ['no-caption', ...authoredLines(chapter).map(line => line.text)]) {
    captionShot(caption === 'no-caption' ? '' : caption);
  }
}

try {
  prepareArtwork();
  const stillCount = shots.length;
  const plans = [prepare(voiceInput)];
  if (shots.length !== stillCount) throw new Error('The voice timeline added a frame to the fixed artwork');
  const key = createHash('sha256').update(JSON.stringify(shots)).digest('hex');
  const ready = join(cache, 'shots.sha256');
  if (!await access(ready).then(() => true, () => false) || (await readFile(ready, 'utf8')).trim() !== key) {
    await mkdir(cache, {recursive: true});
    const entryPoint = join(entry, 'index.ts');
    await writeFile(entryPoint, `import {registerRoot} from 'remotion';\nimport {ChapterThreeRoot} from '../${authored.source}';\nregisterRoot(ChapterThreeRoot);\n`);
    serveUrl = await bundle({entryPoint});
    browser = await openBrowser('chrome', {browserExecutable: process.env.WHITEBOARD_CHROME || null});
    const inputProps = {shots};
    const options = {serveUrl, puppeteerInstance: browser, inputProps};
    const composition = await selectComposition({...options, id: 'chapter-three-stills'});
    console.log('Rendering ' + shots.length + ' shared artwork and caption frames');
    await renderFrames({...options, composition, muted: true, concurrency: 2, outputDir: cache, imageFormat: 'png',
      onFrameUpdate: count => { if (count % 200 === 0) console.log('Rendered ' + count + '/' + shots.length); }});
    await writeFile(ready, key + '\n');
  }
  const pictures = (await readdir(cache)).filter(file => file.endsWith('.png')).sort();
  if (pictures.length !== shots.length) throw new Error('The rendered frame sequence is incomplete');
  for (const {voice, clips, holds, lines, cues, duration, storyboard} of plans) {
    const frames = Math.round(duration * FPS);
    const sequences = [];
    for (const field of ['image', 'caption']) {
      const concat = join(work, field + '-' + voice + '.txt');
      const picture = index => `file '${join(cache, pictures[index]).replaceAll("'", "'\\''")}'\noption framerate ${FPS}\n`;
      await writeFile(concat, holds.map(hold =>
        picture(hold[field]) + `duration ${(hold.frames / FPS).toFixed(9)}\n`).join('') + picture(holds.at(-1)[field]));
      sequences.push('-f', 'concat', '-safe', '0', '-i', concat);
    }
    const mix = join(work, 'mix-' + voice + '.json'), wav = join(work, voice + '.wav');
    await writeFile(mix, JSON.stringify({fps: FPS, frames, cues: cues.map(cue => ({
      id: cue.id, start: cue.start, file: clips[cue.id].file,
    }))}));
    execFileSync('python3', [join(project, 'scripts', 'voice_mix.py'), mix, wav], {stdio: 'inherit'});
    const name = chapterVideoName(story, chapter.number - 1, voice);
    const target = join(work, name);
    const [, videoFilters, ...videoEncoding] = encoding.video;
    execFileSync('ffmpeg', ['-nostdin', '-v', 'error', ...sequences,
      '-i', wav, '-map', '[video]', '-map', '2:a:0',
      '-filter_complex', `[0:v]fps=${FPS}[art];[1:v]fps=${FPS},format=rgba[text];[art][text]overlay=format=rgb,${videoFilters}[video]`,
      '-af', `loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,atrim=end_sample=${Math.round(duration * 48000)}`,
      '-c:a', 'aac', '-b:a', '160k', '-frames:v', String(frames),
      ...videoEncoding, ...encoding.container, target], {stdio: 'inherit'});
    checkDeliveryEncode(target);
    checkAudioSilence(target, lines, cues, FPS, storyboard.pauses);
    await writeFile(sidecar(target), JSON.stringify({voice, clips, cues, fps: FPS, duration, storyboard}, null, 2) + '\n');
    await writeFile(openingReportPath(target), JSON.stringify(openingReport(target, story, chapter)) + '\n');
    for (const path of [target, sidecar(target), openingReportPath(target)]) {
      await rename(path, join(out, path.slice(work.length + 1)));
    }
    console.log(name + ' ' + duration.toFixed(2) + ' seconds');
  }
} finally {
  await browser?.close({silent: true});
  await Promise.all([serveUrl, entry, work].filter(Boolean).map(path => rm(path, {recursive: true, force: true})));
}
