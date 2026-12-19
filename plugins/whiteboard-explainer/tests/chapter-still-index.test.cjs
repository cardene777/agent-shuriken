const test = require('node:test');
const assert = require('node:assert/strict');
const {chapterStillIndexProblems} = require('../engine/scripts/chapter-still-index.cjs');

test('the unified review needs one switch and each narrated still exactly where expected', () => {
  const expected = [{number: '1', pages: [{image: 'ch1/title.svg', narration: ['Opening narration']}]},
    {number: '2', pages: [{image: 'ch2/title.svg', narration: ['Second chapter']},
      {image: 'ch2/part.svg', narration: ['The example']}] }];
  const html = expected.map(({number, pages}) =>
    `<a href="#chapter-${number}" data-chapter="${number}">Chapter</a><section id="still-chapter-${number}">` +
    pages.map(({image, narration}) => `<article><p>${narration[0]}</p><img src="${image}"></article>`).join('') +
    '</section>').join('');
  assert.deepEqual(chapterStillIndexProblems(html, expected), []);
  assert.match(chapterStillIndexProblems(html.replace('data-chapter="2"', 'data-chapter="1"'), expected).join(), /selector/u);
  assert.match(chapterStillIndexProblems(html.replace('The example', 'Other narration'), expected).join(), /narration differs/u);
});
