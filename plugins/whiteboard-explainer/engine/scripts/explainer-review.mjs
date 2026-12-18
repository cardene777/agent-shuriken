import {readFile, stat, writeFile} from 'node:fs/promises';
import {basename, join, relative} from 'node:path';

const template = new URL('./explainer-review.html', import.meta.url);
const fallbackTitle = '静止画の確認';
const escape = value => String(value).replace(/[&<>"']/gu, char =>
  ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[char]);
const asJson = value => JSON.stringify(value).replace(/</gu, '\\u003c');
const pathLink = path => path.split('/').map(encodeURIComponent).join('/');
const yearIn = name => name?.match(/(?:19|20)[0-9]{2}/u)?.[0];
const clean = value => typeof value === 'string' ? value.trim() : '';
const firstContent = pages => pages.length > 1 ? 2 : 1;

function checkPanels(panels) {
  const files = new Set();
  const chapters = new Set();
  for (const {chapter, lines, plan, images} of panels) {
    if (!/^[a-z0-9-]+$/u.test(chapter.id) || chapters.has(chapter.id)) throw new Error('Invalid or repeated review chapter');
    chapters.add(chapter.id);
    if (images.length !== plan.length) throw new Error(chapter.id + ': still count differs from the plan');
    if (JSON.stringify(plan.flatMap(part => part.lines)) !== JSON.stringify(lines.map(line => line.id))) {
      throw new Error(chapter.id + ': narration order differs from the script');
    }
    const spoken = new Map(lines.map(line => [line.id, line.text]));
    images.forEach((image, i) => {
      if (image.file !== 'ch' + chapter.number + '-free-drawing/part-' + (i + 1) + '.svg' ||
          !/^[a-f0-9]{64}$/u.test(image.digest) || files.has(image.file)) {
        throw new Error(chapter.id + ': missing, invalid or repeated review image');
      }
      files.add(image.file);
      if (!plan[i].lines.length || JSON.stringify(image.part.lines) !== JSON.stringify(plan[i].lines) ||
          JSON.stringify(image.spoken) !== JSON.stringify(plan[i].lines.map(id => spoken.get(id)))) {
        throw new Error(chapter.id + ': narration differs on page ' + (i + 1));
      }
    });
  }
}

export function buildReviewModel(panels, settings = {}, localHref = () => null, videos = {}) {
  checkPanels(panels);
  const title = clean(settings.title) || fallbackTitle;
  if (panels.length > 1 && title === panels.map(panel => panel.chapter.title).join(' / ') ||
      panels.filter(panel => title.includes(panel.chapter.title)).length > 1 && /\s[/／]\s/u.test(title)) {
    throw new Error('Set one review title instead of joining chapter titles');
  }
  const evidence = new Map();
  for (const {chapter} of panels) for (const entry of chapter.evidence ?? []) evidence.set(entry.source, entry);
  const sources = new Map();
  for (const {chapter} of panels) for (const source of chapter.sources) {
    if (sources.has(source.id)) continue;
    const checked = evidence.get(source.id) ?? {};
    const details = settings.sources?.[source.id] ?? {};
    const label = clean(details.label) || checked.name || source.shortName || source.name || basename(source.file);
    const year = clean(details.year) || String(checked.year ?? yearIn(source.name) ?? '');
    const url = source.url && /^https?:\/\//u.test(source.url) ? source.url : source.file ? localHref(source.file) : null;
    sources.set(source.id, {id:source.id, label, year, url, publisher:clean(details.publisher) || checked.publisher || '',
      tested:clean(details.tested) || checked.tested || '', result:clean(details.result) || checked.result || '', uses:[]});
  }
  const chapters = panels.map(({chapter, images}) => {
    const config = settings.chapters?.[chapter.id] ?? {};
    const pages = images.map(({file, part, spoken, digest}, i) => {
      const url = '#chapter/' + chapter.id + '/' + (i + 1);
      const ids = [...new Set(part.sources ?? [])];
      for (const id of ids) {
        if (!sources.has(id)) throw new Error('Unknown review source: ' + id);
        sources.get(id).uses.push({chapter:chapter.number, page:i + 1, url});
      }
      return {file, digest, spoken, sources:ids, url};
    });
    const closing = pages.at(-1).spoken;
    const recap = clean(config.summary) || closing[(config.recap ?? 1) - 1]?.replace(/^まとめると、/u, '');
    const hero = pages[(config.representative ?? firstContent(pages)) - 1];
    if (!recap || !hero) throw new Error('Select an existing recap sentence and representative image');
    return {id:chapter.id, number:chapter.number, name:chapter.title,
      pages, recap, hero:{file:hero.file, digest:hero.digest},
      tags:config.tags ?? [...new Set((chapter.evidence ?? []).map(entry => entry.name))], videos:videos[chapter.id] ?? []};
  });
  return {title, chapters, sources:[...sources.values()].filter(source => source.uses.length)};
}

function chapterChoice(chapter) {
  return `<li><a href="${chapter.pages[0].url}" data-review-destination="chapter/${chapter.id}"><span>${chapter.number} ${escape(chapter.name)}</span><span class="navigation-count">${chapter.pages.length}枚</span><span class="navigation-selection" aria-hidden="true">✓</span></a></li>`;
}

export function checkReviewHtml(html, model, panels) {
  const menu = html.match(/<nav[^>]* id="review-navigation"[^>]*>([^]*?)<\/nav>/u)?.[1];
  const payload = html.match(/<script type="application\/json" id="review-data">([^]*?)<\/script>/u)?.[1];
  if (!html.includes('aria-expanded="false" aria-controls="review-navigation"') ||
      !menu?.includes('data-review-destination="overview"') || !menu.includes('data-review-destination="sources"')) {
    throw new Error('The review dropdown requires a trigger and overview and sources choices');
  }
  if (!menu.includes(model.chapters.map(chapterChoice).join(''))) {
    throw new Error('The review dropdown must list chapters in order with full titles and still counts');
  }
  if (!html.includes('<h1>' + escape(model.title) + '</h1>') || !html.includes('<title>' + escape(model.title) + '</title>')) {
    throw new Error('The review title does not match the configured project title');
  }
  const data = payload ? JSON.parse(payload) : {};
  if (data.chapters?.flatMap(chapter => chapter.pages).some(page =>
    Object.keys(page).some(key => !['file','digest','spoken','sources','url'].includes(key)))) {
    throw new Error('Author-only page notes reached the review');
  }
  const notes = panels.flatMap(panel => panel.images.flatMap(({part}) =>
    part.structure && !model.chapters.some(chapter => chapter.pages.some(page => page.spoken.includes(part.structure)))
      ? [part.structure] : []));
  if (notes.some(note => html.includes(escape(note)) || payload?.includes(asJson(note).slice(1, -1)))) {
    throw new Error('Author-only notes reached the review');
  }
  if (JSON.stringify(data) !== JSON.stringify(model)) throw new Error('Review data differs from the verified images and narration');
}

export async function renderExplainerReview(panels, settings, localHref, videos) {
  const model = buildReviewModel(panels, settings, localHref, videos);
  const navigation = model.chapters.map(chapterChoice).join('');
  const html = (await readFile(template, 'utf8')).replace(/%%(TITLE|NAV|DATA)%%/gu, (_, key) =>
    ({TITLE:escape(model.title), NAV:navigation, DATA:asJson(model)})[key]);
  checkReviewHtml(html, model, panels);
  return html;
}

export async function writeExplainerReview(project, intake, panels) {
  const review = join(project, 'review');
  const settings = intake.review ?? {};
  const sourceRoot = intake.localReference ?? intake.source;
  const localHref = file => sourceRoot ? pathLink(relative(review, join(sourceRoot, file))) : null;
  const videos = Object.fromEntries(await Promise.all(panels.map(async ({chapter, plan}) => {
    const tracks = [];
    for (const [suffix, label] of [['', '女性'], ['-male', '男性']]) {
      for (const directory of ['out/video', 'video']) {
        const file = join(project, directory, 'ch' + chapter.number + suffix + '.mp4');
        if (await stat(file).then(value => value.isFile(), () => false)) {
          const timing = await readFile(file + '.narration.json', 'utf8').then(JSON.parse, () => null);
          const cues = new Map(timing?.cues?.map(cue => [cue.id, cue.start]));
          const pageStarts = timing?.fps > 0 ? plan.map(part => cues.get(part.lines[0]) / timing.fps) : [];
          const starts = pageStarts.every((value, index) =>
            Number.isFinite(value) && value >= 0 && (!index || value > pageStarts[index - 1])) ? pageStarts : [];
          const pending = timing?.audioQuality?.unverified?.length;
          tracks.push({label: pending ? label + '（読み未確認 ' + pending + '件）' : label,
            src:pathLink(relative(review, file)), starts});
          break;
        }
      }
    }
    return [chapter.id, tracks];
  })));
  await writeFile(join(review, 'index.html'), await renderExplainerReview(panels, settings, localHref, videos));
}
