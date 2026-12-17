const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const {readFileSync} = require('node:fs');
const {homedir} = require('node:os');
const {join, resolve} = require('node:path');
const {captionId, chapterVideoName} = require('./story.cjs');

const voiceHome = () => resolve(process.env.WHITEBOARD_VOICE_HOME || join(homedir(), '.local/share/whiteboard-explainer/voices'));
const isVoiceName = name => typeof name === 'string' && /^[a-z0-9][a-z0-9_-]{0,63}$/u.test(name);

function voiceOption(args) {
  const index = args.indexOf('--voice');
  if (index < 0) return {voice: 'female', selection: args};
  const voice = args[index + 1];
  if (!isVoiceName(voice) || args.lastIndexOf('--voice') !== index) {
    throw new Error('Use one --voice option with a local name such as narrator-2');
  }
  return {voice, selection: [...args.slice(0, index), ...args.slice(index + 2)]};
}

function narrationLines(story, chapter, scene) {
  const lines = chapter.scenes.flatMap(scene => scene.captions.flatMap((caption, index) => caption.narration ? [{
    id: captionId(scene, index), scene: scene.id, text: caption.narration,
    caption: caption.text === caption.narration ? undefined : caption.text, speechInput: caption.speechInput, pointsTo: caption.pointsTo,
    gap: index === scene.captions.length - 1 ? .15 : .03,
  }] : []));
  if (!lines.length) return lines;
  const {titleBoards, videoBoards} = require('./board-model.cjs');
  const board = videoBoards.find(board => board.id === chapter.id);
  for (const line of lines) {
    const slide = board.timeline.slides.find(slide => slide.id === line.id);
    line.captionParts = slide?.captionParts;
    line.drawingPhrases = [...new Set(board.timeline.steps.flatMap(step =>
      step.slideId === line.id && step.type === 'draw' && typeof step.at === 'string' ? [step.at] : []))];
  }
  if (scene) return lines;
  const number = story.chapters.findIndex(item => item.id === chapter.id) + 1;
  const {opening} = titleBoards(chapter, number, story.lang);
  return [{id: opening.id, text: opening.narration, caption: opening.caption, captionParts: opening.captionParts,
    pointsTo: chapter.openingPointsTo, gap: board.openingInk?.length ? 1 / 3 : .15}, ...lines];
}

function voiceVideoName(filename, voice = 'female') {
  if (!isVoiceName(voice)) throw new Error('Invalid local voice name');
  return voice === 'female' ? filename : filename.replace(/\.mp4$/u, '-' + voice + '.mp4');
}

function videoName(story, chapter, scene, voice) {
  const filename = scene ? scene.id + '.mp4' : chapterVideoName(story, story.chapters.findIndex(item => item.id === chapter.id));
  return voiceVideoName(filename, voice);
}

const sidecar = video => video + '.narration.json';

function trackDuration(file, stream = 'a:0') {
  const output = execFileSync('ffprobe', ['-v', 'error', '-select_streams', stream,
    '-show_entries', 'stream=duration', '-of', 'csv=p=0', file], {encoding: 'utf8'}).trim();
  const seconds = Number(output);
  if (!Number.isFinite(seconds) || seconds <= 0) throw new Error('Missing measurable stream in ' + file);
  return seconds;
}

function narrationTiming(lines, clips) {
  return Object.fromEntries(lines.map(line => {
    const clip = clips[line.id];
    const verdict = clip?.trials?.at(-1);
    if (!clip || clip.text !== line.text || !Array.isArray(verdict?.mismatches) || verdict.mismatches.length ||
        (clip.speechInput ?? line.text) !== (line.speechInput ?? line.text)) {
      throw new Error('Missing verified audio for ' + line.id + ' (' + line.text + ')');
    }
    let seconds;
    try {
      const sha256 = createHash('sha256').update(readFileSync(clip.file)).digest('hex');
      if (sha256 !== clip.sha256) throw new Error('audio has changed');
      seconds = trackDuration(clip.file);
      if (Math.abs(seconds - clip.seconds) > .00001) throw new Error('audio duration has changed');
    } catch (error) {
      throw new Error(line.id + ': ' + error.message);
    }
    return [line.id, {text: line.text, caption: line.caption, gap: line.gap, seconds, pointing: clip.pointing}];
  }));
}

module.exports = {voiceHome, isVoiceName, voiceOption, narrationLines, videoName, voiceVideoName, sidecar, trackDuration, narrationTiming};
