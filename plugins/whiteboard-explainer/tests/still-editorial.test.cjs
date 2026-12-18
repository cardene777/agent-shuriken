const assert = require('node:assert/strict');
const test = require('node:test');
const {checkAuthoredIllustrations, checkStillCopy, checkStillLabelGroups} = require('../engine/scripts/still-editorial.cjs');
const {rectangleConnectorProblems} = require('../engine/scripts/connector-shape.cjs');

test('ambiguous legacy artwork is rejected in newly authored stills', () => {
  const check = mark => checkAuthoredIllustrations([null, [['item', [], mark]]]);
  assert.throws(() => check(['box', 'source', 0, 0, 100, 'ink', 'section']), /Part 2, item: legacy artwork section/);
  assert.throws(() => check(['illustration', 'sentence-pattern']), /legacy artwork sentence-pattern/);
  assert.throws(() => check(['box', 'note', 0, 0, 100, 'ink', null, {pictureKind: 'sentence-pattern'}]),
    /legacy artwork sentence-pattern/);
  assert.doesNotThrow(() => check(['box', 'note', 0, 0, 100, 'ink', null, {pictureKind: 'sticky-note'}]));
});

test('a cue contains one sentence and uses the preferred term in headings and labels', () => {
  const aliases = {'\u30a2\u30c9\u30ec\u30b9': 'IP\u30a2\u30c9\u30ec\u30b9'};
  const cues = [{id: 'cue', text: 'example.com\u306eIP\u30a2\u30c9\u30ec\u30b9\u3002'}];
  assert.doesNotThrow(() => checkStillCopy(cues, ['IP\u30a2\u30c9\u30ec\u30b9'], aliases));
  assert.throws(() => checkStillCopy(cues, ['\u30a2\u30c9\u30ec\u30b9'], aliases), /consistently/);
  assert.throws(() => checkStillCopy([{id: 'cue', text: 'A\u3002B\u3002'}], []), /one sentence/);
  assert.throws(() => checkStillCopy([{id: 'cue', text:
    '\u3053\u306e\u56f3\u3067\u306f\u5de6\u304b\u3089\u53f3\u3078\u63cf\u304d\u307e\u3057\u305f\u3002'}], []), /diagram/);
});

test('split speech into separate cues at sentence boundaries', () => {
  const second = {id: 'second', text: 'B\u3002'};
  for (const ending of ['\u3001', '\uff0c', '']) {
    assert.throws(() => checkStillCopy([{id: 'first', text: 'A' + ending}, second], []), {
      message: 'first: end each cue with a full sentence; split long speech at a full stop, not a comma (OF-033)',
    });
  }
  assert.doesNotThrow(() => checkStillCopy([{id: 'first', text: 'A\u3002'}, second], []));
  for (const ending of ['\u3002\u300d', '\uff1f\u300f', '\uff01\uff09']) {
    assert.doesNotThrow(() => checkStillCopy([{id: 'cue', text: 'A' + ending}], []));
  }
});

test('explicit quantities in narration use Arabic digits', () => {
  for (const text of ['\u4e00\u679a\u306b\u4e00\u3064\u306e\u8a71\u984c\u3092\u307e\u3068\u3081\u308c\u3070\u3002', '\u4e8c\u679a\u3092\u6bd4\u3079\u308b\u3002', '\u5341\u4e8c\u4ef6\u3092\u78ba\u8a8d\u3059\u308b\u3002', '\u4e09\u79d2\u3067\u8aad\u3080\u3002']) {
    assert.throws(() => checkStillCopy([{id: 'cue', text}], []), /cue: write quantities with Arabic digits/);
  }
  for (const text of ['1\u679a\u306b1\u3064\u306e\u8a71\u984c\u3092\u307e\u3068\u3081\u308c\u3070\u3002', '12\u4ef6\u3092\u78ba\u8a8d\u3059\u308b\u3002', '\u4e00\u679a\u5ca9\u3067\u306f\u306a\u3044\u3002', '\u4e00\u4eba\u79f0\u304c\u4e00\u81f4\u3059\u308b\u3002']) {
    assert.doesNotThrow(() => checkStillCopy([{id: 'cue', text}], []));
  }
});

