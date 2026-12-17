const test = require('node:test');
const assert = require('node:assert/strict');
const {planEvidence} = require('../engine/scripts/unit-plan.cjs');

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
