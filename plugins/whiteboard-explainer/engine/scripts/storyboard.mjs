import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import project from './story.cjs';
import template from './make-page.cjs';

const story = project.readStory();
const icons = JSON.parse(readFileSync(new URL('../src/videos/whiteboard/board/icon-strokes.json', import.meta.url)));
const out = new URL('../out/', import.meta.url);
mkdirSync(out, {recursive: true});
const html = template.page({...story, kind: 'storyboard', sceneBody: scene => scene.captions.map(caption => {
  if (!Object.hasOwn(icons, caption.icon)) throw new Error('Unknown board icon: ' + caption.icon);
  const strokes = icons[caption.icon].map(path => '<path d="' + template.escape(path) + '"/>').join('');
  const symbol = '<svg width="76" height="76" viewBox="-55 -55 110 110" aria-hidden="true" ' +
    'fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">' +
    strokes + '</svg>';
  return '<figure><div class="board-plan">' + symbol + '<p>' + template.escape(caption.label) +
    '</p></div><figcaption>' + template.escape(caption.text) + '</figcaption></figure>';
}).join('')});
writeFileSync(fileURLToPath(new URL('storyboard.html', out)), html);
console.log('Wrote out/storyboard.html');
