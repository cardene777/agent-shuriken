import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

if (process.argv.length !== 3) throw new Error('Pass the path to a scaffolded project with installed dependencies');
const project = resolve(process.argv[2]);
const study = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(project, 'package.json'));
const bundlerRequire = createRequire(require.resolve('@remotion/bundler'));
const {build} = bundlerRequire('esbuild');
const source = (await readFile(join(study, 'narration.ja.md'), 'utf8')).trim();
const [outline, json] = source.split('\n\n' + '\x60'.repeat(3) + 'json\n');
const words = JSON.parse(json.slice(0, json.lastIndexOf('\n')));
const [opening, ...beats] = outline.split(/\n\n## /);
const [title, premise] = opening.slice(2).split('\n\n');
const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const temp = await mkdtemp(join(project, '.drawing-study-'));
let exhibits;
try {
  const module = join(temp, 'drawings.cjs');
  await build({entryPoints: [join(study, 'drawings.tsx')], outfile: module,
    platform: 'node', bundle: true, packages: 'external', jsx: 'automatic', logLevel: 'warning'});
  const {board, drawings} = require(module);
  const art = drawings(words);
  if (beats.length !== art.length || beats.length < 5 || beats.length > 7) throw new Error('Expected one drawing per beat');
  exhibits = beats.map((beat, i) => {
    const [heading, speech, structure, camera] = beat.split('\n\n');
    if (!heading || !speech || !structure) throw new Error('Each drawing needs narration and a structure');
    return {heading, speech, structure, camera, ...board(art[i], heading)};
  });
} finally {
  await rm(temp, {recursive: true});
}
if (exhibits.filter(exhibit => exhibit.camera).length < 1 ||
    !exhibits.some(exhibit => exhibit.width < 400 && exhibit.height < 340)) {
  throw new Error('The study needs a broad drawing and a small drawing');
}

const sections = exhibits.map(({heading, speech, structure, camera, svg}) => [
  '<section><h2>' + escape(heading) + '</h2>',
  '<p>' + escape(speech) + '</p>',
  '<p class="structure">' + escape(structure) + '</p>',
  '<figure><div class="ink">' + svg + '</div>',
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
  'main{max-width:1320px;margin:auto;padding:clamp(20px,4vw,52px)}',
  'h1,h2{margin:0;line-height:1.35}h1{font-size:clamp(27px,4vw,42px)}h2{font-size:23px}',
  'p{max-width:46em;margin:.7em 0}header p,.structure,figcaption{color:#555663}',
  'section{border-top:1px solid #e8e8e8;padding:28px 0 36px}',
  'header{padding-bottom:25px}figure{margin:17px 0 0}.ink{overflow:auto;max-width:100%}',
  '.ink svg{display:block;max-width:none}figcaption{margin-top:10px;font-size:.91em}',
  '</style><body><main>',
  '<header><h1>' + escape(title) + '</h1><p>' + escape(premise) + '</p></header>',
  sections, '</main></body></html>',
].join('\n');

const review = join(study, 'review');
await mkdir(review, {recursive: true});
await writeFile(join(review, 'free-drawing-study.html'),
  html.replace(/[^\x00-\x7f]/gu, char => '&#' + char.codePointAt(0) + ';') + '\n');
for (const {width, height} of exhibits) console.log(width + ' × ' + height);
