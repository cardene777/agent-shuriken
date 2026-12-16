import {execFileSync} from 'node:child_process';
import {copyFile, mkdir, readFile, readdir, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const [projectPath, outputPath, referencePath] = process.argv.slice(2);
if (!projectPath || !outputPath || !referencePath) {
  throw new Error('Pass a scaffolded knowledge graph project, a scratch output directory and its chapter 1 heading reference');
}
const project = resolve(projectPath);
const output = resolve(outputPath);
const reference = resolve(referencePath);
process.chdir(project);
const require = createRequire(join(project, 'package.json'));
const {bundle} = require('@remotion/bundler');
const {openBrowser, renderStill, selectComposition} = require('@remotion/renderer');
const {getPointAtLength} = require('@remotion/paths');
const {inkBounds} = require('./scripts/board-model.cjs');
const {frame, frameRegions} = require('./src/videos/whiteboard/board/compositionLayout.cjs');
const {artBalance, stillProblems, stillGeometry, stillSemantics, edgeParallelRun, boxGap, pairGaps, countedItemsProblems} =
  require('./scripts/still-layout.cjs');
const {captionMetrics, captionProblems, headingMetrics, presentationPixels, presentationProblems} = require('./scripts/check-presentation.cjs');
const {makeContactSheet, requireCompositionReview} = require('./scripts/composition-review.cjs');
const {eraserPixels} = require('./src/videos/whiteboard/board/presentationMotion.cjs');
const {arrowheadMetrics, rgbInk} = require('./scripts/check-arrowheads.cjs');
const {pathSamples} = require('./src/videos/whiteboard/kit');
const {verifyApprovals} = require('./scripts/approved-proofs.cjs');
const source = new URL('./', import.meta.url);
await copyFile(new URL('chapter-three.json', source), join(project, 'chapter-three.json'));
await copyFile(new URL('src/chapterThreeStoryboard.tsx', source), join(project, 'src/chapterThreeStoryboard.tsx'));
const entryPoint = join(project, 'src/chapterThreeEntry.ts');
await writeFile(entryPoint, "import {registerRoot} from 'remotion';\nimport {ChapterThreeRoot} from './chapterThreeStoryboard';\nregisterRoot(ChapterThreeRoot);\n");
const {boardStops, chapterThree, title, placement} = require('./src/chapterThreeStoryboard');
const pngs = join(output, 'ch3-stills');
await mkdir(pngs, {recursive: true});

function pixels(file) {
  return execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-i', file, '-frames:v', '1', '-pix_fmt', 'rgb24',
    '-f', 'rawvideo', '-'], {maxBuffer: 3 * frame.width * frame.height + 1024});
}

function visibleInk(bitmap, region) {
  const box = {left: frame.width, top: frame.height, right: 0, bottom: 0};
  for (let y = Math.max(0, Math.floor(region.top)); y < Math.min(frame.height, Math.ceil(region.bottom)); y++) {
    for (let x = Math.max(0, Math.floor(region.left)); x < Math.min(frame.width, Math.ceil(region.right)); x++) {
      const i = (y * frame.width + x) * 3;
      if (bitmap[i] + bitmap[i + 1] + bitmap[i + 2] > 540) continue;
      box.left = Math.min(x, box.left); box.top = Math.min(y, box.top);
      box.right = Math.max(x + 1, box.right); box.bottom = Math.max(y + 1, box.bottom);
    }
  }
  return box.left < box.right ? box : null;
}

const size = box => ({width: box.right - box.left, height: box.bottom - box.top});
const projectBox = (box, x = 0, y = 0, scale = 1) => ({
  left: x + box.x * scale, top: y + box.y * scale,
  right: x + (box.x + box.width) * scale, bottom: y + (box.y + box.height) * scale,
});
const middle = box => ({x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2});
const textSize = box => box.bottom - box.top;
const markType = stroke => stroke.mark?.kind;
const headingReference = headingMetrics(presentationPixels(pixels(reference)).heading);
if (!headingReference) throw new Error('The chapter 1 heading reference is missing');

const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');

