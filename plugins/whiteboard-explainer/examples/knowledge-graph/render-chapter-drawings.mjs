import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const [projectArg, ...options] = process.argv.slice(2);
const usageOnly = options.includes('--asset-usage');
const held = options.filter(option => option.startsWith('--hold-illustration='))
  .map(option => option.slice('--hold-illustration='.length));
const args = options.filter(option => option !== '--asset-usage' && !option.startsWith('--hold-illustration='));
if (!projectArg || args.some(value => !/^[1-9]\d*$/u.test(value))) {
  throw new Error('Usage: render-chapter-drawings.mjs <scaffolded-project> [chapter-number] [--asset-usage] [--hold-illustration=name]');
}

const project = resolve(projectArg);
const example = dirname(fileURLToPath(import.meta.url));
const review = join(example, 'review');
const rootRequire = createRequire(join(project, 'package.json'));
const engine = resolve(example, '../../engine');
const {freeDrawingChapters, authoredLines} = rootRequire(join(engine, 'scripts/authored-chapter.cjs'));
const {headingProblems} = rootRequire(join(engine, 'scripts/free-drawing-reading-order.cjs'));
const {requireChapterStepReview} = rootRequire(join(engine, 'scripts/review-gate.cjs'));
const {chapterStillIndexProblems} = rootRequire(join(engine, 'scripts/chapter-still-index.cjs'));
const {build} = createRequire(rootRequire.resolve('@remotion/bundler'))('esbuild');
const story = JSON.parse(await readFile(join(example, 'story.json'), 'utf8'));
const third = JSON.parse(await readFile(join(example, 'chapter-three.json'), 'utf8'));
const rawThird = await readFile(join(example, 'free-drawing.ja.md'), 'utf8');
const thirdWords = JSON.parse(rawThird.split('\n```json\n')[1].split('\n```')[0]);
const thirdHeadings = [...rawThird.matchAll(/^## (.+)$/gmu)].map(([, heading]) => heading);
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
const pointing = await jsonFrom('narration-pointing.ja.md');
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
    '<style>' + css + '</style>',
    '<body><main><header><h1>' + escape(chapter.title) + '</h1></header>',
    ...parts.map((part, i) => [
      '<section id="part-' + (i + 1) + '"><h2>' + escape(part.title) + '</h2>',
      ...part.spoken.map(text => '<p class="narration">' + escape(text) + '</p>'),
      part.structure ? '<p class="structure">' + escape(part.structure) + '</p>' : '',
      '<figure><div class="ink"><img src="' + folder + '/' + part.file + '" width="1920" height="1080" alt="' +
        escape(part.title) + '"></div></figure></section>',
    ].join('\n')),
    '</main></body></html>',
  ].join('\n') + '\n';
}