const arrow = (id, from, to) => ({id, connector: true, routeSamples: [from, to]});
const box = (id, x, y, width, height) => ({id, bounds: {x, y, width, height}});
const label = (id, y) => ({...box(id, 25, y, 20, 12), text: {content: 'action'}});
const targets = {top: ['a', 'target'], bottom: ['b', 'target']};

test('shared merge labels must sit between their branches, and parallel labels stay on one side', () => {
  const paths = [arrow('top', {x: 0, y: 0}, {x: 100, y: 20}),
    arrow('bottom', {x: 0, y: 80}, {x: 100, y: 60})];
  const shared = {arrowLabels: [{arrows: ['top', 'bottom'], labels: ['shared'], placement: 'shared'}]};
  assert.doesNotThrow(() => checkStillLabelGroups([...paths, label('shared', 34)], shared, targets));
  assert.throws(() => checkStillLabelGroups([...paths, label('shared', 88)], shared, targets), /declared side/);
  const parallel = {arrowLabels: [{arrows: ['top', 'bottom'], labels: ['first', 'second'], placement: 'above'}]};
  assert.doesNotThrow(() => checkStillLabelGroups([...paths, label('first', -20), label('second', 45)], parallel, targets));
  assert.throws(() => checkStillLabelGroups([...paths, label('first', -20), label('second', 88)], parallel, targets),
    /declared side/);
});

test('peer pictures align over their own names and alternate arrowheads have clearance', () => {
  const peers = {illustrationPeers: [[['picture-a', 'label-a'], ['picture-b', 'label-b']]]};
  const pictures = [box('picture-a', 10, 0, 80, 60), box('label-a', 0, 70, 100, 40),
    box('label-b', 100, 70, 100, 40)];
  assert.doesNotThrow(() => checkStillLabelGroups([...pictures, box('picture-b', 110, 0, 80, 60)], peers, {}));
  assert.throws(() => checkStillLabelGroups([...pictures, box('picture-b', 130, 90, 40, 40)], peers, {}), /above/);
  assert.throws(() => checkStillLabelGroups([...pictures, box('picture-b', 130, 0, 40, 40)], peers, {}), /matching size/);
  const paths = [arrow('top', {x: 0, y: 0}, {x: 100, y: 20}),
    arrow('bottom', {x: 0, y: 80}, {x: 100, y: 28})];
  assert.throws(() => checkStillLabelGroups(paths, {distinctArrivals: [['top', 'bottom']]}, targets), /arrowheads/);
});

test('a declared corner route reaches two different facing edges at their centers', () => {
  const source = {x: 100, y: 70, width: 20, height: 20};
  const target = {x: 0, y: 0, width: 20, height: 20};
  const route = Array.from({length: 33}, (_, i) => {
    const t = i / 32;
    return {x: 10 + 78 * (1 - t) ** 2, y: 80 - 48 * t ** 2};
  });
  assert.match(rectangleConnectorProblems(route, source, target, true).join(), /facing sides/);
  assert.deepEqual(rectangleConnectorProblems(route, source, target, true, 0, true), []);
});

test('stacked pictures sit nearer their own boxes and plot captions clear both ink and scale', () => {
  const rows = {pictureRows: [[['art-1', 'box-1'], ['art-2', 'box-2']]]};
  const first = [box('art-1', 40, 0, 80, 60), box('box-1', 20, 77, 120, 40)];
  assert.doesNotThrow(() => checkStillLabelGroups([...first,
    box('art-2', 40, 158, 80, 60), box('box-2', 20, 235, 120, 40)], rows, {}));
  assert.throws(() => checkStillLabelGroups([...first,
    box('art-2', 40, 126, 80, 60), box('box-2', 20, 203, 120, 40)], rows, {}), /preceding row/);
  const caption = {pictureCaptions: [['art', 'caption', 'axis']]};
  const check = (labelY, axisX) => checkStillLabelGroups([box('art', 0, 0, 80, 60),
    box('caption', 0, labelY, 100, 30), box('axis', axisX, 42, 130, 100)], caption, {});
  assert.doesNotThrow(() => check(85, 125));
  assert.throws(() => check(83, 125), /24px gap/);
  assert.throws(() => check(85, 123), /24px gap/);
});
