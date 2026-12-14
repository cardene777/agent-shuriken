const {readFileSync} = require('node:fs');
const {join} = require('node:path');

function readStory() {
  const story = JSON.parse(readFileSync(join(__dirname, '..', 'story.json'), 'utf8'));
  const ids = new Set();
  const text = (value, field) => {
    if (typeof value !== 'string' || !value.trim()) throw new Error(field + ' must be text');
  };
  const uniqueId = (value) => {
    if (typeof value !== 'string' || !/^[a-z][a-z0-9-]*$/.test(value) || ['all', 'whole-whiteboard'].includes(value)) {
      throw new Error('IDs must begin with a lowercase letter and use only lowercase letters, numbers and hyphens');
    }
    if (ids.has(value)) throw new Error('Duplicate ID: ' + value);
    ids.add(value);
  };
  const group = (value, field) => {
    if (!Array.isArray(value) || value.length === 0) throw new Error(field + ' must contain at least one item');
  };

  text(story.title, 'Story title');
  group(story.chapters, 'Chapters');
  for (const chapter of story.chapters) {
    uniqueId(chapter.id);
    text(chapter.title, 'Chapter title');
    group(chapter.scenes, 'Scenes in ' + chapter.id);
    if (chapter.scenes.length > 4) throw new Error('A sheet supports up to four scenes');
    for (const [sceneIndex, scene] of chapter.scenes.entries()) {
      uniqueId(scene.id);
      text(scene.title, 'Scene title');
      if (scene.cards !== undefined) {
        if (!Array.isArray(scene.cards) || scene.cards.length !== 2) throw new Error('A scene needs two cards');
        for (const card of scene.cards) {
          text(card.title, 'Card title');
          text(card.icon, 'Card icon');
          group(card.lines, 'Card lines');
          if (card.lines.length > 2) throw new Error('A card supports up to two lines');
          card.lines.forEach(line => text(line, 'Card line'));
          if (card.style && !['document', 'question', 'yes', 'no'].includes(card.style)) throw new Error('Unknown card style');
        }
      }
      group(scene.captions, 'Captions in ' + scene.id);
      for (const [captionIndex, caption] of scene.captions.entries()) {
        text(caption.text, 'Caption text');
        text(caption.label, 'Board label');
        text(caption.icon, 'Icon name');
        const whole = sceneIndex === chapter.scenes.length - 1 && captionIndex > 0 &&
          captionIndex === scene.captions.length - 1;
        if (caption.view && (!whole || caption.view !== 'whole')) {
          throw new Error('Place the whole-sheet view after the last detail caption in the chapter');
        }
      }
    }
  }
  return story;
}

const captionId = (scene, index) => scene.id + '-caption-' + (index + 1);
module.exports = {readStory, captionId};
