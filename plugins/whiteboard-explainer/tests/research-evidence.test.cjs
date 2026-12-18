const assert = require('node:assert/strict');
const {mkdtempSync, rmSync, writeFileSync} = require('node:fs');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const {test} = require('node:test');
const {checkResearchEvidence, checkResearchInventory} = require('../engine/scripts/research-evidence.cjs');
const {checkStillCopy} = require('../engine/scripts/still-editorial.cjs');

const intake = {researchReview: true};
const source = {id: 'paper', kind: 'paper'};

test('earlier records must be resolved against sources the project actually uses', t => {
  const folder = mkdtempSync(join(tmpdir(), 'research-evidence-'));
  t.after(() => rmSync(folder, {recursive: true, force: true}));
  const save = records => writeFileSync(join(folder, 'research-inventory.json'),
    JSON.stringify({locations: ['Earlier comparisons'], records}));
  const chapters = [{sources: [source]}];
  const prior = {name: 'Pilot', status: 'used', reason: 'Informs the comparator', usedBy: ['paper']};
  save([prior]);
  assert.doesNotThrow(() => checkResearchInventory(folder, intake, chapters));
  save([{...prior, usedBy: ['unlisted']}]);
  assert.throws(() => checkResearchInventory(folder, intake, chapters), /resolve the earlier research/i);
  save([{...prior, status: 'excluded', usedBy: [], reason: ''}]);
  assert.throws(() => checkResearchInventory(folder, intake, chapters), /resolve the earlier research/i);
  save([{...prior, status: 'excluded', usedBy: [], reason: 'Ongoing comparison'}]);
  assert.doesNotThrow(() => checkResearchInventory(folder, intake, chapters));
});

test('the linked still and spoken study need their named attribution and measured comparison', () => {
  const evidence = [{source: 'paper', part: 1, name: 'Method', publisher: 'Publisher',
    year: '2024', tested: 'test data', result: 'better than baseline', boardTest: 'Test data', boardResult: 'Higher'}];
  const chapter = {evidence, sources: [source], scenes: [{captions: [
    {narration: 'Publisher published Method in 2024.'},
    {narration: 'On the test data it was better than baseline.'},
  ]}]};
  const plan = [null, {sources: ['paper']}];
  const artwork = [null, [['tag', [], ['box', 'Method\nPublisher\n2024']],
    ['comparison', [], ['box', 'Test data'], ['box', 'Higher']]]];
  assert.doesNotThrow(() => checkResearchEvidence(chapter, plan, artwork, intake));
  assert.throws(() => checkResearchEvidence(chapter, plan, [null, []], intake), /show the source name/i);
  assert.throws(() => checkResearchEvidence(chapter, plan, [null, [artwork[1][0]]], intake), /test and outcome/i);
  assert.throws(() => checkResearchEvidence({...chapter, scenes: [{captions: []}]}, plan, artwork, intake),
    /explain the test and outcome/i);
  assert.throws(() => checkResearchEvidence(chapter, [null, {sources: []}], artwork, intake), /named primary source/i);
});

test('an unnamed introduction to a study fails even after a transition phrase', () => {
  assert.throws(() => checkStillCopy([{id: 'c1', text: '一方、元の論文では精度が上がりました。'}], []),
    /unnamed study/);
  assert.doesNotThrow(() => checkStillCopy([{id: 'c1', text: '田中らの2024年の論文では、精度が上がりました。'}], []));
});
