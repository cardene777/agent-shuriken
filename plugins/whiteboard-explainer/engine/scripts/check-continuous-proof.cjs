const {enclosureProblems} = require('../src/videos/whiteboard/board/ContinuousChapter');
const {continuousProblems} = require('../src/videos/whiteboard/board/continuousSheet');
const {inkBounds} = require('../src/videos/whiteboard/board/boardInk');
const {methodCues, checkMethodInk} = require('./check-method-introductions.cjs');

function checkPaperSpacing(source, strokes) {
  const bounds = suffix => inkBounds(strokes.find(stroke => stroke.id === source + suffix), 1);
  const paper = bounds('-sheet');
  const fold = bounds('-fold');
  for (const part of ['-title', '-year']) {
    const text = bounds(part);
    if (text.x < paper.x + 12 || text.x + text.width > paper.x + paper.width - 12 ||
        text.y < fold.y + fold.height + 10 || text.y + text.height > paper.y + paper.height - 12) {
      throw new Error(source + ': paper text touches the fold or outside edge');
    }
  }
  const names = strokes.filter(stroke => /-\d+-name$/.test(stroke.id));
  for (const [i, stroke] of names.entries()) {
    const name = inkBounds(stroke, 1);
    const shoulders = bounds(`-${i}-shoulders`);
    const next = names[i + 1] && inkBounds(names[i + 1], 1);
    if (name.y < shoulders.y + shoulders.height + 6 || (next && name.x + name.width + 12 > next.x)) {
      throw new Error(source + ': researcher names touch their drawing or each other');
    }
  }
}

function checkContinuousProof(board, chapter) {
  const {continuousProof: proof, timeline} = board;
  const problems = [...continuousProblems(proof), ...enclosureProblems(proof)];
  const lineIds = new Set(timeline.slides.map(slide => slide.id));
  const cues = chapter.methodPreview ? methodCues(chapter, timeline, proof.screens) : [];
  for (const screen of proof.screens) {
    for (const line of screen.lines) if (!lineIds.has(line)) problems.push(screen.id + ': unknown caption ' + line);
    for (const cue of cues.filter(cue => cue.page === screen.id)) {
      const art = proof.art.find(item => item.id === screen.focus);
      const strokes = art?.introductions?.[cue.source] ?? [];
      if (!screen.lines.includes(cue.line) || strokes.some(stroke => !art.strokes.includes(stroke))) {
        problems.push(screen.id + ': draw ' + cue.source + ' alongside the method in the naming line');
      }
      try {
        checkMethodInk([{cue, strokes}]);
        if (cue.year) checkPaperSpacing(cue.source, strokes);
      } catch (error) {
        problems.push(screen.id + ': ' + error.message);
      }
    }
  }
  return problems;
}

module.exports = {checkContinuousProof};
