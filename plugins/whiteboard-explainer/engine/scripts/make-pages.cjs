const {existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmdirSync, statSync, writeFileSync} = require('node:fs');
const {join, resolve} = require('node:path');
const {readStory, captionId, selectStory, chapterVideoName} = require('./story.cjs');
const {escape} = require('./make-page.cjs');
const {compositionRevision, sceneHashes} = require('./scene-hashes.cjs');
const {chapterNumber, FPS, headingText, sceneBoard, sceneNumber} = require('./board-model.cjs');
const {authoredLines, withAuthoredChapter} = require('./authored-chapter.cjs');
const {isVoiceName, voiceHome} = require('./narration.cjs');

const folder = process.env.WHITEBOARD_REVIEW_DIR ? resolve(process.env.WHITEBOARD_REVIEW_DIR) : join(__dirname, '..', 'out', 'review');
const stillsDir = join(folder, 'stills');
const manifest = join(stillsDir, 'scene-hashes.json');
const stillPath = (scene, index) => 'stills/' + captionId(scene, index) + '.png';
const reviewId = (scene, index) => scene.approvedStills ? scene.captions[index].id : captionId(scene, index);
const reviewStill = (scene, index) => scene.approvedStills
  ? scene.approvedStills + '/' + reviewId(scene, index) + '.png' : stillPath(scene, index);
const hasStills = scene => scene.captions.every((_, index) => existsSync(join(folder, reviewStill(scene, index))));
const chapterVideo = (story, index) => {
  const src = '../video/' + chapterVideoName(story, index);
  return statSync(join(folder, src), {throwIfNoEntry: false})?.isFile() ? src : '';
};
const voiceReport = src => src && existsSync(join(folder, src + '.narration.json'))
  ? JSON.parse(readFileSync(join(folder, src + '.narration.json'), 'utf8')) : null;
const playbackCues = report => report?.fps > 0 ? report.cues.map(({id, start, end}) =>
  ({id, start: start / report.fps, end: end / report.fps})) : [];

function localTrackCredit(name) {
  const profile = join(voiceHome(), name, 'voice.json');
  if (!existsSync(profile)) return;
  const {reviewCredit} = JSON.parse(readFileSync(profile, 'utf8'));
  if (reviewCredit && typeof reviewCredit.label === 'string' && reviewCredit.label.trim() &&
      typeof reviewCredit.url === 'string' && URL.canParse(reviewCredit.url) &&
      new URL(reviewCredit.url).protocol === 'https:') return reviewCredit;
}

function localTracks(chapter) {
  const {video, report} = chapter;
  if (!video || !report?.cues?.length) return [];
  const prefix = video.slice('../video/'.length, -'.mp4'.length) + '-';
  const files = readdirSync(join(folder, '../video'), {withFileTypes: true});
  return files.filter(file => (file.isFile() || file.isSymbolicLink()) &&
    file.name.startsWith(prefix) && file.name.endsWith('.mp4')).sort((a, b) => a.name.localeCompare(b.name))
    .flatMap(file => {
      const name = file.name.slice(prefix.length, -'.mp4'.length);
      const src = '../video/' + file.name;
      if (!isVoiceName(name) || name === 'female' || !existsSync(join(folder, src))) return [];
      const alternative = voiceReport(src);
      if (alternative?.voice !== name || !(alternative.fps > 0) || alternative.cues?.length !== report.cues.length ||
          !report.cues.every(({id}, index) => alternative.cues[index].id === id &&
            typeof report.clips?.[id]?.text === 'string' && alternative.clips?.[id]?.text === report.clips[id].text)) return [];
      const cues = playbackCues(alternative);
      return cues.every(({start, end}, index) => Number.isFinite(start) && Number.isFinite(end) &&
        start >= (cues[index - 1]?.end ?? 0) && end > start) ? [{name, src, cues, credit: localTrackCredit(name)}] : [];
    });
}
const labels = {
  en: {chapter: 'Chapter', language: 'Language',
    toc: 'Contents', paper: 'Paper', implementation: 'Implementation', previous: 'Previous', next: 'Next', close: 'Close', play: 'Play', pause: 'Pause', seek: 'Position',
    speed: 'Playback speed', volume: 'Volume', fullscreen: 'Full screen', exitFullscreen: 'Exit full screen',
    voice: 'Narration', female: 'Female', male: 'Male'},
  ja: {chapter: '\u7ae0', language: '\u8a00\u8a9e',
    toc: '\u76ee\u6b21', paper: '\u8ad6\u6587', implementation: '\u5b9f\u88c5',
    previous: '\u524d\u3078', next: '\u6b21\u3078', close: '\u9589\u3058\u308b',
    play: '\u518d\u751f', pause: '\u4e00\u6642\u505c\u6b62', seek: '\u518d\u751f\u4f4d\u7f6e',
    speed: '\u518d\u751f\u901f\u5ea6', volume: '\u97f3\u91cf',
    fullscreen: '\u5168\u753b\u9762', exitFullscreen: '\u5168\u753b\u9762\u3092\u7d42\u4e86',
    voice: '\u8aad\u307f\u4e0a\u3052\u97f3\u58f0', female: '\u5973\u6027', male: '\u7537\u6027'},
};
const template = readFileSync(join(__dirname, '..', 'templates', 'scene-list.html'), 'utf8');
const heading = value => escape(headingText(value));
const timestamp = frame => {
  const seconds = Math.floor(frame / FPS);
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
};

