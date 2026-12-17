import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import approvals from '../../engine/scripts/approved-proofs.cjs';
import reviewGate from '../../engine/scripts/review-gate.cjs';

const chapterThree = process.argv[3] === '--chapter-three';
if (process.argv.length !== (chapterThree ? 4 : 3)) {
  throw new Error('Usage: render.mjs <scaffolded-project> [--chapter-three]');
}
const project = resolve(process.argv[2]);
const study = dirname(fileURLToPath(import.meta.url));
const example = chapterThree ? join(study, '../knowledge-graph') : study;
const require = createRequire(join(project, 'package.json'));
const bundlerRequire = createRequire(require.resolve('@remotion/bundler'));
const {build} = bundlerRequire('esbuild');
const source = (await readFile(join(example, chapterThree ? 'free-drawing.ja.md' : 'narration.ja.md'), 'utf8')).trim();
if (chapterThree) {
  const {id} = JSON.parse(await readFile(join(example, 'chapter-three.json'), 'utf8'));
  reviewGate.requireChapterStepReview(example, 'ch3.md', id, 3);
}
const [outline, json] = source.split('\n\n' + '\x60'.repeat(3) + 'json\n');
const words = JSON.parse(json.slice(0, json.lastIndexOf('\n')));
const [opening, ...beats] = outline.split(/\n\n## /);
const [title, premise] = opening.slice(2).split('\n\n');
let script;
if (chapterThree) {
  const chapter = JSON.parse(await readFile(join(example, 'chapter-three.json'), 'utf8'));
  if (chapter.openingCaptions.join('') !== chapter.openingNarration) throw new Error('Opening captions differ from narration');
  script = new Map([
    ...chapter.openingCaptions.map((text, i) => ['opening-' + (i + 1), text]),
    ...chapter.scenes.flatMap(scene => scene.captions.map(caption => {
      if (caption.narration !== caption.text) throw new Error('Caption differs from narration: ' + caption.id);
      return [caption.id, caption.narration];
    })),
  ]);
}
const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const temp = await mkdtemp(join(project, '.drawing-study-'));
let exhibits;
const cues = [];
try {
  const module = join(temp, 'drawings.cjs');
  await build({entryPoints: [join(example, chapterThree ? 'freeDrawing.tsx' : 'drawings.tsx')], outfile: module,
    platform: 'node', bundle: true, packages: 'external', jsx: 'automatic', logLevel: 'warning'});
  const {board, drawings} = require(module);
  const art = drawings(words);
  if (beats.length !== art.length) throw new Error('Expected one drawing per explanation part');
  exhibits = beats.map((beat, i) => {
    const [heading, narration, structure, camera] = beat.split('\n\n');
    if (!heading || !narration || !structure) throw new Error('Each drawing needs narration and a structure');
    const paragraphs = script ? narration.split(/\s+/).map(id => {
      cues.push(id);
      if (!script.has(id)) throw new Error('Unknown narration cue: ' + id);
      return script.get(id);
    }) : [narration];
    return {heading, paragraphs, structure, camera, ...board(art[i], heading)};
  });
} finally {
  await rm(temp, {recursive: true});
}
if (!chapterThree && (exhibits.filter(exhibit => exhibit.camera).length < 1 ||
    !exhibits.some(exhibit => exhibit.width < 400 && exhibit.height < 340))) {
  throw new Error('The study needs a broad drawing and a small drawing');
}

if (script) {
  approvals.verifyApprovals(join(example, 'approved.json'), {
    freeDrawingPlan: JSON.stringify(cues) === JSON.stringify([...script.keys()]),
  }, 'sample', {features: ['free-drawing']});
}
const encode = html => html.replace(/[^\x00-\x7f]/gu, char => '&#' + char.codePointAt(0) + ';') + '\n';
const review = join(example, 'review');
await mkdir(review, {recursive: true});
const chapterArtwork = 'ch3-free-drawing';
const drawingPath = i => chapterArtwork + '/part-' + (i + 1) + '.svg';
if (chapterThree) {
  await mkdir(join(review, chapterArtwork), {recursive: true});
  await Promise.all(exhibits.map(({svg}, i) => writeFile(join(review, drawingPath(i)), encode(svg))));
}
const sections = exhibits.map(({heading, paragraphs, structure, camera, svg, width, height}, i) => [
  '<section><h2>' + escape(heading) + '</h2>',
  ...paragraphs.map(speech => '<p>' + escape(speech) + '</p>'),
  '<p class="structure">' + escape(structure) + '</p>',
  '<figure><div class="ink">' + (chapterThree
    ? `<img src="${drawingPath(i)}" width="${width}" height="${height}" alt="${escape(heading)}">`
    : svg) + '</div>',
  camera ? '<figcaption>' + escape(camera) + '</figcaption>' : '',
  '</figure></section>',
].join('\n')).join('\n');

const html = [
  '<!doctype html><html lang="ja"><meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width,initial-scale=1">',
  '<title>' + escape(title) + '</title>',
  '<style>',
  '*{box-sizing:border-box}',
  'body{margin:0;background:#fafaf8;color:#181925;font:17px/1.8 "Hiragino Sans",system-ui,sans-serif}',
  'main{max-width:' + (chapterThree ? 1440 : 1320) + 'px;margin:auto;padding:clamp(20px,4vw,52px)}',
  'h1,h2{margin:0;line-height:1.35}h1{font-size:clamp(27px,4vw,42px)}h2{font-size:23px}',
  'p{max-width:46em;margin:.7em 0}header p,.structure,figcaption{color:#555663}',
  'section{border-top:1px solid #e8e8e8;padding:28px 0 36px}',
  'header{padding-bottom:25px}figure{margin:17px 0 0}.ink{overflow:auto;max-width:100%}',
  (chapterThree ? '.ink img' : '.ink svg') + '{display:block;max-width:none}figcaption{margin-top:10px;font-size:.91em}',
  '</style><body><main>',
  '<header><h1>' + escape(title) + '</h1><p>' + escape(premise) + '</p></header>',
  sections, '</main></body></html>',
].join('\n');

await writeFile(join(review, chapterThree ? chapterArtwork + '.html' : 'free-drawing-study.html'), encode(html));
for (const {width, height} of exhibits) console.log(width + ' × ' + height);
