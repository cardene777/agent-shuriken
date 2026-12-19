import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {access, cp, mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import vm from 'node:vm';

const plugin = fileURLToPath(new URL('../', import.meta.url));
const repo = path.resolve(plugin, '../..');
const scratch = await mkdtemp(path.join(tmpdir(), 'whiteboard-test-'));
const installed = path.join(scratch, 'installed');
const example = path.join(scratch, 'knowledge-graph');
const fresh = path.join(scratch, 'new explainer');
const fixture = path.join(scratch, 'privacy-fixture');
const audit = path.join(installed, 'tools/privacy-audit.py');
const manifest = path.join(repo, '.claude-plugin/marketplace.json');
const wordList = process.argv[2];
const stillsOnly = process.argv.includes('--stills-only');
const require = createRequire(import.meta.url);
const {checkReadability, checkSelection} = require('./readability-checks.cjs');
const {voiceOption} = require('../engine/scripts/narration.cjs');
const {checkFrames, frameProblems} = require('../engine/scripts/check-video.cjs');

const exists = async (file) => access(file).then(() => true, () => false);
const json = async (file) => JSON.parse(await readFile(file, 'utf8'));
const run = (file, args, cwd) => execFileSync(file, args, {
  cwd, encoding: 'utf8', timeout: 180_000,
});
const command = (folder, name, ...args) => run('npm', ['run', name, '--', ...args], folder);
const setup = async (folder, ...args) => {
  assert.ok(await exists(path.join(installed, 'scaffold.mjs')), 'installed scaffold command is missing');
  run('node', [path.join(installed, 'scaffold.mjs'), folder, ...args], scratch);
};
const review = async (folder, ...selection) => {
  command(folder, 'storyboard');
  command(folder, 'check:boards', ...selection);
  command(folder, 'stills', ...selection);
  assert.ok(await exists(path.join(folder, 'out/review/index.html')), 'stills did not write the scene list');
  command(folder, 'scene-list', ...selection);
};

function checkChapterFilter(html, chapters) {
  assert.match(html, /<details class="chapter-picker" id="chapter">/);
  const options = [...html.matchAll(/data-chapter-option="([^"]+)" data-number="(\d+)"/g)]
    .map(([, id, number]) => ({id, number}));
  assert.deepEqual(options.map(({id}) => id), chapters.map(({id}) => id));
  const menu = html.match(/<nav id="toc"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
  assert.ok(menu, 'review menu is missing');
  const groups = [...menu.matchAll(/<div data-toc-chapter="([^"]+)"( hidden)?><h2>([^<]+)<\/h2><ol>([\s\S]*?)<\/ol><\/div>/g)]
    .map(([, id, hidden, title, list]) => ({id, group: {hidden: !!hidden, querySelectorAll: () => []}, title, list}));
  assert.deepEqual(groups.map(({id}) => id), options.map(({id}) => id));
  assert.deepEqual(groups.filter(({group}) => !group.hidden).map(({id}) => id), [options[0].id]);
  for (const [i, {title, list}] of groups.entries()) {
    assert.ok(title.startsWith(options[i].number + '. '));
    const links = [...list.matchAll(/data-scope="scene"[^>]*><span class="scene-marker" aria-hidden="true"><\/span><span>([^<]+)<\/span>/g)];
    assert.equal(links.length, chapters[i].scenes.length);
    assert.ok(links.every(([, text]) => !/^(?:\u30fb|\d+[-.]\d+)/u.test(text)));
  }
  const panels = [...html.matchAll(/<section data-chapter="([^"]+)"([^>]*)>([\s\S]*?)<\/section>/g)]
    .map(([, id, attributes, contents]) => ({
      dataset: {chapter: id},
      hidden: /\bhidden\b/.test(attributes),
      titles: [...contents.matchAll(/<h3 class="section-heading"><span class="number">[^<]+<\/span> <span class="section-title">([^<]+)<\/span><\/h3>/g)].map(([, title]) => title),
      scrollIntoView() {},
      querySelectorAll() { return []; },
      closest() { return this; },
      matches() { return false; },
    }));
  assert.deepEqual(panels.map(({dataset}) => dataset.chapter), options.map(({id}) => id));
  assert.deepEqual(panels.filter(panel => !panel.hidden).map(panel => panel.dataset.chapter), [options[0].id]);
  const fields = new Map();
  const summary = {
    querySelector(selector) {
      if (!fields.has(selector)) fields.set(selector, {});
      return fields.get(selector);
    },
    focus() {},
    setAttribute() {},
  };
  const links = options.map(({id, number}) => ({
    dataset: {chapterOption: id, number},
    hash: '#chapter-' + id,
    querySelector() { return {textContent: id}; },
    setAttribute() {},
    removeAttribute() {},
  }));
  const handlers = {};
  const disclosure = {
    querySelector: () => summary,
    querySelectorAll: () => links,
    addEventListener(event, listener) { handlers[event] = listener; },
  };
  const toc = {addEventListener() {}, querySelectorAll: () => groups.map(({id, group}) =>
    Object.assign(group, {dataset: {tocChapter: id}}))};
  const script = html.match(/<script>([\s\S]+)<\/script>/)?.[1];
  assert.ok(script, 'the offline filter script is missing');
  const stub = {addEventListener() {}, querySelectorAll: () => [], querySelector() { return this; }};
  const location = {hash: ''};
  const navigation = {};
  vm.runInNewContext(script, {
    document: {
      documentElement: {lang: html.match(/<html lang="([^"]+)"/)?.[1] ?? 'en'},
      querySelector: selector => selector === '#chapter' ? disclosure : selector === '#toc' ? toc : stub,
      addEventListener() {},
      getElementById: id => panels.find(panel => 'chapter-' + panel.dataset.chapter === id),
      querySelectorAll: selector => selector === '[data-player]' ? [] : panels,
    },
    location,
    CSS: {supports: () => true},
    history: {pushState(_, __, hash) { location.hash = hash; }},
    window: {addEventListener(event, listener) { navigation[event] = listener; }, scrollTo() {}},
  });
  const titles = chapter => chapter.scenes.map(({title}) => title);
  assert.deepEqual(panels.filter(panel => !panel.hidden).flatMap(panel => panel.titles), titles(chapters[0]));
  for (const chapter of chapters) {
    const link = links.find(({dataset}) => dataset.chapterOption === chapter.id);
    handlers.click({target: {closest: () => link}, preventDefault() {}});
    assert.deepEqual(groups.filter(({group}) => !group.hidden).map(({id}) => id), [chapter.id]);
    assert.deepEqual(panels.filter(panel => !panel.hidden).flatMap(panel => panel.titles), titles(chapter));
  }
  location.hash = '';
  navigation.popstate();
  assert.deepEqual(panels.filter(panel => !panel.hidden).flatMap(panel => panel.titles), titles(chapters[0]));
}
const results = [];
async function check(name, test) {
  if (stillsOnly && ['render-on-request', 'chapter-video-in-scene-list'].includes(name)) {
    console.log(`skip: ${name} (requires video render)`);
    return;
  }
  try {
    await test();
    results.push(true);
    console.log(`ok: ${name}`);
  } catch (error) {
    results.push(false);
    console.log(`not ok: ${name}`);
    console.error(String(error.message).slice(0, 1800));
  }
}

try {
  await cp(plugin, installed, {recursive: true});
  await check('plugin-package', async () => {
    assert.ok((await json(manifest)).plugins.some((item) => item.name === 'whiteboard-explainer'), 'marketplace entry is missing');
    for (const file of [
      'skills/whiteboard-explainer/SKILL.md', 'skills/whiteboard-review/SKILL.md',
      'scaffold.mjs', 'engine/scripts/storyboard.mjs', 'engine/scripts/check-board.cjs', 'engine/scripts/check-video.cjs',
      'engine/scripts/stills.mjs', 'engine/scripts/make-pages.cjs',
      'engine/scripts/render-scenes.mjs', 'engine/src/videos/whiteboard/kit.tsx',
      'engine/src/videos/whiteboard/board/boardParts.tsx',
      'engine/src/videos/whiteboard/board/sourceCards.ts',
      'engine/templates/scene-list.html',
    ]) {
      assert.ok(await exists(path.join(installed, file)), `installed package is missing ${file}`);
    }
  });
  await check('scaffold-to-scene-list', async () => {
    await setup(fresh);
    run('node', [path.join(installed, 'setup-runtime.mjs'), fresh], scratch);
    command(fresh, 'typecheck');
    const storyFile = path.join(fresh, 'story.json');
    const story = await json(storyFile);
    const [chapter] = story.chapters;
    const [scene] = chapter.scenes;
    story.chapters.push({...chapter, id: 'another-chapter', title: 'Last part',
      scenes: [{...scene, id: 'another-scene', title: 'Last action'}]});
    await writeFile(storyFile, JSON.stringify(story));
    const {widths, gap, cameraWidth} = JSON.parse(run('node', ['-e', `
      const {boards: [{timeline, ink}]} = require('./scripts/board-model.cjs');
      const cards = ink['first-scene-panel'].filter(({mark}) => mark?.kind === 'enclosure').map(({mark}) => mark);
      const [left, right] = cards;
      console.log(JSON.stringify({widths: cards.map(card => card.w), gap: right.x - left.x - (left.w + right.w) / 2,
        cameraWidth: timeline.steps.find(step => step.type === 'hold').cameraTo.width}));
    `], fresh));
    assert.equal(widths[0], widths[1], 'starter cards should share the widest content width');
    assert.ok(gap < Math.min(...widths) / 2, 'starter cards should stay together');
    assert.ok(cameraWidth < 1920, 'starter camera should zoom to the content');
    await review(fresh, '--scene', scene.id);
    const out = path.join(fresh, 'out/review');
    assert.deepEqual((await readdir(path.join(out, 'stills'))).sort(), ['first-scene-caption-1.png', 'scene-hashes.json']);
    assert.ok(await exists(path.join(out, 'ch1-contact.png')), 'chapter review needs a contact sheet');
    assert.doesNotMatch(await readFile(path.join(out, 'index.html'), 'utf8'), /Last action/);
    command(fresh, 'scene-list');
    checkChapterFilter(await readFile(path.join(out, 'index.html'), 'utf8'), [chapter]);
    assert.throws(() => command(fresh, 'scene-list', '--chapter', 'another-chapter'), /missing or outdated for another-scene/);
    assert.throws(() => command(fresh, 'scene-list', '--chapter', 'missing'), /Unknown chapter: missing/);
  });
  await check('picture-first-and-frame-bounds', checkReadability);
  await check('rendered chapter review uses numbered grid cards and balanced titles', async () => {
    const {renderExplainerReview} = await import('../engine/scripts/explainer-review.mjs');
    const projectRequire = createRequire(path.join(fresh, 'package.json'));
    const {openBrowser} = projectRequire('@remotion/renderer');
    const chapter = {id: 'sample', number: 1, title: '公開された文献と手元の実装から仕組みを正確に説明する方法', sources: []};
    const lines = [1, 2, 3, 4].map(n => ({id:'cue-' + n, text:'Spoken line '.repeat(n)}));
    const compounds = ['\u554f\u3044\u5408\u308f\u305b', '\u7d44\u307f\u5408\u308f\u305b', '\u53d6\u308a\u51fa\u3059', '\u66f8\u304d\u63db\u3048\u308b'];
    const plan = lines.map(({id}, i) => ({lines:[id], title:(i + 1) + 'つの文書にある' + compounds[i] + 'の方法を見つける'}));
    const images = plan.map((part, i) => ({part, file:`ch1-free-drawing/part-${i + 1}.svg`,
      digest:'a'.repeat(64), spoken:[lines[i].text]}));
    const file = path.join(scratch, 'layout-review.html');
    await mkdir(path.join(scratch, 'ch1-free-drawing'));
    for (const image of images) {
      await writeFile(path.join(scratch, image.file),
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080"><rect width="1920" height="1080" fill="white"/></svg>');
    }
    await writeFile(file, await renderExplainerReview([{chapter, lines, plan, images}]));
    const browser = await openBrowser('chrome', {browserExecutable: process.env.WHITEBOARD_CHROME || null});
    try {
      const page = (await browser.pages())[0] ?? await browser.newPage({context:{}, logLevel:'error',
        indent:false, pageIndex:0, onBrowserLog:null, onLog:() => {}});
      await page.setViewport({width:1440,height:900,deviceScaleFactor:1});
      await page.goto({url:pathToFileURL(file).href,timeout:15000});
      for (const width of [1440, 390]) {
        await page.setViewport({width,height:900,deviceScaleFactor:1});
        const wrapping = await page.evaluate(() => {
          document.querySelector('#toc').setAttribute('data-open', '');
          const clean = chapterLayoutProblems();
          const title = document.querySelector('#toc a[data-scope="scene"] > span:last-child');
          const original = title.textContent;
          title.replaceChildren(original.slice(0, -1), document.createElement('br'), original.slice(-1));
          const shortTail = chapterLayoutProblems();
          title.textContent = original;
          return {clean, shortTail};
        });
        assert.deepEqual(wrapping.clean, []);
        assert.match(wrapping.shortTail.join(' '), /Short last line in Japanese title/);
        const compoundWrapping = await page.evaluate(() => {
          const titles = '.section-title, #toc a[data-scope="scene"] > span:last-child';
          const before = [...document.querySelectorAll(titles)].map(title => title.textContent);
          const nativeWords = [...document.querySelectorAll('.japanese-compound')].map(word => word.textContent);
          addJapaneseWordBreaks(true);
          const after = [...document.querySelectorAll(titles)].map(title => title.textContent);
          const fallbackWords = [...document.querySelectorAll('.japanese-compound')].map(word => word.textContent);
          const clean = chapterLayoutProblems();
          const word = document.querySelector('.section-title .japanese-compound');
          const value = word.textContent;
          word.replaceWith(value.slice(0, 2), document.createElement('br'), value.slice(2));
          const broken = chapterLayoutProblems();
          addJapaneseWordBreaks(false);
          return {before, after, nativeWords, fallbackWords, clean, broken};
        });
        assert.deepEqual(compoundWrapping.before, compoundWrapping.after);
        for (const word of compounds) {
          assert.ok(compoundWrapping.nativeWords.includes(word));
          assert.ok(compoundWrapping.fallbackWords.includes(word));
        }
        assert.deepEqual(compoundWrapping.clean, []);
        assert.match(compoundWrapping.broken.join(' '), /Line break inside Japanese compound/);
      }
      await page.setViewport({width:1440,height:900,deviceScaleFactor:1});
      const results = await page.evaluate(() => {
        const clean = chapterLayoutProblems();
        const grid = document.querySelector('.section-stills');
        grid.style.display = 'block';
        const missingGrid = chapterLayoutProblems();
        grid.style.display = '';
        const number = grid.querySelector('h3 .number');
        number.remove();
        const missingNumber = chapterLayoutProblems();
        const picker = document.querySelector('.chapter-picker');
        picker.style.width = '120px';
        const truncated = chapterLayoutProblems();
        return {clean, missingGrid, missingNumber, truncated};
      });
      assert.deepEqual(results.clean, []);
      assert.match(results.missingGrid.join(' '), /shared 3-column grid/);
      assert.match(results.missingNumber.join(' '), /Missing accent section number/);
      assert.match(results.truncated.join(' '), /title does not fit/);
    } finally {
      await browser.close({silent:true});
    }
  });
  await check('scene-and-chapter-selection', checkSelection);
  await check('video-check-samples-intermediate-frames-and-applies-both-thresholds', () => {
    const first = {id: 'outgoing', kind: 'text', opacity: .8, boxes: [{x: 20, y: 0, width: 20, height: 10}]};
    const second = {id: 'incoming', kind: 'text', opacity: .3, boxes: [{x: 36, y: 0, width: 30, height: 10}]};
    const shifted = {...second, boxes: [{...second.boxes[0], x: 35}]};
    assert.deepEqual(frameProblems({caption: 'Line', visible: [first, second]}), []);
    assert.deepEqual(frameProblems({caption: 'Line', visible: [first, {...shifted, opacity: .2}]}), []);
    assert.deepEqual(frameProblems({caption: '', visible: []}), []);
    const samples = [];
    const result = checkFrames(frame => {
      samples.push(frame);
      const visible = frame === 10 ? [] : frame === 17 ? [first, shifted] : [first];
      return {caption: 'Line', visible};
    }, 30, [2, 19]);
    assert.deepEqual(samples, [2, 10, 17, 19]);
    assert.equal(result.sampled, 4);
    assert.deepEqual(result.problems, [
      '0.267s (frame 10): Caption is visible over an empty board',
      '0.500s (frame 17): Text outgoing and incoming overlap by 25% of the smaller area',
    ]);
  });
  await check('knowledge-graph-example', async () => {
    await setup(example, '--example', 'knowledge-graph');
    run('node', [path.join(installed, 'setup-runtime.mjs'), example], scratch);
    const story = await json(path.join(example, 'story.json'));
    assert.equal(story.lang, 'ja');
    assert.deepEqual(story.chapters.map(chapter => chapter.id), ['what-is-a-graph', 'extract-with-rules']);
    const [chapter] = story.chapters;
    assert.deepEqual(chapter.scenes.map(scene => scene.id), [
      'split-answer', 'documents-to-graph', 'graph-answers-across-documents', 'four-stages',
    ]);
    const [scene] = chapter.scenes;
    assert.equal(scene.captions.length, 6);
    assert.match(scene.captions[0].text, /^1903/);
    for (const {text} of story.chapters.flatMap(chapter => chapter.scenes.flatMap(scene => scene.captions))) {
      assert.match(text, /\u3002$/u);
      assert.doesNotMatch(text, /[:\uff1a|]/u);
    }
    assert.match(await readFile(path.join(example, 'notes.md'), 'utf8'), /https:\/\//);
    assert.deepEqual((await readdir(path.join(example, 'documents'))).sort(),
      ['document-1.txt', 'document-2.txt', 'document-3.txt']);
    command(example, 'typecheck');
    run('node', ['-e', `
      const assert = require('node:assert/strict');
      const {videoBoards} = require('./scripts/board-model.cjs');
      for (const {timeline} of videoBoards) {
        for (const slide of timeline.slides) {
          assert.equal(slide.captionParts.join(''), slide.caption);
          assert.ok(slide.captionParts.every(text => Array.from(text).length <= 48));
        }
      }
    `], example);
    run('python3', ['scripts/conte.py', scene.id], example);
    assert.ok(await exists(path.join(example, 'out/storyboard-panels', scene.id, 'panel-1.svg')));
    const sentences = JSON.parse(run('node', ['-e', "require('./scripts/board-model.cjs'); console.log(JSON.stringify(require('./src/boards').sourceSentences))"], example));
    const documents = await Promise.all([1, 2, 3].map(number => readFile(path.join(example, 'documents', `document-${number}.txt`), 'utf8')));
    assert.deepEqual(sentences, documents.map(document => document.trim()));
    const {question, documents: geometry} = JSON.parse(run('node', ['-e', `
      const [{ink}] = require('./scripts/board-model.cjs').boards;
      const documents = [1, 2, 3].map(index => {
        return [...ink['paper-' + index], ...ink['read-' + index]].map(stroke => stroke.mark);
      });
      console.log(JSON.stringify({question: ink.question[0].mark, documents}));
    `], example));
    const [[firstCard, firstIcon]] = geometry;
    for (const [card, icon, ...lines] of geometry) {
      assert.equal(card.w, firstCard.w);
      assert.equal(card.x, question.x);
      assert.equal(icon.x, firstIcon.x);
      assert.equal(lines.length, 1);
      for (const line of lines) {
        const iconRight = icon.x + icon.w / 2;
        const cardRight = card.x + card.w / 2;
        assert.ok(Math.abs(line.x - (iconRight + cardRight) / 2) < 1);
      }
    }
    const [timeline] = JSON.parse(run('node', ['-e', "console.log(JSON.stringify(require('./scripts/board-model.cjs').boards.map(board => board.timeline.steps)))"], example));
    assert.ok(timeline.some(step => step.type === 'draw' && step.ids.includes('graph')));
    assert.ok(timeline.some(step => step.type === 'camera' && step.cameraTo.x > step.cameraFrom.x));
    assert.ok(timeline.every(step => step.type !== 'replace'), 'every entrance should draw new ink');
    assert.ok(timeline.every(step => step.caption), 'captions should be continuous');
    run('node', ['-e', `
      const assert = require('node:assert/strict');
      const {boardTimelineState, boards: [{timeline}]} = require('./scripts/board-model.cjs');
      function held(line) {
        const hold = timeline.steps.findLast(step => step.type === 'hold' && step.slideId === line);
        return boardTimelineState(timeline, hold.end - 1).drawings.map(({id}) => id);
      }
      const separate = held('documents-to-graph-caption-3');
      const merge = timeline.steps.find(step => step.type === 'erase' && step.ids.includes('alias'));
      assert.equal(merge.slideId, 'documents-to-graph-caption-4');
      assert.ok(held(merge.slideId).includes('graph') && !held(merge.slideId).includes('discovery'));
      assert.ok(merge.ids.includes('arrows'));
      assert.ok(!held(merge.slideId).includes('arrows'));
      const merged = held('documents-to-graph-caption-5');
      assert.ok(separate.includes('alias') && separate.includes('marie'));
      assert.ok(merged.includes('graph') && !merged.includes('alias') && !merged.includes('marie'));
      assert.ok(separate.includes('arrows') && !merged.includes('arrows') && merged.includes('discovery'));
      assert.ok(held('four-stages-caption-2').includes('broken-path'));
    `], example);
    await review(example, '--chapter', chapter.id);
  });
  await check('persistent-sheet-rejects-missing-source-ink-and-early-terms', () => {
    run('node', ['-e', `
      const assert = require('node:assert/strict');
      const {readStory} = require('./scripts/story.cjs');
      const {videoBoards: [board], titleBoards, FPS} = require('./scripts/board-model.cjs');
      const {checkSheet} = require('./scripts/check-sheet.cjs');
      const story = readStory();
      const chapter = story.chapters[0];
      const {opening} = titleBoards(chapter, 1, story.lang);
      const verify = (timeline, ink) => checkSheet(timeline, ink, chapter, story.example.material, FPS, opening);
      assert.deepEqual(verify(board.timeline, board.ink), []);
      const ink = {...board.ink, 'read-1': board.ink['read-1'].slice(0, -1)};
      assert.ok(verify(board.timeline, ink).some(issue => issue.includes('must be drawn once and in full')));
      ink['paper-1'] = [{...board.ink['paper-1'][0], outlinePath: 'M0 0H30'}, ...board.ink['paper-1'].slice(1)];
      assert.ok(verify(board.timeline, ink).some(issue => issue.includes('Outline is incomplete')));
      const read = board.timeline.steps.find(step => step.type === 'draw' && step.ids.includes('read-1'));
      const timeline = {...board.timeline, steps: board.timeline.steps.flatMap(step =>
        step === read ? [read, read] : [step])};
      assert.ok(verify(timeline, board.ink).some(issue => issue.includes('Redraws visible group read-1')));
      chapter.openingNarration += chapter.terms[0].word;
      assert.ok(verify(board.timeline, board.ink).some(issue => issue.includes('before its explanation')));
    `], example);
  });
  await check('writing-order-rejects-the-previous-empty-document-boxes', () => {
    run('node', ['-e', `
      const assert = require('node:assert/strict');
      const {boards: [sheet], videoBoards: [board], FPS} = require('./scripts/board-model.cjs');
      const {checkWritingOrder} = require('./scripts/check-writing-order.cjs');
      const {withVideoTitles} = require('./src/videos/whiteboard/board/videoTitles');
      const {createBoardTimeline} = require('./src/videos/whiteboard/board/timeline');
      const story = require('./scripts/story.cjs').readStory();
      const verify = ({timeline, ink}) => checkWritingOrder(timeline, ink, FPS, [0, timeline.duration - 1]);
      assert.deepEqual(verify(board), []);
      const openingInk = ['paper-1', 'paper-2', 'paper-3'];
      const [first, ...rest] = sheet.timeline.slides;
      const steps = [
        {type: 'draw', ids: ['question', 'read-1', 'read-2', 'read-3'], seconds: 4},
        first.steps.at(-1),
      ];
      const timeline = createBoardTimeline([{...first, steps}, ...rest], FPS, sheet.timeline.steps[0].cameraFrom);
      const issues = verify(withVideoTitles({...sheet, timeline, openingInk}, story.chapters[0], 1, FPS, story.lang));
      assert.ok(issues.some(issue => issue.includes('read-document-1 starts before its heading')));
      assert.ok(issues.some(issue => issue.includes('Box read-document-2 starts before box read-document-1 finishes its text')));
      assert.ok(issues.some(issue => issue.includes('Box read-document-3 starts before box read-document-2 finishes its text')));
    `], example);
  });
  await check('check-board-rejects-an-uneven-document-column', () => {
    const unevenColumn = `
      const [{ink}] = require('./scripts/board-model.cjs').boards;
      const {mark} = ink['paper-3'].find(stroke => stroke.id === 'read-document-3');
      mark.w *= .96;
      require('./scripts/check-board.cjs');
    `;
    assert.throws(() => run('node', ['-e', unevenColumn], example), error => {
      assert.equal(error.status, 1);
      assert.match(String(error.stderr), /read-document-3 Sibling boxes in a column differ in width by more than 3%/);
      return true;
    });
  });
  await check('explanation-links-reject-missing-later-and-unused-items', async () => {
    const {checkExplanation} = require('../engine/scripts/story.cjs');
    const story = await json(path.join(example, 'story.json'));
    const broken = structuredClone(story);
    const [first, second] = broken.chapters[0].scenes[0].captions;
    delete first.follows;
    assert.throws(() => checkExplanation(broken), /follows must name an earlier line/);
    first.follows = {line: 'split-answer-caption-2', relation: 'answer'};
    assert.throws(() => checkExplanation(broken), /follows must name an earlier line/);
    first.follows = story.chapters[0].scenes[0].captions[0].follows;
    second.introduces.push('unused');
    assert.throws(() => checkExplanation(broken), /unused example item: unused/);
    second.introduces.pop();
    const complete = structuredClone(first.pointsTo);
    first.pointsTo[0].ink.pop();
    assert.throws(() => checkExplanation(broken), /counted document references/);
    first.pointsTo = complete;
    first.pointsTo[0].draws = true;
    assert.throws(() => checkExplanation(broken), /phrase onset/);
    delete first.pointsTo;
    assert.throws(() => checkExplanation(broken), /missing board target/);
    assert.doesNotThrow(() => checkExplanation(story));
  });
  await check('video-check-rejects-calling-the-documents-a-graph', () => {
    run('node', ['-e', `
      const assert = require('node:assert/strict');
      const {FPS, timeNarration} = require('./scripts/board-model.cjs');
      const {createBoardTimeline} = require('./src/videos/whiteboard/board/timeline');
      const {label} = require('./src/videos/whiteboard/part1/chapterCore');
      const {pointingProblems} = require('./scripts/check-video.cjs');
      const view = {x: 0, y: 0, width: 1920, height: 1080};
      const draw = id => ({type: 'draw', ids: [id], seconds: .8});
      const hold = {type: 'hold', seconds: 2.5};
      const line = {id: 'definition', text: '\u3053\u306e\u56f3\u304c\u30ca\u30ec\u30c3\u30b8\u30b0\u30e9\u30d5\u3067\u3059\u3002',
        pointsTo: [{phrase: '\u3053\u306e\u56f3', ink: ['graph']}]};
      const ink = {documents: [label('documents', 'Documents', 140, 210)], graph: [label('graph', 'Graph', 140, 340)]};
      function check(before, during, after, seconds = 0) {
        const story = createBoardTimeline([
          {id: 'documents', caption: 'Documents', steps: [draw('documents'), ...before, hold]},
          {id: line.id, caption: line.text, steps: [...during, hold]},
          {id: 'after', caption: 'Answer', steps: [...after, hold]},
        ], FPS, view);
        const {timeline, cues} = timeNarration(story, {[line.id]: {...line, seconds: 2, gap: 0}}, FPS);
        return pointingProblems(timeline, ink, line, cues[0], {[line.pointsTo[0].phrase]: seconds}, FPS);
      }
      assert.match(check([], [], [draw('graph')]).join(' '), /graph.*when the pointing phrase is spoken/);
      assert.match(check([], [draw('graph')], []).join(' '), /graph.*when the pointing phrase is spoken/);
      assert.deepEqual(check([draw('graph')], [], []), []);
      assert.match(check([], [draw('graph')], [], .15).join(' '), /graph.*when the pointing phrase is spoken/);
      assert.deepEqual(check([], [draw('graph')], [], 1.1), []);
      assert.match(check([], [], [draw('graph')], 1.1).join(' '), /graph.*when the pointing phrase is spoken/);
      line.pointsTo[0].draws = true;
      assert.deepEqual(check([], [draw('graph')], []), []);
      assert.match(check([draw('graph')], [], []).join(' '), /announced drawing/);
    `], example);
  });
  await check('check-board-keeps-papers-on-one-timeline-with-equal-widths', () => {
    const {papers, labels, axis, ticks, sixPapers, sixCamera, camera, namesOnCards} = JSON.parse(run('node', ['-e', `
      require('./scripts/board-model.cjs');
      const {sourceCards, sourceTimeline, sourceView} = require('./src/videos/whiteboard/board/sourceCards.ts');
      const {getLength, getPointAtLength} = require('@remotion/paths');
      const {chapters: [, {sources}]} = require('./story.json');
      const strokes = sourceTimeline('timeline', sources, 'ja', 960, 488, '\u8ad6\u6587');
      const marks = strokes.flatMap(({mark}) => mark ? [mark] : []);
      const papers = marks.filter(mark => mark.kind === 'enclosure' && mark.sourceTimeline === 'paper');
      const labels = marks.filter(mark => mark.kind === 'text');
      const extra = [1990, 2020].map(year => ({...sources[0], id: 'extra-' + year, year}));
      const six = sourceTimeline('six', [...sources, ...extra].reverse(), 'ja');
      console.log(JSON.stringify({
        papers, labels,
        axis: strokes.filter(stroke => stroke.id.endsWith('-axis')).map(({path: {d}}) =>
          [getPointAtLength(d, 0), getPointAtLength(d, getLength(d))]),
        ticks: strokes.filter(stroke => stroke.id.endsWith('-tick')).map(({path: {d}}) => getPointAtLength(d, 0)),
        sixPapers: six.flatMap(({mark}) => mark?.kind === 'enclosure' && mark.sourceTimeline === 'paper' ? [mark] : []),
        sixCamera: sourceView(six),
        camera: sourceView(strokes),
        namesOnCards: sourceCards('cards', sources.slice(0, 4), 'ja').map(({mark}) => mark)
          .filter(mark => /-title(?:-2)?$/.test(mark.id)),
      }));
    `], example));
    assert.equal(papers.length, 4);
    assert.ok(papers.every(({y, w, h}) => y === papers[0].y && w === papers[0].w && h === papers[0].h));
    assert.deepEqual(papers.map(({id}) => id.split('-').at(-1)), ['hearst', 'dipre', 'snowball', 'roller']);
    assert.ok(papers.every(({x}, i) => i === 0 || x > papers[i - 1].x));
    assert.equal(axis.length, 1);
    const [[start, end]] = axis;
    assert.equal(start.y, end.y);
    assert.ok(start.x < papers[0].x && end.x > papers.at(-1).x && start.y > papers[0].y + papers[0].h / 2);
    assert.equal(ticks.length, papers.length);
    papers.forEach(({id, x, y, w, h}, i) => {
      assert.ok(Math.abs(ticks[i].x - x) < .01);
      const lines = labels.filter(mark => mark.parents.includes(id));
      const names = lines.slice(0, -2);
      assert.deepEqual(lines.slice(-2).map(mark => mark.id.split('-').at(-1)), ['detail', 'metadata']);
      assert.ok(names.length >= 1 && names.length <= 2);
      assert.ok(lines.every(line => line.w < w));
      assert.ok(lines.every(line => Math.abs(line.y - y) + line.h / 2 < h / 2));
    });
    const timelineNames = labels.filter(mark => /-title(?:-2)?$/.test(mark.id)
      && papers.some(({id}) => mark.parents.includes(id)));
    assert.ok(timelineNames.some(({text}) => text.includes('Hyponyms')));
    assert.ok(timelineNames.some(({text}) => text.includes('Snowball')));
    assert.ok(timelineNames.every(({textSize}) => textSize === 56));
    assert.deepEqual(namesOnCards.map(({text, textSize}) => [text, textSize]),
      timelineNames.map(({text, textSize}) => [text, textSize]));
    const [paperTag, implementationTag] = labels.filter(mark => mark.id.endsWith('-tag'));
    assert.deepEqual([paperTag.text, implementationTag.text], ['\u8ad6\u6587', '\u5b9f\u88c5']);
    const heading = labels.find(mark => mark.id.endsWith('-heading'));
    assert.equal(heading.text, '\u8ad6\u6587');
    assert.ok(heading.y + heading.h / 2 < paperTag.y - paperTag.h / 2);
    assert.ok(Math.abs(heading.x - (camera.x + camera.width / 2)) < 1);
    assert.equal(sixPapers.length, 6);
    assert.ok(sixPapers.every(({y, w}) => y === sixPapers[0].y && w === sixPapers[0].w));
    assert.match(sixPapers[0].id, /extra-1990$/);
    assert.match(sixPapers.at(-1).id, /extra-2020$/);
    assert.ok(sixCamera.width > camera.width);
  });
  await check('check-board-rejects-an-offset-document', () => {
    const offsetDocument = `
      const {boards: [, {ink}]} = require('./scripts/board-model.cjs');
      for (const {mark} of ink['pattern-doc-2']) if (mark) mark.x += 260;
      require('./scripts/check-board.cjs');
    `;
    assert.throws(() => run('node', ['-e', offsetDocument], example), error => {
      assert.equal(error.status, 1);
      assert.match(error.stderr, /Source document|Marks are too close|Label crosses|Mark is cropped/);
      return true;
    });
  });
  await check('check-board-rejects-overlapping-patterns-and-an-oversized-computer', () => {
    const brokenBoard = `
      const {videoBoards: [, {ink}]} = require('./scripts/board-model.cjs');
      const {icon} = require('./src/videos/whiteboard/part1/chapterCore');
      const template = ink['research-template'];
      const [first, second] = template.filter(({mark}) => mark.kind === 'enclosure');
      second.mark.x = first.mark.x + first.mark.w / 2 + second.mark.w / 2;
      const tag = template.find(({mark}) => mark.kindTag?.part === 'word');
      tag.mark.y += 30;
      const computer = ink.computer[0].mark;
      ink.computer[0] = {...icon(computer.id, 'robot', computer.x, computer.y, 260), depicts: ink.computer[0].depicts};
      require('./scripts/check-board.cjs');
    `;
    assert.throws(() => run('node', ['-e', brokenBoard], example), error => {
      assert.equal(error.status, 1);
      assert.match(error.stderr, /Gap from research-template-slot-0 to research-template-slot-1/);
      assert.match(error.stderr, /Kind icon and word need to cover the top-right border/);
      assert.match(error.stderr, /read-computer exceeds three body-text line heights/);
      return true;
    });
  });
  await check('icon-card-text-uses-the-center-of-the-space-beside-the-icon', () => {
    const gaps = JSON.parse(run('node', ['-e', `
      const {boards: [, {ink}]} = require('./scripts/board-model.cjs');
      const [frame, icon, ...lines] = ink['pattern-doc-1'].map(({mark}) => mark);
      const center = (icon.x + icon.w / 2 + 32 + frame.x + frame.w / 2 - 32) / 2;
      console.log(JSON.stringify(lines.map(line => line.x - center)));
    `], example));
    assert.equal(gaps.length, 1);
    assert.ok(gaps.every(gap => Math.abs(gap) <= 1));
  });
  await check('check-board-rejects-unbalanced-whole-sheet-framing', () => {
    const originalStageCamera = `
      const [{timeline}] = require('./scripts/board-model.cjs').videoBoards;
      const hold = timeline.steps.find(step => step.type === 'hold' && step.slideId === 'four-stages-caption-1');
      hold.cameraTo = hold.cameraFrom = {...hold.cameraTo, y: 150};
      require('./scripts/check-board.cjs');
    `;
    assert.throws(() => run('node', ['-e', originalStageCamera], example), error => {
      assert.equal(error.status, 1);
      assert.match(error.stderr, /four-stages-caption-1: Whole-sheet content is off center vertically/);
      return true;
    });
  });
  await check('check-board-rejects-content-after-its-card-exits', () => {
    const leaveContentBehind = `
      const [{ink}] = require('./scripts/board-model.cjs').videoBoards;
      const frameId = 'read-document-3';
      ink.detachedFrame = ink['paper-3'].filter(stroke => stroke.id === frameId);
      ink['paper-3'] = ink['paper-3'].filter(stroke => stroke.id !== frameId);
      require('./scripts/check-board.cjs');
    `;
    assert.throws(() => run('node', ['-e', leaveContentBehind], example), error => {
      assert.equal(error.status, 1);
      assert.match(error.stderr, /caption-1 read-document-3-line-0 Content is visible without its enclosure: read-document-3/);
      assert.match(error.stderr, /caption-1 read-document-3-paper Content is visible without its enclosure: read-document-3/);
      return true;
    });
  });
  await check('both checks reject a shortened caption even when the timeline displays it', async () => {
    const file = path.join(example, 'story.json');
    const original = await readFile(file, 'utf8');
    const story = JSON.parse(original);
    const chapter = story.chapters[0];
    const line = chapter.scenes[1].captions[2];
    line.text = line.text.slice(1);
    try {
      await writeFile(file, JSON.stringify(story));
      for (const [name, ...args] of [['check:boards'], ['check:video', '--visual-only']]) {
        assert.throws(() => command(example, name, ...args, '--chapter', chapter.id),
          {stderr: /documents-to-graph-caption-3: Caption differs from narration/});
      }
    } finally {
      await writeFile(file, original);
    }
  });
  await check('resting checks use camera coordinates and the arrow assigned to each label', () => {
    run('node', ['-e', `
      const assert = require('node:assert/strict');
      const {videoBoards: [board], titleBoards, FPS} = require('./scripts/board-model.cjs');
      const {readStory} = require('./scripts/story.cjs');
      const {checkSheet} = require('./scripts/check-sheet.cjs');
      const story = readStory(), chapter = story.chapters[0];
      const {opening} = titleBoards(chapter, 1, story.lang);
      const verify = () => checkSheet(board.timeline, board.ink, chapter, story.example.material, FPS, opening);
      assert.deepEqual(verify(), []);
      const {mark} = board.ink['read-3'][0];
      const size = mark.textSize;
      mark.textSize = size - 1;
      assert.match(verify().join(' '), /read-document-3-line-0 changes the on-screen size for body/);
      mark.textSize = size - 10;
      assert.match(verify().join(' '), /body must be 44–54px/);
      mark.textSize = size;
      const {path} = board.ink.question[1];
      const underline = path.d;
      path.d = 'M0 430H1900';
      assert.match(verify().join(' '), /needs an underline below the text/);
      path.d = underline;
      for (const stroke of board.ink['paper-1']) stroke.mark.y -= 32;
      assert.match(verify().join(' '), /needs at least 1.5 times the box gap/);
      for (const stroke of board.ink['paper-1']) stroke.mark.y += 32;
      for (const id of ['split-answer-caption-1', 'four-stages-caption-4']) {
        const hold = board.timeline.steps.find(step => step.type === 'hold' && step.slideId === id);
        hold.cameraTo = {...hold.cameraTo, x: hold.cameraTo.x - 160};
        assert.ok(verify().some(issue => issue === id + ': Source documents are off center in the camera view'));
      }
      board.ink.arrows.find(stroke => stroke.id === 'to-radioactivity-relation').mark.y -= 90;
      for (const id of ['documents-to-graph-caption-3', 'four-stages-caption-2']) {
        assert.ok(verify().some(issue => issue.startsWith(id + ': to-radioactivity-relation must sit')));
      }
    `], example);
  });
  await check('page framing rejects empty bands and clipped ink in resting views', () => {
    run('node', ['-e', `
      const assert = require('node:assert/strict');
      const {boardInkFrame, videoBoards} = require('./scripts/board-model.cjs');
      const {restingInkProblems} = require('./scripts/check-sheet.cjs');
      const board = videoBoards[1];
      const hold = board.timeline.steps.findLast(step =>
        step.type === 'hold' && step.slideId === 'fill-the-pattern-caption-4');
      const frame = boardInkFrame(board.timeline, board.ink, hold.end - 1);
      assert.ok(frame.visible.some(mark => mark.id === 'sentence-patterns'));
      assert.ok(!frame.visible.some(mark => mark.id === 'marie-name'));
      assert.ok(!frame.visible.some(mark => mark.id === 'read-document-1-line-0'));
      const strokes = frame.drawings.flatMap(drawing => drawing.strokes);
      assert.deepEqual(restingInkProblems(hold.cameraTo, strokes), []);
      assert.match(restingInkProblems({...hold.cameraTo, y: hold.cameraTo.y - 600}, strokes).join(' '),
        /off center vertically/);
      assert.match(restingInkProblems({...hold.cameraTo, x: hold.cameraTo.x + 1800}, strokes).join(' '),
        /clips page ink/);
      const canvas = {x: 0, y: 0, width: 1920, height: 1080};
      const camera = {...canvas, focus: canvas};
      const mark = (id, y, h) => ({id, mark: {x: 960, y, w: 1000, h}});
      assert.match(restingInkProblems(camera, [mark('compact', 488, 250)]).join(' '),
        /outer empty band over 15%/);
      assert.match(restingInkProblems(camera, [mark('upper', 175, 270), mark('lower', 801, 270)]).join(' '),
        /internal empty band over 16%/);
      assert.match(restingInkProblems(camera, [mark('undersized', 488, 700)]).join(' '),
        /must fill 75% of the board height or 85% of its width/);
      assert.deepEqual(restingInkProblems({...camera, limitedZoom: true}, [mark('compact', 488, 250)]), []);
      assert.match(restingInkProblems({...camera, limitedZoom: true}, [
        {id: 'tiny', mark: {x: 960, y: 488, w: 400, h: 250}},
      ]).join(' '), /must fill at least 40% of the board height or 50% of its width/);
      assert.match(restingInkProblems({...camera, limitedZoom: true}, [
        {id: 'large-icon', mark: {kind: 'icon', x: 960, y: 488, w: 400, h: 250}},
      ]).join(' '), /exceeds three body-text line heights/);
    `], example);
  });
  await check('narration permits a page pan into drawing and a caption-boundary cut', () => {
    run('node', ['-e', `
      const assert = require('node:assert/strict');
      const {narrationCameraProblems} = require('./scripts/check-video.cjs');
      const initial = {x: 0, y: 0, width: 1920, height: 1080};
      const first = {...initial, focus: initial};
      const second = {...first, x: 1920, focus: {...initial, x: 1920}};
      const slideId = 'example';
      const camera = {type: 'camera', cameraFrom: first, cameraTo: second, start: 15, end: 45, slideId};
      const draw = {type: 'draw', start: 45, end: 60, slideId};
      const hold = {...draw, type: 'hold'};
      const cues = [{id: slideId, start: 1, end: 60}];
      const verify = (...steps) => narrationCameraProblems({steps, slides: [{id: slideId, start: 0}]}, cues, [0, 60]);
      assert.deepEqual(verify(camera, draw), []);
      assert.match(verify(camera, hold).join(' '), /without starting a drawing on a new page/);
      assert.match(verify({...camera, cameraTo: {...first, x: 40}}, draw).join(' '),
        /without starting a drawing on a new page/);
      assert.match(verify({...camera, cut: true, end: 16}, draw).join(' '), /at the narration boundary/);
      assert.deepEqual(verify({...camera, cut: true, start: 0, end: 1}, hold), []);
    `], example);
  });
  await check('rendered reading views reject sparse ink and movement during a hold', () => {
    run('node', ['-e', `
      const assert = require('node:assert/strict');
      const {renderedViewProblems} = require('./scripts/check-rendered-view.cjs');
      function frame(seconds, x, height) {
        const width = 480;
        const pixels = Buffer.alloc(width * 270, 255);
        for (let y = 122 - height / 2; y < 122 + height / 2; y++) {
          pixels.fill(80, y * width + x, y * width + x + 200);
        }
        // A changed caption must not count as movement in the drawing.
        if (seconds > 0) pixels.fill(80, width * 250);
        return {seconds, pixels};
      }
      const full = frame(0, 140, 158);
      assert.deepEqual(renderedViewProblems([full, frame(.5, 140, 158)], .6), []);
      assert.match(renderedViewProblems([frame(0, 140, 94)], .6).join(' '),
        /fills 39% of the usable height; minimum 60%/);
      const shifted = renderedViewProblems([full, frame(.5, 168, 158)], .6);
      assert.match(shifted.join(' '), /rendered ink is off center/);
      assert.match(shifted.join(' '), /rendered ink moved during a hold/);
      const {videoBoards} = require('./scripts/board-model.cjs');
      const source = videoBoards[1].ink['computer-example'].filter(stroke => stroke.mark?.material);
      assert.equal(source.length, 1);
      assert.equal(source[0].mark.text, 'マリー・キュリーはパリ大学で放射能を研究した。');
    `], example);
  });
  await check('camera stays with the writing group and pictures and arrows have subjects', () => {
    run('node', ['-e', `
      const assert = require('node:assert/strict');
      const {videoBoards, FPS, titleBoards} = require('./scripts/board-model.cjs');
      const {readStory} = require('./scripts/story.cjs');
      const {checkWritingOrder} = require('./scripts/check-writing-order.cjs');
      const {checkSheet} = require('./scripts/check-sheet.cjs');
      const board = videoBoards[1];
      const {timeline, ink} = board;
      const range = [0, timeline.duration - 1];
      assert.deepEqual(checkWritingOrder(timeline, ink, FPS, range), []);
      const cut = timeline.steps.find(step => step.type === 'draw' && step.ids.includes('pattern-doc-2'));
      const move = timeline.steps.find(step => step.type === 'camera' && step.slideId === cut.slideId);
      const bad = {...timeline, steps: [...timeline.steps, {...move, start: cut.start - 1, end: cut.start}]
        .sort((a, b) => a.start - b.start)};
      assert.match(checkWritingOrder(bad, ink, FPS, range).join(' '), /camera moves before writing group source documents is finished/);
      const story = readStory();
      const chapter = story.chapters[1];
      const {opening} = titleBoards(chapter, 2, story.lang);
      const check = () => checkSheet(timeline, ink, chapter, story.example.material, FPS, opening).join(' ');
      assert.equal(check(), '');
      delete ink.computer[0].depicts;
      assert.match(check(), /read-computer needs a depicted phrase or a drawn parent/);
      ink['pair-to-document'][0].arrowTargets = ['known-pair', 'wrong-pairs'];
      assert.match(check(), /pair-to-document-arrow needs a drawn source and target/);
    `], example);
  });
  await check('video-check-uses-board-ink-and-gates-captions-during-erases', () => {
    const verifyBoard = `
      const assert = require('node:assert/strict');
      const {videoBoards: [{id, timeline, ink}], FPS, boardInkFrame} = require('./scripts/board-model.cjs');
      const {checkInkEntries, checkVideo, frameProblems} = require('./scripts/check-video.cjs');
      const {createBoardTimeline} = require('./src/videos/whiteboard/board/timeline.ts');
      const {label} = require('./src/videos/whiteboard/part1/chapterCore.tsx');
      const erase = timeline.steps.find(step => step.type === 'erase');
      const merge = timeline.steps.find(step => step.type === 'draw' && step.ids.includes('graph'));
      for (const step of [merge, erase]) {
        for (let frame = step.start; frame < step.end; frame++) {
          const board = boardInkFrame(timeline, ink, frame);
          if (step === erase) assert.equal(board.caption, '');
          assert.deepEqual(frameProblems(board), []);
        }
      }
      const view = {x: 0, y: 0, width: 1920, height: 1080};
      const fixture = createBoardTimeline([
        {id: 'first', caption: 'Original', steps: [
          {type: 'draw', ids: ['ink'], seconds: .5},
          {type: 'hold', seconds: 2.5}, {type: 'erase', seconds: 2.8},
        ]},
        {id: 'second', caption: 'Next', steps: [
          {type: 'camera', to: view, seconds: .65},
          {type: 'draw', ids: ['ink'], seconds: .5}, {type: 'hold', seconds: 2.5},
        ]},
      ], FPS, view);
      const [wipe, camera, draw] = fixture.steps.slice(2);
      const fixtureInk = {ink: [label('visible', 'Visible', 120, 120)]};
      assert.equal(wipe.end - wipe.start, .5 * FPS);
      assert.equal(boardInkFrame(fixture, fixtureInk, camera.start).caption, '');
      assert.equal(boardInkFrame(fixture, fixtureInk, draw.start + 1).caption, 'Next');
      assert.deepEqual(checkInkEntries(fixture, fixtureInk, [0, fixture.duration - 1]), []);
      const instant = {...fixtureInk.ink[0], opacityAt: p => p > .8 ? 1 : 0, progressAt: () => 1};
      assert.match(checkInkEntries(fixture, {ink: [instant]}, [0, fixture.duration - 1]).join(' '),
        /visible enters without progressive drawing during draw/);
      for (const animate of [false, true]) {
        const replacement = createBoardTimeline([{id: 'swap', caption: 'Swap', steps: [
          {type: 'replace', ids: ['ink'], seconds: .5, animate}, {type: 'hold', seconds: 2.5},
        ]}], FPS, view);
        assert.match(checkInkEntries(replacement, fixtureInk, [0, replacement.duration - 1]).join(' '),
          /visible enters without progressive drawing during replace/);
      }
      const first = ink['read-1'].find(stroke => stroke.mark?.kind === 'text');
      assert.ok(first);
      const hold = timeline.steps.find(step => step.type === 'hold' && step.slideId === 'split-answer-caption-1');
      ink['read-1'].push({...first, id: 'overlapping-copy'});
      assert.throws(() => checkVideo(id, [hold.start, hold.end - 1]), /overlap by 100%/);
    `;
    run('node', ['-e', verifyBoard], example);
    assert.match(command(example, 'check:video', '--visual-only', '--chapter', 'what-is-a-graph'), /Video check passed/);
    assert.match(command(example, 'check:video', '--visual-only', '--chapter', 'extract-with-rules'), /Video check passed/);
  });
  await check('narration holds finished ink and checks board words against visible captions', () => {
    run('node', ['-e', `
      const assert = require('node:assert/strict');
      const {FPS, timeNarration, boardInkFrame} = require('./scripts/board-model.cjs');
      const {checkBoardContent, checkDrawSpeed} = require('./scripts/check-video.cjs');
      const {createBoardTimeline} = require('./src/videos/whiteboard/board/timeline');
      const {label, pen} = require('./src/videos/whiteboard/part1/chapterCore');
      const {paceSlides} = require('./src/videos/whiteboard/board/boardInk');
      const sample = label('label', 'Example', 250, 220);
      const line = pen('stroke', 'M200 300H480');
      const ink = {ink: [sample, line]};
      const view = {x: 0, y: 0, width: 1920, height: 1080};
      const slides = [{id: 'line', caption: 'Example in view', steps: [
        {type: 'draw', ids: ['ink'], seconds: 2, at: 'Example'}, {type: 'hold', seconds: 2.5},
      ]}];
      const timeline = createBoardTimeline(paceSlides(slides, ink, FPS), FPS, view);
      const audio = {text: 'Example in view', seconds: 11, gap: .3, pointing: {Example: 2}};
      const {timeline: narrated, cues: [cue]} = timeNarration(timeline, {line: audio}, FPS);
      const drawing = narrated.steps.find(step => step.type === 'draw');
      assert.equal(drawing.start, cue.start + 2 * FPS);
      assert.equal(drawing.end - drawing.start, timeline.steps[0].end);
      assert.ok(narrated.duration > 11 * FPS);
      assert.equal(boardInkFrame(narrated, ink, drawing.end - 1).drawings[0].strokes.at(-1).progress, 1);
      assert.throws(() => timeNarration(timeline, {line: {...audio, seconds: 2.1}}, FPS), /exceeds the speech window/);
      assert.throws(() => timeNarration(timeline, {line: {...audio, pointing: {}}}, FPS), /missing phoneme alignment/);
      const range = [0, narrated.duration - 1];
      assert.deepEqual(checkDrawSpeed(narrated, ink, FPS, range), []);
      assert.match(checkBoardContent(narrated, ink, range).join(' '), /repeated in the visible caption/);
      const long = label('sentence', 'A complete sentence?', 250, 220);
      assert.match(checkBoardContent(narrated, {ink: [long]}, range).join(' '), /short board label/);
      long.mark.material = true;
      assert.deepEqual(checkBoardContent(narrated, {ink: [long]}, range, [[long.mark.text]]), []);
      assert.match(checkBoardContent(narrated, {ink: [long]}, range).join(' '), /short board label/);
    `], example);
  });
  await check('chapter title wrapping keeps particles on the preceding line', () => {
    run('node', ['-e', `
      const assert = require('node:assert/strict');
      const {titleLines} = require('./scripts/board-model.cjs');
      const title = '語と意味の2つで探して順位をまとめる';
      const lines = titleLines({title}).filter(line => line.role === 'title').map(line => line.text);
      assert.ok(lines.every(line => !/^(?:から|まで|より|[をにがはのとでへもや])/u.test(line)));
      assert.deepEqual(lines, ['語と意味の2つで探して順位を', 'まとめる']);
    `], example);
  });
  await check('the chapter title opens the video and scene headings stay in the scene list', () => {
    const verifyTitles = `
      const assert = require('node:assert/strict');
      const {videoBoards: [board], FPS, sceneRange} = require('./scripts/board-model.cjs');
      const {readStory} = require('./scripts/story.cjs');
      const {checkTitles} = require('./scripts/check-titles.cjs');
      const {checkVideo} = require('./scripts/check-video.cjs');
      const {narrationLines} = require('./scripts/narration.cjs');
      const story = readStory();
      const [chapter] = story.chapters;
      const [scene] = chapter.scenes;
      const [opening, firstCaption] = board.timeline.slides;
      assert.equal(opening.id, chapter.id + ':opening');
      assert.equal(firstCaption.id, scene.id + '-caption-1');
      assert.equal(sceneRange(scene.id).frameRange[0], firstCaption.start);
      assert.ok(board.timeline.slides.every(slide => !slide.id.endsWith(':heading')));
      const erase = board.timeline.steps.find(step => step.slideId === opening.id && step.type === 'erase');
      assert.ok(erase.end - erase.start <= .5 * FPS);
      assert.deepEqual(checkTitles(board), []);
      assert.ok(board.ink[opening.id].every(stroke =>
        !/^[\u3001\u3002]/u.test(stroke.mark?.text ?? '')));
      const openingLine = narrationLines(story, chapter)[0];
      assert.ok(openingLine.text.includes(chapter.title) && openingLine.text.endsWith(chapter.point));
      assert.equal(openingLine.caption, openingLine.text);
      assert.equal(opening.caption, openingLine.text);
      assert.equal(opening.captionParts.join(''), openingLine.text);
      assert.equal(opening.captionParts.length, 2);
      assert.equal(board.ink[opening.id].filter(stroke => stroke.mark?.kind === 'text').length, 2);
      const underline = board.ink[opening.id].find(stroke => stroke.id.endsWith('-underline'));
      const originalPath = underline.path.d;
      underline.path.d = 'M-12000 640H12000';
      assert.match(checkTitles(board).join(' '), /8% overhang/);
      underline.path.d = originalPath;
      assert.ok(!narrationLines(story, {...chapter, scenes: [scene]}, scene).some(line => line.id === opening.id));
      const title = board.ink[opening.id][1];
      title.mark.text = 'Wrong title';
      assert.throws(() => checkVideo(chapter.id), /Board title text differs from the scene list/);
      board.timeline.slides.shift();
      assert.match(checkTitles(board).join(' '), /Chapter opening must be first/);
      require('./scripts/check-board.cjs');
    `;
    assert.throws(() => run('node', ['-e', verifyTitles], example), error => {
      assert.match(error.stderr.toString(), /Chapter opening must be first/);
      assert.match(error.stderr.toString(), /Board title text differs from the scene list/);
      return true;
    });
  });
  await check('draw-speed check catches slow ink, rushed ink, and speed jumps', () => {
    run('node', ['-e', `
      const assert = require('node:assert/strict');
      const {FPS} = require('./scripts/board-model.cjs');
      const {checkDrawSpeed} = require('./scripts/check-video.cjs');
      const {createBoardTimeline} = require('./src/videos/whiteboard/board/timeline');
      const {pen} = require('./src/videos/whiteboard/part1/chapterCore');
      const view = {x: 0, y: 0, width: 1920, height: 1080};
      const timeline = createBoardTimeline([{id: 'line', caption: '', steps: [
        {type: 'draw', ids: ['ink'], seconds: 34 / FPS}, {type: 'hold', seconds: 2.5},
      ]}], FPS, view);
      function problems(a, b) {
        return checkDrawSpeed(timeline, {ink: [pen('slow', 'M0 0H' + a), pen('fast', 'M0 30H' + b)]},
          FPS, [0, timeline.duration - 1]);
      }
      assert.match(problems(300, 1600).join(' '), /slow draws at .*fast draws at/);
      assert.match(problems(900, 1320).join(' '), /visible speed jump/);
      assert.deepEqual(problems(1120, 1120), []);
    `], example);
  });
  await check('merged arrows reject the original stubs and moved boxes', () => {
    run('node', ['-e', `
      const assert = require('node:assert/strict');
      const {boards: [{ink}]} = require('./scripts/board-model.cjs');
      const {arrowEndpointChecks} = require('./scripts/readability.cjs');
      const {arrowGeometry} = require('./src/videos/whiteboard/kit');
      const marks = new Map(Object.values(ink).flat().flatMap(({mark}) => mark?.kind === 'enclosure' ? [[mark.id, mark]] : []));
      function issues(route) {
        const result = [];
        arrowEndpointChecks(route, marks, (_, message) => result.push(message));
        return result.join(' ');
      }
      for (const name of ['prize', 'university']) {
        const {route} = ink.graph.find(stroke => stroke.id === 'merged-to-' + name);
        assert.equal(issues(route), '');
        const {from, to} = route.ports;
        const old = 'M' + from.point.x + ' ' + from.point.y + ' H' + (to.point.x - 120) + ' v40';
        const stub = arrowGeometry(old, marks.get(route.from).boundary, marks.get(route.to).boundary);
        assert.match(issues({...route, arrow: stub}), /shaft misses its source box edge/);
        assert.match(issues({...route, arrow: stub}), /tip misses its target box edge/);
        assert.match(issues({...route, arrow: stub}), /point into its target box/);
        const target = marks.get(route.to);
        marks.set(route.to, {...target, x: target.x + 30});
        assert.match(issues(route), /tip misses its target box edge/);
        marks.set(route.to, target);
      }
    `], example);
  });
  await check('rejects the two Marie Curie stubs, reused tips, and interrupted pen movements', () => {
    run('node', ['-e', `
      const assert = require('node:assert/strict');
      const {createElement} = require('react');
      const {videoBoards: [board], FPS} = require('./scripts/board-model.cjs');
      const {checkPen} = require('./scripts/check-pen.cjs');
      const {pen} = require('./src/videos/whiteboard/part1/chapterCore');
      const {PathArrow} = require('./src/videos/whiteboard/kit');
      const {timeline, ink} = board;
      const messages = (input = ink, steps = timeline.steps) =>
        checkPen({...timeline, steps}, input, FPS).join(' ');
      assert.equal(messages(), '');

      // Reproduce the crop: both arrows leave Marie Curie, turn at right
      // angles, stop at the same seam, and get their tips from another group.
      const marie = ink.arrows.filter(stroke => stroke.route?.from === 'marie');
      assert.equal(marie.length, 2);
      const stubs = marie.map(stroke => {
        const {from, to} = stroke.route.ports;
        const {x, y} = from.point;
        const d = 'M' + x + ' ' + y + ' h35 V' + to.point.y + ' h78';
        return {...stroke, draw: p => createElement(PathArrow, {d, p})};
      });
      assert.match(messages({...ink, arrows: stubs}), /to-radioactivity: Arrow needs one continuous path/);
      assert.match(messages({...ink, arrows: stubs}), /to-university: Arrow needs one continuous path/);
      const corner = {...stubs[0], route: {...stubs[0].route, d: 'M2758 910 H2793 V865 H3108'}};
      assert.match(messages({...ink, arrows: [corner]}), /smooth curve/);
      assert.match(messages({...ink, arrows: [{...marie[0],
        route: {...marie[0].route, inkPath: marie[0].route.inkPath + ' M3000 865 h100'}}]}), /one continuous path/);

      const merge = timeline.steps.find(step => step.type === 'erase' && step.ids.includes('arrows'));
      const first = timeline.steps.find(step => step.type === 'draw' && step.ids.includes('arrows'));
      const [arrow, relation, ...others] = ink.arrows;
      const tail = pen('kept-tip', 'M2873 600 H3108');
      const withTip = {...ink, arrows: [arrow, ...others], tip: [tail, relation]};
      const withTipSteps = timeline.steps.flatMap(step => step === first
        ? [step, {...step, ids: ['tip'], start: step.end, end: step.end + 12}] : [step]);
      assert.match(messages(withTip, withTipSteps), /Erasure leaves part of the arrow at to-prize-relation/);
      const kept = timeline.steps.map(step => step === merge
        ? {...step, ids: step.ids.filter(id => id !== 'arrows')} : step);
      assert.match(messages(ink, kept), /Erasure leaves part of the arrow at to-university/);

      const simultaneous = timeline.steps.map(step => step === first
        ? {...step, type: 'replace', animate: true} : step);
      assert.match(messages(ink, simultaneous), /More than one mark is being drawn at once/);
      const paused = {...ink, arrows: [{...arrow, progressAt: p => p < 1 ? Math.min(.15, p) : 1}, relation, ...others]};
      assert.match(messages(paused), /Pen pauses or leaves to-prize unfinished/);
      const unfinished = {...ink, arrows: [{...arrow, progressAt: p => Math.min(.8, p)}, relation, ...others]};
      assert.match(messages(unfinished), /Pen pauses or leaves to-prize unfinished/);
      const [link] = ink['same-person-link'];
      assert.match(messages({...ink, 'same-person-link': [{...link,
        path: {...link.path, d: 'M215 655 h-40 M175 655 V880 h40'}}]}), /same-person-link needs one continuous path/);
    `], example);
  });
  await check('portable-scene-list', async () => {
    const exported = path.join(example, 'out/review');
    assert.ok(await exists(path.join(exported, 'index.html')), 'no scene list to copy');
    const copied = path.join(scratch, 'portable');
    await cp(exported, copied, {recursive: true});
    const html = await readFile(path.join(copied, 'index.html'), 'utf8');
    const story = await json(path.join(example, 'story.json'));
    assert.doesNotMatch(html, /(?:src|href)="(?:https?:|\/)/);
    const chapters = story.chapters.slice(0, 1);
    checkChapterFilter(html, chapters);
    for (const chapter of chapters) {
      for (const scene of chapter.scenes) {
        assert.ok(html.includes(scene.title), `missing scene title ${scene.title}`);
        for (const caption of scene.captions) {
          const figures = [...html.matchAll(/<figure>\s*<a href="([^"]+)"[^>]*><img[^>]+src="\1"[^>]*><\/a>\s*<figcaption><h4>\d+:\d{2}<\/h4><p>([^<]*)<\/p><\/figcaption>/g)];
          const figure = figures.find((entry) => entry[2] === (caption.narration ?? caption.text));
          assert.ok(figure, `missing still and caption for ${caption.text}`);
          assert.match(figure[1], /^stills\/[a-z0-9-]+\.png$/);
          const bytes = await readFile(path.join(copied, figure[1]));
          assert.equal(bytes.subarray(1, 4).toString(), 'PNG');
          assert.equal(bytes.readUInt32BE(16), 1920);
        }
      }
    }
  });
  await check('rule-extraction-chapter', async () => {
    const {chapters: [, chapter]} = await json(path.join(example, 'story.json'));
    assert.deepEqual(chapter.scenes.map(scene => scene.id),
      ['read-by-pattern', 'fill-the-pattern', 'bootstrap-patterns', 'where-patterns-stop']);
    assert.deepEqual(chapter.scenes.map(scene => scene.captions.length), [4, 5, 7, 4]);
    assert.ok(chapter.scenes.flatMap(scene => scene.captions).every(line => line.text === line.narration));
    const states = JSON.parse(run('node', ['-e', `
      const {boardTimelineState, videoBoards: [, {ink, timeline}]} = require('./scripts/board-model.cjs');
      const states = timeline.slides.map(({id, end}) => {
        const {camera, drawings} = boardTimelineState(timeline, end - 1);
        return [id, {groups: drawings.map(drawing => drawing.id), width: camera.width}];
      });
      console.log(JSON.stringify({
        states: Object.fromEntries(states),
        loop: ['pair-to-document', 'document-to-type', 'type-to-pair'].map(id => ink[id][0].id),
        researchNames: ink['research-graph'].filter(({mark}) => mark?.nameOf).map(({mark}) => mark.nameOf),
        awardNames: ink['award-graph'].filter(({mark}) => mark?.nameOf).map(({mark}) => mark.nameOf),
        wrongPairIcons: ink['wrong-pairs'].filter(({mark}) => mark?.kind === 'icon').map(({id}) => id),
        wrongPairText: ink['wrong-pairs'].flatMap(({mark}) => mark?.text ?? []),
      }));
    `], example));
    const groups = id => states.states[id].groups;
    assert.ok(chapter.sourceDocuments.every(id => groups('read-by-pattern-caption-1').includes(id)));
    assert.ok(groups('fill-the-pattern-caption-1').includes('fill-research-2'));
    assert.ok(groups('fill-the-pattern-caption-3').includes('missed-ending'));
    assert.ok(!groups('fill-the-pattern-caption-3').includes('discovery-graph'));
    assert.ok(groups('fill-the-pattern-caption-4').includes('discovery-template'));
    assert.ok(groups('fill-the-pattern-caption-5').includes('discovery-graph'));
    assert.ok(!groups('fill-the-pattern-caption-4').includes('hearst'));
    assert.ok(groups('fill-the-pattern-caption-5').includes('hearst'));
    assert.ok(groups('fill-the-pattern-caption-5').includes('spacy'));
    assert.ok(!groups('bootstrap-patterns-caption-5').includes('dipre'));
    assert.ok(groups('bootstrap-patterns-caption-6').includes('dipre'));
    assert.ok(groups('bootstrap-patterns-caption-6').includes('snowball'));
    assert.ok(groups('bootstrap-patterns-caption-7').includes('wrong-pairs'));
    assert.deepEqual(states.wrongPairIcons, [0, 1].flatMap(index =>
      ['person', 'thing', 'cross'].map(kind => 'wrong-pair-' + kind + '-' + index)));
    assert.deepEqual(states.wrongPairText, []);
    assert.ok(!groups('bootstrap-patterns-caption-7').includes('award-graph'));
    assert.ok(groups('where-patterns-stop-caption-1').includes('award-graph'));
    assert.ok(!groups('where-patterns-stop-caption-4').includes('roller'));
    assert.equal(states.states['where-patterns-stop-caption-4'].width, 3840);
    assert.deepEqual(states.loop, ['pair-to-document-arrow', 'document-to-type-arrow', 'type-to-pair-arrow']);
    assert.ok(states.researchNames.includes('marie'));
    assert.ok(states.awardNames.includes('alias'));
  });
  await check('resting-artwork-rejects-stretched-cameras-clipping-and-loose-text', () => {
    run('node', ['-e', `
      require('./scripts/board-model.cjs');
      const assert = require('node:assert/strict');
      const {restingArtworkProblems} = require('./src/videos/whiteboard/board/continuousSheet');
      const {letter, patternSlot} = require('./src/videos/whiteboard/board/teachingDrawingParts');
      const camera = {x: 0, y: 0, width: 1920, height: 1080};
      const part = {id: 'slot', x: 0, y: 0, scale: 1, strokes: patternSlot('slot', 'Person', 960, 500)};
      assert.deepEqual(restingArtworkProblems([part], camera), []);
      assert.match(restingArtworkProblems([part], {...camera, height: 940}).join(), /same scale/);
      assert.match(restingArtworkProblems([{...part, y: 455}], camera).join(), /caption margin/);
      assert.match(restingArtworkProblems([{...part, strokes: [...part.strokes, letter('loose', 'Word', 400, 700)]}], camera)
        .join(), /loose: text needs/);
    `], example);
  });
  await check('scene-list-keeps-previously-rendered-chapters', async () => {
    const {chapters} = await json(path.join(example, 'story.json'));
    const [first, second] = chapters;
    const out = path.join(example, 'out/review');
    const index = path.join(out, 'index.html');
    checkChapterFilter(await readFile(index, 'utf8'), [first]);
    const firstFiles = first.scenes.flatMap(scene => scene.captions.map((_, i) =>
      path.join(out, 'stills', scene.id + '-caption-' + (i + 1) + '.png')));
    const timestamps = async () => Promise.all(firstFiles.map(async file => (await stat(file)).mtimeMs));
    const before = await timestamps();
    command(example, 'stills', '--chapter', second.id);
    const html = await readFile(index, 'utf8');
    assert.doesNotMatch(html, /data-chapter-option="all"/);
    checkChapterFilter(html, chapters);
    assert.deepEqual([...html.matchAll(/href="(https?:[^"]+)"/g)].map(([, url]) => url),
      second.sources.map(source => source.url));
    for (const source of second.sources.filter(({kind}) => kind === 'paper')) {
      const credit = [source.name, source.authors, source.venue, source.year].join(' ').replaceAll('&', '&amp;');
      assert.ok(html.includes(credit), 'missing paper credit in the scene list: ' + source.name);
    }
    assert.deepEqual(await timestamps(), before);
    command(example, 'scene-list', '--chapter', second.id);
    assert.equal(await readFile(index, 'utf8'), html);
    if (process.env.WHITEBOARD_EXAMPLE_OUTPUT) {
      await cp(out, path.resolve(process.env.WHITEBOARD_EXAMPLE_OUTPUT), {recursive: true});
    }
  });
  await check('numbered-scene-list-handout', async () => {
    const html = await readFile(path.join(example, 'out/review/index.html'), 'utf8');
    const story = await json(path.join(example, 'story.json'));
    const main = html.match(/<main>([\s\S]*?)<\/main>/)?.[1];
    assert.ok(main, 'missing review content');
    const levels = [...main.matchAll(/<h([2-4])>([\s\S]*?)<\/h\1>/g)];
    assert.match(html, /<header>\s*<h1>[^<]+<\/h1>/);
    assert.deepEqual([...new Set(levels.map(([, level]) => level))], ['2', '3', '4']);
    assert.ok(levels.every(([, , heading]) => !/[\u3001\u3002]/u.test(heading)));
    const numbering = level => levels.filter(([, n]) => n === level)
      .map(([, , heading]) => heading.match(/<span class="number">([^<]+)<\/span>/)?.[1]);
    assert.deepEqual(numbering('2'), story.chapters.map((_, i) => '\u7b2c' + (i + 1) + '\u7ae0'));
    assert.deepEqual(numbering('3'), story.chapters.flatMap((chapter, i) =>
      chapter.scenes.map((_, j) => (i + 1) + '-' + (j + 1))));
    const sentences = [...main.matchAll(/<p(?: class="point")?>([^<]+)<\/p>/g)].map(([, value]) => value);
    const scenes = story.chapters.flatMap(chapter => chapter.scenes);
    assert.equal(sentences.length, story.chapters.length + scenes.length +
      scenes.reduce((sum, scene) => sum + scene.captions.length, 0));
    assert.ok(sentences.every(value => value.endsWith('\u3002')));
    assert.ok(levels.filter(([, level]) => level === '4').every(([, , time]) => /^\d+:\d{2}$/.test(time)));
    const columns = [...html.matchAll(/--columns:(\d+)/g)].map(([, count]) => Number(count));
    assert.deepEqual(columns, [3, 2, 1]);
    assert.match(html, /grid-template-columns:repeat\(var\(--columns\),minmax\(0,1fr\)\)/);
    assert.match(html, /<dialog class="viewer"[\s\S]*id="previous"[\s\S]*id="next"/);
  });
  await check('render-on-request', async () => {
    assert.ok(await exists(path.join(example, 'out/review/index.html')), 'preview commands did not complete');
    assert.equal(await exists(path.join(example, 'out/video')), false, 'preview commands started a video render');
    const story = await json(path.join(example, 'story.json'));
    const scene = story.chapters[0].scenes[0].id;
    const storyFile = path.join(example, 'story.json');
    const original = await readFile(storyFile);
    assert.throws(() => execFileSync('npm', ['run', 'render', '--', '--scene', scene], {
      cwd: example, encoding: 'utf8', env: {...process.env, WHITEBOARD_VOICE_HOME: path.join(scratch, 'missing-voice')},
    }), /Voice setup missing/);
    for (const chapter of story.chapters) {
      delete chapter.flow;
      delete chapter.openingNarration;
      delete chapter.openingFollows;
      for (const caption of chapter.scenes.flatMap(item => item.captions)) {
        delete caption.narration;
        delete caption.speechInput;
        delete caption.follows;
        delete caption.introduces;
        delete caption.uses;
        delete caption.pointsTo;
      }
    }
    delete story.question;
    await writeFile(storyFile, JSON.stringify(story));
    try {
      assert.match(command(example, 'render', '--scene', scene), /Video check passed/);
    } finally {
      await writeFile(storyFile, original);
    }
    const names = await readdir(path.join(example, 'out/video'));
    assert.deepEqual(names, [`${scene}.mp4`]);
    const video = await readFile(path.join(example, 'out/video', names[0]));
    assert.equal(video.subarray(4, 8).toString(), 'ftyp');
  });
  await check('chapter-video-in-scene-list', async () => {
    const story = await json(path.join(fresh, 'story.json'));
    const [first, second] = story.chapters;
    const index = path.join(fresh, 'out/review/index.html');
    assert.doesNotMatch(await readFile(index, 'utf8'), /<video\b/);
    second.point = 'See the whole chapter.';
    second.scenes.push({...second.scenes[0], id: 'last-scene', title: 'Final action'});
    await writeFile(path.join(fresh, 'story.json'), JSON.stringify(story));

    command(fresh, 'render', '--chapter', second.id);
    const videoDir = path.join(fresh, 'out/video');
    assert.deepEqual((await readdir(videoDir)).sort(), ['ch2.mp4', 'ch2.mp4.opening.json']);
    const video = await readFile(path.join(videoDir, 'ch2.mp4'));
    assert.equal(video.subarray(4, 8).toString(), 'ftyp');
    assert.match(command(fresh, 'check:video', '--chapter', second.id), /Video check passed/);
    const originalTitle = second.title;
    second.title = 'Renamed part';
    await writeFile(path.join(fresh, 'story.json'), JSON.stringify(story));
    try {
      assert.throws(() => command(fresh, 'check:video', '--chapter', second.id), /Rendered chapter opening is missing or differs/);
    } finally {
      second.title = originalTitle;
      await writeFile(path.join(fresh, 'story.json'), JSON.stringify(story));
    }

    command(fresh, 'scene-list');
    const html = await readFile(index, 'utf8');
    checkChapterFilter(html, [first, {...second, scenes: []}]);
    assert.equal([...html.matchAll(/<video\b/g)].length, 1);
    assert.match(html, /<section data-chapter="another-chapter"[^>]*><h2>.*?<\/h2><p class="point">See the whole chapter\.<\/p><div class="chapter-player"[^>]*><div class="video-stage"><video [^>]*src="\.\.\/video\/ch2\.mp4"><\/video>/);
    await writeFile(path.join(videoDir, 'ch2.mp4.narration.json'),
      JSON.stringify({voice: 'female', fps: 30, cues: [{id: 'caption-1', start: 0, end: 60}]}));
    command(fresh, 'scene-list');
    const narrated = await readFile(index, 'utf8');
    assert.equal([...narrated.matchAll(/<video\b/g)].length, 1);
    assert.doesNotMatch(narrated, /data-voice|data-choice|aria-keyshortcuts="V"/);
    assert.match(narrated, /data-cues="[^"]*&quot;end&quot;:2[^"]*" src="\.\.\/video\/ch2\.mp4"/);
    assert.doesNotMatch(narrated, /<footer>[^<]*(?:Irodori-TTS|AivisSpeech|ACML)/);
    const withCues = {voice: 'female', fps: 30, cues: [{id: 'caption-1', start: 0, end: 60}],
      clips: {'caption-1': {text: 'Same narration'}}};
    await writeFile(path.join(videoDir, 'ch2.mp4.narration.json'), JSON.stringify(withCues));
    await writeFile(path.join(videoDir, 'ch2-local.mp4'), video);
    const alternative = path.join(videoDir, 'ch2-local.mp4.narration.json');
    await writeFile(alternative, JSON.stringify({...withCues, voice: 'local',
      cues: [{id: 'caption-1', start: 30, end: 150}]}));
    command(fresh, 'scene-list');
    const switchable = await readFile(index, 'utf8');
    assert.match(switchable, /data-track="female"[^>]*aria-pressed="true"/);
    assert.match(switchable, /data-track="local"[^>]*&quot;end&quot;:5[^>]*aria-pressed="false"/);
    assert.doesNotMatch(switchable, /track-credit|Irodori-TTS|AivisSpeech|ACML/);
    await writeFile(alternative, JSON.stringify({...withCues, voice: 'local', clips: {'caption-1': {text: 'Old script'}}}));
    command(fresh, 'scene-list');
    assert.doesNotMatch(await readFile(index, 'utf8'), /data-track="local"/);
  });
  await check('local voice names preserve the default and cannot traverse paths', () => {
    assert.equal(voiceOption([]).voice, 'female');
    assert.equal(voiceOption(['--voice', 'female']).voice, 'female');
    assert.deepEqual(voiceOption(['--voice', 'narrator-2', '--chapter', 'example']),
      {voice: 'narrator-2', selection: ['--chapter', 'example']});
    assert.throws(() => voiceOption(['--voice', '../outside']), /local name/);
    assert.throws(() => voiceOption(['--voice', 'first', '--voice', 'second']), /one --voice/);
  });
  await check('privacy-check-detects-blocked-words', async () => {
    assert.ok(await exists(audit), 'the privacy audit command is missing');
    await mkdir(fixture);
    const blocked = path.join(scratch, 'words.txt');
    const file = path.join(fixture, 'note.md');
    await writeFile(blocked, 'made-up-blocked-name\n');
    await writeFile(file, 'clean text\n');
    run('python3', [audit, fixture, blocked], scratch);
    await writeFile(file, 'Contains MADE-UP-BLOCKED-NAME.\n');
    assert.throws(() => run('python3', [audit, fixture, blocked], scratch), (error) => error.status === 1);
  });
  await check('plugin-private-content-audit', async () => {
    assert.ok(await exists(audit), 'the privacy audit command is missing');
    assert.ok(wordList, 'pass the untracked blocked word list as the first argument');
    run('python3', [audit, installed, path.resolve(wordList)], scratch);
  });
} finally {
  await rm(scratch, {recursive: true, force: true});
}
console.log(`Ran ${results.length} tests`);
if (!results.every(Boolean)) process.exitCode = 1;
