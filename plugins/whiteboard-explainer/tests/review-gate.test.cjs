const assert = require('node:assert/strict');
const test = require('node:test');
const {requireStepReview} = require('../engine/scripts/review-gate.cjs');

const row = (round, point, result = 'pass') => `| 1 | ${round} | ${point} | Checked | Evidence | ${result} |`;
const script = ['sources', 'japanese', 'continuity', 'captions'].map(point => row(1, point)).join('\n');

test('a step needs a passing review for every required point', () => {
  assert.doesNotThrow(() => requireStepReview(script, 2));
  assert.throws(() => requireStepReview(script, 3), /Step 2.*breaks/);
  assert.throws(() => requireStepReview(row(1, 'sources'), 2), /captions/);
});

test('a new open finding blocks until a later round closes it', () => {
  const open = script + '\n' + row(2, 'captions', 'open');
  assert.throws(() => requireStepReview(open, 2), /captions/);
  assert.doesNotThrow(() => requireStepReview(open + '\n' + row(3, 'captions'), 2));
  assert.throws(() => requireStepReview(open + '\n' + row(2, 'captions'), 2), /Repeated/);
});
