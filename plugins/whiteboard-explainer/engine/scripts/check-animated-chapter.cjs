const {execFileSync} = require('node:child_process');

function animatedPlan(board, cues, fps) {
  const {planContinuousChapter, enclosureProblems} = require('../src/videos/whiteboard/board/ContinuousChapter');
  const issues = enclosureProblems(board.continuousProof);
  if (issues.length) throw new Error(issues.join('\n'));
  return planContinuousChapter(board.continuousProof, cues, fps);
}

function checkAnimatedPlan(board, cues, lines, fps) {
  const beats = animatedPlan(board, cues, fps);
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
    if (line?.text.includes('この図') && !board.continuousProof.animation.beats[index - 1]?.requires?.length) {
      problems.push('Finish the drawing before the pointing phrase: ' + cue.id);
    }
  }
  if (problems.length) throw new Error(problems.join('\n'));
  console.log(`Video check passed for ${board.id} (${beats.length} fixed-speed drawing beats, ${cues.length} timed audio cues)`);
}

function checkAnimatedFrames(file, board, cues, fps) {
  const beats = animatedPlan(board, cues, fps);
  for (const beat of beats) {
    const frame = Math.max(beat.start, beat.end - 2);
    const pixels = execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-ss', String(frame / fps), '-i', file,
      '-frames:v', '1', '-vf', 'scale=192:108,format=gray', '-f', 'rawvideo', '-']);
    const ink = pixels.subarray(0, 192 * 96).filter(level => level < 160).length;
    if (pixels.length !== 192 * 108 || ink < 30) throw new Error(beat.line + ': rendered resting frame has no readable board ink');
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
  console.log('Rendered resting views and eraser passes verified');
}
module.exports = {animatedPlan, checkAnimatedPlan, checkAnimatedFrames};