function allChaptersPage(chapters) {
  const buttons = chapters.map(({number, title}) =>
    `<a href="#chapter-${number}" data-chapter="${number}">${number}. ${escape(title)}</a>`).join('');
  const sections = chapters.map(({number, title, parts, folder}) => `<section id="still-chapter-${number}">
    <h2 tabindex="-1">${number}. ${escape(title)}</h2>
    ${parts.map(part => `<article><div><h3>${escape(part.title)}</h3>
      ${part.spoken.map(line => `<p>${escape(line)}</p>`).join('')}</div>
      <a href="${folder}/${part.file}"><img src="${folder}/${part.file}"
        alt="${escape(part.title)}" width="1920" height="1080" loading="lazy"></a></article>`).join('')}
    </section>`).join('');
  return `<!doctype html><html lang="ja"><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1"><title>&#12490;&#12524;&#12483;&#12472;&#12464;&#12521;&#12501;&#12398;&#38745;&#27490;&#30011;</title>
  <style>
    *{box-sizing:border-box}body{margin:0;background:#f7f7f9;color:#181925;font-family:system-ui,sans-serif}
    header,main{max-width:1480px;margin:auto;padding:1rem clamp(1rem,3vw,3rem)}
    header{position:sticky;top:0;background:#f7f7f9;z-index:1;border-bottom:1px solid #e8e8e8}
    h1{font-size:1.5rem;margin:0 0 .8rem}nav{display:flex;gap:.45rem;flex-wrap:wrap}
    a[data-chapter]{text-decoration:none;color:#424356;padding:.35rem .6rem;border-radius:.45rem}
    a[aria-current]{background:#e9e7ff;color:#4237b9}a:focus-visible{outline:2px solid #5b52e0;outline-offset:3px}
    article{display:grid;grid-template-columns:minmax(15rem,1fr) minmax(0,2.6fr);gap:1.25rem;padding:1.25rem;
      margin:0 0 1rem;background:#fff;border:1px solid #e8e8e8;border-radius:1rem;align-items:start}
    h3{margin:0}p{margin:.8rem 0 0;line-height:1.65}img{width:100%;height:auto;display:block;border:1px solid #e8e8e8;border-radius:.6rem}
    @media(max-width:760px){article{grid-template-columns:1fr}header{position:static}}
  </style>
  <header><h1>&#12490;&#12524;&#12483;&#12472;&#12464;&#12521;&#12501;&#12398;&#38745;&#27490;&#30011;</h1><nav aria-label="&#31456;">${buttons}</nav></header><main>${sections}</main>
  <script>
    const links = [...document.querySelectorAll('[data-chapter]')];
    const panels = [...document.querySelectorAll('main > section')];
    function showChapter(focusHeading = false) {
      const current = panels.find(panel => '#'+ panel.id.slice(6) === location.hash) || panels[0];
      for (const panel of panels) panel.hidden = panel !== current;
      for (const link of links) {
        if (link.hash === '#' + current.id.slice(6)) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      }
      if (focusHeading) current.querySelector('h2').focus({preventScroll:true});
      scrollTo(0, 0);
    }
    window.addEventListener('hashchange', () => showChapter(true));
    showChapter();
  </script></html>\n`;
}

