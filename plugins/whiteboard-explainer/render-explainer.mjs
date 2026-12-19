import {execFileSync} from 'node:child_process';
import {mkdir, readFile, realpath, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {authoredLines, freeDrawingChapters} from './engine/scripts/authored-chapter.cjs';
import {voiceHome, voiceVideoName} from './engine/scripts/narration.cjs';
import {loadIntake} from './engine/scripts/explainer-intake.cjs';
import {requireChapterStepReview, requireIntakeStillApproval} from './engine/scripts/review-gate.cjs';
import {checkFreeDrawingVideo} from './engine/scripts/check-free-drawing-video.cjs';
import {finishScratch, startScratch} from './engine/scripts/scratch.mjs';

const [workspace, number, voice, action, ...extra] = process.argv.slice(2);
const draft = extra[0] === '--allow-unverified-preview';
if (!workspace || !/^[1-9]\d*$/u.test(number ?? '') || !/^[a-z][a-z0-9-]*$/u.test(voice ?? '') ||
    !['voice', 'proof', 'video', 'check'].includes(action) || extra.length > Number(draft) || (draft && action === 'voice')) {
  throw new Error('Usage: node render-explainer.mjs <workspace> <chapter-number> <voice> voice|proof|video|check [--allow-unverified-preview]');
}
const project = await realpath(workspace);
loadIntake(project);
const entry = freeDrawingChapters(project).find(item => item.chapter.number === Number(number));
if (!entry) throw new Error('No authored chapter ' + number);
const {chapter, reviewLog} = entry;
const round = requireChapterStepReview(project, reviewLog, chapter.id, ['video', 'check'].includes(action) ? 5 : 4);
requireIntakeStillApproval(project, reviewLog, chapter.id, round);
const command = (relative, ...args) => execFileSync(process.execPath,
  [fileURLToPath(new URL(relative, import.meta.url)), ...args], {stdio: 'inherit'});
const audio = join(project, 'audio', voice);
const report = join(audio, 'ch' + number + '.narration.json');
const write = (file, value) => writeFile(file, JSON.stringify(value, null, 2) + '\n');
if (action === 'check') {
  const review = join(project, 'review');
  const video = join(project, 'video', voiceVideoName('ch' + number + '.mp4', voice));
  const {readingTargets, series = []} = JSON.parse(await readFile(join(project, entry.motion), 'utf8'));
  const reviewedChapter = readingTargets ? {...chapter, readingTargets} : chapter;
  console.log(JSON.stringify(checkFreeDrawingVideo(video, review, reviewedChapter, voice, project, series.length,
    {allowUnverified: draft})));
} else if (action === 'voice') {
  command('./render-explainer-stills.mjs', project, '--check', '--chapter=' + number);
  await mkdir(audio, {recursive: true, mode: 0o700});
  const input = join(audio, 'ch' + number + '-lines.json');
  const output = join(audio, 'ch' + number + '-clips.json');
  await write(input, authoredLines(chapter));
  const scratch = await startScratch(project);
  try {
    execFileSync(join(voiceHome(), 'inference/bin/python'),
      [fileURLToPath(new URL('./engine/scripts/voice_render.py', import.meta.url)), '--voice', voice, input, output],
      {stdio: 'inherit', env: {...process.env, WHITEBOARD_SCRATCH: scratch}});
  } finally {
    await finishScratch(scratch);
  }
  await write(report, {voice, clips: JSON.parse(await readFile(output, 'utf8'))});
} else {
  if (action === 'video') {
    const candidate = async name => JSON.parse(await readFile(join(project, 'review',
      voiceVideoName('ch' + number + '-free-motion.mp4', name).slice(0, -4), 'candidate-finals.json'), 'utf8'));
    const [female, male] = await Promise.all([candidate('female'), candidate('male')]);
    if (JSON.stringify(female) !== JSON.stringify(male)) throw new Error('The reviewed voices disagree on finished drawings');
    const file = join(project, 'approved-final-frames.json');
    const all = JSON.parse(await readFile(file, 'utf8').catch(error => {
      if (error.code === 'ENOENT') return '{}';
      throw error;
    }));
    if (all[number] && JSON.stringify(all[number]) !== JSON.stringify(female)) {
      throw new Error('The reviewed completed drawings differ from the recorded frames');
    }
    if (!all[number]) await write(file, {...all, [number]: female});
  }
  command('./examples/knowledge-graph/render-free-drawing.mjs', project, report, project, '--reuse-audio',
    action === 'proof' ? '--proof' : '--render', '--chapter', number, '--voice', voice, '--workspace=' + project, ...extra);
}
