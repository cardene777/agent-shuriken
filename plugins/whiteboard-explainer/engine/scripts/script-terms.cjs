const {existsSync, readFileSync} = require('node:fs');
const {join} = require('node:path');
const {captionId} = require('./story.cjs');

const json = path => JSON.parse(readFileSync(path, 'utf8'));
const isText = value => typeof value === 'string' && value.trim().length > 0;

function checkScriptTerms(chapters, {terms, shapeWords}) {
  if (!Array.isArray(terms) || !terms.length || !Array.isArray(shapeWords) || !shapeWords.every(isText)) {
    throw new Error('Invalid script terminology registry');
  }
  const lines = chapters.flatMap(chapter => [
    ...(chapter.openingCaptions ?? [chapter.openingNarration]).flatMap((text, i) =>
      text ? [{id: i ? 'opening' : 'title', text}] : []),
    ...chapter.scenes.flatMap(scene => scene.captions.flatMap((caption, index) => {
      const text = caption.narration ?? (chapter.openingCaptions ? caption.text : undefined);
      return text ? [{id: chapter.openingCaptions ? caption.id : captionId(scene, index), text}] : [];
    })),
  ].map(line => ({...line, chapter: chapter.id})));
  const seen = new Set();
  for (const {term, firstUse, definition} of terms) {
    if (!isText(term) || seen.has(term) || !isText(firstUse?.chapter) || !isText(firstUse?.cue) ||
        !isText(definition) || !definition.includes(term)) {
      throw new Error('Invalid script term definition: ' + term);
    }
    seen.add(term);
    const first = lines.find(line => line.text.includes(term));
    if (first?.id !== firstUse.cue || first?.chapter !== firstUse.chapter) {
      throw new Error(`${term}: first use must be ${firstUse.chapter}/${firstUse.cue}; found ${first?.id ?? 'no use'}`);
    }
    if (!first.text.includes(definition)) throw new Error(`${first.id}: missing definition of ${term}`);
  }
  for (const {id, text} of lines) {
    const shapeWord = shapeWords.find(word => text.includes(word));
    if (shapeWord) throw new Error(`${id}: shape word in narration: ${shapeWord}`);
  }
  return {terms: terms.length, lines: lines.length};
}

function checkProjectTerms(project, required = false) {
  const registry = join(project, 'terms.json');
  if (!required && !existsSync(registry)) return null;
  const rules = json(registry);
  const {additionalChapters = []} = rules;
  if (!Array.isArray(additionalChapters) || additionalChapters.some(file =>
    typeof file !== 'string' || !/^[a-z0-9][a-z0-9-]*\.json$/.test(file))) {
    throw new Error('Invalid additional chapter paths in terminology registry');
  }
  const {chapters} = json(join(project, 'story.json'));
  return checkScriptTerms([...chapters, ...additionalChapters.map(file => json(join(project, file)))], rules);
}

module.exports = {checkProjectTerms, checkScriptTerms};