const temp = await mkdtemp(join(project, '.chapter-drawings-'));
try {
  const module = join(temp, 'drawings.cjs');
  const motion = join(temp, 'motion.cjs');
  await build({entryPoints: {drawings: join(example, 'chapterDrawings.tsx'), motion: join(example, 'freeDrawingVideo.tsx')},
    outdir: temp, outExtension: {'.js': '.cjs'}, platform: 'node',
    bundle: true, packages: 'external', jsx: 'automatic', logLevel: 'warning'});
  const {stillDrawing} = rootRequire(module);
  const {videoDrawings} = rootRequire(motion);
  const {paths} = await import('./free-drawing-camera.mjs');
  const problems = [];
  const chapters = [];
  const uses = [];
  const numbers = args.length ? args : ['1','2','3','4','5','6','7','8'];
  for (const number of numbers) {
    const reviewed = freeDrawingChapters(example).find(item => item.chapter.number === Number(number));
    const isThird = number === '3';
    const chapter = reviewed?.chapter ?? (isThird ? third : story.chapters[Number(number) - 1]);
    if (!chapter) throw new Error('No configured drawing chapter: ' + number);
    requireChapterStepReview(example, reviewed?.reviewLog ?? `ch${number}.md`, chapter.id, 3);
    const captions = reviewed || isThird ? new Map(authoredLines(chapter).map(({id, text}) => [id, text])) : captionsFor(chapter);
    let parts;
    if (reviewed) {
      const plan = await jsonFrom(reviewed.plan);
      const art = await jsonFrom(reviewed.artwork);
      if (art.length !== plan.length) throw new Error('Artwork does not cover the reviewed plan');
      parts = plan.map((part, i) => ({...part, art: art[i]}));
    } else if (isThird) {
      parts = paths.map(({lines}, i) => ({title: i === 0 ? chapter.title : thirdHeadings[i - 1],
        lines: lines.map(([id]) => id)}));
    } else {
      parts = await jsonFrom(Number(number) === 1 ? 'chapter-one-drawings.ja.md' : 'chapter-two-drawings.ja.md');
    }
    if (JSON.stringify(parts.flatMap(part => part.lines.flatMap(expand))) !== JSON.stringify([...captions.keys()])) {
      throw new Error('Chapter ' + number + ': narration cues must occur once in the approved order');
    }
    const start = problems.length;
    const chapterArt = isThird ? undefined : parts.map(part => part.art?.map(([id, attachments, ...marks]) =>
      [id, attachments, ...marks.map(resolveQuote)]) ?? null);
    const points = (pointing[number] ?? []).map(([part, , , target, emphasis], i) => ({
      part, target, emphasis, id: 'narration-point-' + i}));
    const drawings = videoDrawings(isThird ? thirdWords : {}, chapter.title, `\u7b2c${number}\u7ae0`,
      isThird ? thirdHeadings : parts.map(part => part.title), chapterArt, points);
    if (usageOnly) {
      for (const [index, groups] of drawings.entries()) {
        const strokes = groups.flatMap(group => group.ink);
        uses.push({chapter: Number(number), chapterTitle: chapter.title, page: parts[index].title,
          illustrations: [...new Set(strokes.flatMap(stroke =>
            'referenceLibrary' in stroke && stroke.illustrationKind ? [stroke.illustrationKind] : []))],
          icons: [...new Set(strokes.flatMap(stroke => stroke.mark?.iconName ? [stroke.mark.iconName] : []))]});
      }
      continue;
    }
    const rendered = parts.map((part, i) => {
      try {
        const file = isThird && i === 0 ? 'title.svg' : 'part-' + (i + Number(!isThird)) + '.svg';
        const spoken = part.lines.flatMap(expand).map(cue => captions.get(cue));
        if (drawings[i].some(group => group.ink.some(stroke => held.includes(stroke.illustrationKind)))) {
          console.log('Chapter ' + number + ' ' + file + ': kept for illustration review');
          return {...part, file, spoken};
        }
        const invalidHeading = headingProblems(part.title, [], part.questionHeading);
        if (invalidHeading.length) throw new Error(invalidHeading.join('; '));
        const frame = stillDrawing(drawings[i], part.title, i === 0);
        console.log('Chapter ' + number + ' part ' + (i + 1) + ': min ' + frame.smallestText.toFixed(1) +
          ' px, coverage ' + frame.coverage.map(value => (value * 100).toFixed(1) + '%').join(' × '));
        return {...part, file, spoken, svg: frame.svg};
      } catch (error) {
        problems.push('Chapter ' + number + ' part ' + (i + 1) + ': ' + error.message);
        return null;
      }
    });
    if (problems.length > start) continue;
    const folder = 'ch' + number + '-free-drawing';
    await mkdir(join(review, folder), {recursive: true});
    await Promise.all(rendered.filter(part => part.svg !== undefined).map(part =>
      writeFile(join(review, folder, part.file), ascii(part.svg) + '\n')));
    await writeFile(join(review, folder + '.html'), reviewPage(chapter, rendered, folder));
    chapters.push({number, title: chapter.title, parts: rendered, folder});
  }
  if (problems.length) throw new Error('\n' + problems.join('\n'));
  if (usageOnly) {
    console.log(JSON.stringify(uses, null, 2));
  } else if (!args.length) {
    const page = allChaptersPage(chapters);
    const expected = chapters.map(({number, folder, parts}) => ({
      number, pages: parts.map(({file, spoken}) => ({image: folder + '/' + file, narration: spoken.map(escape)})),
    }));
    const problems = chapterStillIndexProblems(page, expected);
    if (problems.length) throw new Error(problems.join('\n'));
    await writeFile(join(review, 'all-chapters-stills.html'), page);
  }
} finally {
  await rm(temp, {recursive: true, force: true});
}
