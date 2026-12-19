const assert = require('node:assert/strict');
const test = require('node:test');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {requireFirstGlances, requireStepReview} = require('../engine/scripts/review-gate.cjs');

const entry = (step, round, role, point, result = 'pass') =>
  `| ${step} | ${round} | ${role} | ${point} | Checked | Evidence | ${result} |`;
const row = (round, point, result) => entry(1, round, 'generator', point, result);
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

test('new source routes require a causal reading and a planned recap', () => {
  const setup = {intake: true};
  const linked = [script, row(1, 'script-links')].join('\n');
  assert.throws(() => requireStepReview(script, 2, setup), /script-links/);
  assert.throws(() => requireStepReview(linked, 2, setup), /first-viewer/);
  const checked = linked + '\n' + entry(1, 1, 'first-viewer', 'first-viewer');
  assert.doesNotThrow(() => requireStepReview(checked, 2, setup));
  const plan = [checked, ...['breaks', 'structure', 'scope'].map(point => entry(2, 1, 'generator', point))].join('\n');
  assert.throws(() => requireStepReview(plan, 3, setup), /chapter-recap/);
  assert.doesNotThrow(() => requireStepReview(plan + '\n' + entry(2, 1, 'generator', 'chapter-recap'), 3, setup));
});

const points = (step, names) => names.map(name => entry(step, 1, 'generator', name)).join('\n');
const visual = (step, round = 1) =>
  ['independent', 'first-viewer'].map(role => entry(step, round, role, role)).join('\n');
const drawings = [script, points(2, ['breaks', 'structure', 'scope']),
  points(3, ['artwork', 'lettering', 'geometry', 'visual-reference'])].join('\n');
const motion = points(4, ['camera', 'ink-order', 'speech-timing']);
const delivery = points(5, ['video-evidence', 'both-voices', 'regression', 'review-player']);
const waiver = {chapter: 'test', ledger: {
  stillApprovals: {test: {decision: 'waived', round: 1, evidence: 'Owner waived preview'}},
}};

test('both visual reviewers must pass the current revision', () => {
  assert.throws(() => requireStepReview(drawings, 4), /Step 3.*independent.*first-viewer/);
  assert.throws(() => requireStepReview(drawings + '\n' + entry(3, 1, 'generator', 'first-viewer'), 4),
    /Invalid review row/);
  const reviewed = drawings + '\n' + visual(3);
  assert.doesNotThrow(() => requireStepReview(reviewed, 4));
  const pending = reviewed + '\n' + entry(3, 2, 'independent', 'independent', 'open');
  assert.throws(() => requireStepReview(pending, 4), /Step 3.*independent.*first-viewer/);
  assert.doesNotThrow(() => requireStepReview(pending + '\n' + visual(3, 3), 4));
  assert.throws(() => requireStepReview([reviewed, motion, delivery].join('\n'), 6, waiver),
    /Step 5.*independent.*first-viewer/);
  assert.doesNotThrow(() => requireStepReview([reviewed, motion, delivery, visual(5)].join('\n'), 6, waiver));
});

test('video production requires a chapter-specific recorded decision from the owner', () => {
  const reviewed = [drawings, visual(3), motion].join('\n');
  assert.throws(() => requireStepReview(reviewed, 5), /owner’s still approval/);
  assert.throws(() => requireStepReview(reviewed, 5, {...waiver, chapter: 'other'}), /owner’s still approval/);
  assert.throws(() => requireStepReview([reviewed, visual(3, 2)].join('\n'), 5, waiver), /owner’s still approval/);
  assert.throws(() => requireStepReview(reviewed, 5, {chapter: 'test',
    ledger: {stillApprovals: {test: {decision: 'approved', round: 1, evidence: ' '}}}}), /owner’s still approval/);
  assert.doesNotThrow(() => requireStepReview(reviewed, 5, waiver));
  assert.doesNotThrow(() => requireStepReview(reviewed, 5, {chapter: 'test',
    ledger: {stillApprovals: {test: {decision: 'approved', round: 1, evidence: 'Owner approved drawings'}}}}));
});

