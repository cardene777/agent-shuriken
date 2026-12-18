const assert = require('node:assert/strict');
const test = require('node:test');
const {checkStillCopy, checkStillLabelGroups} = require('../engine/scripts/still-editorial.cjs');
const {rectangleConnectorProblems} = require('../engine/scripts/connector-shape.cjs');

test('a cue contains one sentence and uses the preferred term in headings and labels', () => {
  const aliases = {'\u30a2\u30c9\u30ec\u30b9': 'IP\u30a2\u30c9\u30ec\u30b9'};
  const cues = [{id: 'cue', text: 'example.com\u306eIP\u30a2\u30c9\u30ec\u30b9\u3002'}];
  assert.doesNotThrow(() => checkStillCopy(cues, ['IP\u30a2\u30c9\u30ec\u30b9'], aliases));
  assert.throws(() => checkStillCopy(cues, ['\u30a2\u30c9\u30ec\u30b9'], aliases), /consistently/);
  assert.throws(() => checkStillCopy([{id: 'cue', text: 'A\u3002B\u3002'}], []), /one sentence/);
  assert.throws(() => checkStillCopy([{id: 'cue', text:
    '\u3053\u306e\u56f3\u3067\u306f\u5de6\u304b\u3089\u53f3\u3078\u63cf\u304d\u307e\u3057\u305f\u3002'}], []), /diagram/);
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
