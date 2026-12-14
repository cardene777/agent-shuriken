import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {access, cp, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile} from 'node:fs/promises';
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
const review = async (folder) => {
  command(folder, 'storyboard');
  command(folder, 'check:boards');
  command(folder, 'stills');
  command(folder, 'scene-list');
  assert.ok(await exists(path.join(folder, 'out/review/index.html')), 'scene list is missing');
};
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
    await review(fresh);
  });
  await check('knowledge-graph-example', async () => {
    await setup(example, '--example', 'knowledge-graph');
    const story = await json(path.join(example, 'story.json'));
    assert.equal(story.lang, 'ja');
    assert.deepEqual(story.chapters.map(chapter => chapter.id),
      ['what-is-a-graph', 'rules-and-patterns', 'open-ie-and-distant-supervision', 'learned-extractors',
        'llm-extraction', 'entity-resolution', 'search-with-graphs', 'side-by-side']);
    assert.ok(story.chapters.every(chapter => chapter.scenes.length === 4));
    for (const {text} of story.chapters.flatMap(chapter => chapter.scenes.flatMap(scene => scene.captions))) {
      assert.ok(Array.from(text).length <= 48);
      assert.match(text, /^[^\u3002]+\u3002$/u);
      assert.doesNotMatch(text, /[\u30fb:\uff1a|]/u);
    }
    assert.match(await readFile(path.join(example, 'notes.md'), 'utf8'), /https:\/\//);
    assert.deepEqual((await readdir(path.join(example, 'documents'))).sort(),
      ['document-1.txt', 'document-2.txt', 'document-3.txt']);
    await symlink(path.join(fresh, 'node_modules'), path.join(example, 'node_modules'), 'dir');
    command(example, 'typecheck');
    run('python3', ['scripts/conte.py', 'graph-communities'], example);
    assert.ok(await exists(path.join(example, 'out/storyboard-panels/graph-communities/panel-1.svg')));
    const boards = JSON.parse(run('node', ['-e', "console.log(JSON.stringify(require('./scripts/board-model.cjs').boards.map(board => board.timeline.steps)))"], example));
    for (const steps of boards) {
      const holds = steps.filter(step => step.type === 'hold');
      assert.ok(new Set(holds.map(step => step.cameraTo.x + ',' + step.cameraTo.y)).size >= 4,
        'the camera should travel between the four parts of the sheet');
      assert.deepEqual(holds.at(-1).cameraTo, {x: 0, y: 0, width: 3840, height: 2160});
      assert.ok(holds.at(-1).seconds >= 4, 'the full sheet needs at least four seconds on screen');
    }
    await review(example);
    if (process.env.WHITEBOARD_EXAMPLE_OUTPUT) {
      await cp(path.join(example, 'out', 'review'), path.resolve(process.env.WHITEBOARD_EXAMPLE_OUTPUT), {
        recursive: true,
      });
    }
  });
  await check('portable-scene-list', async () => {
    const exported = path.join(example, 'out/review');
    assert.ok(await exists(path.join(exported, 'index.html')), 'no scene list to copy');
    const copied = path.join(scratch, 'portable');
    await cp(exported, copied, {recursive: true});
    const html = await readFile(path.join(copied, 'index.html'), 'utf8');
    const story = await json(path.join(example, 'story.json'));
    assert.match(html, /<select\b[^>]*id="chapter"/);
    assert.doesNotMatch(html, /(?:src|href)="(?:https?:|\/)/);
    const chapterSelect = {
      value: 'all',
      addEventListener(event, listener) {
        assert.equal(event, 'change');
        this.change = listener;
      },
    };
    const panels = story.chapters.map(({id}) => ({dataset: {chapter: id}, hidden: false}));
    const script = html.match(/<script>([\s\S]+)<\/script>/)?.[1];
    assert.ok(script, 'the offline filter script is missing');
    vm.runInNewContext(script, {
      document: {
        getElementById: (id) => id === 'chapter' ? chapterSelect : {addEventListener() {}},
        querySelectorAll: () => panels,
      },
    });
    assert.equal(typeof chapterSelect.change, 'function');
    chapterSelect.value = story.chapters[1].id;
    chapterSelect.change();
    assert.deepEqual(panels.map(({hidden}) => hidden), [true, false, ...panels.slice(2).map(() => true)]);
    chapterSelect.value = 'all';
    chapterSelect.change();
    assert.ok(panels.every(({hidden}) => !hidden));
    for (const chapter of story.chapters) {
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
