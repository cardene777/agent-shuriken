import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir, readFile, readdir, writeFile, copyFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const [projectArg, stillsArg, previousArg, outArg, numberArg] = process.argv.slice(2);
const modules = ['chapterOneBoard', 'chapterTwoBoard', 'chapterThreeContinuous'];
const number = Number(numberArg), chapterModule = modules[number - 1];
if (!chapterModule || !outArg) throw new Error('Pass PROJECT BOARD_STILLS VERIFIED_VIDEO_DIR OUTPUT_DIR CHAPTER_NUMBER');
const source = dirname(fileURLToPath(import.meta.url));
const engine = resolve(source, '../../engine');
const [project, stills, previous, out] = [projectArg, stillsArg, previousArg, outArg].map(path => resolve(path));
const json = async file => JSON.parse(await readFile(file, 'utf8'));
const require = createRequire(join(project, 'package.json'));
const {previewFrames} = require(join(engine, 'src/videos/whiteboard/board/accumulatingBoard.cjs'));
const {checkDeliveryEncode} = require(join(engine, 'scripts/check-delivery-encode.cjs'));
const {overviewEndFrame} = require(join(engine, 'scripts/retained-overview.cjs'));
const {video: [, videoFilters, ...videoEncoding], container} = require(join(engine, 'scripts/browser-encode.json'));
const {bundle} = require('@remotion/bundler');
const {openBrowser, renderFrames, selectComposition} = require('@remotion/renderer');
const digest = data => createHash('sha256').update(data).digest('hex');
const proofFile = join(stills, 'checks.json');
const proof = await json(proofFile);
if (!proof.approved) throw new Error('The retained board stills must pass before video');
const timingOnly = process.argv.includes('--verify-timing');
const work = join(out, '.board-ch' + number);
const pictures = join(work, 'frames');
await mkdir(pictures, {recursive: true});

function run(command, args, maxBuffer = 20 * 1024 * 1024) {
  const result = spawnSync(command, args, {maxBuffer});
  if (result.status !== 0) throw new Error(result.error?.message ?? result.stderr.toString());
  return result.stdout;
}

for (const name of ['chapterThreeStoryboard.tsx', 'accumulatingChapter.tsx', chapterModule + '.tsx']) {
  await copyFile(join(source, 'src', name), join(project, 'src', name));
}
for (const name of ['accumulatingBoard.cjs', 'accumulatingBoard.d.cts', 'ArrowPart.tsx', 'arrowDesign.cjs', 'arrowDesign.d.cts',
  'brushProfile.cjs', 'brushProfile.d.cts', 'PresentationChrome.tsx', 'BoardWipe.tsx', 'teachingDrawingParts.ts']) {
  const file = 'src/videos/whiteboard/board/' + name;
  await copyFile(join(engine, file), join(project, file));
}
const entryPoint = join(project, 'src/accumulatingChapterEntry.ts');
await writeFile(entryPoint, `import {registerRoot} from 'remotion';\nimport {ContinuousRoot} from './${chapterModule}';\nregisterRoot(ContinuousRoot);\n`);
const serveUrl = await bundle({entryPoint});
const browser = await openBrowser('chrome', {browserExecutable: process.env.WHITEBOARD_CHROME || null});
const browserArgs = {serveUrl, puppeteerInstance: browser};

let current, shots, fps;
try {
  current = (await selectComposition({...browserArgs, id: 'continuous-plan'})).defaultProps.data;
  const stops = proof.plan.stops;
  if (current.chapter !== proof.plan.chapter || JSON.stringify(current.ink) !== JSON.stringify(proof.plan.ink)) {
    throw new Error('The rendered board differs from its approved stills');
  }
  fps = current.deliveryFps;
  const budgets = Object.fromEntries(stops.map(stop => [stop.id, 0]));
  shots = [{i: 0, camera: stops[0].camera, progress: 0}, ...previewFrames(stops,
    stop => current.paceFrames[stops.indexOf(stop)], stops.length, budgets)];
  const inputProps = {view: 'delivery', cameras: stops.map(stop => stop.camera)};
  const composition = await selectComposition({...browserArgs, id: 'continuous-delivery', inputProps});
  if (composition.durationInFrames !== shots.length) throw new Error('Delivery does not use the approved timing plan');
  console.log('Chapter ' + number + ': ' + shots.length + ' unique frames shared by both voices');
  const ready = join(work, 'ready.json');
  const revision = digest(await readFile(proofFile)) + ':' + digest(JSON.stringify(shots));
  if (timingOnly && await readFile(ready, 'utf8').catch(() => '') !== revision) {
    throw new Error('The cached render does not match the current board cadence');
  }
  if (!timingOnly && await readFile(ready, 'utf8').catch(() => '') !== revision) {
    await renderFrames({...browserArgs, composition, inputProps, muted: true,
      concurrency: 2, outputDir: pictures, imageFormat: 'jpeg', jpegQuality: 98,
      onFrameUpdate: count => { if (count % 240 === 0) console.log('Chapter ' + number + ': frame ' + count); }});
    await writeFile(ready, revision);
  }
} finally {
  await browser.close({silent: true});
}

