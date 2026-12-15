const {existsSync, mkdirSync, readFileSync, renameSync, rmdirSync, statSync, writeFileSync} = require('node:fs');
const {join} = require('node:path');
const {readStory, captionId, selectStory, chapterVideoName} = require('./story.cjs');
const {escape} = require('./make-page.cjs');
const {sceneHashes} = require('./scene-hashes.cjs');
const {chapterNumber, FPS, headingText, sceneBoard, sceneNumber} = require('./board-model.cjs');

const folder = join(__dirname, '..', 'out', 'review');
const stillsDir = join(folder, 'stills');
const manifest = join(stillsDir, 'scene-hashes.json');
const stillPath = (scene, index) => 'stills/' + captionId(scene, index) + '.png';
const hasStills = scene => scene.captions.every((_, index) => existsSync(join(folder, stillPath(scene, index))));
const chapterVideo = (story, index, voice) => {
  const src = '../video/' + chapterVideoName(story, index, voice);
  return statSync(join(folder, src), {throwIfNoEntry: false})?.isFile() ? src : '';
};
const voiceReport = src => src && existsSync(join(folder, src + '.narration.json'))
  ? JSON.parse(readFileSync(join(folder, src + '.narration.json'), 'utf8')) : null;
const voiceCredits = {
  en: 'Irodori-TTS (MIT). AivisSpeech references (ACML 1.0): Rinne Eru Normal and Shoujou Hakase Chat.',
  ja: 'Irodori-TTS (MIT) / AivisSpeech \u53c2\u7167\u97f3\u58f0 (ACML 1.0) \u51db\u97f3\u30a8\u30eb \u30ce\u30fc\u30de\u30eb / \u7316\u3005\u535a\u58eb \u96d1\u8ac7\u30dc\u30a4\u30b9',
};

