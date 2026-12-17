import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const [projectArg, ...args] = process.argv.slice(2);
if (!projectArg || args.some(value => !/^(?:[12]|[4-9]\d*|[1-3]\d+)$/u.test(value))) {
  throw new Error('Usage: render-chapter-drawings.mjs <scaffolded-project> [chapter-number]');
}

const project = resolve(projectArg);
const example = dirname(fileURLToPath(import.meta.url));
const review = join(example, 'review');
const rootRequire = createRequire(join(project, 'package.json'));
const engine = resolve(example, '../../engine');
const {freeDrawingChapters, authoredLines} = rootRequire(join(engine, 'scripts/authored-chapter.cjs'));
const {headingProblems} = rootRequire(join(engine, 'scripts/free-drawing-reading-order.cjs'));
const {requireStepReview} = rootRequire(join(engine, 'scripts/review-gate.cjs'));
const {build} = createRequire(rootRequire.resolve('@remotion/bundler'))('esbuild');
const story = JSON.parse(await readFile(join(example, 'story.json'), 'utf8'));
const css = (await readFile(join(review, 'ch3-free-drawing.html'), 'utf8')).match(/<style>([\s\S]*?)<\/style>/u)?.[1];
if (!css) throw new Error('Missing chapter review styles');

const jsonFrom = async file => {
  const record = (await readFile(join(example, file), 'utf8')).match(/^~~~json\n([\s\S]+?)^~~~$/mu);
  if (!record) throw new Error('Missing drawing data: ' + file);
  return JSON.parse(record[1]);
};
const captionsFor = chapter => {
  const endOfTitle = chapter.openingNarration.indexOf('\u3002') + 1;
  if (!endOfTitle) throw new Error('Missing opening title boundary');
  return new Map([
    ['title', chapter.openingNarration.slice(0, endOfTitle)],
    ['opening', chapter.openingNarration.slice(endOfTitle)],
    ...chapter.scenes.flatMap((scene, i) => scene.captions.map((caption, j) => [
      (i + 1) + ':' + (j + 1), caption.narration,
    ])),
  ]);
};
const expand = cue => {
  const range = /^(\d+):(\d+)-(\d+)$/u.exec(cue);
  if (!range) return [cue];
  const [, scene, from, to] = range;
  return Array.from({length: Number(to) - Number(from) + 1}, (_, i) => scene + ':' + (Number(from) + i));
};
const ascii = text => text.replace(/[^\x00-\x7f]/gu, char => '&#' + char.codePointAt(0) + ';');
const escape = text => ascii(text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;'));

const quotes = await jsonFrom('chapter-document-drawings.ja.md');
for (const [name, doc] of Object.entries({research: 1, award: 2, discovery: 3})) {
  const original = (await readFile(join(example, 'documents', 'document-' + doc + '.txt'), 'utf8')).trim();
  if (quotes[name].map(([text]) => text).join('') !== original) throw new Error('Drawing source differs from document ' + doc);
}

function resolveQuote(mark) {
  const column = mark[0] === 'doc' ? 2 : mark[0] === 'quote' ? 1 : -1;
  if (column < 0 || typeof mark[column] !== 'string') return mark;
  const quote = quotes[mark[column].slice(1)];
  if (!quote) throw new Error('Unknown drawing quote: ' + mark[column]);
  return mark.map((value, i) => i === column ? quote : value);
}

function reviewPage(chapter, parts, folder) {
  return [
    '<!doctype html><html lang="ja"><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    '<title>' + escape(chapter.title) + '</title>',
    '<style>' + css + '\n.ink img{width:100%;height:auto}.narration{margin:.4em 0}.structure{font-weight:600}</style>',
    '<body><main><header><h1>' + escape(chapter.title) + '</h1></header>',
    ...parts.map((part, i) => [
      '<section id="part-' + (i + 1) + '"><h2>' + escape(part.title) + '</h2>',
      ...part.spoken.map(text => '<p class="narration">' + escape(text) + '</p>'),
      '<p class="structure">' + escape(part.structure) + '</p>',
      '<figure><div class="ink"><img src="' + folder + '/part-' + (i + 1) + '.svg" width="1920" height="1080" alt="' +
        escape(part.title) + '"></div></figure></section>',
    ].join('\n')),
    '</main></body></html>',
  ].join('\n') + '\n';
}

const temp = await mkdtemp(join(project, '.chapter-drawings-'));
try {
  const module = join(temp, 'drawings.cjs');
  await build({entryPoints: [join(example, 'chapterDrawings.tsx')], outfile: module,
    platform: 'node', bundle: true, packages: 'external', jsx: 'automatic', logLevel: 'warning'});
  const {chapterDrawing} = rootRequire(module);
  const problems = [];
  for (const number of (args.length ? args : ['1', '2'])) {
    const reviewed = freeDrawingChapters(example).find(item => item.chapter.number === Number(number));
    const chapter = reviewed?.chapter ?? story.chapters[Number(number) - 1];
    if (!chapter) throw new Error('No configured drawing chapter: ' + number);
    if (reviewed) requireStepReview(await readFile(join(example, 'review-log', reviewed.reviewLog), 'utf8'), 3);
    const captions = reviewed ? new Map(authoredLines(chapter).map(({id, text}) => [id, text])) : captionsFor(chapter);
    let parts;
    if (reviewed) {
      const plan = await jsonFrom(reviewed.plan);
      const art = await jsonFrom(reviewed.artwork);
      if (art.length !== plan.length) throw new Error('Artwork does not cover the reviewed plan');
      parts = plan.map((part, i) => ({...part, art: art[i]}));
    } else {
      parts = await jsonFrom(Number(number) === 1 ? 'chapter-one-drawings.ja.md' : 'chapter-two-drawings.ja.md');
    }
    if (JSON.stringify(parts.flatMap(part => part.lines.flatMap(expand))) !== JSON.stringify([...captions.keys()])) {
      throw new Error('Chapter ' + number + ': narration cues must occur once in the approved order');
    }
    const start = problems.length;
    const rendered = parts.map((part, i) => {
      try {
        const invalidHeading = headingProblems(part.title, [], part.questionHeading);
        if (invalidHeading.length) throw new Error(invalidHeading.join('; '));
        const art = part.art?.map(([id, attachments, ...marks]) => [id, attachments, ...marks.map(resolveQuote)]);
        const frame = chapterDrawing(chapter.title, '\u7b2c' + number + '\u7ae0', part.title, art);
        console.log('Chapter ' + number + ' part ' + (i + 1) + ': min ' + frame.smallestText.toFixed(1) +
          ' px, coverage ' + frame.coverage.map(value => (value * 100).toFixed(1) + '%').join(' × '));
        return {...part, spoken: part.lines.flatMap(expand).map(cue => captions.get(cue)), svg: frame.svg};
      } catch (error) {
        problems.push('Chapter ' + number + ' part ' + (i + 1) + ': ' + error.message);
        return null;
      }
    });
    if (problems.length > start) continue;
    const folder = 'ch' + number + '-free-drawing';
    await mkdir(join(review, folder), {recursive: true});
    await Promise.all(rendered.map((part, i) =>
      writeFile(join(review, folder, 'part-' + (i + 1) + '.svg'), ascii(part.svg) + '\n')));
    await writeFile(join(review, folder + '.html'), reviewPage(chapter, rendered, folder));
  }
  if (problems.length) throw new Error('\n' + problems.join('\n'));
} finally {
  await rm(temp, {recursive: true, force: true});
}