const images = (await readdir(pictures)).filter(file => file.endsWith('.jpeg') || file.endsWith('.jpg')).sort();
if (images.length !== shots.length) throw new Error('Incomplete board frame sequence');
const stops = proof.plan.stops;
const voiceInputs = ['female', 'male'];
for (const voice of voiceInputs) {
  const name = 'ch' + number + (voice === 'male' ? '-male' : '') + '.mp4';
  const cadence = {fps, frames: current.paceFrames};
  if (timingOnly) {
    const reportFile = join(out, name + '.narration.json');
    const existing = await json(reportFile);
    if (existing.fps !== fps || existing.retainedBoard.proofSha256 !== digest(await readFile(proofFile)) ||
      existing.retainedBoard.views.some((view, i) => view.drawingFrames !== cadence.frames[i])) {
      throw new Error('The encoded timeline does not preserve the shared chapter one drawing schedule: ' + name);
    }
    existing.retainedBoard.cadence = cadence;
    await writeFile(reportFile, JSON.stringify(existing, null, 2) + '\n');
    console.log(name + ': drawing matches chapter one schedule');
    continue;
  }
  const original = await json(join(previous, name + '.narration.json'));
  if (original.voice !== voice) throw new Error('Verified source belongs to a different voice');
  const clips = {};
  const sourceClips = Object.entries(original.clips);
  const wavDir = join(work, voice);
  await mkdir(wavDir, {recursive: true});
  const checked = new Set();
  for (const [index, stop] of stops.entries()) {
    const previousCue = original.clips[stop.id] ??
      original.clips[stop.id.replace(/-part-\d+$/, '')];
    const exact = previousCue?.text === stop.text ? previousCue : sourceClips.find(([, c]) => c.text === stop.text)?.[1];
    const related = stop.id.startsWith('title') ? sourceClips.find(([id]) => id.endsWith(':opening'))?.[1] : previousCue;
    const origin = exact ?? related ?? (stop.mode === 'overview' ?
      sourceClips.find(([id, c]) => id.endsWith(':opening') && c.text.endsWith(stop.text))?.[1] : undefined);
    if (!origin || origin.trials.at(-1)?.status !== 'match') throw new Error('No verified local waveform for ' + stop.id);
    if (!checked.has(origin.file)) {
      if (digest(await readFile(origin.file)) !== origin.sha256) throw new Error('Unverified audio bytes: ' + stop.id);
      checked.add(origin.file);
    }
    if (exact) {
      clips[stop.id] = exact;
      continue;
    }
    const part = stop.mode === 'overview' ? 1 : Number(/-part-(\d+)$/.exec(stop.id)?.[1] ?? 1) - 1;
    let start = part === 0 ? 0 : origin.pointing?.['caption:' + part];
    if (start === undefined && stop.mode === 'overview' && origin.text.endsWith(stop.text)) {
      const aligned = spawnSync(process.env.WHITEBOARD_PHONEME_PYTHON ?? 'python3',
        [join(engine, 'scripts/retained-voice-boundary.py'), process.env.WHITEBOARD_VOICE_HOME ?? ''],
        {input: JSON.stringify({...origin, boundary: origin.text.length - stop.text.length}), encoding: 'utf8',
          env: {...process.env, HF_HUB_OFFLINE: '1', HF_HUB_DISABLE_IMPLICIT_TOKEN: '1'}});
      if (aligned.status !== 0) throw new Error(aligned.error?.message ?? aligned.stderr);
      start = Number(aligned.stdout.trim());
    }
    let end = origin.pointing?.['caption:' + (part + 1)] ?? origin.seconds;
    if (start === undefined || !(end > start)) throw new Error('No verified speech boundary for ' + stop.id);
    const silence = spawnSync('ffmpeg', ['-nostdin', '-hide_banner', '-ss', String(start), '-t', String(end - start),
      '-i', origin.file, '-af', 'silencedetect=noise=-45dB:d=0.33', '-f', 'null', '-'], {encoding: 'utf8'});
    if (silence.status !== 0) throw new Error(silence.error?.message ?? silence.stderr);
    const tail = [...silence.stderr.matchAll(/silence_start: (\S+)[\s\S]*?silence_end: (\S+)/g)].at(-1);
    if (tail && end - start - Number(tail[2]) < .025) {
      end = Math.min(end, start + Number(tail[1]) + .24);
    }
    const file = join(wavDir, String(index) + '.wav');
    run('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-i', origin.file, '-ss', String(start), '-t', String(end - start),
      '-c:a', 'pcm_s16le', file]);
    clips[stop.id] = {...origin, text: stop.text, file, sha256: digest(await readFile(file)), seconds: end - start,
      source: {file: origin.file, sha256: origin.sha256, text: origin.text, start, end}};
  }
  const takes = [];
  const cues = [], views = [], wipes = [], pauses = [];
  let cursor = 0, next = 0;
  for (const [i, stop] of stops.entries()) {
    const first = next;
    while (shots[next]?.i === i) next++;
    const firstSpeech = shots.findIndex((shot, j) => j >= first && j < next && !shot.moving && !shot.erase && (i > 0 || j > 0));
    if (firstSpeech < 0) throw new Error('A board stop has no reading range: ' + stop.id);
    const speech = Math.ceil(clips[stop.id].seconds * fps);
    const natural = next - first;
    const cue = {id: stop.id, start: cursor + firstSpeech - first, end: cursor + firstSpeech - first + speech};
    const restsAt = cursor + natural - 1;
    const end = stop.mode === 'overview'
      ? overviewEndFrame(restsAt, cue.end, fps) - cursor
      : Math.max(natural, firstSpeech - first + speech) + 2;
    if (i) pauses.push({after: cues.at(-1).id, frames: Math.max(0, cue.start - cues.at(-1).end)});
    cues.push(cue);
    const moved = shots.slice(first, next).filter(shot => shot.moving).length;
    const wiped = shots.slice(first, next).filter(shot => shot.erase !== undefined).length;
    views.push({id: stop.id, start: cursor, rest: restsAt, end: cursor + end, motionFrames: moved,
      drawingFrames: next - firstSpeech - 1, caption: stop.text});
    if (views.at(-1).drawingFrames !== cadence.frames[i]) throw new Error('Pen cadence changed: ' + stop.id);
    if (wiped) wipes.push({id: stop.id, start: cursor + moved, end: cursor + moved + wiped});
    for (let j = first; j < next; j++) takes.push({j, frames: j === next - 1 ? end - natural + 1 : 1});
    cursor += end;
  }
  const path = j => `file '${join(pictures, images[j]).replaceAll("'", "'\\''")}'\noption framerate ${fps}\n`;
  const concat = join(wavDir, 'video.txt');
  await writeFile(concat, takes.map(take => path(take.j) + `duration ${(take.frames / fps).toFixed(9)}\n`).join('') + path(takes.at(-1).j));
  const mix = join(wavDir, 'mix.json'), wav = join(wavDir, 'mix.wav');
  await writeFile(mix, JSON.stringify({fps, frames: cursor, cues: cues.map(cue => ({...cue, file: clips[cue.id].file}))}));
  run('python3', [join(engine, 'scripts/voice_mix.py'), mix, wav]);
  const target = join(out, name);
  run('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', concat, '-i', wav,
    '-vf', `fps=${fps},${videoFilters}`, '-frames:v', String(cursor), ...videoEncoding,
    '-af', `loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,atrim=end_sample=${cursor * 48000 / fps}`,
    '-c:a', 'aac', '-b:a', '160k', ...container, target]);
  checkDeliveryEncode(target);
  await writeFile(target + '.opening.json', JSON.stringify({
    opening: [`第${number}章`, proof.plan.title], caption: stops[0].text, sha256: digest(await readFile(target)),
  }) + '\n');
  await writeFile(target + '.narration.json', JSON.stringify({voice, clips, cues, fps, duration: cursor / fps,
    retainedBoard: {proofSha256: digest(await readFile(proofFile)), views, wipes, pauses, cadence}}, null, 2) + '\n');
  console.log(name + ' ' + (cursor / fps).toFixed(2) + 's');
}