const labels = {
  en: {review: 'Scene list', chapter: 'Chapter', all: 'All chapters', language: 'Language',
    toc: 'Contents', paper: 'Paper', implementation: 'Implementation', previous: 'Previous', next: 'Next', close: 'Close'},
  ja: {review: '\u5834\u9762\u4e00\u89a7', chapter: '\u7ae0', all: '\u5168\u7ae0', language: '\u8a00\u8a9e',
    toc: '\u76ee\u6b21', paper: '\u8ad6\u6587', implementation: '\u5b9f\u88c5',
    previous: '\u524d\u3078', next: '\u6b21\u3078', close: '\u9589\u3058\u308b'},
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

function writeSceneList(story) {
  const chapters = story.chapters.map((chapter, i) => ({
    ...chapter, number: i + 1, video: chapterVideo(story, i),
    maleVideo: chapterVideo(story, i, 'male'),
    scenes: chapter.scenes.map((scene, j) => ({...scene, number: sceneNumber(i + 1, j + 1)})).filter(hasStills),
  })).map(chapter => ({...chapter, report: voiceReport(chapter.video || chapter.maleVideo)}))
    .filter(chapter => chapter.scenes.length || chapter.video || chapter.maleVideo);
  if (!chapters.length) throw new Error('Render stills or a chapter video before building the scene list.');
  const lang = story.lang ?? 'en';
  const ui = labels[lang];
  const sentence = value => escape(lang === 'ja' && !value.trimEnd().endsWith('\u3002')
    ? value.trimEnd().replace(/[.!?\uff01\uff1f]$/u, '') + '\u3002' : value);
  const point = value => value ? '<p class="point">' + sentence(value) + '</p>' : '';
  const numbered = (number, title) => '<span class="number">' + number + '</span> ' + heading(title);
  const chapterPlayer = chapter => {
    const video = chapter.video || chapter.maleVideo;
    if (!video) return '';
    const picker = chapter.video && chapter.maleVideo
      ? '<div class="voice-picker"><select aria-label="\u97f3\u58f0" data-voice><option value="' + chapter.video +
        '">\u5973\u6027</option><option value="' + chapter.maleVideo + '">\u7537\u6027</option></select></div>' : '';
    return '<video controls preload="metadata" width="1920" height="1080" aria-label="' +
      escape(chapter.title) + '" src="' + video + '"></video>' + picker;
  };
  const options = chapters.map(({id, number, title}) =>
    '<option value="' + id + '">' + number + ' ' + heading(title) + '</option>').join('');
  const contents = chapters.map(({id, number, title, scenes}) =>
    '<li><a href="#chapter-' + id + '" data-chapter-id="' + id + '" data-scope="chapter">' + number + ' ' + heading(title) +
    '</a><ol>' + scenes.map(scene => '<li><a href="#scene-' + scene.id + '" data-scope="scene">' +
      scene.number + ' ' + heading(scene.title) + '</a></li>').join('') + '</ol></li>').join('');
  const sourceLinks = sources => sources?.length ? '<ul class="sources">' + sources.map(source => {
    const credit = source.kind === 'paper' ? source.authors : source.detail;
    const details = [source.name, credit, source.venue, source.year].filter(Boolean).join(' ');
    return '<li><a href="' + escape(source.url) + '"><span class="source-kind" data-label="' + source.kind + '">' +
      ui[source.kind] + '</span> ' + escape(details) + '</a></li>';
  }).join('') + '</ul>' : '';
  const scenePanel = (scene, report) => {
    const {timeline} = sceneBoard(scene.id);
    const starts = scene.captions.map((_, i) => {
      const id = captionId(scene, i);
      return report?.cues.find(cue => cue.id === id)?.start ?? timeline.slides.find(slide => slide.id === id).start;
    });
    const stills = scene.captions.map((caption, index) => {
      const file = stillPath(scene, index);
      const time = timestamp(starts[index] - starts[0]);
      return '<figure><a href="' + file + '" data-still><img src="' + file + '" alt="' + heading(caption.label) +
        '" width="1920" height="1080" loading="lazy"' + (caption.view === 'whole' ? ' data-whole' : '') +
        '></a><figcaption><h4>' + time + '</h4><p>' +
        (caption.narration ? escape(caption.narration) : sentence(caption.text)) + '</p></figcaption></figure>';
    }).join('');
    return '<article id="scene-' + scene.id + '"><h3>' + numbered(scene.number, scene.title) + '</h3>' +
      point(scene.point) + '<div class="stills">' + stills + '</div></article>';
  };
  const panels = chapters.map(chapter => '<section data-chapter="' + chapter.id + '" id="chapter-' + chapter.id + '">' +
    '<h2>' + numbered(chapterNumber(chapter.number, lang), chapter.title) + '</h2>' + point(chapter.point) +
    chapterPlayer(chapter) + sourceLinks(chapter.sources) +
    chapter.scenes.map(scene => scenePanel(scene, chapter.report)).join('') + '</section>').join('\n');
  const credits = chapters.some(chapter => chapter.report)
    ? '<footer>' + voiceCredits[lang] + '</footer>' : '';
  const slots = {...ui, lang, title: heading(story.title), point: point(story.point), options, contents, panels, credits,
    labels: JSON.stringify(labels), englishSelected: lang === 'en' ? ' selected' : '', japaneseSelected: lang === 'ja' ? ' selected' : ''};
  const html = template.replace(/{{(\w+)}}/g, (_, key) => slots[key]);
  writeReviewFile(join(folder, 'index.html'), html);
  console.log('Wrote out/review/index.html');
}

if (require.main === module) {
  const story = readStory();
  const args = process.argv.slice(2);
  const selected = selectStory(story, args, 'scene-list');
  if (!existsSync(folder)) {
    if (args.length || !story.chapters.some((_, i) => chapterVideo(story, i) || chapterVideo(story, i, 'male'))) {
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
    writeSceneList(story);
  });
}

module.exports = {stillsDir, manifest, readManifest, withReviewLock, writeReviewFile, writeSceneList};
