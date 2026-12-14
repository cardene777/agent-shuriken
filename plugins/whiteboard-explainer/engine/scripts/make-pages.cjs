const {existsSync, readFileSync, writeFileSync} = require('node:fs');
const {join} = require('node:path');
const {readStory, captionId} = require('./story.cjs');
const {escape, page} = require('./make-page.cjs');
const {sceneHashes} = require('./scene-hashes.cjs');

const story = readStory();
const folder = join(__dirname, '..', 'out', 'review');
const hashesPath = join(folder, 'stills', 'scene-hashes.json');
if (!existsSync(hashesPath)) throw new Error('Run npm run stills first.');
const last = JSON.parse(readFileSync(hashesPath, 'utf8'));
const hashes = sceneHashes(story.chapters.flatMap(chapter => chapter.scenes));
for (const [id, hash] of Object.entries(hashes)) {
  if (last[id] !== hash) throw new Error('Stills are outdated for ' + id + '. Run npm run stills again.');
}
const html = page({...story, kind: 'review', sceneBody: scene => scene.captions.map((caption, index) => {
  const file = 'stills/' + captionId(scene, index) + '.png';
  if (!existsSync(join(folder, file))) throw new Error('Missing ' + file + '. Run npm run stills first.');
  return '<figure><img src="' + file + '" alt="' + escape(caption.label) + '" width="960" height="540">' +
    '<figcaption>' + escape(caption.text) + '</figcaption></figure>';
}).join('')});
writeFileSync(join(folder, 'index.html'), html);
console.log('Wrote out/review/index.html');