async function reviewPage() {
  const template = await readFile(join(project, 'templates/scene-list.html'), 'utf8');
  const style = template.match(/<style>[\s\S]*?<\/style>/u)?.[0];
  if (!style) throw new Error('Missing review styles');
  const original = require('./story.json');
  const chapters = [...original.chapters, chapterThree];
  const options = chapters.map((chapter, index) => `<li><a href="${chapter === chapterThree ? '#top" aria-current="page' : 'index.html#chapter-' + chapter.id}">
    <span class="chapter-badge">${index + 1}</span>${escape(chapter.title)}</a></li>`).join('');
  const nav = chapterThree.scenes.map(scene => `<li><a data-scope="scene" href="#scene-${scene.id}">
    <span class="scene-marker" aria-hidden="true"></span><span>${escape(scene.title)}</span></a></li>`).join('');
  const still = (id, caption) => `<figure><a href="ch3-stills/${id}.png"><img src="ch3-stills/${id}.png"
    width="1920" height="1080" loading="lazy" alt="${escape(caption)}"></a></figure>`;
  const panels = chapterThree.scenes.map(scene => {
    const refs = chapterThree.sourcePages.find(page => page.page === scene.id)?.entries ?? [];
    const links = refs.map(id => {
      const source = chapterThree.sources.find(entry => entry.id === id);
      return `<a href="${escape(source.url)}">${escape(source.name)}</a>`;
    }).join('');
    return `<article id="scene-${scene.id}"><h2>${escape(scene.title)}</h2><p class="point">${escape(scene.point)}</p>
      ${scene.captions.map(cue => still(cue.id, cue.text)).join('')}
      ${links ? '<nav class="sources" aria-label="参考資料">' + links + '</nav>' : ''}</article>`;
  }).join('');
  return `<!doctype html><html lang="ja" id="top"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escape(chapterThree.title)}</title>${style}<style>
  figure{margin-top:14px}figure img{display:block;width:100%;height:auto;border:1px solid var(--border);border-radius:16px;box-shadow:var(--shadow)}
  main article{margin-top:2.75rem}main article h2{font-size:1.25rem}.sheet-link{display:inline-block;margin-top:.9rem;color:var(--accent)}
  @media(max-width:760px){.layout{grid-template-columns:1fr}.rail{position:static}.toc{display:block}}
  </style><header><h1>ナレッジグラフを作る</h1><div class="controls">
    <details class="chapter-picker" id="chapter"><summary aria-label="章を選ぶ" aria-controls="chapter-options">
    <span class="chapter-badge">3</span><span class="chapter-current">${escape(chapterThree.title)}</span>
    <span class="chevron" aria-hidden="true">⌄</span></summary><ol class="chapter-options" id="chapter-options">${options}</ol></details>
  </div></header><div class="layout"><aside class="rail"><nav id="toc" class="toc" aria-label="この章の場面">
  <div data-toc-chapter="${chapterThree.id}"><h2>3. ${escape(chapterThree.title)}</h2><ol>${nav}</ol></div></nav></aside>
  <main><section data-chapter="${chapterThree.id}" id="chapter-${chapterThree.id}">
    <h2><span class="number">3</span>${escape(chapterThree.title)}</h2>
    ${still('title', chapterThree.openingCaptions[0])}${still('opening', chapterThree.openingCaptions[1])}
    ${panels}<article><h2>まとめ</h2>${still('overview', chapterThree.point)}
      <a class="sheet-link" href="ch3-contact.png">静止画を一覧で見る</a></article>
    </section></main></div><script>
    const chapterPicker = document.querySelector('#chapter');
    chapterPicker.addEventListener('keydown', event => {
      if (event.key === 'Escape' && chapterPicker.open) {
        chapterPicker.open = false;
        chapterPicker.querySelector('summary').focus();
      }
    });
    document.addEventListener('pointerdown', event => {
      if (!chapterPicker.contains(event.target)) chapterPicker.open = false;
    });
    const topics = [...document.querySelectorAll('#toc a[data-scope="scene"]')];
    function selectTopic(hash = location.hash) {
      const current = topics.find(topic => topic.hash === hash) ?? topics[0];
      for (const topic of topics) {
        if (topic === current) topic.setAttribute('aria-current', 'location');
        else topic.removeAttribute('aria-current');
      }
    }
    for (const topic of topics) topic.addEventListener('click', () => selectTopic(topic.hash));
    window.addEventListener('hashchange', () => selectTopic());
    selectTopic();
  </script></html>`;
}

