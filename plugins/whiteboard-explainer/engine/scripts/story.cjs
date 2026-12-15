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
  if (story.point !== undefined) text(story.point, 'Story point');
  if (story.lang !== undefined && !['en', 'ja'].includes(story.lang)) throw new Error('Unknown story language');
  group(story.chapters, 'Chapters');
  if (story.example?.material !== undefined) {
    group(story.example.material, 'Example material');
    for (const lines of story.example.material) {
      group(lines, 'Example document');
      lines.forEach(line => text(line, 'Example document line'));
    }
  }
  for (const chapter of story.chapters) {
    uniqueId(chapter.id);
    text(chapter.title, 'Chapter title');
    if (chapter.point !== undefined) text(chapter.point, 'Chapter point');
    group(chapter.scenes, 'Scenes in ' + chapter.id);
    const sources = new Set();
    if (chapter.sources !== undefined) {
      group(chapter.sources, 'Sources in ' + chapter.id);
      for (const source of chapter.sources) {
        text(source.id, 'Source ID');
        if (sources.has(source.id)) throw new Error('Duplicate source: ' + source.id);
        sources.add(source.id);
        text(source.name, 'Source name');
        text(source.url, 'Source link');
        if (!/^https?:\/\/[^\s]+$/.test(source.url)) throw new Error('Source links must be HTTP or HTTPS URLs');
        if (source.shortName !== undefined) text(source.shortName, 'Short source name');
        if (source.timelineName !== undefined) text(source.timelineName, 'Timeline source name');
        if (source.kind === 'paper') {
          text(source.authors, 'Source authors');
          text(source.venue, 'Source venue');
          if (source.year === undefined) throw new Error('A paper needs a publication year');
        } else if (source.kind === 'implementation') {
          if (source.detail !== undefined) text(source.detail, 'Implementation detail');
        } else {
          throw new Error('Unknown source kind: ' + source.kind);
        }
        if (source.year !== undefined && (!Number.isInteger(source.year) || source.year < 1000 || source.year > 9999)) {
          throw new Error('Use a four-digit source year');
        }
      }
    }
    const hasSummary = chapter.scenes.at(-1).sourceSummary === true;
    if (hasSummary !== (sources.size > 0)) throw new Error('End each cited chapter with a source summary');
    const detailScenes = chapter.scenes.length - Number(hasSummary);
    if (detailScenes < 1 || detailScenes > 4) throw new Error('A sheet supports one to four detail scenes');
    for (const [sceneIndex, scene] of chapter.scenes.entries()) {
      uniqueId(scene.id);
      text(scene.title, 'Scene title');
      if (scene.point !== undefined) text(scene.point, 'Scene point');
      if (scene.sourceSummary !== undefined && !(hasSummary && sceneIndex === detailScenes)) {
        throw new Error('The source summary must be the last scene');
      }
      if (scene.sources !== undefined) {
        group(scene.sources, 'Scene sources');
        if (scene.sourceSummary || new Set(scene.sources).size !== scene.sources.length ||
            scene.sources.some(id => !sources.has(id))) {
          throw new Error('Scene sources must be distinct IDs from the chapter sources');
        }
      }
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
        if (caption.narration !== undefined) text(caption.narration, 'Narration for ' + captionId(scene, captionIndex));
        if (caption.speechInput !== undefined) {
          if (!caption.narration) throw new Error('Speech input requires narration');
          text(caption.speechInput, 'Speech input for ' + captionId(scene, captionIndex));
        }
        text(caption.label, 'Board label');
        text(caption.icon, 'Icon name');
        const whole = sceneIndex === detailScenes - 1 && captionIndex > 0 &&
          captionIndex === scene.captions.length - 1;
        if (caption.view && (!whole || caption.view !== 'whole')) {
          throw new Error('Place the whole-sheet view after the last detail caption in the chapter');
        }
      }
    }
    const voiced = chapter.scenes.flatMap(scene => scene.captions);
    if (voiced.some(caption => caption.narration) &&
        (story.lang !== 'ja' || voiced.some(caption => !caption.narration))) {
      throw new Error('Japanese narration requires a line for every caption in ' + chapter.id);
    }
    if (chapter.openingNarration !== undefined) {
      if (!voiced[0].narration) throw new Error('Opening narration requires a narrated chapter');
      text(chapter.openingNarration, 'Opening narration for ' + chapter.id);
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

function chapterVideoName(story, index, voice = 'female') {
  const basename = 'ch' + (index + 1) + (voice === 'male' ? '-male' : '');
  const usedByScene = story.chapters.some(chapter => chapter.scenes.some(scene => scene.id === basename));
  return basename + (usedByScene ? '.chapter' : '') + '.mp4';
}

module.exports = {readStory, captionId, selectStory, chapterVideoName};
