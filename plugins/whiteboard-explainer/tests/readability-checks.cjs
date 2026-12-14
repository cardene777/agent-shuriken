const assert = require('node:assert/strict');
const {pictureChecks, framingChecks} = require('../engine/scripts/readability.cjs');
const {selectStory} = require('../engine/scripts/story.cjs');

function checkReadability() {
  const box = (id, x, y, w, h) => ({id, x, y, w, h});
  const text = (id, value, x, y, w = 210) => ({...box(id, x, y, w, 48), text: value});
  const issues = [];
  const report = (_id, issue) => issues.push(issue);
  const panels = [box('query', 520, 500, 810, 420), box('meaning', 1400, 500, 780, 420)];
  const wide = '\u3042';
  const exampleText = [
    text('title', 'Semantic search', 960, 265),
    text('question', 'When does it open?', 520, 422),
    text('document', 'Museum opens at 9', 520, 561, 550),
    text('term', 'Opening time', 1180, 433),
    text('match', 'Semantic search', 1490, 577),
  ];
  pictureChecks(exampleText, panels, report);
  framingChecks([...panels, ...exampleText], report);
  assert.deepEqual(issues, []);

  pictureChecks([...exampleText,
    text('too-long', wide.repeat(15), 520, 630),
    text('row', 'Cost\u3000Low', 1380, 498),
    text('strip', 'Typed / Untyped / Data', 960, 750),
    text('title-too-long', wide.repeat(17), 960, 790),
    ...Array.from({length: 5}, (_, index) => text('extra-' + index, wide.repeat(14), 250 + index * 320, 867)),
  ], [...panels, ...Array.from({length: 5}, (_, index) => box('extra-' + index, 250 + index * 320, 867, 270, 100))], report);
  for (const issue of ['Box exceeds 2 lines', 'Line exceeds 14 full-width units', 'Title exceeds 16 full-width units',
    'Free-text label/value row', 'Slash-separated strip', 'Frame exceeds 6 text-bearing boxes',
    'Frame exceeds 96 full-width text units']) assert.ok(issues.includes(issue), issue);

  issues.length = 0;
  framingChecks([box('corner', 428, 220, 500, 260)], report);
  assert.deepEqual(issues, ['Content is off center horizontally', 'Content is off center vertically',
    'Content covers less than 45% of board width', 'Content covers less than 40% of board height']);

  issues.length = 0;
  pictureChecks([text('line', wide.repeat(14), 960, 350),
    text('ascii', 'A'.repeat(24), 960, 410),
    text('heading', wide.repeat(16), 960, 200)], [], report);
  assert.deepEqual(issues, []);
}

function checkSelection() {
  const first = {id: 'first', scenes: [{id: 'start'}, {id: 'middle'}]};
  const last = {id: 'last', scenes: [{id: 'end'}]};
  const story = {chapters: [first, last]};
  assert.equal(selectStory(story, [], 'stills'), story);
  assert.deepEqual(selectStory(story, ['--chapter', 'last'], 'stills').chapters, [last]);
  assert.deepEqual(selectStory(story, ['--scene', 'middle'], 'scene-list').chapters,
    [{...first, scenes: [{id: 'middle'}]}]);
  assert.equal(first.scenes.length, 2);
  assert.throws(() => selectStory(story, ['--scene', 'missing'], 'scene-list'), /Unknown scene/);
  assert.throws(() => selectStory(story, ['--chapter'], 'stills'), /Usage/);
}

if (require.main === module) {
  checkReadability();
  console.log('ok: picture-first text, frame bounds, and width thresholds');
  checkSelection();
  console.log('ok: scene and chapter selection');
}

module.exports = {checkReadability, checkSelection};