test('both owner feedback indexes trace each unique ID to a review point and back', () => {
  const docs = join(__dirname, '../docs');
  const idsByLanguage = ['', '.ja'].map(locale => {
    const index = readFileSync(join(docs, `owner-feedback${locale}.md`), 'utf8');
    const points = readFileSync(join(docs, `review-points${locale}.md`), 'utf8');
    const rows = [...index.matchAll(
      /<a id="of-(\d+)"><\/a>OF-\1 \| [^|]+ \| \[`([a-z-]+)`\]\([^)]+\) \| (`[^`]+`(?:, `[^`]+`)*) \| [^|]+ \|/gu,
    )];
    assert.equal(rows.length, (index.match(/\| <a id="of-/gu) ?? []).length);
    assert.ok(rows.length > 0);
    const ids = new Set();
    for (const [, id, point, check] of rows) {
      assert.ok(!ids.has(id), 'duplicate owner feedback ' + id);
      ids.add(id);
      const target = points.split('\n').find(line => line.includes(`<a id="${point}">`));
      assert.ok(target?.includes(`(owner-feedback${locale}.md#of-${id})`), 'missing trace for ' + id);
      for (const [, name] of check.matchAll(/`([^`]+)`/gu)) {
        assert.match(name, /^(?:visual:[a-z-]+|[a-z][a-z.-]+\.[cm]?js|[a-z][a-z._-]+\.py)$/u);
      }
    }
    return [...ids];
  });
  assert.deepEqual(...idsByLanguage);
});

test('every reviewed still needs a specific first glance tied to the current drawing', () => {
  const stills = [{file: 'part-1.svg', sha256: 'new'}, {file: 'part-2.svg', sha256: 'second'}];
  const evidence = {round: 2, views: stills.map(still => ({...still, result: 'pass',
    takeaway: 'Two names refer to one person', entry: 'Two document outlines at the top',
    reason: 'Each name sits under its source before the two branches meet'}))};
  assert.doesNotThrow(() => requireFirstGlances(stills, evidence, 2));
  assert.throws(() => requireFirstGlances(stills, evidence, 3), /current round/);
  assert.throws(() => requireFirstGlances(stills, {...evidence, views: evidence.views.slice(1)}, 2), /each still/);
  evidence.views[0].sha256 = 'old';
  assert.throws(() => requireFirstGlances(stills, evidence, 2), /part-1/);
  evidence.views[0].sha256 = 'new';
  evidence.views[0].reason = '';
  assert.throws(() => requireFirstGlances(stills, evidence, 2), /reason/);
});

test('a revision needs a concrete before-and-after judgment for each changed drawing', () => {
  const old = {file: 'part-1.svg', sha256: 'a'.repeat(64)};
  const next = {...old, sha256: 'b'.repeat(64)};
  const view = {...next, result: 'pass', takeaway: 'Methods are related',
    entry: 'The paper', reason: 'The method is visible'};
  const record = {round: 2, views: [view]};
  assert.throws(() => requireFirstGlances([next], record, 2, {compareRevision: true}), /prior drawing hashes/);
  record.previous = {round: 1, views: [old]};
  assert.throws(() => requireFirstGlances([next], record, 2, {compareRevision: true}), /at least as clear/);
  view.comparison = {result: 'worse', reason: 'The tool is detached'};
  assert.throws(() => requireFirstGlances([next], record, 2, {compareRevision: true}), /at least as clear/);
  view.comparison = {result: 'clearer', reason: 'The common alignment and arrow connect the method and tool'};
  assert.doesNotThrow(() => requireFirstGlances([next], record, 2, {compareRevision: true}));
});

test('relative improvement cannot substitute for a successful standalone visual read', () => {
  const previous = {file: 'part-1.svg', sha256: 'a'.repeat(64)};
  const next = {...previous, sha256: 'b'.repeat(64)};
  const view = {...next, result: 'pass', takeaway: 'Read the record', entry: 'The heading',
    reason: 'The diagram reads downward', comparison: {result: 'clearer', reason: 'The new arrow is horizontal'}};
  const record = {round: 2, previous: {round: 1, views: [previous]}, views: [view]};
  const options = {compareRevision: true, standaloneVisual: true};
  assert.throws(() => requireFirstGlances([next], record, 2, options), /before comparing/u);
  view.firstLook = {beforeComparison: true, heading: {result: 'pass', reason: 'The topic reads first'},
    composition: {result: 'fail', reason: 'The labels sit against the bottom edge'},
    illustration: {result: 'relevant', subject: 'A document', purpose: 'It carries the source sentence'}};
  assert.throws(() => requireFirstGlances([next], record, 2, options), /before comparing/u);
  view.firstLook.composition = {result: 'pass', reason: 'The document and its result are balanced on both axes'};
  assert.doesNotThrow(() => requireFirstGlances([next], record, 2, options));
});
