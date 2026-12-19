import {readFile, stat, writeFile} from 'node:fs/promises';
import {basename, join, relative} from 'node:path';
import {assertSingleSceneListTemplate, chapterPlayer, labels, sceneListPage} from './scene-list.cjs';

const fallbackTitle = '静止画の確認';
const escape = value => String(value).replace(/[&<>"']/gu, char =>
  ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[char]);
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

function chapterChoice({id, path, name, number = '', count, current = false}) {
  return `<li${count === undefined ? ' class="chapter-extra"' : ''}><a href="#${path}" data-chapter-option="${id}" data-number="${number}"${current ? ' aria-current="page"' : ''}><span class="chapter-badge" aria-hidden="true">${number}</span><span data-option-title>${escape(name)}</span>${count === undefined ? '' : ` <small>${count}枚</small>`}</a></li>`;
}

const overview = {id:'review-overview', path:'review-overview', name:'全体'};
const sourcesPage = {id:'review-sources', path:'review-sources', name:'出典'};
const optionList = chapters => [overview, ...chapters.map((chapter, i) =>
  ({...chapter, path:'chapter/' + chapter.id, count:chapter.pages.length, current:i === 0})), sourcesPage]
  .map(chapterChoice).join('');
const sourceLink = (source, text) => source.url ? `<a href="${escape(source.url)}">${escape(text)}</a>` : escape(text);
const sourceLabel = ({label, year}) => year ? `${label} (${year})` : label;
const partName = (part, index) => part.title || `場面 ${index + 1}`;
const stillFigure = (page, title, number, sources) => `<figure><a href="${pathLink(page.file)}" data-still><img src="${pathLink(page.file)}" width="1920" height="1080" loading="lazy" alt="${escape(title)}" data-sha256="${page.digest}"></a><figcaption><h3 class="section-heading"><span class="number">${number}</span> <span class="section-title">${escape(title)}</span></h3><ol class="still-lines">${page.spoken.map(line => `<li>${escape(line)}</li>`).join('')}</ol>${page.sources.length ? `<ul class="sources still-sources">${page.sources.map(id => {
  const source = sources.find(source => source.id === id);
  return `<li>${sourceLink(source, sourceLabel(source))}</li>`;
}).join('')}</ul>` : ''}</figcaption></figure>`;

function auxiliarySections({chapters, sources}) {
  const recaps = chapters.map(({id, number, name, hero, recap, tags, pages}) =>
    `<a href="#chapter/${id}"><figure><img src="${pathLink(hero.file)}" width="1920" height="1080" loading="lazy" alt=""><figcaption><h3><span class="number">${number}</span>${escape(name)}</h3><p>${escape(recap)}</p><p class="point">${pages.length}枚</p>${tags.length ? `<ul class="sources">${tags.map(tag => `<li>${escape(tag)}</li>`).join('')}</ul>` : ''}</figcaption></figure></a>`).join('');
  const rows = sources.map(source =>
    `<tr><td>${escape(source.label)}</td><td>${escape(source.publisher || '—')}</td><td>${escape(source.year || '—')}</td><td>${escape(source.tested || '—')}</td><td>${escape(source.result || '—')}</td><td class="evidence-uses">${source.uses.map(use => `<a href="${use.url}">第${use.chapter}章 ${use.page}枚目</a>`).join(' ')}</td><td>${source.url ? sourceLink(source, '原文') : '—'}</td></tr>`).join('');
  return `<section id="${overview.path}" data-chapter="${overview.id}" hidden><h2>${overview.name}</h2><div class="chapter-recaps">${recaps}</div></section>
<section id="${sourcesPage.path}" data-chapter="${sourcesPage.id}" hidden><h2>${sourcesPage.name}</h2><div class="evidence-wrap"><table class="evidence-table"><thead><tr>${['手法', '著者または組織', '年', '比較の条件', '結果', '使用箇所', '原文'].map(title => `<th scope="col">${title}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div></section>`;
}

function chapterContent(chapter, {plan}, sources, index) {
  const stills = chapter.pages.map((page, i) => {
    const title = partName(plan[i], i);
    return `<article id="${page.url.slice(1)}">${stillFigure(page, title, chapter.number + '-' + (i + 1), sources)}</article>`;
  }).join('');
  return `<section data-chapter="${chapter.id}" id="chapter/${chapter.id}"${index ? ' hidden' : ''}><h2><span class="number">第${chapter.number}章</span> ${escape(chapter.name)}</h2><p class="point">${escape(chapter.recap)}</p>${chapterPlayer(chapter.name, chapter.videos, labels.ja)}<div class="stills section-stills">${stills}</div></section>`;
}

function chapterMenu(chapter, {plan}, index) {
  const links = chapter.pages.map((page, i) => {
    const cue = plan[i].lines[0];
    const start = chapter.videos[0]?.starts[i] ?? '';
    return `<li><a href="${page.url}" data-scope="scene" data-start="${start}" data-cue="${escape(cue)}"${i ? '' : ' aria-current="location"'}><span class="scene-marker" aria-hidden="true"></span><span>${escape(partName(plan[i], i))}</span></a></li>`;
  }).join('');
  return `<div data-toc-chapter="${chapter.id}"${index ? ' hidden' : ''}><h2>${chapter.number}. ${escape(chapter.name)}</h2><ol>${links}</ol></div>`;
}

export function checkReviewHtml(html, model, panels) {
  assertSingleSceneListTemplate();
  const menu = html.match(/<ol class="chapter-options" id="chapter-options">([^]*?)<\/ol>/u)?.[1];
  if (!html.includes('aria-controls="chapter-options"') || !menu?.includes('data-chapter-option="review-overview"') ||
      !menu.includes('data-chapter-option="review-sources"')) throw new Error('The review dropdown requires overview and sources');
  if (menu !== optionList(model.chapters)) throw new Error('The review dropdown must list chapters in order with full titles and still counts');
  if (!html.includes('<h1>' + escape(model.title) + '</h1>') || !html.includes('<title>' + escape(model.title) + '</title>')) {
    throw new Error('The review title does not match the configured project title');
  }
  if (!html.includes('id="toc"') || !html.includes('<dialog class="viewer"') ||
      !html.includes('id="previous"') || !html.includes('id="next"')) throw new Error('The review needs a contents sidebar and still viewer');
  const chapters = [...html.matchAll(/<section data-chapter="([^"]+)" id="chapter\/[^"]+"([^>]*)>([^]*?)<\/section>/gu)];
  if (chapters.length !== model.chapters.length) throw new Error('The review must contain every chapter');
  for (const [index, chapter] of model.chapters.entries()) {
    const [, id, visibility, content] = chapters[index];
    if (id !== chapter.id || Boolean(visibility.includes('hidden')) !== Boolean(index) ||
        !html.includes(chapterMenu(chapter, panels[index], index))) throw new Error('The review sidebar must match the active chapter and sections');
    const player = content.split('<article')[0];
    if (chapter.videos.length) {
      for (const feature of ['player','play','seek','position','speed','rate','volume','fullscreen']) {
        if (!new RegExp(`<[^>]+\\bdata-${feature}(?:[\\s=>])`, 'u').test(player)) throw new Error('The chapter player is missing ' + feature);
      }
      if (chapter.videos.length > 1 && (!player.includes('data-tracks') ||
          chapter.videos.some(track => !player.includes(`data-track="${track.name}"`)))) {
        throw new Error('The chapter player is missing its voice switch');
      }
    } else if (player.includes('<video')) throw new Error('A stills-only review cannot include a player');
    if (!content.includes('<div class="stills section-stills"><article')) throw new Error('Review stills need the shared section grid');
    const articles = [...content.matchAll(/<article id="([^"]+)">([^]*?)<\/article>/gu)];
    if (articles.length !== chapter.pages.length || chapter.pages.some((page, i) =>
      articles[i][1] !== page.url.slice(1) || articles[i][2] !== stillFigure(page, partName(panels[index].plan[i], i),
        chapter.number + '-' + (i + 1), model.sources))) {
      throw new Error('Review stills, narration and sources must appear under the matching section');
    }
  }
  const notes = panels.flatMap(panel => panel.images.flatMap(({part}) =>
    part.structure && !model.chapters.some(chapter => chapter.pages.some(page => page.spoken.includes(part.structure)))
      ? [part.structure] : []));
  if (notes.some(note => html.includes(escape(note)))) throw new Error('Author-only notes reached the review');
}

export async function renderExplainerReview(panels, settings, localHref, videos) {
  const model = buildReviewModel(panels, settings, localHref, videos);
  const first = model.chapters[0];
  const html = sceneListPage({title:escape(model.title), showLanguage:false,
    firstChapterNumber:first.number, firstChapterTitle:escape(first.name), options:optionList(model.chapters),
    contents:model.chapters.map((chapter, i) => chapterMenu(chapter, panels[i], i)).join(''),
    panels:model.chapters.map((chapter, i) => chapterContent(chapter, panels[i], model.sources, i)).join('\n') + auxiliarySections(model)});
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
    for (const [suffix, name] of [['', 'female'], ['-male', 'male']]) {
      for (const directory of ['out/video', 'video']) {
        const file = join(project, directory, 'ch' + chapter.number + suffix + '.mp4');
        if (await stat(file).then(value => value.isFile(), () => false)) {
          const timing = await readFile(file + '.narration.json', 'utf8').then(JSON.parse);
          const cues = timing.fps > 0 && timing.cues?.map(({id, start, end}) =>
            ({id, start:start / timing.fps, end:end / timing.fps}));
          if (!cues?.length || cues.some(({start, end}) => !Number.isFinite(start) || start < 0 || !(end > start))) {
            throw new Error('Video needs valid narration timing: ' + basename(file));
          }
          const byId = new Map(cues.map(cue => [cue.id, cue.start]));
          const starts = plan.map(part => byId.get(part.lines[0]));
          if (starts.some((value, index) => !Number.isFinite(value) || (index && !(value > starts[index - 1])))) {
            throw new Error('Video needs a recorded start for every section: ' + basename(file));
          }
          const pending = timing?.audioQuality?.unverified?.length;
          tracks.push({name, ...(pending ? {label:labels.ja[name] + '（読み未確認 ' + pending + '件）'} : {}),
            src:pathLink(relative(review, file)), starts, cues});
          break;
        }
      }
    }
    return [chapter.id, tracks];
  })));
  await writeFile(join(review, 'index.html'), await renderExplainerReview(panels, settings, localHref, videos));
}
