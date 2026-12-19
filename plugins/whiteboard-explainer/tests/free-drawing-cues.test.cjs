const test = require('node:test');
const assert = require('node:assert/strict');
const {recordedLines} = require('../engine/scripts/check-free-drawing-video.cjs');

const chapter = {
  openingNarration: 'Chapter two. An introduction.',
  scenes: [{id: 'first', captions: [{narration: 'One sentence. Another sentence.'}]}],
};

const texts = {
  title: 'Chapter two.',
  'title-part-2': ' An introduction.',
  'first-caption-1': 'One sentence.',
  'first-caption-1-part-2': ' Another sentence.',
};
const clips = Object.fromEntries(Object.entries(texts).map(([id, text]) => [id, {text}]));
const cues = Object.keys(texts).map(id => ({id}));

test('the title and introduction remain separate while an existing split may reconstruct a content caption', () => {
  assert.deepEqual(recordedLines({...chapter, openingNarration: 'Chapter two\u3002 An introduction.'}, cues,
    {...clips, title: {text: 'Chapter two\u3002'}}), [
    {id: 'title', text: 'Chapter two\u3002'}, ...Object.entries(texts).slice(1).map(([id, text]) => ({id, text})),
  ]);
});

test('an omitted recording or a changed word fails the narration gate', () => {
  const original = {...chapter, openingNarration: 'Chapter two\u3002 An introduction.'};
  const verified = {...clips, title: {text: 'Chapter two\u3002'}};
  assert.throws(() => recordedLines(original, cues.slice(0, -1), verified), /first-caption-1/);
  assert.throws(() => recordedLines(original, cues,
    {...verified, 'first-caption-1-part-2': {text: ' A different sentence.'}}), /first-caption-1/);
});