function withReviewLock(publish) {
  const lock = join(folder, '.publishing');
  try {
    mkdirSync(lock);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    throw new Error('Another command is updating out/review. Run this command again after it finishes.');
  }
  try {
    return publish();
  } finally {
    rmdirSync(lock);
  }
}

function writeReviewFile(file, content) {
  const pending = file + '.' + process.pid + '.tmp';
  writeFileSync(pending, content);
  renameSync(pending, file);
}

function readManifest() {
  return existsSync(manifest) ? JSON.parse(readFileSync(manifest, 'utf8')) : {};
}

function reviewChapterPages(html, chapters) {
  const sections = [...html.matchAll(/<section data-chapter="[^"]+"[^>]*>/g)].map(([section]) => section);
  return sections.length === chapters && sections.filter(section => !/\shidden(?:[ >])/.test(section)).length === 1 &&
    !html.includes('data-scope="all"') && !html.includes('value="all"');
}

function reviewMenuFormat(html, story) {
  const menu = html.match(/<nav id="toc"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
  const panels = [...html.matchAll(/<section data-chapter="([^"]+)" id="chapter-[^"]+"( hidden)?>([\s\S]*?)<\/section>/g)];
  const groups = [...(menu ?? '').matchAll(/<div data-toc-chapter="([^"]+)"( hidden)?><h2>([^<]*)<\/h2><ol>([\s\S]*?)<\/ol><\/div>/g)];
  if (!panels.length || groups.length !== panels.length || groups.map(g => g[0]).join('') !== menu) return false;
  return panels.every(([, id, hidden, panel], position) => {
    const i = story.chapters.findIndex(chapter => chapter.id === id);
    if (i < 0) return false;
    const [, groupId, groupHidden, title, list] = groups[position];
    const chapter = story.chapters[i];
    if (groupId !== id || groupHidden !== hidden || title !== (i + 1) + '. ' + heading(chapter.title)) return false;
    const sceneIds = [...panel.matchAll(/<article id="scene-([^"]+)"/g)].map(match => match[1]);
    const rows = [...list.matchAll(/<li><a href="#scene-([^"]+)" data-scope="scene"[^>]*><span class="scene-marker" aria-hidden="true"><\/span><span>([^<]*)<\/span><\/a><\/li>/g)];
    return rows.map(row => row[0]).join('') === list && rows.length === sceneIds.length &&
      rows.every(([, sceneId, text], j) => {
        const scene = chapter.scenes.find(item => item.id === sceneId);
        return scene && sceneIds[j] === sceneId && text === heading(scene.title);
      });
  });
}

function reviewPresentation(html) {
  return /<details class="chapter-picker" id="chapter">\s*<summary aria-label="[^"]+" aria-controls="chapter-options">/.test(html) &&
    /<div class="language-switch" role="group" aria-label="[^"]+">/.test(html) &&
    [...html.matchAll(/<button type="button" data-language="(ja|en)" lang="\1" aria-pressed="(true|false)">/g)].length === 2 &&
    !/<footer\b|data-label="review"|<select id="(?:chapter|language)"/.test(html);
}

