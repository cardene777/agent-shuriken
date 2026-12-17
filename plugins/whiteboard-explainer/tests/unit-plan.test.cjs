const test = require('node:test');
const assert = require('node:assert/strict');
const {planEvidence} = require('../engine/scripts/unit-plan.cjs');
const {pageThreadProblems} = require('../engine/scripts/unit-plan.cjs');

const fit = {width: 1300, height: 650, body: 48, gap: 48};
const unit = {cues: ['a'], pages: 1, fit, redraws: [], pullback: []};
const plan = {expectedCues: ['a'], units: [unit], chapterPullback: null};

test('a teaching unit that fits cannot add a page or a pull-back', () => {
  const inspect = changed => planEvidence({...plan, units: [{...unit, ...changed}]});
  assert.deepEqual(inspect({}), {unitPageFit: true, unitRedraws: true, unitPullbacks: true});
  assert.equal(inspect({pullback: [1]}).unitPullbacks, false);
  assert.equal(inspect({pages: 2, pageFits: [fit, fit], pullback: [1, 2]}).unitPageFit, false);
  assert.equal(inspect({pages: 2, fit: {...fit, height: 800}, pageFits: [fit, fit], pullback: [1, 2]}).unitPageFit, true);
  assert.equal(inspect({redraws: [{cue: 'a', page: 1, erase: ['note'], camera: 'moving'}]}).unitRedraws, false);
});

test('fit can require a density audit and rejects a crowded page at readable size', () => {
  const assess = density => planEvidence({...plan, requireDensity: true, units: [{...unit, fit: {...fit, density}}]});
  assert.equal(assess(undefined).unitPageFit, false);
  assert.equal(assess({coverage: .08, haloPx: 47, corner: .01}).unitPageFit, false);
  assert.equal(assess({coverage: .08, haloPx: 48, corner: .046}).unitPageFit, false);
  assert.equal(assess({coverage: .121, haloPx: 48, corner: .04}).unitPageFit, false);
  assert.equal(assess({coverage: .12, haloPx: 48, corner: .045}).unitPageFit, true);
});

test('a second narrated point fails on a shared page even if all elements fit', () => {
  const example = {id: 'duo', cue: 'a'};
  const origins = {id: 'timeline', cue: 'b'};
  const two = {cues: ['a', 'b'], points: [
    {id: 'extract', statement: 'Take the verb from the sentence.', cues: ['a']},
    {id: 'history', statement: 'Name the tools in historical order.', cues: ['b']},
  ]};
  const combined = [{point: 'extract', elements: [example, origins]}];
  assert.match(pageThreadProblems(two, combined).join(), /timeline/);
  const pageThreads = [{point: 'extract', elements: [example]}, {point: 'history', elements: [origins]}];
  assert.deepEqual(pageThreadProblems(two, pageThreads), []);
  const evidence = planEvidence({expectedCues: ['a', 'b'], requireThreads: true, chapterPullback: null, units: [
    {...two, pages: 2, pageThreads, pageFits: [fit, fit], redraws: [], pullback: [1, 2]},
  ]});
  assert.equal(evidence.unitPageFit, true);
  assert.equal(evidence.unitPageThreads, true);
});
