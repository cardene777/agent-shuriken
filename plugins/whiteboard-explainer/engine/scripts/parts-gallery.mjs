import {createHash} from 'node:crypto';
import {mkdir, readFile, symlink, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {finishScratch, startScratch} from './scratch.mjs';
import {sharedNode} from './shared-node.mjs';

const flags = new Map();
for (let index = 2; index < process.argv.length; index += 2) {
  const [flag, value] = process.argv.slice(index, index + 2);
  if (!['--project', '--usage', '--review', '--output', '--blind', '--candidates'].includes(flag) || !value || flags.has(flag)) {
    throw new Error('Usage: node parts-gallery.mjs [--project DIR] [--usage FILE] [--review FILE] [--output FILE] [--blind DIR] [--candidates FILE]');
  }
  flags.set(flag, value);
}

const engine = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const project = resolve(flags.get('--project') ?? engine);
const {require, modules} = await sharedNode(project);
const {build} = createRequire(require.resolve('@remotion/bundler'))('esbuild');
const {createElement} = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
const readJson = async path => JSON.parse(await readFile(path, 'utf8'));
const labels = await readJson(join(engine, 'scripts/parts-gallery-labels.json'));
const legacy = await readJson(join(engine, 'scripts/legacy-illustrations.json'));
const uses = flags.has('--usage') ? await readJson(flags.get('--usage')) : null;
const candidates = flags.has('--candidates') ? await readJson(flags.get('--candidates')) : null;
const output = resolve(flags.get('--output') ?? join(project, 'out', 'review', 'parts.html'));
const escape = text => String(text).replace(/[&<>"']/gu, char =>
  ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[char]));
const digest = value => createHash('sha256').update(value).digest('hex');
const families = {illustrations: 'イラスト', icons: '図標'};
const registries = Object.fromEntries(await Promise.all(Object.keys(families).map(async family =>
  [family, await readJson(join(engine, 'src/videos/whiteboard/board', 'generated-' + family + '.json'))])));
const temp = await startScratch(project);

try {
  await symlink(modules, join(temp, 'node_modules'), 'dir');
  const bundle = join(temp, 'gallery.cjs');
  await build({entryPoints: [join(engine, 'src/videos/whiteboard/board/partsGallery.tsx')], outfile: bundle,
    platform: 'node', bundle: true, packages: 'external', jsx: 'automatic', logLevel: 'warning',
    plugins: candidates ? [{name: 'preview-candidate-paths', setup(build) {
      build.onLoad({filter: /generated-(icons|illustrations)\.json$/}, ({path}) => {
        const family = path.endsWith('icons.json') ? 'icons' : 'illustrations';
        const paths = Object.fromEntries(Object.entries(candidates[family] ?? {}).map(([id, candidate]) => [id, candidate.paths]));
        return {loader: 'json', contents: JSON.stringify({...registries[family], ...paths})};
      });
    }}] : []});
  const {assetNames, AssetGalleryDrawing, galleryEntries, PartsGallery} = require(bundle);
  const assets = Object.entries(assetNames).flatMap(([family, names]) => names.map(id => {
    const [name, meaning] = candidates?.[family]?.[id]?.label ?? labels[family]?.[id] ?? [];
    if (!name || !meaning) throw new Error('Missing gallery label: ' + family + '/' + id);
    return {family, id, name, meaning, svg: renderToStaticMarkup(createElement(AssetGalleryDrawing, {family, id}))};
  }));
  if (uses?.some(page => Object.keys(families).some(family =>
    page[family].some(id => !assetNames[family].includes(id))))) {
    throw new Error('Chapter usage refers to a missing gallery definition');
  }

  const blindAssets = candidates && flags.has('--blind') ? assets.filter(({family, id}) => candidates[family]?.[id]) : assets;
  const shuffled = [...blindAssets].sort((a, b) => digest(a.family + a.id).localeCompare(digest(b.family + b.id)));
  const signature = digest(JSON.stringify(shuffled.map(({family, id, svg}) => [family, id, svg])));
  if (flags.has('--blind')) {
    const folder = resolve(flags.get('--blind'));
    await mkdir(folder, {recursive: true});
    for (let i = 0; i < shuffled.length; i += 12) {
      const art = shuffled.slice(i, i + 12).map(({svg}, j) => {
        const x = (j % 4) * 250, y = Math.floor(j / 4) * 180;
        return `<g transform="translate(${x} ${y})"><text x="14" y="22" font-family="sans-serif" font-size="17">${i + j + 1}</text>
          <g transform="translate(16 26) scale(.6)">${svg}</g></g>`;
      });
      await writeFile(join(folder, `sheet-${i / 12 + 1}.svg`),
        `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="540"><rect width="1000" height="540" fill="#fffef8"/>${art.join('')}</svg>`);
    }
    await writeFile(join(folder, 'key.json'),
      JSON.stringify({signature, order: shuffled.map(({family, id}) => ({family, id}))}, null, 2) + '\n');
    console.log(`Wrote ${shuffled.length} anonymous samples to ${folder}`);
  } else {
    const reviewed = flags.has('--review') ? await readJson(flags.get('--review')) : null;
    const grades = new Map();
    if (reviewed) {
      if (reviewed.signature !== signature || reviewed.answers?.length !== shuffled.length) {
        throw new Error('First-view review must match the current gallery and cover every sample');
      }
      for (const {number, answer, correct} of reviewed.answers) {
        const asset = shuffled[number - 1];
        if (!asset || grades.has(asset) || !answer?.trim() || typeof correct !== 'boolean') {
          throw new Error('Invalid first-view result for sample ' + number);
        }
        grades.set(asset, {answer, correct});
      }
    }
    const sources = new Map(galleryEntries.flatMap(entry => 'source' in entry ? [[entry.id, entry.source]] : []));
    const sections = Object.entries(families).map(([family, title]) => {
      const section = assets.filter(asset => asset.family === family);
      const cards = section.map(asset => {
        const {id, name, meaning, svg} = asset;
        const pages = uses?.filter(page => page[family].includes(id)) ?? [];
        const grade = grades.get(asset);
        const generated = candidates?.[family]?.[id] || registries[family][id];
        const source = !generated && family === 'illustrations' && sources.get(id);
        const states = [
          legacy[family]?.[id] ? '<span class="pill warning">既存の板書専用</span>' : '',
          uses && !pages.length ? '<span class="pill">未使用</span>' : '',
          grade && !grade.correct ? '<span class="pill warning">初見で判別できず</span>' : '',
        ].join('');
        return `<article><div class="art" role="img" aria-label="${escape(name)}">${svg}</div><div class="details">
          <h3>${escape(name)} <code>${escape(id)}</code></h3>${states}<p>${escape(meaning)}</p>
          ${grade ? `<p class="muted">初見の回答「${escape(grade.answer)}」</p>` : ''}
          ${generated ? '<p class="muted">生成した線画</p>' : source ? `<p class="muted">${escape(source.name)}（${escape(source.license)}）</p>` : ''}
          ${pages.length ? `<details><summary>使用箇所 ${pages.length}頁</summary><ul>${pages.map(page =>
            `<li>第${page.chapter}章 ${escape(page.chapterTitle)}<br>${escape(page.page)}</li>`).join('')}</ul></details>` : ''}
        </div></article>`;
      });
      return `<section id="${family}"><h2>${title} <small>${section.length}点</small></h2><div class="grid">${cards.join('')}</div></section>`;
    });
    const samples = galleryEntries.filter(entry => !('source' in entry)).map(({id, ja}) =>
      `<figure>${renderToStaticMarkup(createElement(PartsGallery, {partId: id}))}<figcaption>${escape(ja)}</figcaption></figure>`);
    await mkdir(dirname(output), {recursive: true});
    await writeFile(output, `<!doctype html><html lang="ja"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>白板のイラストと図標</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f7f7f9;color:#181925;font:16px/1.6 system-ui,sans-serif}
main{max-width:1360px;margin:auto;padding:clamp(16px,4vw,52px)}h1,h2,h3{line-height:1.25}h1{margin:0 0 16px}
nav{display:flex;gap:1rem;flex-wrap:wrap}a{color:#5045b4}h2 small{font-size:.55em;font-weight:500;color:#555663}
section{margin:2.5rem 0}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:18px}
article,figure{margin:0;background:#fff;border:1px solid #e8e8e8;border-radius:16px;overflow:hidden}
.art{background:#fffef8;display:grid;place-items:center}svg{display:block;max-width:100%;height:auto}
.details{padding:1rem}h3{margin:0 0 .55rem}code{display:block;margin-top:.3rem;font-size:.8rem;color:#555663}
p{margin:.5rem 0}.muted,li{font-size:.875rem;color:#555663}.pill{display:inline-block;padding:.1rem .55rem;margin-right:.35rem;
border-radius:999px;background:#edeaf8;color:#453a84;font-size:.8rem}.warning{background:#ffeed9;color:#90441f}
summary{cursor:pointer;color:#5045b4}li+li{margin-top:.5rem}figcaption{padding:.5rem 1rem}
</style>
<main><header><h1>白板のイラストと図標</h1><nav aria-label="目次"><a href="#illustrations">イラスト</a><a href="#icons">図標</a>
<a href="#samples">組み合わせ例</a></nav></header>
${uses ? '' : '<p>章ごとの使用箇所は未調査です。</p>'}${reviewed ? '' : '<p>絵だけで判別できるかの確認は未実施です。</p>'}
${sections.join('')}<details id="samples"><summary>組み合わせ例</summary><div class="grid">${samples.join('')}</div></details></main></html>\n`);
    console.log(`Wrote ${output} (${assets.length} definitions)`);
  }
} finally {
  await finishScratch(temp);
}