function reviewPageEvidence(html, story) {
  return {reviewChapterPages: reviewChapterPages(html, story.chapters.length),
    reviewMenuFormat: reviewMenuFormat(html, story), reviewPresentation: reviewPresentation(html)};
}

function finishedUnitArtwork(directory, chapter) {
  const folder = `ch${chapter.number}-unit-board`;
  const evidence = join(directory, folder, 'checks.json');
  if (!existsSync(evidence)) return null;
  const proof = JSON.parse(readFileSync(evidence, 'utf8'));
  if (!proof.approved || proof.plan?.chapter !== chapter.id || !proof.evidence?.finishedUnitPages) return null;
  return {folder, stops: new Map(proof.plan.stops.map(stop => [stop.id, stop]))};
}

function chapterBoardLink(directory, chapter, lang) {
  const freeDrawing = `ch${chapter.number}-free-drawing.html`;
  if (chapter.report?.freeDrawing && existsSync(join(directory, freeDrawing))) {
    const label = lang === 'ja' ? '説明ごとの白板を見る' : 'View the drawings by explanation';
    return `<p class="board-review"><a href="${freeDrawing}">${label}</a></p>`;
  }
  const filename = `ch${chapter.number}-board.html`;
  if (chapter.unitArtwork && existsSync(join(directory, filename))) {
    const label = lang === 'ja' ? '説明ごとの白板を見る' : 'View the teaching pages';
    return `<p class="board-review"><a href="${filename}">${label}</a></p>`;
  }
  const evidence = join(directory, `ch${chapter.number}-board`, 'checks.json');
  if (!existsSync(join(directory, filename)) || !existsSync(evidence)) return '';
  const report = JSON.parse(readFileSync(evidence, 'utf8'));
  if (!report.approved || report.plan?.chapter !== chapter.id || !report.evidence?.handDrawnArrows) return '';
  const label = lang === 'ja' ? '一枚の白板を見る' : 'View the chapter board';
  return `<p class="board-review"><a href="${filename}">${label}</a></p>`;
}

function retainedReviewLines(chapter) {
  const unit = chapter.report?.retainedBoard?.recaps;
  const proof = join(folder, `ch${chapter.number}${unit ? '-unit' : ''}-board`, 'checks.json');
  if (!existsSync(proof)) throw new Error(chapter.id + ': missing retained board proof');
  const {approved, plan} = JSON.parse(readFileSync(proof, 'utf8'));
  if (!approved || plan.chapter !== chapter.id) throw new Error(chapter.id + ': retained board is unverified');
  return plan.stops;
}

function linkBoardReviews(directory, story) {
  const file = join(directory, 'index.html');
  const before = readFileSync(file, 'utf8').replace(/<p class="board-review">[^<]*<a[^>]*>[^<]*<\/a><\/p>/g, '');
  const byId = new Map(story.chapters.map((chapter, i) => [chapter.id, {...chapter, number: i + 1}]));
  const added = new Set();
  const html = before.replace(/(<section data-chapter="([^"]+)"[^>]*>[\s\S]*?<\/h2>)/g, (header, opening, id) => {
    const chapter = byId.get(id);
    const link = chapter && chapterBoardLink(directory, chapter, story.lang);
    if (!link) throw new Error(id + ': missing approved board review');
    added.add(id);
    return opening + link;
  });
  if (added.size !== byId.size || Object.values(reviewPageEvidence(html, story)).some(pass => !pass)) {
    throw new Error('Board links must preserve chapter navigation and its scene list');
  }
  writeReviewFile(file, html);
}

