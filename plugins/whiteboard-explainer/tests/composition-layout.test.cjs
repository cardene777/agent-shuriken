const assert = require('node:assert/strict');
const test = require('node:test');
const {frame, frameRegions, layoutView} = require('../engine/src/videos/whiteboard/board/compositionLayout.cjs');
const {compositionScope, requireCompositionReview} = require('../engine/scripts/composition-review.cjs');
const approved = require('../examples/knowledge-graph/src/chapterTwoApprovedInk.json');

test('a 40 px heading move recomputes placement for every approved view without shrinking the ink', () => {
  assert.equal(approved.length, 22);
  for (const {id, ink: [x, y, width, height], alignment} of approved) {
    const headed = id !== 'opening';
    const compound = {id, x, y, width, height};
    const anchored = id === 'where-patterns-stop-caption-3';
    const place = headingShift => {
      const {art} = frameRegions({headed, headingShift});
      const offsets = anchored ? [alignment[0], Math.min(alignment[1], (art.height - height) / 2 - frame.artCaptionClearance)] : alignment;
      return layoutView('focus', [[compound]], art, {compound, alignment: offsets});
    };
    const normal = place(0), moved = place(-40);
    if (anchored) assert.ok(moved.y <= normal.y && moved.y >= normal.y - 20, id);
    else assert.equal(moved.y - normal.y, headed ? -20 : 0, id);
    assert.equal(moved.scale, 1, id);
    assert.equal(moved.x, normal.x, id);
  }
});

test('tree levels and mirror ports are solved inside the art area', () => {
  const {art} = frameRegions();
  const root = {id: 'root', width: 80, height: 80};
  const left = {id: 'left', width: 120, height: 70};
  const right = {id: 'right', width: 210, height: 70};
  const {items: [a, b, c]} = layoutView('tree', [[root], [left, right]], art);
  assert.ok(b.y - a.y - a.height >= 40);
  assert.equal(b.y, c.y);
  const {items: [l, r]} = layoutView('comparison', [[left, right]], art);
  assert.equal(l.ports.top.x + r.ports.top.x, art.x * 2 + art.width);
  assert.equal(l.y, r.y);
  const {items: [word1, word2, slot1, slot2]} = layoutView('correspondence', [[left, right], [root, root]], art);
  assert.equal(word1.ports.bottom.x, slot1.ports.top.x);
  assert.equal(word2.ports.bottom.x, slot2.ports.top.x);
  const {items: cycle} = layoutView('cycle', [[root, left, right]], art);
  assert.ok(cycle[0].y < cycle[1].y && cycle[0].y < cycle[2].y);
});

test('an oversize layout is rejected before drawing and cannot overlap to squeeze in', () => {
  const {art} = frameRegions();
  const item = {id: 'large', width: 900, height: 610};
  assert.throws(() => layoutView('tree', [[item], [item]], art, {minScale: .7}), /does not fit/);
  assert.throws(() => layoutView('flow', [[item, item]], art), /does not fit/);
});

test('shared edits invalidate every chapter and partial audits cannot publish', () => {
  const chapters = [{id: 'a'}, {id: 'b'}, {id: 'c'}];
  assert.deepEqual(compositionScope(chapters, [chapters[1]], 'old', 'current'), chapters);
  assert.deepEqual(compositionScope(chapters, [chapters[1]], 'current', 'current'), [chapters[1]]);
  assert.throws(() => requireCompositionReview(['a', 'b'], [{id: 'a', invalid: false}]), /every current view/);
  assert.throws(() => requireCompositionReview(['a', 'b'], [
    {id: 'a', invalid: false}, {id: 'b', invalid: true},
  ]), /passing audit/);
  assert.doesNotThrow(() => requireCompositionReview(['a', 'b'], [
    {id: 'a', invalid: false}, {id: 'b', invalid: false},
  ]));
});
