import {execFileSync, spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir, mkdtemp, readFile, readdir, writeFile, copyFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const [project, board, voiceDir, output] = process.argv.slice(2).map(path => resolve(path));
const source = dirname(fileURLToPath(import.meta.url));
const engine = resolve(source, '../../engine');
const require = createRequire(join(project, 'package.json'));
const {bundle} = require('@remotion/bundler');
const {openBrowser, renderFrames, selectComposition} = require('@remotion/renderer');
const {unitTimeline} = require(join(engine, 'scripts/unit-delivery.cjs'));
const {verifyApprovals} = require(join(engine, 'scripts/approved-proofs.cjs'));
const {video: [, filter, ...encode], container} = require(join(engine, 'scripts/browser-encode.json'));
const {checkDeliveryEncode} = require(join(engine, 'scripts/check-delivery-encode.cjs'));
const json = async file => JSON.parse(await readFile(file, 'utf8'));
const digest = async file => createHash('sha256').update(await readFile(file)).digest('hex');
const proofFile = join(board, 'checks.json');
const proof = await json(proofFile);
if (!proof.approved || !proof.reviews?.length) throw new Error('Approve the unit stills first');
const ledger = join(source, 'approved.json');
verifyApprovals(ledger, proof.evidence, 'canvas', {boardStillsOnly: true, retainedBoard: true, features: ['unit-artwork']});
const approvals = (await json(ledger)).boardReview;
const number = Object.keys(approvals.chapters).indexOf(proof.plan.chapter) + 1;
if (!number || proof.plan.stops.length !== approvals.chapters[proof.plan.chapter]) throw new Error('Missing unit board approval');
const moduleName = 'chapterThreeContinuous';
for (const name of ['accumulatingChapter.tsx', moduleName + '.tsx']) {
  await copyFile(join(source, 'src', name), join(project, 'src', name));
}
await mkdir(output, {recursive: true});
const serveUrl = await bundle({entryPoint: join(project, 'src/accumulatingChapterEntry.ts')});
const browser = await openBrowser('chrome', {browserExecutable: process.env.WHITEBOARD_CHROME || null});
const args = {serveUrl, puppeteerInstance: browser};
function encodeVideo(cmd) {
  return new Promise((ok, fail) => {
    const process = spawn('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...cmd], {stdio: 'inherit'});
    process.once('error', fail);
    process.once('exit', code => code === 0 ? ok() : fail(new Error('Video encoding failed: ' + code)));
  });
}
try {
  const design = (await selectComposition({...args, id: 'continuous-plan'})).defaultProps.data;
  if (JSON.stringify(design.ink) !== JSON.stringify(proof.plan.ink)) throw new Error('Render the same artwork as the approved stills');
  const fps = design.deliveryFps;
  for (const voice of ['female', 'male']) {
    const track = await json(join(voiceDir, voice + '.json'));
    if (track.voice !== voice) throw new Error('Wrong voice source');
    const {clips} = track;
    const phraseRanges = {};
    for (const stop of proof.plan.stops) {
      const clip = clips[stop.id];
      if (!clip || await digest(clip.file) !== clip.sha256) throw new Error(stop.id + ': clip hash mismatch');
      if (stop.pointsTo?.length) {
        phraseRanges[stop.id] = JSON.parse(execFileSync(process.env.WHITEBOARD_PHONEME_PYTHON ?? 'python3',
          [join(engine, 'scripts/retained-voice-boundary.py'), process.env.WHITEBOARD_VOICE_HOME ?? ''],
          {input: JSON.stringify({...clip, phrases: stop.pointsTo.map(point => point.phrase)}),
            encoding: 'utf8', env: {...process.env, HF_HUB_OFFLINE: '1'}}));
      }
    }
    const timeline = unitTimeline(proof, clips, phraseRanges, fps);
    const work = await mkdtemp(join(output, '.' + voice + '-'));
    const pictures = join(work, 'frames');
    await mkdir(pictures);
    const inputProps = {view: 'delivery', deliveryFrames: timeline.frames, pointing: timeline.pointing};
    const composition = await selectComposition({...args, id: 'continuous-delivery', inputProps});
    if (composition.durationInFrames !== timeline.frames.length) throw new Error('Unit delivery frame count mismatch');
    console.log(voice + ': rendering ' + timeline.frames.length + ' distinct frames');
    await renderFrames({...args, composition, inputProps, outputDir: pictures, muted: true,
      concurrency: 3, imageFormat: 'jpeg', jpegQuality: 98,
      onFrameUpdate: count => { if (count % 240 === 0) console.log(voice + ': rendered frame ' + count); }});
    const files = (await readdir(pictures)).filter(file => /\.jpe?g$/u.test(file)).sort();
    if (files.length !== timeline.frames.length) throw new Error('Incomplete unit frames');
    const entries = files.map(file => "file '" + join(pictures, file).replaceAll("'", "'\\''") + "'\noption framerate " + fps + '\n');
    const concat = join(work, 'video.txt'), mix = join(work, 'mix.json'), wav = join(work, 'mix.wav');
    await writeFile(concat, entries.map((entry, i) => entry + 'duration ' + (timeline.counts[i] / fps).toFixed(9) + '\n').join('') + entries.at(-1));
    await writeFile(mix, JSON.stringify({fps, frames: timeline.length, cues: timeline.cues.map(cue => ({...cue, file: clips[cue.id].file}))}));
    execFileSync('python3', [join(engine, 'scripts/voice_mix.py'), mix, wav]);
    const path = join(output, 'ch' + number + (voice === 'male' ? '-male' : '') + '.mp4');
    await encodeVideo(['-f', 'concat', '-safe', '0', '-i', concat, '-i', wav, '-vf', `fps=${fps},${filter}`,
      '-frames:v', String(timeline.length), ...encode, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000',
      '-c:a', 'aac', '-b:a', '160k', ...container, path]);
    checkDeliveryEncode(path);
    await writeFile(path + '.opening.json', JSON.stringify({
      opening: [`第${number}章`, proof.plan.title], caption: proof.plan.stops[0].text, sha256: await digest(path),
    }) + '\n');
    const {views, wipes, pauses, recaps, pointing, cues, length} = timeline;
    const retainedBoard = {proofSha256: await digest(proofFile), views, wipes, pauses, recaps, pointing, phraseRanges,
      cadence: {fps, frames: design.paceFrames}};
    await writeFile(path + '.narration.json', JSON.stringify({voice, fps, duration: length / fps, clips, cues, retainedBoard}, null, 2) + '\n');
    console.log(path + ' ' + (length / fps).toFixed(2) + 's');
  }
} finally {
  await browser.close({silent: true});
}