function writeSceneList(story, requireNarration = false) {
  story = withAuthoredChapter(story);
  const proof = readManifest();
  if (proof['@composition']) {
    if (proof['@composition'] !== compositionRevision()) {
      throw new Error('Shared composition changed. Run npm run stills to audit all chapters again.');
    }
    for (const [index, chapter] of story.chapters.entries()) {
      if (chapter.scenes.some(scene => proof[scene.id]) && !existsSync(join(folder, `ch${index + 1}-contact.png`))) {
        throw new Error(chapter.id + ': missing composition contact sheet');
      }
    }
  }
  const chapters = story.chapters.map((chapter, i) => ({
    ...chapter, number: i + 1, video: chapterVideo(story, i),
    scenes: chapter.scenes.map((scene, j) => ({...scene, approvedStills: chapter.approvedStills,
      number: sceneNumber(i + 1, j + 1)})).filter(hasStills),
  })).map(chapter => ({...chapter, unitArtwork: finishedUnitArtwork(folder, chapter), report: voiceReport(chapter.video)}));
  if (requireNarration) {
    const {narrationLines} = require('./narration.cjs');
    for (const chapter of chapters) {
      const original = story.chapters[chapter.number - 1];
      const report = chapter.report;
      const expected = report?.retainedBoard ? retainedReviewLines(chapter) :
        original.approvedStills ? authoredLines(original) : narrationLines(story, original);
      if (!chapter.video || report?.voice !== 'female' || !(report.fps > 0) ||
        JSON.stringify(report.cues?.map(cue => cue.id)) !== JSON.stringify(expected.map(line => line.id)) ||
        !expected.every(line => report.clips?.[line.id]?.text === line.text)) {
        throw new Error(chapter.id + ': the video must match the verified narration and cue IDs');
      }
    }
    console.log('Review narration verified for ' + chapters.length + ' chapters');
  }
  const visible = chapters.filter(chapter => chapter.scenes.length || chapter.video);
  if (!visible.length) throw new Error('Render stills or a chapter video before building the scene list.');
  const lang = story.lang ?? 'en';
  const ui = labels[lang];
  const sentence = value => escape(lang === 'ja' && !value.trimEnd().endsWith('\u3002')
    ? value.trimEnd().replace(/[.!?\uff01\uff1f]$/u, '') + '\u3002' : value);
  const point = value => value ? '<p class="point">' + sentence(value) + '</p>' : '';
  const numbered = (number, title) => '<span class="number">' + number + '</span> ' + heading(title);
  const chapterPlayer = chapter => {
    if (!chapter.video) return '';
    const cues = playbackCues(chapter.report);
    const variants = localTracks(chapter);
    const tracks = variants.length ? '<div class="track-switch" role="group" data-tracks aria-label="' + ui.voice + '">' +
      [{name: 'female', src: chapter.video, cues}, ...variants].map(({name, src, cues}, i) =>
        '<button type="button" data-track="' + name + '" data-source="' + escape(src) + '" data-cues="' +
        escape(JSON.stringify(cues)) + '" aria-pressed="' + !i + '"' + (!i ? ' aria-keyshortcuts="V"' : '') +
        (name === 'female' || name === 'male' ? ' data-label="' + name + '"' : '') +
        '>' + escape(name === 'female' || name === 'male' ? ui[name] : name) + '</button>').join('') + '</div>' +
      variants.flatMap(({credit}) => credit ? ['<a class="track-credit" href="' + escape(credit.url) +
        '">' + escape(credit.label) + '</a>'] : []).join('') : '';
    const video = '<video playsinline preload="metadata" width="1920" height="1080" data-cues="' +
      escape(JSON.stringify(cues)) + '" src="' + escape(chapter.video) + '"></video>';
    const button = (action, label, icon) => '<button type="button" data-' + action + ' aria-label="' +
      ui[label] + '" title="' + ui[label] + '">' + icon + '</button>';
    return '<div class="chapter-player" tabindex="0" data-player aria-label="' +
      escape(chapter.title) + '"><div class="video-stage">' + video +
      '</div><div class="playback">' + button('play', 'play', '&#9654;') +
      '<input data-seek type="range" min="0" max="0" step="any" aria-label="' + ui.seek + '">' +
      '<output data-position></output><details class="speed-picker" data-speed><summary aria-label="' + ui.speed +
      ' 1×"><span data-speed-value>1×</span><svg class="chevron" viewBox="0 0 20 20" fill="none" aria-hidden="true">' +
      '<path d="m5 8 5 5 5-5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' +
      '</svg></summary><ol class="speed-options">' +
      [.5, .75, 1, 1.25, 1.5, 2].map(speed => '<li><button type="button" data-rate="' + speed +
        '" aria-pressed="' + (speed === 1) + '">' + speed + '×</button></li>').join('') +
      '</ol></details><input data-volume type="range" min="0" max="1" step=".01" value="1" aria-label="' + ui.volume +
      '" title="' + ui.volume + '">' + tracks + button('fullscreen', 'fullscreen', '&#x26F6;') + '</div></div>';
  };
  const options = visible.map(({id, number, title}, i) =>
    '<li><a href="#chapter-' + id + '" data-chapter-option="' + id + '" data-number="' + number + '"' +
    (i ? '' : ' aria-current="page"') + '><span class="chapter-badge" aria-hidden="true">' + number +
    '</span><span data-option-title>' + heading(title) + '</span></a></li>').join('');
  const cueStart = (scene, report) => {
    const frame = report?.cues?.find(cue => cue.id === reviewId(scene, 0))?.start;
    return Number.isFinite(frame) && report.fps > 0 ? frame / report.fps : '';
  };
  const contents = visible.map(({id, number, title, scenes, report}, i) =>
    '<div data-toc-chapter="' + id + '"' + (i ? ' hidden' : '') + '><h2>' + number + '. ' + heading(title) +
    '</h2><ol>' + scenes.map((scene, j) => '<li><a href="#scene-' + scene.id + '" data-scope="scene"' +
      ' data-start="' + cueStart(scene, report) + '" data-cue="' + escape(reviewId(scene, 0)) + '"' +
      (j ? '' : ' aria-current="location"') + '><span class="scene-marker" aria-hidden="true"></span><span>' +
      heading(scene.title) + '</span></a></li>').join('') + '</ol></div>').join('');
  const sourceLinks = sources => sources?.length ? '<ul class="sources">' + sources.map(source => {
    const credit = source.kind === 'paper' ? source.authors : source.detail;
    const details = [source.name, credit, source.venue, source.year].filter(Boolean).join(' ');
    return '<li><a href="' + escape(source.url) + '"><span class="source-kind" data-label="' + source.kind + '">' +
      (ui[source.kind] ?? ui.implementation) + '</span> ' + escape(details) + '</a></li>';
  }).join('') + '</ul>' : '';
  const scenePanel = (scene, {report, number, unitArtwork}) => {
    const timeline = sceneBoard(scene.id)?.timeline;
    const starts = scene.captions.map((_, i) => {
      const id = reviewId(scene, i);
      return report?.cues.find(cue => cue.id === id)?.start ?? timeline?.slides.find(slide => slide.id === id)?.start ?? 0;
    });
    const retained = report?.retainedBoard;
    const stills = scene.captions.flatMap((caption, index) => {
      const id = reviewId(scene, index);
      if (report?.freeDrawing?.proof === 'ch3-free-motion') {
        const file = report.freeDrawing.proof + '/' + id + '.png';
        if (!existsSync(join(folder, file))) throw new Error('Missing free-drawing still: ' + file);
        return '<figure><a href="' + file + '" data-still><img src="' + file + '" width="1920" height="1080" loading="lazy" alt="' +
          escape(caption.text) + '"></a><figcaption><p>' + escape(caption.text) + '</p></figcaption></figure>';
      }
      const unitStop = unitArtwork?.stops.get(id);
      if (unitStop) {
        const file = `${unitArtwork.folder}/${id}.png`;
        if (!existsSync(join(folder, file))) throw new Error('Missing approved teaching still: ' + file);
        return '<figure><a href="' + file + '" data-still><img src="' + file + '" width="1920" height="1080" loading="lazy" alt="' +
          escape(unitStop.text) + '"></a><figcaption><p>' + escape(unitStop.text) + '</p></figcaption></figure>';
      }
      if (retained) return report.cues.filter(cue => cue.id === id || cue.id.startsWith(id + '-part-')).map(cue => {
        const file = `ch${number}-board/${cue.id}.png`;
        return '<figure><a href="' + file + '" data-still><img src="' + file + '" alt="' +
          escape(report.clips[cue.id].text) + '" width="1920" height="1080" loading="lazy"></a><figcaption><h4>' +
          timestamp((cue.start - starts[0]) / report.fps * FPS) + '</h4><p>' +
          escape(report.clips[cue.id].text) + '</p></figcaption></figure>';
      });
      const approved = 'ch2-storyboard/' + id + '.png';
      const file = report?.storyboard?.views?.some(view => view.id === id) && existsSync(join(folder, approved))
        ? approved : reviewStill(scene, index);
      const time = timestamp(starts[index] - starts[0]);
      return '<figure><a href="' + file + '" data-still><img src="' + file + '" alt="' + heading(caption.label) +
        '" width="1920" height="1080" loading="lazy"' + (caption.view === 'whole' ? ' data-whole' : '') +
        '></a><figcaption><h4>' + time + '</h4><p>' +
        (caption.narration ? escape(caption.narration) : sentence(caption.text)) + '</p></figcaption></figure>';
    }).join('');
    return '<article id="scene-' + scene.id + '"><h3>' + numbered(scene.number, scene.title) + '</h3>' +
      point(scene.point) + '<div class="stills">' + stills + '</div></article>';
  };
  const panels = visible.map((chapter, i) => '<section data-chapter="' + chapter.id + '" id="chapter-' + chapter.id + '"' + (i ? ' hidden' : '') + '>' +
    '<h2>' + numbered(chapterNumber(chapter.number, lang), chapter.title) + '</h2>' + point(chapter.point) +
    chapterPlayer(chapter) + chapterBoardLink(folder, chapter, lang) + sourceLinks(chapter.sources) +
    chapter.scenes.map(scene => scenePanel(scene, chapter)).join('') + '</section>').join('\n');
  const first = visible[0];
  const slots = {...ui, lang, title: heading(story.title), options, contents, panels,
    firstChapterNumber: first?.number, firstChapterTitle: first ? heading(first.title) : '',
    labels: JSON.stringify(labels), englishSelected: lang === 'en', japaneseSelected: lang === 'ja'};
  const html = template.replace(/{{(\w+)}}/g, (_, key) => slots[key]);
  if (!reviewChapterPages(html, visible.length)) throw new Error('Review must start with exactly one chapter');
  if (!reviewMenuFormat(html, story)) throw new Error('Review sidebar must match the active chapter and its scene titles');
  if (!reviewPresentation(html)) throw new Error('Review needs the chapter disclosure and language buttons');
  writeReviewFile(join(folder, 'index.html'), html);
  console.log('Wrote out/review/index.html');
}

if (require.main === module) {
  const story = readStory();
  const requireNarration = process.argv.includes('--require-narration');
  const args = process.argv.slice(2).filter(arg => arg !== '--require-narration');
  const selected = selectStory(story, args, 'scene-list');
  if (!existsSync(folder)) {
    if (args.length || !story.chapters.some((_, i) => chapterVideo(story, i))) {
      throw new Error('Render stills or a chapter video before building the scene list.');
    }
    mkdirSync(folder, {recursive: true});
  }
  withReviewLock(() => {
    // Keep accepting a selector as a freshness check. It never limits the page.
    if (args.length) {
      const last = readManifest();
      const hashes = sceneHashes(story.chapters);
      for (const scene of selected.chapters.flatMap(chapter => chapter.scenes)) {
        if (last[scene.id] !== hashes[scene.id] || !hasStills(scene)) {
          throw new Error('Stills are missing or outdated for ' + scene.id + '. Run npm run stills again.');
        }
      }
    }
    writeSceneList(story, requireNarration);
  });
}

module.exports = {stillsDir, manifest, readManifest, withReviewLock, writeReviewFile, writeSceneList, reviewChapterPages,
  reviewPageEvidence, linkBoardReviews};
