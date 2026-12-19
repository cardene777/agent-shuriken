import {execFileSync} from 'node:child_process';
import {mkdir, readFile, rename, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {renderFrames, selectComposition} from '@remotion/renderer';
import storyModel from './story.cjs';
import boardModel from './board-model.cjs';
import videoCheck from './check-video.cjs';
import titles from './check-titles.cjs';
import narration from './narration.cjs';
import deliveryCheck from './check-delivery-encode.cjs';
import {withRenderer} from './render-project.mjs';
import {finishScratch, startScratch} from './scratch.mjs';

const options = process.argv.slice(2);
const reuse = options.includes('--reuse-audio');
const {voice, selection: args} = narration.voiceOption(options.filter(arg => arg !== '--reuse-audio'));
if (!args.length) {
  console.error('Usage: npm run render -- (--scene <scene-id> | --chapter <chapter-id>) [--voice <name>] [--reuse-audio]');
  process.exit(2);
}

const script = name => fileURLToPath(new URL(name, import.meta.url));
const encoding = JSON.parse(await readFile(script('./browser-encode.json'), 'utf8'));
const story = storyModel.readStory();
const [chapter] = storyModel.selectStory(story, args, 'render').chapters;
const scene = args[0] === '--scene' ? chapter.scenes[0] : undefined;
const name = narration.videoName(story, chapter, scene, voice);
const lines = narration.narrationLines(story, chapter, scene);
const {videoBoards, FPS, sceneRange, timeNarration} = boardModel;
const board = videoBoards.find(board => board.id === chapter.id);
const original = board.timeline;
const dir = script('../out/video/');
await mkdir(dir, {recursive: true});
const staging = await startScratch(script('../'));

try {
  const output = join(staging, name);
  let timing = {};
  let clips;
  let approvedAudio;
  if (lines.length && reuse && !scene) {
    const file = join(dir, name);
    const report = JSON.parse(await readFile(narration.sidecar(file)));
    if (report.voice !== voice) throw new Error('Approved narration belongs to another voice');
    clips = report.clips;
    timing = narration.narrationTiming(lines, clips);
    for (const line of lines) {
      const clip = clips[line.id];
      if (!clip || clip.text !== line.text || (clip.speechInput ?? clip.text) !== (line.speechInput ?? line.text)) {
        throw new Error('Approved audio does not match the current speech for ' + line.id);
      }
      const trial = clip.trials?.at(-1);
      if (trial?.status !== 'match' || !['whole', 'split'].includes(trial.method)) throw new Error('Unverified audio for ' + line.id);
    }
    approvedAudio = {file, report};
  } else if (lines.length) {
    const input = join(staging, 'lines.json');
    const result = join(staging, 'clips.json');
    await writeFile(input, JSON.stringify(lines));
    const python = join(narration.voiceHome(), 'inference', 'bin', 'python');
    try {
      const approved = reuse ? ['--reuse-report', narration.sidecar(join(dir, name))] : [];
      execFileSync(python, [script('./voice_render.py'), '--voice', voice, ...approved, input, result], {
        stdio: 'inherit',
        env: {...process.env, WHITEBOARD_SCRATCH: staging, PYTHONDONTWRITEBYTECODE: '1', HF_HUB_OFFLINE: '1', HF_HUB_DISABLE_IMPLICIT_TOKEN: '1'},
      });
    } catch (error) {
      if (error.code === 'ENOENT') throw new Error('Voice setup missing. Run npm run voice:setup.');
      throw error;
    }
    clips = JSON.parse(await readFile(result));
    timing = narration.narrationTiming(lines, clips);
  }
  const {timeline, cues} = timeNarration(original, timing, FPS);
  if (approvedAudio && JSON.stringify(approvedAudio.report.cues) !== JSON.stringify(cues)) {
    throw new Error('The picture-only render must use the verified audio cue times');
  }
  const frameRange = scene ? sceneRange(scene.id, timeline).frameRange : undefined;
  videoCheck.checkVideo(chapter.id, frameRange, timing, lines);
  const inputProps = {narration: timing};
  const {assetsInfo, frameCount} = await withRenderer(async renderer => {
    const composition = await selectComposition({...renderer, id: chapter.id, inputProps});
    return renderFrames({...renderer, composition, inputProps, concurrency: 2, imageFormat: 'png',
      scale: scene ? 0.5 : 1, muted: true, frameRange, outputDir: join(staging, 'frames'),
      onStart: () => {}, onFrameUpdate: () => {}});
  });
  const picture = ['-framerate', String(FPS), '-start_number', String(assetsInfo.firstFrameIndex),
    '-i', assetsInfo.imageSequenceName];
  if (lines.length) {
    const [start, end] = frameRange ?? [0, timeline.duration - 1];
    const frames = end - start + 1;
    const duration = frames / FPS;
    let audioFile = approvedAudio?.file;
    let audioOptions = ['-c:a', 'copy'];
    if (!audioFile) {
      const mix = join(staging, 'mix.json');
      audioFile = join(staging, 'narration.wav');
      await writeFile(mix, JSON.stringify({fps: FPS, frames, cues: cues.map(cue => ({
        id: cue.id, start: cue.start - start, file: clips[cue.id].file,
      }))}));
      execFileSync('python3', [script('./voice_mix.py'), mix, audioFile], {stdio: 'inherit'});
      // Loudness normalization and resampling can add samples beyond the picture.
      const samples = Math.round(duration * 48000);
      const filters = `loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,atrim=end_sample=${samples}`;
      audioOptions = ['-af', filters, '-t', String(duration), '-c:a', 'aac', '-b:a', '160k'];
    }
    execFileSync('ffmpeg', ['-nostdin', '-v', 'error', ...picture, '-i', audioFile,
      '-map', '0:v:0', '-map', '1:a:0', '-frames:v', String(frameCount),
      ...encoding.video, ...audioOptions, ...encoding.container, output], {stdio: 'inherit'});
    const localCues = cues.map(cue => ({...cue, start: cue.start - start, end: cue.end - start}));
    videoCheck.checkAudioSilence(output, lines, localCues, FPS);
    const report = {voice, clips, cues: localCues, fps: FPS, duration};
    await writeFile(narration.sidecar(output), JSON.stringify(report, null, 2) + '\n');
  } else {
    execFileSync('ffmpeg', ['-nostdin', '-v', 'error', ...picture, '-an', '-frames:v', String(frameCount),
      ...encoding.video, ...encoding.container, output], {stdio: 'inherit'});
  }
  deliveryCheck.checkDeliveryEncode(output, {requireAudio: lines.length > 0});
  const destination = join(dir, name);
  if (!scene) await writeFile(titles.openingReportPath(output), JSON.stringify(titles.openingReport(output, story, chapter)) + '\n');
  await rename(output, destination);
  if (lines.length) await rename(narration.sidecar(output), narration.sidecar(destination));
  if (!scene) await rename(titles.openingReportPath(output), titles.openingReportPath(destination));
} finally {
  await finishScratch(staging);
}
console.log('Wrote out/video/' + name);
