const {existsSync, mkdirSync, readFileSync, renameSync, rmdirSync, writeFileSync} = require('node:fs');
const {join} = require('node:path');
const {readStory, captionId, selectStory} = require('./story.cjs');
const {escape, page} = require('./make-page.cjs');
const {sceneHashes} = require('./scene-hashes.cjs');

const folder = join(__dirname, '..', 'out', 'review');
const stillsDir = join(folder, 'stills');
const manifest = join(stillsDir, 'scene-hashes.json');
const stillPath = (scene, index) => 'stills/' + captionId(scene, index) + '.png';
const hasStills = scene => scene.captions.every((_, index) => existsSync(join(folder, stillPath(scene, index))));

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
  const chapters = story.chapters.map(chapter => ({...chapter, scenes: chapter.scenes.filter(hasStills)}))
    .filter(chapter => chapter.scenes.length);
  if (!chapters.length) throw new Error('Run npm run stills first.');
  const html = page({...story, chapters, kind: 'review', sceneBody: scene => scene.captions.map((caption, index) => {
    const file = stillPath(scene, index);
    const whole = caption.view === 'whole';
    const alt = whole ? (story.lang === 'ja' ? '\u677f\u306e\u5168\u4f53' : 'Full sheet') : scene.title + ' — ' + caption.label;
    return '<figure><a href="' + file + '"><img src="' + file + '" alt="' + escape(alt) +
      '" width="1920" height="1080" loading="lazy"' + (whole ? ' data-whole' : '') + '></a>' +
      '<figcaption>' + escape(caption.text) + '</figcaption></figure>';
  }).join('')});
  writeReviewFile(join(folder, 'index.html'), html);
  console.log('Wrote out/review/index.html');
}

if (require.main === module) {
  const story = readStory();
  const args = process.argv.slice(2);
  const selected = selectStory(story, args, 'scene-list');
  if (!existsSync(folder)) throw new Error('Run npm run stills first.');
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
