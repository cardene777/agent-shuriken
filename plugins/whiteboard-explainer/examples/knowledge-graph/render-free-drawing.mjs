import {execFileSync, spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {mkdir, mkdtemp, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {auditListBullets, cameraTimeline, connectorPhrases, fps, markerPhrases} from './free-drawing-camera.mjs';

const example = dirname(fileURLToPath(import.meta.url));
const engine = resolve(example, '../../engine');
const {voiceOption, voiceVideoName} = createRequire(import.meta.url)(join(engine, 'scripts/narration.cjs'));
const {voice: name, selection} = voiceOption(process.argv.slice(2));
const [projectArg, previousArg, outputArg, audio, mode] = selection;
if (audio !== '--reuse-audio' || !['--proof', '--render'].includes(mode)) {
  throw new Error('Usage: render-free-drawing.mjs <project> <verified narration.json> <output> --reuse-audio --proof|--render [--voice <name>]');
}
const [project, previous, output] = [projectArg, previousArg, outputArg].map(path => resolve(path));
const require = createRequire(join(project, 'package.json'));
const {bundle} = require('@remotion/bundler');
const {openBrowser, renderFrames, selectComposition} = require('@remotion/renderer');
const {build} = createRequire(require.resolve('@remotion/bundler'))('esbuild');
const {authoredLines} = require(join(engine, 'scripts/authored-chapter.cjs'));
const {verifyApprovals} = require(join(engine, 'scripts/approved-proofs.cjs'));
const {boardFont, minimumBoardContrast} = require(join(engine, 'src/videos/styles-v2/board-typography.cjs'));
const {minimumBoardText} = require(join(engine, 'scripts/free-drawing-camera.cjs'));
const {video: [, filter, ...encode], container} = require(join(engine, 'scripts/browser-encode.json'));
const json = async file => JSON.parse(await readFile(file, 'utf8'));
const hash = async path => {
  const digest = createHash('sha256');
  for await (const chunk of createReadStream(path)) digest.update(chunk);
  return digest.digest('hex');
};

const chapter = await json(join(example, 'chapter-three.json'));
const lines = authoredLines(chapter);
const voice = await json(previous);
if (voice.voice !== name) throw new Error('Verified source belongs to a different voice');
const clips = {};
for (const {id, text} of lines) {
  const clip = voice.clips[id];
  if (!clip || clip.text !== text || clip.trials.at(-1)?.status !== 'match' ||
      await hash(clip.file) !== clip.sha256) throw new Error('Incorrect verified clip for ' + id);
  clips[id] = clip;
}
const outline = await readFile(join(example, 'free-drawing.ja.md'), 'utf8');
const words = JSON.parse(outline.split('\n```json\n')[1].split('\n```')[0]);
const headings = [...outline.matchAll(/^## (.+)$/gmu)].map(([, text]) => text);
const chapterLabel = '\u7b2c' + chapter.number + '\u7ae0';
const entry = join(example, 'freeDrawingVideo.tsx');
const proofName = voiceVideoName('ch3-free-motion.mp4', name).slice(0, -4);
const proof = join(output, 'review', proofName);
await mkdir(proof, {recursive: true});
const scratch = await mkdtemp(join(output, '.free-drawing-'));
const metadataBundle = await mkdtemp(join(project, '.free-drawing-'));
let browser;
try {
  const module = join(metadataBundle, 'geometry.cjs');
  await build({entryPoints: [entry], outfile: module, bundle: true, platform: 'node',
    packages: 'external', jsx: 'automatic'});
  const geometry = require(module).drawingGeometry(words, chapter.title, chapterLabel, headings);
  const phrases = {};
  for (const [id, wanted] of Object.entries({...markerPhrases, ...connectorPhrases})) {
    const available = voice.freeDrawing?.phraseRanges?.[id] ?? voice.retainedBoard?.phraseRanges?.[id] ?? {};
    phrases[id] = Object.keys(wanted).every(phrase => available[phrase]) ? available : JSON.parse(
      execFileSync(process.env.WHITEBOARD_PHONEME_PYTHON ?? 'python3',
        [join(engine, 'scripts/retained-voice-boundary.py'), process.env.WHITEBOARD_VOICE_HOME ?? ''],
        {input: JSON.stringify({...clips[id], phrases: Object.keys(wanted)}),
          encoding: 'utf8', env: {...process.env, HF_HUB_OFFLINE: '1'}}));
  }
  const timeline = cameraTimeline(geometry, lines, clips, phrases);
  const listBullets = auditListBullets(geometry, timeline.actions);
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
    fixedDrawingFrame: timeline.cameraAudit.checkedFrames === timeline.length,
    stackedLists: listBullets.length > 0,
  }, 'sample', {features: ['free-drawing-delivery']});
  const base = {words, title: chapter.title, chapterLabel, headings, actions: timeline.actions};
  const proofKey = createHash('sha256').update(JSON.stringify({base, geometry, timeline, typography,
    clips: Object.values(clips).map(clip => clip.sha256)})).digest('hex');
  const review = await readFile(join(example, 'review/ch3-free-drawing.html'), 'utf8');
  const approvalArt = [...review.matchAll(/<img src="([^"]+\.svg)"/gu)].map(([, file]) => file);
  if (approvalArt.length !== geometry.length - 1) throw new Error('Missing reviewed drawings');

  if (mode === '--render' && (await json(join(proof, 'plan.json'))).key !== proofKey) {
    throw new Error('Regenerate and inspect the contact sheet after changing the plan');
  }
  console.log(`${timeline.frames.length} unique frames, ${(timeline.length / fps).toFixed(2)} seconds`);
  const serveUrl = await bundle({entryPoint: entry, outDir: join(scratch, 'bundle'),
    enableCaching: false, webpackOverride: config => ({
    ...config, resolve: {...config.resolve, modules: [join(project, 'node_modules'), 'node_modules']},
  })});
  browser = await openBrowser('chrome', {browserExecutable: process.env.WHITEBOARD_CHROME || null});
  const browserArgs = {serveUrl, puppeteerInstance: browser};
  const draw = async (frames, directory, imageFormat) => {
    const inputProps = {...base, frames};
    const composition = await selectComposition({...browserArgs, id: 'free-drawing', inputProps});
    await mkdir(directory, {recursive: true});
    await renderFrames({...browserArgs, composition, inputProps, outputDir: directory, muted: true,
      concurrency: 3, imageFormat, ...(imageFormat === 'jpeg' ? {jpegQuality: 97} : {}),
      onFrameUpdate: n => { if (n % 240 === 0) console.log('Rendered ' + n); }});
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
    await writeFile(join(proof, 'plan.json'), JSON.stringify({key: proofKey, rests: timeline.rests, samples,
      moves: timeline.moves, wipes: timeline.wipes, markers: timeline.markers,
      cameraAudit: timeline.cameraAudit, typography, listBullets}, null, 2));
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
    await new Promise((ok, fail) => {
      const ffmpeg = spawn('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', concat,
        '-i', wav, '-vf', `fps=${fps},${filter}`, '-frames:v', String(timeline.length), ...encode,
        '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000', '-c:a', 'aac', '-b:a', '160k', ...container, file],
      {stdio: 'inherit'});
      ffmpeg.once('error', fail);
      ffmpeg.once('exit', code => code === 0 ? ok() : fail(new Error('Video encoding failed: ' + code)));
    });
    await writeFile(file + '.opening.json', JSON.stringify({
      opening: [chapterLabel, chapter.title], caption: lines[0].text, sha256: await hash(file),
    }) + '\n');
    const {cues, rests, length, markers, moves, wipes, cameraAudit} = timeline;
    await writeFile(file + '.narration.json', JSON.stringify({voice: name, fps, duration: length / fps, clips, cues,
      freeDrawing: {chapter: chapter.id, proof: proofName, key: proofKey, rests, markers, moves, wipes,
        cameraAudit, typography, listBullets, phraseRanges: phrases}}, null, 2) + '\n');
    console.log(file);
  }
} finally {
  await browser?.close({silent: true});
  await rm(metadataBundle, {recursive: true});
  await rm(scratch, {recursive: true});
}
