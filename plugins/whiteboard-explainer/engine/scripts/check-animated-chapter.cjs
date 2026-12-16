const {execFileSync} = require('node:child_process');
const {join} = require('node:path');

function animatedPlan(board, timed, fps) {
  const {planContinuousChapter, enclosureProblems} = require('../src/videos/whiteboard/board/ContinuousChapter');
  const issues = enclosureProblems(board.continuousProof);
  if (issues.length) throw new Error(issues.join('\n'));
  return planContinuousChapter(board.continuousProof, timed, fps);
}

function checkAnimatedPlan(board, timed, lines, fps) {
  const {cues} = timed;
  const beats = animatedPlan(board, timed, fps);
  const problems = [...require('./check-titles.cjs').checkTitles(board)];
  const final = beats.at(-1);
  const enclosures = final.draw.filter(item => item.art.id.startsWith('enclosure-'));
  if (!final.whole || !final.from || !enclosures.length || enclosures.some(item => item.start < final.panEnd)) {
    problems.push('Final enclosures must be drawn while the whole board is visible');
  }
  for (const [index, cue] of cues.entries()) {
    if (lines[index]?.id !== cue.id || cue.start >= cue.end || cue.start < (cues[index - 1]?.end ?? 0)) {
      problems.push('Narration cue order does not match the approved script: ' + cue.id);
    }
    const line = lines[index];
    if (line?.text.includes('この図') && !board.continuousProof.animation.beats.some(beat => beat.line === cue.id && beat.requires?.length)) {
      problems.push('Finish the drawing before the pointing phrase: ' + cue.id);
    }
  }
  if (problems.length) throw new Error(problems.join('\n'));
  console.log(`Video check passed for ${board.id} (${beats.length} fixed-speed drawing beats, ${cues.length} timed audio cues)`);
}

function checkAnimatedFrames(file, board, timed, fps) {
  const beats = animatedPlan(board, timed, fps);
  const audit = join(__dirname, 'check-storyboard-frames.mjs');
  try {
    execFileSync(process.execPath, [audit, file, board.id, file + '.narration.json'], {stdio: 'inherit'});
  } catch {
    throw new Error('Rendered frames did not pass the storyboard check');
  }
  for (const {wipe, line} of beats) {
    if (!wipe) continue;
    const pixels = execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-ss', String((wipe.start + Math.floor((wipe.end - wipe.start) / 2)) / fps),
      '-i', file, '-frames:v', '1', '-vf', 'scale=320:180', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-']);
    let eraser = 0;
    for (let i = 0; i < pixels.length; i += 3) {
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
      if (r > 191 && r - g > 25 && g - b > 32 && g > 146 && b < 164) eraser++;
    }
    if (eraser < 20) throw new Error(line + ': rendered frame is missing the eraser');
  }
  console.log('Rendered eraser passes verified');
}
module.exports = {animatedPlan, checkAnimatedPlan, checkAnimatedFrames};
