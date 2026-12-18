const assert = require('node:assert/strict');
const {test} = require('node:test');
const {mkdtemp, mkdir, readFile, rm, writeFile} = require('node:fs/promises');
const {tmpdir} = require('node:os');
const {join} = require('node:path');

function fixture() {
  return ['First', 'Second'].map((title, i) => {
    const number = i + 1;
    const chapter = {id:i ? 'second' : 'overview', number, title, sources:[
      {id:'paper', name:'Paper 2024', url:'https://example.org/paper'}], evidence:[
      {source:'paper', name:'A method', publisher:'Author', year:'2024', tested:'Trial', result:'2%'}]};
    const lines = [{id:'title', text:'Opening ' + title}, {id:'recap', text:'Closing ' + title}];
    const plan = lines.map(({id}, p) => ({lines:[id], sources:p ? ['paper'] : [], structure:'Private plan for ' + title}));
    const images = plan.map((part, p) => ({part, file:`ch${number}-free-drawing/part-${p+1}.svg`,
      digest:'a'.repeat(64), spoken:[lines[p].text]}));
    return {chapter, lines, images, plan};
  });
}

test('the review uses one title, a spoken recap and linked evidence for every use', async () => {
  const {buildReviewModel, renderExplainerReview} = await import('../engine/scripts/explainer-review.mjs');
  const panels = fixture();
  const options = {title:'A collection'};
  const model = buildReviewModel(panels, options);
  assert.equal(model.chapters[0].recap, 'Closing First');
  assert.equal(model.chapters[0].hero.file, 'ch1-free-drawing/part-2.svg');
  assert.deepEqual(model.sources[0].uses.map(use => use.url), ['#chapter/overview/2','#chapter/second/2']);
  const html = await renderExplainerReview(panels, options);
  assert.match(html, /<title>A collection<\/title>/u);
  assert.match(html, /data-review-destination="chapter\/overview"><span>1 First<\/span><span class="navigation-count">2枚/u);
  assert.doesNotMatch(html, /Private plan/);
  assert.equal(buildReviewModel(panels).title, '静止画の確認');
  assert.throws(() => buildReviewModel(panels, {title:'First / Second'}), /joining chapter titles/u);
});

test('overview summaries override the closing cue without changing the displayed narration', async () => {
  const {buildReviewModel} = await import('../engine/scripts/explainer-review.mjs');
  const panels = fixture();
  const closing = 'まとめると、Closing First.';
  panels[0].lines[1].text = closing;
  panels[0].images[1].spoken = [closing];
  const fallback = buildReviewModel(panels).chapters[0];
  assert.equal(fallback.recap, 'Closing First.');
  const custom = buildReviewModel(panels, {chapters:{overview:{summary:'An alternate summary.',recap:3}}}).chapters[0];
  assert.equal(custom.recap, 'An alternate summary.');
  assert.deepEqual(custom.pages[1].spoken, [closing]);
});

test('review generation rejects missing stills, swapped images and altered narration', async () => {
  const {buildReviewModel} = await import('../engine/scripts/explainer-review.mjs');
  const missing = fixture();
  missing[0].images.pop();
  assert.throws(() => buildReviewModel(missing), /still count/);
  const swapped = fixture();
  swapped[0].images.reverse();
  assert.throws(() => buildReviewModel(swapped), /repeated review image/);
  const wrong = fixture();
  wrong[1].images[1].spoken = ['Changed'];
  assert.throws(() => buildReviewModel(wrong), /narration differs/);
});

test('review verification rejects missing dropdown choices, a composite heading or author-only notes', async () => {
  const {buildReviewModel, checkReviewHtml, renderExplainerReview} = await import('../engine/scripts/explainer-review.mjs');
  const panels = fixture();
  const model = buildReviewModel(panels);
  const page = await renderExplainerReview(panels);
  for (const destination of ['overview','sources']) {
    assert.throws(() => checkReviewHtml(page.replace('data-review-destination="' + destination + '"', ''), model, panels), /dropdown requires/);
  }
  assert.throws(() => checkReviewHtml(page.replace('<span>1 First</span>', '<span>1 F</span>'), model, panels), /full titles/);
  assert.throws(() => checkReviewHtml(page.replace('<h1>静止画の確認</h1>', '<h1>First / Second</h1>'), model, panels), /review title/);
  assert.throws(() => checkReviewHtml(page.replace('</main>', 'Private plan for Second</main>'), model, panels), /Author-only notes/);
});

test('the review includes video tracks only for the configured chapters', async () => {
  const {buildReviewModel} = await import('../engine/scripts/explainer-review.mjs');
  const tracks = [{label:'女性',src:'../video/ch2.mp4'},{label:'男性',src:'../video/ch2-male.mp4'}];
  const model = buildReviewModel(fixture(), {}, undefined, {second:tracks});
  assert.deepEqual(model.chapters[0].videos, []);
  assert.deepEqual(model.chapters[1].videos, tracks);
});

test('each voice uses its own page boundaries for the playing transcript', async () => {
  const {writeExplainerReview} = await import('../engine/scripts/explainer-review.mjs');
  const root = await mkdtemp(join(tmpdir(), 'explainer-review-'));
  try {
    await mkdir(join(root, 'review'));
    await mkdir(join(root, 'video'));
    for (const [suffix, start] of [['', 90], ['-male', 120]]) {
      const file = join(root, 'video', 'ch1' + suffix + '.mp4');
      await writeFile(file, '');
      await writeFile(file + '.narration.json', JSON.stringify({
        fps: 30, cues: [{id: 'title', start: 1}, {id: 'recap', start}],
      }));
    }
    await writeExplainerReview(root, {}, fixture());
    const html = await readFile(join(root, 'review', 'index.html'), 'utf8');
    assert.match(html, /"src":"\.\.\/video\/ch1\.mp4","starts":\[0\.03333333333333333,3\]/u);
    assert.match(html, /"src":"\.\.\/video\/ch1-male\.mp4","starts":\[0\.03333333333333333,4\]/u);
  } finally {
    await rm(root, {recursive: true, force: true});
  }
});
