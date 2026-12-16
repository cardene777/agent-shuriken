function eraseEvents(views, fps) {
  const duration = Math.round(.75 * fps);
  return views.slice(0, -1).map(view => {
    const start = view.end - duration;
    if (start <= view.rest) throw new Error(view.id + ': leave time for the finished art and the eraser');
    return {id: view.id, start, end: view.end, sample: start + Math.floor(duration / 2)};
  });
}

const angle = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const difference = (a, b) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) * 180 / Math.PI;

function penPathProblems(samples, reference) {
  const issues = [];
  for (const [i, point] of samples.entries()) {
    if (Math.hypot(point.x - reference[i].x, point.y - reference[i].y) > 1) {
      issues.push({frame: i, reason: 'pen leaves the stroke curve'});
    }
    if (!i || i === samples.length - 1) continue;
    const incoming = angle(samples[i - 1], point), outgoing = angle(point, samples[i + 1]);
    const sourceTurn = difference(angle(reference[i - 1], reference[i]), angle(reference[i], reference[i + 1]));
    const turn = difference(incoming, outgoing);
    if (turn > 28 && turn - sourceTurn > 12) issues.push({frame: i, reason: 'pen adds a sharp corner', turn, sourceTurn});
  }
  return issues;
}

function eraserPixels(data) {
  let count = 0;
  for (let i = 0; i < data.length; i += 3) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    if (Math.abs(r - 71) <= 13 && Math.abs(g - 125) <= 13 && Math.abs(b - 146) <= 13) count++;
  }
  return count;
}

module.exports = {eraseEvents, penPathProblems, eraserPixels};