function lineClearance(bitmap, box) {
  let clearance = 24;
  for (let y = Math.max(0, box.top - 24); y < Math.min(frame.height, box.bottom + 24); y++) {
    for (let x = Math.max(0, box.left - 24); x < Math.min(frame.width, box.right + 24); x++) {
      const i = (y * frame.width + x) * 3;
      if (bitmap[i] + bitmap[i + 1] + bitmap[i + 2] > 540) continue;
      clearance = Math.min(clearance, boxGap(box, {left: x, right: x + 1, top: y, bottom: y + 1}));
    }
  }
  return clearance;
}

function inspect(stop, file, artFile, marksFile, linesFile) {
  const {art} = frameRegions({headed: !!stop.scene});
  const {placed, links, enclosures, scale} = placement(stop.view, art);
  const actual = pixels(file), artwork = pixels(artFile), marks = pixels(marksFile), lines = pixels(linesFile);
  const bbox = visibleInk(artwork, {left: 0, top: 0, right: frame.width, bottom: frame.height});
  if (!bbox) throw new Error(stop.id + ': no art');
  const bounds = {...size(bbox), x: bbox.left, y: bbox.top};
  const balance = artBalance(art, bounds);
  const fill = [bounds.width / art.width * 100, bounds.height / art.height * 100];
  const indexed = [
    ...placed.flatMap(part => part.strokes.map(stroke => ({stroke, part, x: part.x, y: part.y, scale}))),
    ...links.flatMap(({arrow, label}) => label ? [{stroke: label, arrow: arrow.id, x: 0, y: 0, scale: 1}] : []),
  ];
  const text = [], geometry = [], attachments = [], subjects = [], missing = [];
  for (const {stroke, part, arrow, x, y, scale} of indexed) {
    const local = inkBounds(stroke, 1);
    if (!local) continue;
    const type = markType(stroke);
    const container = type === 'enclosure' || stroke.paperFor;
    if (!container && type !== 'icon' && type !== 'text') continue;
    const region = projectBox(local, x, y, scale);
    const ink = visibleInk(container ? artwork : marks, region);
    if (!ink) {
      missing.push(stroke.id);
      continue;
    }
    if (type === 'text') {
      text.push({id: stroke.id, role: part?.quote ? 'source' : undefined, part: part?.id, arrow, ...ink});
    } else {
      geometry.push({id: stroke.id, kind: container ? stroke.paperFor ? 'paper' : 'box' : 'object',
        container: Boolean(container), ...ink});
    }
  }
  for (const part of placed) {
    if (part.attachment) attachments.push(part.attachment);
    if (part.subject) subjects.push(part.subject);
    if (part.port && !geometry.some(item => item.id === part.port.id)) {
      const {port} = part;
      geometry.push({id: port.id, kind: 'object', container: false, ...projectBox({
        x: port.x - port.width / 2, y: port.y - port.height / 2, width: port.width, height: port.height,
      }, part.x, part.y, scale)});
    }
  }
  const arrowBoxes = links.map(({arrow, length}) => {
    const {from, to} = arrow.connector;
    return {id: arrow.id, midpoint: getPointAtLength(arrow.arrowShaft, length / 2), from, to};
  });
  const treeLevels = stop.view.shape === 'tree' ? stop.view.rows.map(row => row.map(part => part.port.id)) : [];
  const {problems: spatial, partGap, treeGaps} = stillGeometry({
    parts: geometry,
    arrows: links.map(({arrow}) => ({id: arrow.id, points: pathSamples(arrow.arrowShaft),
      paint: pathSamples(arrow.path.d), targets: arrow.arrowTargets,
      facing: stop.view.shape === 'cycle' ? undefined : arrow.facing})),
    levels: treeLevels,
  });
  const semantic = stillSemantics({parts: [...geometry, ...arrowBoxes], text, attachments, subjects});
  const textClearances = text.map(box => ({id: box.id, min: lineClearance(lines, box)}));
  const clearance = Math.min(...textClearances.map(box => box.min));
  const textSpacing = pairGaps(text, (a, b) => a.part === b.part && a.role === 'source' && b.role === 'source' &&
    Math.abs(a.top - b.top) < Math.max(textSize(a), textSize(b)) ? 0 : Math.max(textSize(a), textSize(b)));
  const clearText = textSpacing.failed.filter(({ids: [a, b]}) => {
    const first = text.find(mark => mark.id === a), second = text.find(mark => mark.id === b);
    return !(first.part === second.part && first.id.includes('-cell-') && second.id.includes('-cell-'));
  });
  const entityLabelBoxes = geometry.filter(part => attachments.some(attachment => attachment.label === part.id));
  const labelSpacing = pairGaps(entityLabelBoxes,
    (a, b) => stop.view.mirrors ? 96 : Math.max(textSize(a), textSize(b)));
  const arrowheads = links.map(({arrow}) => ({id: arrow.id, ...arrow.head, ...arrowheadMetrics(arrow.head,
    rgbInk(actual, frame.width), geometry.filter(part => part.container))}));
  const minText = Math.min(...text.map(textSize));
  const supportingHeight = Math.max(0, ...geometry.filter(item => item.kind === 'object' &&
    !subjects.some(subject => subject.id === item.id) && item.id.endsWith('-drawing')).map(textSize));
  const safe = bbox.left >= art.x && bbox.right <= art.x + art.width && bbox.top >= art.y &&
    bbox.bottom <= art.y + art.height - frame.artCaptionClearance;
  const relationLengths = Object.fromEntries(links.map(({arrow, length}) => [arrow.id, length]));
  const edgeRun = edgeParallelRun(links.map(({arrow}) => pathSamples(arrow.arrowShaft)), bbox);
  const caption = captionMetrics(actual, stop.text);
  const chrome = presentationPixels(actual);
  const failures = [
    ...stillProblems({clipped: !safe, fill, minText, clearance, edgeRun, relationLengths, supportingHeight, bodyHeight: 65,
      rows: stop.view.rows.map(row => row.length),
      problems: {...semantic.problems, ...spatial, textSpacing: clearText, labelBoxSpacing: labelSpacing.failed}},
    {comparison: stop.view.mirrors}),
    ...captionProblems(caption),
    ...presentationProblems({expectedHeading: stop.scene, still: chrome, headingReference}),
    ...arrowheads.filter(head => !head.pass).map(head => 'Arrowhead is not fully visible: ' + head.id),
    ...missing.map(id => 'Missing ink: ' + id),
  ];
  if (!balance.pass) failures.push('Art is off centre');
  if (chrome.marker) failures.push('Pen remains on the resting artwork');
  const paperGaps = placed.filter(part => part.role === 'paper').flatMap(part => placed.filter(other => other.subject)
    .map(other => boxGap(projectBox(part.bounds, part.x, part.y, scale), projectBox(other.bounds, other.x, other.y, scale))));
  if (paperGaps.some(gap => gap < 48)) failures.push('Paper and researcher need 48 px clearance');
  const mirrors = stop.view.mirrors ? geometry.filter(part => part.container) : [];
  if (mirrors.length === 2 && (Math.abs(mirrors[0].top - mirrors[1].top) > 2 ||
    Math.abs(size(mirrors[0]).width - size(mirrors[1]).width) > 0.03 * size(mirrors[0]).width ||
    Math.abs(middle(mirrors[0]).x + middle(mirrors[1]).x - frame.width) > 4)) {
    failures.push('Comparison label boxes do not share mirrored positions and sizes');
  }
  return {id: stop.id, caption: stop.text, shape: stop.view.shape, fill, minText, balance, scale,
    textBounds: text.map(({id, left, right, top, bottom}) => ({id, left, right, top, bottom})),
    heading: stop.scene, textClearance: clearance, tightLines: textClearances.filter(box => box.min < 24),
    textGap: textSpacing.min, labelBoxGap: labelSpacing.min,
    partGap, paperGaps, treeGaps, captionMetrics: caption, arrowheads, relationLengths, edgeRun,
    labelAttachments: semantic.labelAttachments, mainSubjects: semantic.mainSubjects, enclosureCount: enclosures.length,
    failures, invalid: failures.length !== 0};
}

