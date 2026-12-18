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
  assert.deepEqual(checkConnectorEnds(geometry, actions, binding), {connectors: 1, problems: [], shaped: 0, shapeProblems: []});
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

test('framed items need facing center ports and routes cannot be diagonal lines or S-curves', () => {
  const {rectangleConnectorProblems, routeShape} = require('../engine/scripts/connector-shape.cjs');
  const from = {x: 0, y: 0, width: 100, height: 100};
  const to = {x: 300, y: 70, width: 100, height: 100};
  const quadratic = (a, b, c) => Array.from({length: 21}, (_, i) => {
    const t = i / 20, j = 1 - t;
    return {x: j*j*a.x + 2*j*t*b.x + t*t*c.x, y: j*j*a.y + 2*j*t*b.y + t*t*c.y};
  });
  const fromCenter = {x: 112, y: 50}, toCenter = {x: 288, y: 120};
  assert.deepEqual(rectangleConnectorProblems(quadratic(fromCenter, {x: 224, y: 54}, toCenter), from, to, true), []);
  assert.match(rectangleConnectorProblems(quadratic(fromCenter, {x: 200, y: 85}, toCenter), from, to, true).join(), /diagonal/u);
  assert.match(rectangleConnectorProblems(quadratic({x: 112, y: 3}, {x: 224, y: 4}, toCenter), from, to, true).join(), /facing sides/u);
  assert.match(rectangleConnectorProblems(quadratic(fromCenter, {x: 315, y: 54}, toCenter), from, to, true).join(), /facing sides/u);
  const bend = Array.from({length: 30}, (_, i) => ({x: i * 8, y: Math.sin(i / 4) * 20}));
  assert.ok(routeShape(bend).turns > 0);
});

test('a statement of missing evidence must have a bound leader to the source', () => {
  const {strokes, geometry, actions, binding} = fixture();
  strokes.push({id: 'note', item: 'note', annotation: true, text: {content: '\u7814\u7a76\u5148\u306e\u8a18\u8f09\u306a\u3057'}});
  assert.match(checkConnectorEnds(geometry, actions, binding).problems.at(-1).message, /Omission note/u);
});
