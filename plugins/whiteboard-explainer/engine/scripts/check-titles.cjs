const {createHash} = require('node:crypto');
const {closeSync, openSync, readFileSync, readSync} = require('node:fs');
const {getBoundingBox} = require('@remotion/paths');
const {readStory} = require('./story.cjs');
const {FPS, boardInkFrame, titleBoards, titleLines} = require('./board-model.cjs');

function checkTitles(board, story = readStory()) {
  const number = story.chapters.findIndex(chapter => chapter.id === board.id) + 1;
  const {opening, scenes} = titleBoards(story.chapters[number - 1], number, story.lang);
  const {timeline, ink, byScene} = board;
  const problems = [];
  if (timeline.slides[0]?.id !== opening.id) problems.push('Chapter opening must be first: ' + board.id);
  for (const title of [opening, ...scenes]) {
    const steps = timeline.steps.filter(step => step.slideId === title.id);
    const hold = steps.find(step => step.type === 'hold');
    const draw = steps.find(step => step.type === 'draw' && step.ids.includes(title.id));
    const erase = steps.at(-1);
    if (!draw || !hold || draw.end > hold.start || erase?.type !== 'erase' ||
        !erase.ids?.includes(title.id) || erase.end - erase.start > .5 * FPS) {
      problems.push('Missing or incomplete drawn title board: ' + title.id);
      continue;
    }
    const frame = boardInkFrame(timeline, ink, hold.end - 1);
    const visible = new Set(frame.visible.filter(mark => mark.kind === 'text').map(mark => mark.id));
    const labels = (ink[title.id] ?? []).filter(stroke => visible.has(stroke.id));
    const actual = labels.map(stroke => stroke.mark.text);
    const lastTitle = labels.at(-1)?.mark;
    const underline = ink[title.id]?.find(stroke => stroke.id === title.id + '-underline')?.path;
    if (lastTitle && underline) {
      const {x1, x2, y1} = getBoundingBox(underline.d);
      const half = (lastTitle.w - 4) / 2;
      const left = lastTitle.x - half - x1 + underline.width / 2;
      const right = x2 - lastTitle.x - half + underline.width / 2;
      if (left < 0 || right < 0 || Math.max(left, right) > half * .16 ||
          y1 - underline.width / 2 < lastTitle.y + lastTitle.h / 2) {
        problems.push('Title underline must sit below the text with at most 8% overhang per side: ' + title.id);
      }
    } else {
      problems.push('Missing title underline: ' + title.id);
    }
    const expected = titleLines(title).map(line => line.text);
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      problems.push('Board title text differs from the scene list: ' + title.id + ' (expected ' + expected.join(' / ') + ')');
    }
  }
  for (const [index, scene] of story.chapters[number - 1].scenes.entries()) {
    const [heading, firstCaption] = byScene[scene.id] ?? [];
    const slide = timeline.slides.findIndex(slide => slide.id === heading);
    if (heading !== scenes[index].id || slide < 0 || timeline.slides[slide + 1]?.id !== firstCaption) {
      problems.push('Scene heading must precede its first caption: ' + scene.id);
    }
  }
  return problems;
}

function openingCaptionProblems(board, story = readStory()) {
  const number = story.chapters.findIndex(chapter => chapter.id === board.id) + 1;
  const {opening} = titleBoards(story.chapters[number - 1], number, story.lang);
  const caption = board.timeline.slides.find(slide => slide.id === opening.id)?.caption;
  return caption === opening.caption ? [] : ['Chapter opening must caption its point: ' + opening.id];
}

const openingReportPath = file => file + '.opening.json';

function openingReport(file, story, chapter) {
  const number = story.chapters.findIndex(item => item.id === chapter.id) + 1;
  const {opening} = titleBoards(chapter, number, story.lang);
  const hash = createHash('sha256');
  const buffer = Buffer.alloc(1024 * 1024);
  const video = openSync(file, 'r');
  try {
    let bytes;
    while ((bytes = readSync(video, buffer))) hash.update(buffer.subarray(0, bytes));
  } finally {
    closeSync(video);
  }
  return {opening: [opening.number, opening.title], caption: opening.caption, sha256: hash.digest('hex')};
}

function verifyRenderedOpening(file, story, chapter) {
  let report;
  try {
    report = JSON.parse(readFileSync(openingReportPath(file), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error;
  }
  const expected = openingReport(file, story, chapter);
  if (JSON.stringify(report?.opening) !== JSON.stringify(expected.opening) || report?.caption !== expected.caption ||
      report?.sha256 !== expected.sha256) {
    throw new Error('Rendered chapter opening is missing or differs from the scene list. Render again: ' + file);
  }
}

module.exports = {checkTitles, openingCaptionProblems, openingReport, openingReportPath, verifyRenderedOpening};
