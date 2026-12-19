const assert = require('node:assert/strict');
const {mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync, realpathSync} = require('node:fs');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const test = require('node:test');
const {auditLocal, checkChapterRecap, checkPlannedCaption, localSource, validateSources} =
  require('../engine/scripts/explainer-intake.cjs');
const {requireIntakeStillApproval} = require('../engine/scripts/review-gate.cjs');

const fixture = t => {
  const root = mkdtempSync(join(tmpdir(), 'explainer-intake-'));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  return root;
};

test('select ordinary files without following a private or external path', t => {
  const root = fixture(t);
  const source = join(root, 'source');
  mkdirSync(source);
  writeFileSync(join(source, 'readme.md'), 'public description');
  writeFileSync(join(root, 'outside.md'), 'fixture outside the chosen directory');
  symlinkSync(join(root, 'outside.md'), join(source, 'link.md'));
  assert.equal(localSource(source, 'readme.md'), realpathSync(join(source, 'readme.md')));
  for (const file of ['.hidden/example.md', 'internal/notes.md', '../outside.md', 'link.md']) {
    assert.throws(() => localSource(source, file));
  }
});

test('topic chapters can cite local files and audit only chapters with local sources', t => {
  const root = fixture(t);
  const workspace = join(root, 'topic');
  const source = join(root, 'source');
  mkdirSync(workspace);
  mkdirSync(source);
  const readme = join(source, 'readme.md');
  writeFileSync(readme, 'public description');
  const writeIntake = localReference => writeFileSync(join(workspace, 'intake.json'),
    JSON.stringify({mode: 'topic', theme: 'x', localReference}));
  const privacy = join(workspace, 'privacy.json');
  writeFileSync(privacy, JSON.stringify({privateTerms: ['Secret Name'], prohibitedQuotes: ['internal question']}));
  const chapter = {sources: [{id: 'id', kind: 'local', file: 'readme.md', anchor: 'Overview'}]};
  const plan = [{}, {sources: ['id']}];
  writeIntake(source);
  assert.ok(validateSources(workspace, chapter, plan, []));
  assert.throws(() => validateSources(workspace, {...chapter, title: 'Secret Name'}, plan, []),
    /Local material contains a private term/);

  for (const reference of [null, 'source', readme, join(root, 'missing')]) {
    writeIntake(reference);
    assert.throws(() => validateSources(workspace, chapter, plan, []),
      /A topic localReference must be an absolute folder/);
  }
  writeIntake(undefined);
  assert.throws(() => validateSources(workspace, chapter, plan, []),
    /Name the localReference folder in intake.json before citing local files/);

  writeIntake(source);
  rmSync(privacy);
  const publicChapter = {sources: [{id: 'id', kind: 'paper', url: 'https://example.com/paper', anchor: 'Methods'}]};
  assert.equal(validateSources(workspace, publicChapter, plan, []), 0);
});

test('private mentions and quoted questions or answers are blocked without echoing the data', () => {
  const privacy = {privateTerms: ['Private Project'], prohibitedQuotes: ['What is our internal rate?']};
  assert.ok(auditLocal({note: 'Public source code'}, privacy));
  for (const note of ['PRIVATE Project', 'What is our internal rate?', 'Q: question\nA: answer', 'password = fixture12345']) {
    assert.throws(() => auditLocal({note}, privacy),
      error => /Local material contains/.test(error.message) && !error.message.includes(note));
  }
});

test('recaps must reuse actual labelled subjects from the referenced pages', () => {
  const outline = [{}, {}, {}, {recapOf: [1, 2]}];
  const image = (name, icon) => [['subject', [], ['box', name, 90, 100, 130, 'ink', icon]]];
  const art = [null, image('Server', 'database'), image('Query', 'chat'),
    [...image('Server', 'database'), ...image('Query', 'chat')]];
  assert.deepEqual(checkChapterRecap(outline, art), [1, 2]);
  assert.throws(() => checkChapterRecap([...outline.slice(0, 3), {}], art), /distinct recap/);
  assert.throws(() => checkChapterRecap(outline, [...art.slice(0, 3), image('Server', 'database')]), /Reuse/);
});

test('a caption that cannot fit stays a review failure', () => {
  assert.ok(checkPlannedCaption('Short cue') > 0);
  assert.throws(() => checkPlannedCaption('long cue '.repeat(30)));
});

test('workspaces reject a still-review waiver and a stale approved artifact', t => {
  const root = fixture(t);
  const write = decision => writeFileSync(join(root, 'approved.json'), JSON.stringify({
    stillApprovals: {chapter: {decision, evidence: 'fixture', round: 1, reviewSha256: 'older'}},
  }));
  mkdirSync(join(root, 'review'));
  writeFileSync(join(root, 'review', 'ch1-free-drawing.html'), 'changed drawing review');
  write('waived');
  assert.throws(() => requireIntakeStillApproval(root, 'ch1.md', 'chapter', 1), /explicit still approval/);
  write('approved');
  assert.throws(() => requireIntakeStillApproval(root, 'ch1.md', 'chapter', 1), /transcript hash/);
});
