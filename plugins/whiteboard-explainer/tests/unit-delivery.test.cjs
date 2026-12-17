const test = require('node:test');
const assert = require('node:assert/strict');
const {unitTimeline} = require('../engine/scripts/unit-delivery.cjs');

const fps = 30;
const camera = x => ({x, y: 0, width: 1920, height: 1080});
const recap = {camera: {...camera(1600), width: 3840, height: 2160}, areas: ['first', 'second'], file: 'recap-2.png'};
const stops = [
  {id: 'opening', area: 'opening', text: 'opening', camera: camera(0)},
  {id: 'first', area: 'first', text: 'first', camera: camera(1810), pointsTo: [{phrase: 'first', markIds: ['mark']}]},
  {id: 'second', area: 'second', text: 'second', camera: camera(3620)},
  {id: 'closing', area: 'closing', text: 'closing', camera: camera(5430)},
];
const proof = {plan: {stops, paceFrames: [3, 12, 54, 14]}, reviews: [
  {stops: ['opening']}, {stops: ['first', 'second'], recap}, {stops: ['closing']},
]};
const clips = Object.fromEntries(stops.map(stop => [stop.id, {text: stop.text, seconds: 1.2, trials: [{status: 'match'}]}]));

test('only the completed split unit pulls back, after speech and drawing settle', () => {
  const timeline = unitTimeline(proof, clips, {first: {first: [.1, .7]}}, fps);
  assert.equal(timeline.recaps.length, 1);
  const [delivered] = timeline.recaps;
  assert.equal(delivered.id, 'second');
  assert.deepEqual(delivered.areas, recap.areas);
  for (const [i, view] of timeline.views.entries()) {
    assert.ok(view.holdEnd - Math.max(timeline.cues[i].end, view.rest) >= 18);
  }
  assert.equal(timeline.views[2].drawingFrames, 54);
  assert.equal(timeline.pointing.mark.start, 3);
  assert.equal(timeline.pointing.mark.start + timeline.pointing.mark.frames, 21);
  assert.equal(timeline.counts.reduce((sum, count) => sum + count, 0), timeline.length);
  assert.equal(timeline.frames.at(-1).i, stops.length - 1);
  assert.equal(timeline.frames.findLast(frame => frame.i === stops.length - 1 && frame.moving).transition, 1);
  assert.ok(timeline.views.at(-1).end - timeline.views.at(-1).rest >= 75);
});

test('timed pointing refuses an unverified spoken interval', () => {
  assert.throws(() => unitTimeline(proof, clips, {}, fps), /Missing spoken interval/);
});
