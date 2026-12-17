const test = require('node:test');
const assert = require('node:assert/strict');
const {checkConnectorEnds} = require('../engine/scripts/check-connector-ends.cjs');

function fixture() {
  const bounds = (x, y, width, height) => ({x, y, width, height});
  const strokes = [
    {id: 'document-one', item: 'doc-one', bounds: bounds(50, 20, 160, 100)},
    {id: 'first-sentence', item: 'doc-one', bounds: bounds(65, 50, 100, 24), text: {content: 'Marie'}},
    {id: 'document-two', item: 'doc-two', bounds: bounds(50, 120, 160, 100)},
    {id: 'second-sentence', item: 'doc-two', bounds: bounds(65, 160, 100, 24), text: {content: 'Other'}},
    {id: 'name', item: 'name-label', bounds: bounds(85, 265, 90, 40)},
    {id: 'person-text', item: 'name-label', bounds: bounds(95, 270, 70, 30), text: {content: 'Marie'}},
    {id: 'line', connector: true, route: [{x: 130, y: 120}, {x: 130, y: 265}]},
  ];
  const geometry = [[{strokes}]];
  const actions = strokes.map(({id}, i) => ({part: 0, id, start: 10 * i, end: 10 * i + 9}));
  const binding = {0: {line: ['document-one', 'name', 'extract-name']}};
  return {strokes, geometry, actions, binding};
}

test('a leader needs its actual source and two completed items at the first frame', () => {
  const {geometry, actions, binding} = fixture();
  assert.deepEqual(checkConnectorEnds(geometry, actions, binding), {connectors: 1, problems: []});
  actions.find(action => action.id === 'first-sentence').end = 61;
  assert.match(checkConnectorEnds(geometry, actions, binding).problems[0].message, /source is still being drawn/);
});

test('a leader touching another document fails the source text check', () => {
  const {geometry, actions, binding} = fixture();
  binding[0].line[0] = 'document-two';
  assert.match(checkConnectorEnds(geometry, actions, binding).problems[0].message, /does not supply the name/);
});

test('a floating stroke fails even when both endpoint items have been drawn', () => {
  const {strokes, geometry, actions, binding} = fixture();
  const stroke = strokes.find(stroke => stroke.id === 'line');
  stroke.route[0].y += 28;
  assert.match(checkConnectorEnds(geometry, actions, binding).problems[0].message, /source misses document-one/);
  assert.match(checkConnectorEnds(geometry, actions, {}).problems[0].message, /distinct declared source and target/);
});
