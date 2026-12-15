const assert = require('node:assert/strict');
const {pictureChecks, framingChecks, arrowChecks, stackChecks, containerChecks} = require('../engine/scripts/readability.cjs');
const {selectStory} = require('../engine/scripts/story.cjs');

function checkReadability() {
  const box = (id, x, y, w, h) => ({id, x, y, w, h});
  const text = (id, value, x, y, w = 210) => ({...box(id, x, y, w, 48), text: value});
  const issues = [];
  const report = (_id, issue) => issues.push(issue);
  const panels = [box('query', 520, 500, 600, 420), box('meaning', 1400, 500, 524, 420)];
  const wide = '\u3042';
  const exampleText = [
    text('title', 'Semantic search', 960, 265),
    text('question', 'When does it open?', 520, 422),
    text('document', 'Museum opens at 9', 520, 561, 550),
    text('term', 'Opening time', 1400, 433, 310),
    text('match', 'Semantic search', 1400, 577, 330),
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
  assert.deepEqual(issues, ['Content is off center horizontally', 'Content is off center vertically']);

  issues.length = 0;
  framingChecks([box('small-centered', 960, 488, 400, 120)], report);
  assert.deepEqual(issues, []);

  const document = {...box('source-document', 900, 400, 1200, 220), sourceCard: true};
  const documentLine = (id, value, y) => ({
    ...text(id, value, 900, y, value.length * 48 + 4),
    material: true, textSize: 48, parents: [document.id],
  });
  pictureChecks([documentLine('full', wide.repeat(20), 400)], [document], report);
  assert.deepEqual(issues, []);
  const narrowDocument = {...document, w: 1070, documentTextWidth: 800};
  pictureChecks([documentLine('first', wide.repeat(10), 370), documentLine('second', wide.repeat(10), 430)],
    [narrowDocument], report);
  assert.ok(issues.splice(0).includes('Source document fits on one line at its normal size'));

  issues.length = 0;
  framingChecks([box('wide', 960, 488, 1152, 280)], report);
  framingChecks([box('tall', 960, 488, 600, 586)], report);
  assert.deepEqual(issues, []);

  const stackRow = (column, row, mark) => ({...mark, stackRow: {column, row}});
  const stack = [
    stackRow('steps', 'card', box('card', 960, 300, 720, 100)),
    {...stackRow('steps', 'card', box('side-label', 490, 300, 120, 44)), sideAttachment: true},
    stackRow('steps', 'pair', box('left-node', 740, 500, 240, 100)),
    stackRow('steps', 'pair', box('right-node', 1180, 500, 240, 100)),
    stackRow('other-column', 'card', box('other-card', 1480, 620, 240, 100)),
  ];
  stackChecks(stack, report);
  assert.deepEqual(issues, []);
  stackChecks([{...stack[0], x: 979}, ...stack.slice(1)], report);
  assert.deepEqual(issues, []);
  stackChecks([{...stack[0], x: 980}, ...stack.slice(1)], report);
  assert.deepEqual(issues.splice(0), ['Stacked rows differ in horizontal center by more than 1% of the frame']);

  const shortText = {...text('short-text', wide.repeat(3), 960, 488, 148), textSize: 48};
  const compactBox = box('compact', 960, 488, 280, 110);
  const stretchedBox = {...compactBox, w: 281};
  pictureChecks([shortText], [compactBox], report);
  assert.deepEqual(issues, []);
  pictureChecks([shortText], [stretchedBox], report);
  assert.deepEqual(issues.splice(0), ['Box exceeds 1.5 times its text width plus padding']);
  const inlineIcon = {...box('icon', 820, 488, 60, 60), parents: [compactBox.id]};
  const iconBox = {...compactBox, x: 910, w: 372};
  pictureChecks([shortText], [iconBox], report, [inlineIcon]);
  assert.deepEqual(issues, []);
  pictureChecks([shortText], [iconBox], report, [{...inlineIcon, y: 575}]);
  assert.deepEqual(issues.splice(0), ['Box exceeds 1.5 times its text width plus padding']);

  for (const axis of ['column', 'row']) {
    const boxSeries = {id: 'siblings', axis};
    const widest = {...box('wide', 500, 488, 300, 110), boxSeries};
    const sibling = {...box('short', axis === 'row' ? 900 : 500, axis === 'column' ? 680 : 488, 291, 110), boxSeries};
    const contents = [text('wide-word', 'Longest word', widest.x, widest.y, 236),
      text('short-word', 'One', sibling.x, sibling.y, 76)];
    pictureChecks(contents, [widest, sibling], report);
    assert.deepEqual(issues, []);
    pictureChecks(contents, [widest, {...sibling, w: 290}], report);
    assert.deepEqual(issues.splice(0), [`Sibling boxes in a ${axis} differ in width by more than 3%`]);
    pictureChecks(contents, [widest, {...sibling, boxSeries: undefined}], report);
    assert.deepEqual(issues.splice(0), ['Box exceeds 1.5 times its text width plus padding']);
  }

  const from = {...compactBox, kind: 'enclosure'};
  const to = {...box('end', 1300, 488, 200, 110), kind: 'enclosure'};
  const endpoints = new Map([[from.id, from], [to.id, to]]);
  const route = {id: 'bridge', from: from.id, to: to.id};
  arrowChecks(route, compactBox.w * 1.15, endpoints, report);
  assert.deepEqual(issues, []);
  arrowChecks(route, compactBox.w * 1.16, endpoints, report);
  assert.deepEqual(issues.splice(0), ['Arrow exceeds 1.15 times the wider endpoint box']);
  arrowChecks({...route, to: 'no-box'}, 400, endpoints, report);
  assert.deepEqual(issues, []);

  const edgeLabel = {...text('edge-label', 'Link', 1140, 450, 36),
    routeLabel: {routeId: 'bridge', axis: 'horizontal'}};
  arrowChecks(route, 200, endpoints, report, [edgeLabel]);
  assert.deepEqual(issues.splice(0), ['Connected columns exceed the arrow label width plus padding']);
  arrowChecks(route, 200, endpoints, report, [{...edgeLabel, w: 40}]);
  assert.deepEqual(issues, []);

  const panel = box('panel', 960, 488, 364, 350);
  const picture = {...box('picture', 960, 510, 200, 220), kind: 'icon', parents: [panel.id]};
  containerChecks([panel], [picture], report);
  assert.deepEqual(issues, []);
  containerChecks([{...panel, w: 365}], [picture], report);
  assert.deepEqual(issues.splice(0), ['Container exceeds 1.5 times its content width plus padding']);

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
  console.log('ok: picture-first text, compact boxes and arrows, and frame bounds');
  checkSelection();
  console.log('ok: scene and chapter selection');
}

module.exports = {checkReadability, checkSelection};
