const {readFileSync} = require('node:fs');
const {join} = require('node:path');

function japaneseSoftwareWording(value, field) {
  const software = /(?:[A-Za-z][A-Za-z0-9.+# /–-]*\u3068\u3044\u3046|(?:\u30bd\u30d5\u30c8\u30a6\u30a7\u30a2|\u30a2\u30d7\u30ea|\u30e9\u30a4\u30d6\u30e9\u30ea|\u30b5\u30fc\u30d3\u30b9|\u30d7\u30ed\u30b0\u30e9\u30e0)(?:\u3068\u3044\u3046|\u306e))\u9053\u5177/u;
  if (value && software.test(value)) {
    throw new Error(field + ': Use tsūru (tool) or raiburari (library) for software');
  }
}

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
  if (story.example?.terms !== undefined) {
    const terms = story.example.terms;
    if (!terms || typeof terms !== 'object' || Array.isArray(terms)) throw new Error('Example terms must be named items');
    Object.values(terms).forEach(name => text(name, 'Example item name'));
  }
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
    if (chapter.verbatimCaptions !== undefined && typeof chapter.verbatimCaptions !== 'boolean') {
      throw new Error('Verbatim captions must be a boolean');
    }
    if (chapter.point !== undefined) text(chapter.point, 'Chapter point');
    group(chapter.scenes, 'Scenes in ' + chapter.id);
    if (chapter.pageRelations !== undefined) {
      group(chapter.pageRelations, 'Page relations in ' + chapter.id);
      for (const relation of chapter.pageRelations) {
        for (const key of ['from', 'to', 'label', 'line', 'phrase']) text(relation?.[key], 'Page relation ' + key);
      }
    }
    if (chapter.persistentSheet !== undefined && typeof chapter.persistentSheet !== 'boolean') {
      throw new Error('Persistent sheet must be a boolean');
    }
    if (chapter.teachingMaterial !== undefined) {
      group(chapter.teachingMaterial, 'Supplementary teaching material');
      chapter.teachingMaterial.forEach(lines => {
        group(lines, 'Supplementary teaching passage');
        lines.forEach(line => text(line, 'Supplementary teaching line'));
      });
    }
    if (chapter.sourceDocuments !== undefined) {
      group(chapter.sourceDocuments, 'Source document groups');
      chapter.sourceDocuments.forEach(id => text(id, 'Source document group'));
      if (!chapter.persistentSheet || new Set(chapter.sourceDocuments).size !== chapter.sourceDocuments.length ||
          chapter.sourceDocuments.length !== story.example?.material?.length) {
        throw new Error('List one distinct source group for every document on a persistent sheet');
      }
    }
    if (chapter.terms !== undefined) {
      group(chapter.terms, 'Terms');
      for (const term of chapter.terms) {
        text(term.word, 'Term');
        text(term.line, 'Term line');
        text(term.explanation, 'Term explanation');
      }
    }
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
    if (hasSummary && sources.size === 0) throw new Error('A source summary needs chapter sources');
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
        if (story.lang === 'ja') {
          for (const value of [caption.text, caption.narration, caption.label]) {
            japaneseSoftwareWording(value, captionId(scene, captionIndex));
          }
        }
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
      japaneseSoftwareWording(chapter.openingNarration, chapter.id + ':opening');
    }
  }
  checkExplanation(story);
  return story;
}

const captionId = (scene, index) => scene.id + '-caption-' + (index + 1);

const relations = new Set(['answer', 'reason', 'consequence', 'contrast', 'next step', 'example']);
// Temporal recaps refer to earlier events and do not identify a visible mark.
const pointingWords = /\u3053\u306e(?:[0-9]+\u3064\u306e)?(?:\u56f3|\u6587\u66f8|\u578b)|\u3053\u308c[\u304c\u3067]|\u305d\u3053\u304b\u3089|\bthis (?:diagram|document|figure|board|box)\b/giu;
const hasText = value => typeof value === 'string' && value.trim().length > 0;

