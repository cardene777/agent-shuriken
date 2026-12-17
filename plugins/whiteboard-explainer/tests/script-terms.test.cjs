const assert = require('node:assert/strict');
const test = require('node:test');
const {checkScriptTerms} = require('../engine/scripts/script-terms.cjs');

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
