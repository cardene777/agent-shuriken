const assert = require('node:assert/strict');
const test = require('node:test');
const {checkReviewHtmlTerms, checkReviewTerms, checkScriptTerms, spokenDocumentCount} = require('../engine/scripts/script-terms.cjs');
const {authoredLines} = require('../engine/scripts/authored-chapter.cjs');

const definition = 'A framed name is called a node.';
const registry = {
  terms: [{term: 'node', firstUse: {chapter: 'first', cue: 'names-caption-2'}, definition}],
  shapeWords: ['box'],
};
const script = (earlier = 'Write a name.', introduces = definition, later = 'Join the nodes with arrows.') => [
  {id: 'first', scenes: [{id: 'names', captions: [
    {narration: earlier}, {narration: introduces},
  ]}]},
  {id: 'second', openingCaptions: ['Chapter two.'], scenes: [{id: 'edges', captions: [
    {id: 'bind-edges', narration: later},
  ]}]},
];

test('a term starts in its registered defining line', () => {
  assert.deepEqual(checkScriptTerms(script(), registry), {terms: 1, lines: 4});
  assert.throws(() => checkScriptTerms(script('Draw the node.'), registry), /first use.*names-caption-1/);
  assert.throws(() => checkScriptTerms(script(undefined, 'Draw the node.'), registry), /missing definition/);
  assert.throws(() => checkScriptTerms(script(undefined, 'Write inside the frame.'), registry), /first use.*bind-edges/);
});

test('shape substitutes in narration fail in later authored chapters', () => {
  assert.throws(() => checkScriptTerms(script(undefined, undefined, 'Join the boxes.'), registry),
    /bind-edges: shape word in narration: box/);
});

test('untimed review leads avoid terms while the defining cue remains in the transcript', () => {
  const story = {title: 'Connect names'};
  const chapters = script();
  chapters[0].scenes[0].point = 'Connect each node.';
  assert.throws(() => checkReviewTerms(story, chapters, registry), /names lead:.*node/);
  chapters[0].scenes[0].point = 'Connect the names.';
  assert.doesNotThrow(() => checkReviewTerms(story, chapters, registry));
  const transcript = '<figure><figcaption>' + definition + '</figcaption></figure>';
  assert.doesNotThrow(() => checkReviewHtmlTerms('<p>Connect the names.</p>' + transcript, registry));
  assert.throws(() => checkReviewHtmlTerms('<p>Connect the <i>node</i>.</p>' + transcript, registry),
    /outside its caption transcript/);
});

test('speech preparation expands the longer name before an embedded acronym', () => {
  const text = 'RAG GraphRAG';
  const [cue] = authoredLines({openingCaptions: [text], scenes: [],
    sources: [{shortName: 'RAG'}, {shortName: 'GraphRAG'}]});
  assert.equal(cue.text, text);
  assert.equal(cue.speechInput, '\u30e9\u30b0 \u30b0\u30e9\u30d5\u30e9\u30b0');
});

test('the document count has one spelling without changing the verified spoken words', () => {
  const old = '\u4e09\u3064\u306e\u6559\u6750\u6587\u66f8';
  const updated = '3\u3064\u306e\u6559\u6750\u6587\u66f8';
  const rules = {...registry, consistentDocumentCount: true};
  assert.equal(spokenDocumentCount(old), updated);
  assert.equal(spokenDocumentCount('\u4e09\u3064\u306e\u540d\u524d'), '\u4e09\u3064\u306e\u540d\u524d');
  assert.throws(() => checkScriptTerms(script(undefined, undefined, old), rules), /bind-edges: write/);
  assert.doesNotThrow(() => checkScriptTerms(script(undefined, undefined, updated), rules));
});
