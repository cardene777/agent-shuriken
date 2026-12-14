const {existsSync, readFileSync, writeFileSync} = require('node:fs');
const {join} = require('node:path');
const {readStory, captionId, selectStory} = require('./story.cjs');
const {escape, page} = require('./make-page.cjs');
const {sceneHashes} = require('./scene-hashes.cjs');

const story = readStory();
const selected = selectStory(story, process.argv.slice(2), 'scene-list');
const folder = join(__dirname, '..', 'out', 'review');
const hashesPath = join(folder, 'stills', 'scene-hashes.json');
if (!existsSync(hashesPath)) throw new Error('Run npm run stills first.');
const last = JSON.parse(readFileSync(hashesPath, 'utf8'));
const hashes = sceneHashes(story.chapters);
for (const {id} of selected.chapters.flatMap(chapter => chapter.scenes)) {
  if (last[id] !== hashes[id]) throw new Error('Stills are outdated for ' + id + '. Run npm run stills again.');
}
const html = page({...selected, kind: 'review', sceneBody: scene => scene.captions.map((caption, index) => {
  const file = 'stills/' + captionId(scene, index) + '.png';
  if (!existsSync(join(folder, file))) throw new Error('Missing ' + file + '. Run npm run stills first.');
  const whole = caption.view === 'whole';
  const alt = whole ? (story.lang === 'ja' ? '\u677f\u306e\u5168\u4f53' : 'Full sheet') : scene.title + ' — ' + caption.label;
  return '<figure><a href="' + file + '"><img src="' + file + '" alt="' + escape(alt) +
    '" width="1920" height="1080" loading="lazy"' + (whole ? ' data-whole' : '') + '></a>' +
    '<figcaption>' + escape(caption.text) + '</figcaption></figure>';
}).join('')});
writeFileSync(join(folder, 'index.html'), html);
console.log('Wrote out/review/index.html');
