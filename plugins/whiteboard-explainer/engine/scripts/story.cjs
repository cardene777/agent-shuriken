const {readFileSync} = require('node:fs');
const {join} = require('node:path');

function readStory() {
  const story = JSON.parse(readFileSync(join(__dirname, '..', 'story.json'), 'utf8'));
  const ids = new Set();
  const text = (value, field) => {
    if (typeof value !== 'string' || !value.trim()) throw new Error(field + ' must be text');
  };
  const uniqueId = (value) => {
    if (typeof value !== 'string' || !/^[a-z][a-z0-9-]*$/.test(value) || value === 'all') {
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
    for (const scene of chapter.scenes) {
      uniqueId(scene.id);
      text(scene.title, 'Scene title');
      group(scene.captions, 'Captions in ' + scene.id);
      for (const caption of scene.captions) {
        text(caption.text, 'Caption text');
        text(caption.label, 'Board label');
        text(caption.icon, 'Icon name');
      }
    }
  }
  return story;
}

const captionId = (scene, index) => scene.id + '-caption-' + (index + 1);
module.exports = {readStory, captionId};
