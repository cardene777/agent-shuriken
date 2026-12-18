const minimumIllustrationHeight = 100;
const minimumIllustrationWidth = 76;

function measureIllustrations(strokes, camera) {
  const scale = 1920 / camera.width;
  return strokes.filter(stroke => stroke.illustration && stroke.bounds)
    .map(({id, illustration, bounds}) => ({id, illustration,
      width: bounds.width * scale, height: bounds.height * scale}));
}

function mainIllustrations(strokes, camera) {
  return measureIllustrations(strokes, camera).filter(({width, height}) =>
    width >= minimumIllustrationWidth && height >= minimumIllustrationHeight);
}

function readingArtworkProblems(reviews, teachingParts) {
  if (!Array.isArray(reviews) || reviews.length !== teachingParts.size ||
      new Set(reviews.map(review => review.part)).size !== teachingParts.size) return ['Missing teaching drawings'];
  return reviews.flatMap(({part, headingOffset, illustrations}) => {
    if (!teachingParts.has(part)) return ['Unexpected teaching drawing ' + part];
    const problems = [];
    if (!Number.isFinite(headingOffset) || headingOffset > 2) problems.push('Heading moved in drawing ' + part);
    if (!Array.isArray(illustrations) || illustrations.some(({width, height}) =>
      !(width >= minimumIllustrationWidth && height >= minimumIllustrationHeight))) {
      problems.push('Invalid measured main illustration in drawing ' + part);
    }
    return problems;
  });
}

module.exports = {measureIllustrations, mainIllustrations, readingArtworkProblems,
  minimumIllustrationHeight, minimumIllustrationWidth};
