const {existsSync, readFileSync} = require('node:fs');
const {join} = require('node:path');
const {captionId} = require('./story.cjs');
const {escape} = require('./make-page.cjs');

const json = path => JSON.parse(readFileSync(path, 'utf8'));
const isText = value => typeof value === 'string' && value.trim().length > 0;
const documentCountSpelling = /(?:[\u4e09\uff13]\u3064\u306e(?:\u6559\u6750)?\u6587\u66f8|[3\uff13\u4e09]\u6587\u66f8)/gu;
const spokenDocumentCount = text => text.replace(/[\u4e09\uff13]\u3064(?=\u306e(?:\u6559\u6750)?\u6587\u66f8)/gu, '3\u3064');

function checkScriptTerms(chapters, {terms, shapeWords, consistentDocumentCount = false}) {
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
    if (consistentDocumentCount && text.match(documentCountSpelling)) {
      throw new Error(`${id}: write 3\u3064\u306e\u6587\u66f8 or 3\u3064\u306e\u6559\u6750\u6587\u66f8 consistently`);
    }
  }
  return {terms: terms.length, lines: lines.length};
}

function checkReviewTerms(story, chapters, {terms, shapeWords}) {
  const reservedWords = [...terms.map(({term}) => term), ...shapeWords];
  const checkCopy = (label, value) => {
    const reserved = isText(value) && reservedWords.find(word => value.includes(word));
    if (reserved) throw new Error(`${label}: review copy is visible before the spoken definition: ${reserved}`);
  };
  checkCopy('Review title', story.title);
  for (const chapter of chapters) {
    checkCopy(chapter.id + ' title', chapter.title);
    checkCopy(chapter.id + ' lead', chapter.point);
    for (const scene of chapter.scenes) {
      checkCopy(scene.id + ' title', scene.title);
      checkCopy(scene.id + ' lead', scene.point);
      for (const [i, caption] of scene.captions.entries()) {
        checkCopy(captionId(scene, i) + ' still label', caption.label);
      }
    }
    for (const source of chapter.sources ?? []) {
      for (const field of ['name', 'authors', 'detail', 'venue']) checkCopy(chapter.id + ' source ' + field, source[field]);
    }
  }
}

function checkReviewHtmlTerms(html, {terms, shapeWords}) {
  const untimedCopy = html
    .replace(/<!--[^]*?-->/gu, '')
    .replace(/<(figure|script|style|template)\b[^>]*>[^]*?<\/\1>/giu, '')
    .replace(/<[^>]*>/gu, '');
  const reserved = [...terms.map(({term}) => term), ...shapeWords].find(word => untimedCopy.includes(escape(word)));
  if (reserved) throw new Error('Review page uses a reserved term outside its caption transcript: ' + reserved);
}

function checkProjectTerms(project, required = false, reviewHtml) {
  const registry = join(project, 'terms.json');
  if (!required && !existsSync(registry)) return null;
  const rules = json(registry);
  const {additionalChapters = []} = rules;
  if (!Array.isArray(additionalChapters) || additionalChapters.some(file =>
    typeof file !== 'string' || !/^[a-z0-9][a-z0-9-]*\.json$/.test(file))) {
    throw new Error('Invalid additional chapter paths in terminology registry');
  }
  const story = json(join(project, 'story.json'));
  const chapters = [...story.chapters, ...additionalChapters.map(file => json(join(project, file)))];
  const report = checkScriptTerms(chapters, rules);
  checkReviewTerms(story, chapters, rules);
  if (reviewHtml !== undefined) checkReviewHtmlTerms(reviewHtml, rules);
  return report;
}

module.exports = {checkProjectTerms, checkReviewHtmlTerms, checkReviewTerms, checkScriptTerms,
  documentCountSpelling, spokenDocumentCount};
