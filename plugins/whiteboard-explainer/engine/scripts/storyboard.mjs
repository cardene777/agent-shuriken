import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import project from './story.cjs';
import template from './make-page.cjs';

const story = project.readStory();
const icons = JSON.parse(readFileSync(new URL('../src/videos/whiteboard/board/icon-strokes.json', import.meta.url)));
const out = new URL('../out/', import.meta.url);
mkdirSync(out, {recursive: true});
function symbol(name) {
  if (!Object.hasOwn(icons, name)) throw new Error('Unknown board icon: ' + name);
  const strokes = icons[name].map(path => '<path d="' + template.escape(path) + '"/>').join('');
  return '<svg width="56" height="56" viewBox="-55 -55 110 110" aria-hidden="true" ' +
    'fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">' +
    strokes + '</svg>';
}

const html = template.page({...story, kind: 'storyboard', sceneBody: (scene, chapter) => scene.captions.map(caption => {
  let drawing;
  if (caption.view === 'whole') {
    drawing = '<ol class="plan-overview">' + chapter.scenes.map(part =>
      '<li>' + template.escape(part.summary ?? part.title) + '</li>').join('') + '</ol>';
  } else if (scene.drawing) {
    drawing = '<div class="plan-pair">' + scene.drawing.blocks.map(block => '<div>' +
      (block.symbol ? symbol(block.symbol) : '') + '<b>' + template.escape(block.lines[0]) + '</b>' +
      block.lines.slice(1).map(line => '<p>' + template.escape(line) + '</p>').join('') + '</div>').join('') + '</div>';
  } else if (scene.table) {
    drawing = '<table style="width:100%"><thead><tr>' + scene.table.map(column =>
      '<th scope="col">' + template.escape(column.heading) + '</th>').join('') + '</tr></thead><tbody>' +
      scene.table[0].rows.map((_, index) => '<tr>' + scene.table.map((column, col) =>
        col === 0 ? '<th scope="row">' + template.escape(column.rows[index]) + '</th>'
          : '<td>' + template.escape(column.rows[index]) + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
  } else if (scene.cards) {
    drawing = '<div class="plan-pair">' + scene.cards.map(card => '<div>' +
      symbol(card.icon) + '<b>' + template.escape(card.title) + '</b>' +
      card.lines.map(line => '<p>' + template.escape(line) + '</p>').join('') + '</div>').join('') + '</div>';
  } else {
    drawing = symbol(caption.icon) + '<p>' + template.escape(caption.label) + '</p>';
  }
  return '<figure><div class="board-plan">' + drawing +
    '</div><figcaption>' + template.escape(caption.narration ?? caption.text) + '</figcaption></figure>';
}).join('')});
writeFileSync(fileURLToPath(new URL('storyboard.html', out)), html);
console.log('Wrote out/storyboard.html');