function sourcesAreComplete() {
  const listed = chapterThree.sourcePages.flatMap(page => page.entries);
  const byId = new Map(chapterThree.sources.map(entry => [entry.id, entry]));
  if (new Set(listed).size !== byId.size || listed.some(id => !byId.has(id))) {
    throw new Error('Source pages must account for all chapter 3 sources');
  }
  for (const intro of chapterThree.methodPreview.introductions) {
    const stopIndex = boardStops.findIndex(stop => stop.id === intro.line);
    const source = byId.get(intro.source);
    const stop = boardStops[stopIndex];
    if (!source || !stop || stop.scene?.id !== intro.page) throw new Error('Source without a storyboard cue: ' + intro.source);
    const parts = stop.view.rows.flat();
    const words = parts.flatMap(part => part.strokes.map(stroke => stroke.mark?.text));
    const people = parts.filter(part => part.subject?.kind === 'person');
    if (!intro.people.every(person => words.includes(person)) || people.length < intro.people.length ||
      source.kind === 'paper' && (!parts.some(part => part.role === 'paper') || !words.includes(source.year + '年'))) {
      throw new Error('Source introduction is missing its paper or author: ' + intro.source);
    }
  }
}

function paletteEvidence() {
  const {entityPalette, sourceHighlightColor, sourceHighlightOpacity} = require('./src/videos/whiteboard/board/entityPalette');
  const {boardAccent, boardInk} = require('./src/videos/whiteboard/board/teachingDrawingParts');
  const {renderToStaticMarkup} = require('react-dom/server');
  const {createElement} = require('react');
  const rgba = hex => hex.slice(1).match(/../g).map(value => Number.parseInt(value, 16));
  const luminance = rgb => rgb.map(n => n / 255).map(n => n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4)
    .reduce((sum, n, i) => sum + n * [.2126, .7152, .0722][i], 0);
  const board = rgba('#fffef8');
  const contrast = (ink, surface = board) => (luminance(surface) + .05) / (luminance(rgba(ink)) + .05);
  const minimum = Math.min(...[boardInk, boardAccent, ...Object.values(entityPalette)].map(ink => contrast(ink)));
  const svg = stroke => renderToStaticMarkup(createElement('svg', null, stroke.draw(1)));
  const violations = boardStops.flatMap(stop => stop.view.rows.flat().flatMap(part => {
    const red = part.strokes.filter(stroke => svg(stroke).includes(boardAccent));
    return [
      ...red.filter(() => part.role !== 'symbol').map(stroke => stop.id + ' uses red on ' + stroke.id),
      ...part.highlights.flatMap(highlight => {
        const color = sourceHighlightColor(highlight.kind);
        const blend = rgba(color).map((value, i) => value * sourceHighlightOpacity + board[i] * (1 - sourceHighlightOpacity));
        return svg(highlight).includes(color) && contrast(boardInk, blend) >= 4.5 ? [] : [highlight.id];
      }),
    ];
  }));
  return {contrast: minimum, violations, pass: minimum >= 4.5 && !violations.length};
}

