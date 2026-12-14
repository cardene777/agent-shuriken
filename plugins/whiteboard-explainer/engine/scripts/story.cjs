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
  if (story.lang !== undefined && !['en', 'ja'].includes(story.lang)) throw new Error('Unknown story language');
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
        if (!Array.isArray(scene.cards) || ![2, 3].includes(scene.cards.length)) throw new Error('A scene needs two or three cards');
        for (const card of scene.cards) {
          text(card.title, 'Card title');
          text(card.icon, 'Card icon');
          group(card.lines, 'Card lines');
          if (card.lines.length > 3) throw new Error('A card supports up to three lines');
          card.lines.forEach(line => text(line, 'Card line'));
          if (card.style && !['document', 'question', 'yes', 'no'].includes(card.style)) throw new Error('Unknown card style');
        }
      }
      if (scene.links !== undefined && (!scene.cards || !Array.isArray(scene.links) ||
          ![0, scene.cards.length - 1].includes(scene.links.length) ||
          scene.links.some(link => typeof link !== 'string'))) {
        throw new Error('Provide one link per card gap, or an empty list for unlinked cards');
      }
      if (scene.table !== undefined) {
        if (scene.cards || !Array.isArray(scene.table) || ![2, 3].includes(scene.table.length)) {
          throw new Error('A comparison table needs two or three columns and replaces cards');
        }
        for (const [index, column] of scene.table.entries()) {
          if (index !== 0 || column.heading !== '') text(column.heading, 'Table heading');
          if (!Array.isArray(column.rows) || column.rows.length !== 4) throw new Error('A comparison column needs four rows');
          column.rows.forEach(row => text(row, 'Table row'));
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

function selectStory(story, args, command) {
  if (!args.length) return story;
  const [option, id] = args;
  if (args.length !== 2 || !id || !['--chapter', '--scene'].includes(option)) {
    throw new Error('Usage: npm run ' + command + ' [-- --chapter <chapter-id> | -- --scene <scene-id>]');
  }
  const chapters = option === '--chapter'
    ? story.chapters.filter(chapter => chapter.id === id)
    : story.chapters.map(chapter => ({...chapter, scenes: chapter.scenes.filter(scene => scene.id === id)}))
      .filter(chapter => chapter.scenes.length);
  if (!chapters.length) throw new Error('Unknown ' + option.slice(2) + ': ' + id);
  return {...story, chapters};
}

module.exports = {readStory, captionId, selectStory};
