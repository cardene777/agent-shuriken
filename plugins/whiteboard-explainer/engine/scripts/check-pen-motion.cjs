const {getLength, getPointAtLength, getSubpaths} = require('@remotion/paths');
const {createElement} = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
const {markerPoses} = require('./marker-poses.cjs');
const {penPathProblems} = require('../src/videos/whiteboard/board/presentationMotion.cjs');

function checkCurveStrokes(scenes, fps = 30) {
  const {Trace, SmoothMarkerPath} = require('../src/videos/whiteboard/kit');
  return scenes.flatMap(({id, strokes}) => {
    const paths = strokes.flatMap(stroke => (stroke.path?.d || stroke.route?.inkPath)
      ? getSubpaths(stroke.path?.d ?? stroke.route.inkPath) : []);
    const issues = [];
    for (const d of new Set(paths)) {
      const length = getLength(d);
      // Short marks can be written in one or two frames and have no in-stroke turn.
      const frames = Math.max(3, Math.ceil(length / 2100 * fps));
      const fractions = Array.from({length: frames}, (_, i) => (i + .5) / frames);
      const expected = fractions.map(fraction => getPointAtLength(d, length * fraction));
      const actual = fractions.map(p => markerPoses(renderToStaticMarkup(
        createElement('svg', null,
          createElement(SmoothMarkerPath.Provider, {value: true}, createElement(Trace, {d, p, tip: true})))))[0]);
      if (length < 6) continue;
      if (actual.some(point => !point)) issues.push(id + ': missing marker on a sampled stroke');
      else if (penPathProblems(actual, expected).length) issues.push(id + ': marker makes a turn absent from its stroke');
    }
    return [...new Set(issues)];
  });
}

module.exports = {checkCurveStrokes};