const browser = await openBrowser('chrome', {browserExecutable: process.env.WHITEBOARD_CHROME || null});
let serveUrl;
try {
  serveUrl = await bundle({entryPoint});
  const renderer = {serveUrl, puppeteerInstance: browser};
  const shot = (index, options = {}) => ({index, progress: 1, ...options});
  const wipeIndices = chapterThree.scenes.slice(0, -1).map(scene =>
    boardStops.findIndex(stop => stop.id === scene.captions.at(-1).id));
  const proofs = [
    ['title', shot(-1)],
    ['title-start', shot(-1, {progress: 0})],
    ['title-pen', shot(-1, {progress: .12})],
    ...boardStops.flatMap((stop, index) => [
      [stop.id, shot(index)], [stop.id + '-art', shot(index, {layer: 'art'})],
      [stop.id + '-marks', shot(index, {layer: 'marks'})], [stop.id + '-lines', shot(index, {layer: 'lines'})],
      [stop.id + '-start', shot(index, {progress: 0})], [stop.id + '-pen', shot(index, {progress: .14})],
    ]),
    ...[...wipeIndices, boardStops.length - 2].map((index, i) => ['erase-scene-' + (i + 1), shot(index, {erase: .47})]),
  ];
  const selected = new Set((process.env.WHITEBOARD_STOP_IDS ?? '').split(',').filter(Boolean));
  const auditOnly = process.env.WHITEBOARD_AUDIT_ONLY === '1';
  const active = auditOnly ? [] : selected.size ?
    proofs.filter(([name]) => selected.has(name.replace(/-(art|marks|lines|start|pen)$/, ''))) : proofs;
  const inputProps = {shots: active.map(([, value]) => value)};
  const composition = active.length && await selectComposition({...renderer, id: 'chapter-three-stills', inputProps});
  const png = id => join(pngs, id + '.png');
  for (const [index, [id]] of active.entries()) {
    await renderStill({...renderer, composition, inputProps, frame: index, output: png(id), imageFormat: 'png'});
  }
  const captured = new Set(await readdir(pngs));
  const checks = boardStops.filter(stop => captured.has(stop.id + '-lines.png')).map(stop => {
    const result = inspect(stop, png(stop.id), png(stop.id + '-art'), png(stop.id + '-marks'), png(stop.id + '-lines'));
    const frameProblems = presentationProblems({start: presentationPixels(pixels(png(stop.id + '-start'))),
      drawing: presentationPixels(pixels(png(stop.id + '-pen')))});
    result.failures.push(...frameProblems);
    result.invalid = result.failures.length !== 0;
    console.log(stop.id, result.fill.map(n => n.toFixed(1)).join(' × '), result.minText,
      result.failures.length ? result.failures.join('; ') : 'PASS');
    return result;
  });
  const report = {chapter: chapterThree.id, phase: 'stills', stops: checks, approved: false};
  await writeFile(join(output, 'ch3-storyboard-checks.json'), JSON.stringify(report, null, 2) + '\n');
  if (!selected.size) {
    await makeContactSheet(['title', ...boardStops.map(stop => stop.id)].map(png), output, join(output, 'ch3-contact.png'));
    requireCompositionReview(boardStops.map(stop => stop.id), checks);
    sourcesAreComplete();
    const overview = checks.at(-1);
    const titleChrome = presentationPixels(pixels(png('title')));
    const titleCaption = captionMetrics(pixels(png('title')), chapterThree.openingCaptions[0]);
    const titleStart = presentationPixels(pixels(png('title-start')));
    const titlePen = presentationPixels(pixels(png('title-pen')));
    const eraserProofs = proofs.filter(([name]) => name.startsWith('erase-scene-')).map(([name]) => name);
    const outline = eraserProofs.map(name => ({id: name, pixels: eraserPixels(pixels(png(name)))}));
    const colors = paletteEvidence();
    const allParts = boardStops.flatMap(stop => stop.view.rows.flat());
    const roots = allParts.flatMap(part => part.strokes);
    const counts = boardStops.filter(stop => stop.view.rows.some(row => row.length === 3 &&
      row.every(part => part.strokes.some(stroke => stroke.id === part.id + '-top'))));
    const pageFile = join(output, 'ch3-storyboard.html');
    await writeFile(pageFile, await reviewPage());
    const web = (await browser.pages())[0] ?? await browser.newPage({
      context: {}, logLevel: 'error', indent: false, pageIndex: 0, onBrowserLog: null, onLog: () => {},
    });
    await web.goto({url: pathToFileURL(pageFile).href, timeout: 15000});
    const navigation = await web.evaluate(({id, scenes}) => {
      const nav = document.querySelector('#toc');
      const items = [...nav.querySelectorAll('a[data-scope="scene"]')];
      const menuFormat = nav.querySelector('h2').textContent.startsWith('3. ') && items.length === scenes.length &&
        items.every((item, index) => item.querySelector('.scene-marker') &&
          item.lastElementChild.textContent === scenes[index].title);
      const single = document.querySelectorAll('[data-chapter]').length === 1 &&
        document.querySelector('[data-chapter]').getAttribute('data-chapter') === id;
      const picker = document.querySelector('#chapter');
      picker.querySelector('summary').click();
      const open = picker.open && picker.querySelectorAll('li a').length === 3;
      picker.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
      items.at(-1).click();
      return new Promise(resolve => requestAnimationFrame(() => resolve({
        reviewChapterPages: single, reviewMenuFormat: menuFormat && items.at(-1).getAttribute('aria-current') === 'location',
        reviewPresentation: open && !picker.open && !document.querySelector('select'),
      })));
    }, chapterThree);
    const evidence = {
      titleCard: !!titleChrome.body && title.opening.number === '第3章' && title.opening.title === chapterThree.title &&
        !captionProblems(titleCaption).length,
      headings: checks.every(check => !check.failures.some(failure => /heading/i.test(failure))),
      pen: !!titlePen.marker && checks.every(check => !check.failures.some(failure => /visible pen/i.test(failure))),
      emptyStart: !titleStart.body && checks.every(check => !check.failures.some(failure => /starts with visible/i.test(failure))),
      eraserProof: outline.length === chapterThree.scenes.length && outline.every(frame => frame.pixels >= 20),
      overviewEnclosures: overview.enclosureCount === 1 && checks.slice(0, -1).every(check => check.enclosureCount === 0),
      captionStyle: checks.every(check => !captionProblems(check.captionMetrics).length),
      captionSpeech: boardStops.every(stop => stop.text === stop.narration) &&
        chapterThree.openingCaptions.join('') === chapterThree.openingNarration,
      relationShape: checks.every(check => !!check.shape && !check.invalid),
      centering: checks.every(check => check.balance.pass),
      mirrored: checks.some(check => check.shape === 'comparison') && checks.filter(check => check.shape === 'comparison').every(check => !check.invalid),
      entities: checks.every(check => check.labelAttachments.every(label => label.offset <= 8 && label.gap <= 32) && !check.invalid),
      arrows: checks.every(check => Object.values(check.relationLengths).every(length => length >= 120) && check.edgeRun <= 150 && !check.invalid),
      spacing: checks.every(check => !check.invalid),
      assetOrigins: ['Open Peeps', 'Tabler'].every(library => roots.some(stroke => stroke.referenceLibrary === library)),
      entityColors: colors.pass,
      arrowheads: checks.every(check => check.arrowheads.every(head => head.pass)),
      smallCount: counts.length === 2 && counts.every(stop => !countedItemsProblems({
        count: 3, drawings: stop.view.rows.find(row => row.length === 3 && row.every(part => part.id.includes('-doc-') ||
          part.id.startsWith('reading-'))).map(part => part.id), labels: stop.view.rows.flat().flatMap(part =>
          part.strokes.flatMap(stroke => stroke.mark?.text ? [stroke.mark.text] : [])),
      }).length),
      ...navigation,
    };
    Object.assign(report, {approvals: evidence, colors, eraserFrames: outline,
      presentation: {opening: {number: title.opening.number, title: title.opening.title}, headingReference}});
    await writeFile(join(output, 'ch3-storyboard-checks.json'), JSON.stringify(report, null, 2) + '\n');
    verifyApprovals(new URL('approved.json', source), evidence, 'proof');
    report.approved = true;
    await writeFile(join(output, 'ch3-storyboard-checks.json'), JSON.stringify(report, null, 2) + '\n');
    await makeContactSheet(eraserProofs.map(png), output, join(output, 'ch3-erasers.png'));
  } else if (checks.some(check => check.invalid)) {
    process.exitCode = 1;
  }
} finally {
  await browser.close({silent: true});
}
