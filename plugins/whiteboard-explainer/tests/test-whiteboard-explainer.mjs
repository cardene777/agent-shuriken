import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {access, cp, mkdir, mkdtemp, readFile, readdir, rm, stat, symlink, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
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
const require = createRequire(import.meta.url);
const {checkReadability, checkSelection} = require('./readability-checks.cjs');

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
  command(folder, 'check:boards');
  command(folder, 'stills', ...selection);
  assert.ok(await exists(path.join(folder, 'out/review/index.html')), 'stills did not write the scene list');
  command(folder, 'scene-list', ...selection);
};

function checkChapterFilter(html, chapters) {
  const dropdown = html.match(/<select id="chapter">([\s\S]*?)<\/select>/)?.[1];
  assert.ok(dropdown, 'chapter dropdown is missing');
  const options = [...dropdown.matchAll(/<option[^>]*value="([^"]+)">/g)].map(([, id]) => id);
  assert.deepEqual(options, ['all', ...chapters.map(({id}) => id)]);
  const panels = [...html.matchAll(/<section data-chapter="([^"]+)">([\s\S]*?)<\/section>/g)]
    .map(([, id, contents]) => ({
      dataset: {chapter: id},
      hidden: false,
      titles: [...contents.matchAll(/<h3>([^<]+)<\/h3>/g)].map(([, title]) => title),
    }));
  assert.deepEqual(panels.map(({dataset}) => dataset.chapter), options.slice(1));
  const chapterSelect = {
    value: 'all',
    addEventListener(event, listener) {
      assert.equal(event, 'change');
      this.change = listener;
    },
  };
  const script = html.match(/<script>([\s\S]+)<\/script>/)?.[1];
  assert.ok(script, 'the offline filter script is missing');
  vm.runInNewContext(script, {
    document: {
      getElementById: id => id === 'chapter' ? chapterSelect : {addEventListener() {}},
      querySelectorAll: () => panels,
    },
  });
  const titles = chapter => chapter.scenes.map(({title}) => title);
  for (const chapter of chapters) {
    chapterSelect.value = chapter.id;
    chapterSelect.change();
    assert.deepEqual(panels.filter(panel => !panel.hidden).flatMap(panel => panel.titles), titles(chapter));
  }
  chapterSelect.value = 'all';
  chapterSelect.change();
  assert.deepEqual(panels.filter(panel => !panel.hidden).flatMap(panel => panel.titles), chapters.flatMap(titles));
}
const results = [];
async function check(name, test) {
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
      'scaffold.mjs', 'engine/scripts/storyboard.mjs', 'engine/scripts/check-board.cjs',
      'engine/scripts/stills.mjs', 'engine/scripts/make-pages.cjs',
      'engine/scripts/render-scenes.mjs', 'engine/src/videos/whiteboard/kit.tsx',
      'engine/src/videos/whiteboard/board/boardParts.tsx',
    ]) {
      assert.ok(await exists(path.join(installed, file)), `installed package is missing ${file}`);
    }
  });
  await check('scaffold-to-scene-list', async () => {
    await setup(fresh);
    run('pnpm', ['install', '--frozen-lockfile', '--prefer-offline', '--ignore-scripts'], fresh);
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
    assert.doesNotMatch(await readFile(path.join(out, 'index.html'), 'utf8'), /Last action/);
    command(fresh, 'scene-list');
    checkChapterFilter(await readFile(path.join(out, 'index.html'), 'utf8'), [chapter]);
    assert.throws(() => command(fresh, 'scene-list', '--chapter', 'another-chapter'), /missing or outdated for another-scene/);
    assert.throws(() => command(fresh, 'scene-list', '--chapter', 'missing'), /Unknown chapter: missing/);
  });
  await check('picture-first-and-frame-bounds', checkReadability);
  await check('scene-and-chapter-selection', checkSelection);
  await check('knowledge-graph-example', async () => {
    await setup(example, '--example', 'knowledge-graph');
    const story = await json(path.join(example, 'story.json'));
    assert.equal(story.lang, 'ja');
    assert.deepEqual(story.chapters.map(chapter => chapter.id), ['what-is-a-graph', 'extract-with-rules']);
    const [chapter] = story.chapters;
    assert.deepEqual(chapter.scenes.map(scene => scene.id), [
      'documents-to-graph', 'graph-answers-across-documents', 'four-stages', 'methods-per-stage',
    ]);
    const [scene] = chapter.scenes;
    assert.equal(scene.captions.length, 4);
    assert.match(scene.captions[0].text,
      /^\u30ca\u30ec\u30c3\u30b8\u30b0\u30e9\u30d5\u306f\u3001.+\u77e2\u5370.+\u56f3\u3067\u3059\u3002$/u);
    for (const {text} of story.chapters.flatMap(chapter => chapter.scenes.flatMap(scene => scene.captions))) {
      assert.ok(Array.from(text).length <= 48);
      assert.match(text, /^[^\u3002]+\u3002$/u);
      assert.doesNotMatch(text, /[:\uff1a|]/u);
    }
    assert.match(await readFile(path.join(example, 'notes.md'), 'utf8'), /https:\/\//);
    assert.deepEqual((await readdir(path.join(example, 'documents'))).sort(),
      ['document-1.txt', 'document-2.txt', 'document-3.txt']);
    await symlink(path.join(fresh, 'node_modules'), path.join(example, 'node_modules'), 'dir');
    command(example, 'typecheck');
    run('python3', ['scripts/conte.py', scene.id], example);
    assert.ok(await exists(path.join(example, 'out/storyboard-panels', scene.id, 'panel-1.svg')));
    const sentences = JSON.parse(run('node', ['-e', "require('./scripts/board-model.cjs'); console.log(JSON.stringify(require('./src/boards').sourceSentences))"], example));
    const documents = await Promise.all([1, 2, 3].map(number => readFile(path.join(example, 'documents', `document-${number}.txt`), 'utf8')));
    assert.deepEqual(sentences, documents.map(document => document.trim()));
    const {question, documents: geometry} = JSON.parse(run('node', ['-e', `
      const [{ink}] = require('./scripts/board-model.cjs').boards;
      const marks = Object.fromEntries(ink.keywordBlocked.filter(stroke => stroke.mark)
        .map(stroke => [stroke.id, stroke.mark]));
      const documents = [1, 2, 3].map(index => {
        const id = 'search-document-' + index;
        return [marks[id], marks[id + '-name'], marks[id + '-paper'], marks[id + '-line-0'], marks[id + '-line-1']];
      });
      console.log(JSON.stringify({question: marks.question, documents}));
    `], example));
    const [[firstCard, firstName, firstIcon]] = geometry;
    for (const [card, name, icon, ...lines] of geometry) {
      assert.equal(card.w, firstCard.w);
      assert.equal(card.x, question.x);
      assert.equal(name.x, firstName.x);
      assert.equal(name.y, card.y);
      assert.equal(icon.x, firstIcon.x);
      for (const line of lines) {
        const iconRight = icon.x + icon.w / 2;
        const cardRight = card.x + card.w / 2;
        assert.ok(Math.abs(line.x - (iconRight + cardRight) / 2) < 1);
      }
    }
    const [timeline] = JSON.parse(run('node', ['-e', "console.log(JSON.stringify(require('./scripts/board-model.cjs').boards.map(board => board.timeline.steps)))"], example));
    assert.ok(timeline.some(step => step.type === 'replace' && step.animate), 'terms should move together');
    assert.ok(timeline.every(step => step.caption), 'captions should be continuous');
    const stageView = timeline.find(step => step.type === 'hold' && step.slideId === 'four-stages-caption-4').cameraTo;
    assert.ok(stageView.width > 1920 && stageView.width < 3840, 'the camera should fit the compact stage row');
    assert.ok(timeline.every(step => step.end - step.start <= 4 * 30),
      'a captioned drawing or hold should move on within four seconds');
    const visibleTags = JSON.parse(run('node', ['-e', `
      const {boardTimelineState, boards: [{timeline, ink}]} = require('./scripts/board-model.cjs');
      const holds = timeline.steps.filter(step => step.type === 'hold' && step.slideId.startsWith('methods-per-stage-'));
      console.log(JSON.stringify(holds.map(({end}) => boardTimelineState(timeline, end - 1).drawings
        .filter(({id, progress}) => id.startsWith('method-tags-') && progress === 1)
        .map(({id}) => ink[id].length))));
    `], example));
    assert.deepEqual(visibleTags, [[4], [4, 2], [4, 2, 2], [4, 2, 2, 2], [4, 2, 2, 2]]);
    await review(example, '--chapter', chapter.id);
  });
  await check('check-board-rejects-an-uneven-document-column', () => {
    const unevenColumn = `
      const [{ink}] = require('./scripts/board-model.cjs').boards;
      const {mark} = ink.read.find(stroke => stroke.id === 'read-document-3');
      mark.w *= .96;
      require('./scripts/check-board.cjs');
    `;
    assert.throws(() => run('node', ['-e', unevenColumn], example), error => {
      assert.equal(error.status, 1);
      assert.match(String(error.stderr), /read-document-3 Sibling boxes in a column differ in width by more than 3%/);
      return true;
    });
  });
  await check('check-board-rejects-the-original-offset-stacks', () => {
    const originalOffsets = `
      const {boards: [, {ink}]} = require('./scripts/board-model.cjs');
      const {writingWidth} = require('./src/videos/whiteboard/kit.tsx');
      const offset = (writingWidth('\u6587\u66f81', 44) + 48) / 2;
      for (const [strokes, prefix] of [
        [ink.separateNames, 'separate-document-'],
        [ink.sourceWords, 'bootstrap-words'],
      ]) {
        for (const {mark} of strokes) if (mark?.id.startsWith(prefix)) mark.x += offset;
      }
      require('./scripts/check-board.cjs');
    `;
    assert.throws(() => run('node', ['-e', originalOffsets], example), error => {
      assert.equal(error.status, 1);
      assert.match(error.stderr, /rules-miss-caption-2 separate-name-0\+separate-document-2 Stacked rows differ/);
      assert.match(error.stderr, /bootstrapping-caption-3 bootstrap-learned\+bootstrap-words Stacked rows differ/);
      return true;
    });
  });
  await check('icon-card-text-uses-the-center-of-the-space-beside-the-icon', () => {
    const gaps = JSON.parse(run('node', ['-e', `
      const {boards: [, {ink}]} = require('./scripts/board-model.cjs');
      const [frame, , icon, ...lines] = ink.sourceWords.map(({mark}) => mark);
      const center = (icon.x + icon.w / 2 + frame.x + frame.w / 2) / 2;
      console.log(JSON.stringify(lines.map(line => line.x - center)));
    `], example));
    assert.equal(gaps.length, 2);
    assert.ok(gaps.every(gap => Math.abs(gap) <= 1));
  });
  await check('check-board-rejects-the-original-four-stage-framing', () => {
    const originalStageCamera = `
      const [{timeline}] = require('./scripts/board-model.cjs').boards;
      const hold = timeline.steps.find(step => step.type === 'hold' && step.slideId === 'four-stages-caption-4');
      hold.cameraTo = hold.cameraFrom = {...hold.cameraTo, y: 0};
      require('./scripts/check-board.cjs');
    `;
    assert.throws(() => run('node', ['-e', originalStageCamera], example), error => {
      assert.equal(error.status, 1);
      assert.match(error.stderr, /four-stages-caption-4 content Content is off center vertically/);
      return true;
    });
  });
  await check('check-board-rejects-content-after-its-card-exits', () => {
    const leaveContentBehind = `
      const [{ink}] = require('./scripts/board-model.cjs').boards;
      const lineId = 'highlight-document-3-line-0';
      const leavingLine = ink.merge.find(stroke => stroke.id === lineId);
      const originalDraw = leavingLine.draw;
      leavingLine.draw = p => p < 1 ? originalDraw(Math.min(p, .7)) : null;
      leavingLine.markAt = p => p < 1 ? leavingLine.mark : undefined;
      ink.graph.push(...ink.highlighted.filter(stroke =>
        [lineId, 'highlight-document-3-paper'].includes(stroke.id)));
      require('./scripts/check-board.cjs');
    `;
    assert.throws(() => run('node', ['-e', leaveContentBehind], example), error => {
      assert.equal(error.status, 1);
      assert.match(error.stderr, /caption-3 highlight-document-3-line-0 Content is visible without its enclosure: highlight-document-3 during replace/);
      assert.match(error.stderr, /caption-4 highlight-document-3-line-0 Content is visible without its enclosure: highlight-document-3/);
      assert.match(error.stderr, /caption-4 highlight-document-3-paper Content is visible without its enclosure: highlight-document-3/);
      return true;
    });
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
          const figures = [...html.matchAll(/<figure>\s*<a href="([^"]+)"[^>]*><img[^>]+src="\1"[^>]*><\/a>\s*<figcaption>([^<]*)<\/figcaption>/g)];
          const figure = figures.find((entry) => entry[2] === caption.text);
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
    const sceneId = 'one-rule-one-phrasing';
    const {chapters} = await json(path.join(example, 'story.json'));
    const [, chapter] = chapters;
    assert.deepEqual(chapter.scenes.map(scene => scene.id), [sceneId, 'hearst-pattern', 'bootstrapping', 'rules-miss']);
    const {frames, motions, edges, statuses, rules, centerline, typeLink, loopRoutes, summaryMarks} = JSON.parse(run('node', ['-e', `
      const {boardTimelineState, boards: [, {timeline, ink, byScene}]} = require('./scripts/board-model.cjs');
      const stills = Object.fromEntries(timeline.slides.map(slide => [slide.id,
        boardTimelineState(timeline, slide.end - 1).drawings.flatMap(({id}) => ink[id])]));
      const opening = byScene['one-rule-one-phrasing'].map(id => stills[id]);
      const leadSlide = timeline.slides[0];
      const {camera} = boardTimelineState(timeline, leadSlide.end - 1);
      const leadFrames = opening[0].filter(({mark}) => mark?.kind === 'enclosure');
      const last = scene => stills[byScene[scene].at(-1)];
      const routes = scene => last(scene).flatMap(({route}) => route ? [[route.from, route.to]] : []);
      const signs = strokes => strokes.flatMap(stroke => stroke.mark?.iconName ?? [])
        .filter(name => ['check', 'cross'].includes(name));
      console.log(JSON.stringify({
        frames: timeline.slides.map(slide => slide.end - slide.start),
        motions: timeline.steps.filter(step => step.slideId.startsWith('one-rule-one-phrasing-') &&
          step.type === 'replace' && step.animate &&
          step.ids.some(id => ink[id].some(stroke => stroke.markAt))).length,
        edges: opening.map(strokes => strokes.filter(stroke => stroke.route).length),
        statuses: opening.map(signs),
        rules: opening.map(strokes => strokes.filter(stroke => stroke.mark?.id.endsWith('-pattern')).length),
        centerline: leadFrames.map(({mark}) => (mark.x - camera.x) * 1920 / camera.width),
        typeLink: routes('hearst-pattern'),
        loopRoutes: routes('bootstrapping'),
        summaryMarks: signs(last('rules-miss')),
      }));
    `], example));
    assert.ok(frames.every(length => length <= 4 * 30), 'caption changes should be at most four seconds apart');
    assert.equal(centerline.length, 4, 'the opening board should have a rule and three document cards');
    assert.ok(centerline.every(x => Math.abs(x - 960) < 0.01), 'outside document names should not shift the card column');
    assert.equal(motions, 3, 'the rule cards should slide into place');
    assert.deepEqual(edges, [0, 0, 1, 0, 1, 2]);
    assert.deepEqual(statuses, [[], ['check'], ['check'], ['cross'], ['check'], ['check', 'check']]);
    assert.deepEqual(rules, [1, 1, 1, 1, 2, 2]);
    assert.deepEqual(typeLink, [['hearst-radium', 'hearst-category']]);
    assert.deepEqual(loopRoutes, [
      ['bootstrap-loop-rule', 'bootstrap-loop-pair'], ['bootstrap-loop-pair', 'bootstrap-loop-rule'],
    ]);
    assert.deepEqual(summaryMarks, ['check', 'check', 'cross', 'cross']);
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
    assert.match(html, /<option data-label="all" value="all">\u5168\u7ae0<\/option>/);
    checkChapterFilter(html, chapters);
    assert.deepEqual(await timestamps(), before);
    command(example, 'scene-list', '--chapter', second.id);
    assert.equal(await readFile(index, 'utf8'), html);
    if (process.env.WHITEBOARD_EXAMPLE_OUTPUT) {
      await cp(out, path.resolve(process.env.WHITEBOARD_EXAMPLE_OUTPUT), {recursive: true});
    }
  });
  await check('render-on-request', async () => {
    assert.ok(await exists(path.join(example, 'out/review/index.html')), 'preview commands did not complete');
    assert.equal(await exists(path.join(example, 'out/video')), false, 'preview commands started a video render');
    const story = await json(path.join(example, 'story.json'));
    const scene = story.chapters[0].scenes[0].id;
    command(example, 'render', '--scene', scene);
    const names = await readdir(path.join(example, 'out/video'));
    assert.deepEqual(names, [`${scene}.mp4`]);
    const video = await readFile(path.join(example, 'out/video', names[0]));
    assert.equal(video.subarray(4, 8).toString(), 'ftyp');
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