function checkExplanation(story) {
  const planned = story.question !== undefined || story.chapters.some(chapter => chapter.flow || chapter.openingFollows ||
    chapter.scenes.some(scene => scene.captions.some(line => line.follows || line.pointsTo || line.introduces || line.uses)));
  if (!planned) return; // Projects scaffolded before explanation links remain readable.
  if (!hasText(story.question)) throw new Error('Record the question the explainer answers');
  const earlier = new Set(['question']);
  const unused = new Map();
  const introduced = new Set();
  function linked(id, line, follows, {pointsTo = [], introduces = [], uses = []} = {}, sources = []) {
    if (!relations.has(follows?.relation) || !earlier.has(follows?.line)) {
      throw new Error(id + ': follows must name an earlier line and a valid relation');
    }
    for (const names of [introduces, uses]) {
      if (!Array.isArray(names) || names.some(name => !hasText(name)) || new Set(names).size !== names.length) {
        throw new Error(id + ': example items must be distinct names');
      }
    }
    for (const name of uses) {
      if (!introduced.has(name)) throw new Error(id + ': example item used before introduction: ' + name);
      unused.delete(name);
    }
    for (const name of introduces) {
      if (introduced.has(name)) throw new Error(id + ': duplicate example item: ' + name);
      introduced.add(name);
      unused.set(name, id);
    }
    if (!Array.isArray(pointsTo)) throw new Error(id + ': pointsTo must be a list');
    for (const pointer of pointsTo) {
      if (!hasText(pointer?.phrase) || !line.includes(pointer.phrase) || !Array.isArray(pointer.ink) ||
          !pointer.ink.length || pointer.ink.some(name => !hasText(name)) || new Set(pointer.ink).size !== pointer.ink.length ||
          (pointer.draws !== undefined && pointer.draws !== true)) {
        throw new Error(id + ': each pointing phrase must name the ink it points to');
      }
      const count = pointer.phrase.match(/\u3053\u306e([0-9]+)\u3064\u306e\u6587\u66f8/u)?.[1];
      if (sources.length && count && (pointer.draws || pointer.ink.length !== Number(count) ||
          pointer.ink.some(group => !sources.includes(group)))) {
        throw new Error(id + ': counted document references must name each source and be visible at phrase onset');
      }
    }
    for (const [phrase] of line.matchAll(pointingWords)) {
      if (!pointsTo.some(pointer => pointer.phrase.includes(phrase))) {
        throw new Error(id + ': missing board target for "' + phrase + '"');
      }
    }
    earlier.add(id);
  }

  for (const [index, chapter] of story.chapters.entries()) {
    const {fromPrevious, toNext} = chapter.flow ?? {};
    if ((index === 0 ? fromPrevious !== null : !hasText(fromPrevious) ||
        fromPrevious !== story.chapters[index - 1].flow.toNext) ||
        (index === story.chapters.length - 1 ? toNext !== null : !hasText(toNext))) {
      throw new Error(chapter.id + ': record what comes from the previous chapter and what goes to the next');
    }
    if (chapter.scenes[0].captions[0].narration) {
      linked(chapter.id + ':opening', chapter.openingNarration ?? chapter.title + ' ' + (chapter.point ?? ''),
        chapter.openingFollows, {pointsTo: chapter.openingPointsTo}, chapter.sourceDocuments);
    }
    for (const scene of chapter.scenes) {
      scene.captions.forEach((caption, index) =>
        linked(captionId(scene, index), caption.narration ?? caption.text, caption.follows, caption, chapter.sourceDocuments));
    }
  }
  if (unused.size) throw new Error([...unused].map(([name, id]) => id + ': unused example item: ' + name).join('\n'));
}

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

module.exports = {readStory, captionId, checkExplanation, selectStory, chapterVideoName};
