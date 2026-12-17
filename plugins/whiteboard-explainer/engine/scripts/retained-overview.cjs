const minimumHoldSeconds = 2.5;
const closingSilenceSeconds = 1;
const deliveryHoldSeconds = 3;

function overviewEndFrame(rest, speechEnd, fps) {
  return Math.max(rest + Math.ceil(deliveryHoldSeconds * fps), speechEnd + Math.ceil(closingSilenceSeconds * fps));
}

function overviewHoldProblems({rest, end}, speechEnd, actualFrames, fps) {
  const problems = [];
  if (end !== actualFrames) problems.push('overview does not end at the last decoded video frame');
  if (end - rest < Math.ceil(minimumHoldSeconds * fps)) problems.push('complete whole board holds for less than 2.5 seconds');
  if (end - speechEnd < Math.ceil(closingSilenceSeconds * fps)) problems.push('video ends less than one second after closing speech');
  return problems;
}

const isInk = (rgb, i) => rgb[i] + rgb[i + 1] + rgb[i + 2] < 525;
const isPenColor = (r, g, b) => r >= 25 && r <= 83 && g >= 115 && g <= 165 &&
  b >= 106 && b <= 155 && g - r > 53 && g - b >= 2 && g - b <= 26;

function overviewFrameDiff(reference, rendered, width, height) {
  const tile = 64;
  const columns = Math.ceil(width / tile);
  const differences = new Uint16Array(columns * Math.ceil(height / tile));
  let changedInk = 0, largestTile = 0, penPixels = 0;
  function nearby(x, y, test) {
    for (let row = Math.max(0, y - 1); row <= Math.min(height - 1, y + 1); row++) {
      for (let col = Math.max(0, x - 1); col <= Math.min(width - 1, x + 1); col++) {
        if (test((row * width + col) * 3)) return true;
      }
    }
    return false;
  }
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 3;
    const approvedInk = isInk(reference, i), actualInk = isInk(rendered, i);
    if (approvedInk !== actualInk && !nearby(x, y, offset =>
      approvedInk ? isInk(rendered, offset) : isInk(reference, offset))) {
      const index = Math.floor(y / tile) * columns + Math.floor(x / tile);
      largestTile = Math.max(largestTile, ++differences[index]);
      changedInk++;
    }
    const r = rendered[i], g = rendered[i + 1], b = rendered[i + 2];
    if (isPenColor(r, g, b) && !nearby(x, y, offset => Math.abs(r - reference[offset]) <= 38 &&
      Math.abs(g - reference[offset + 1]) <= 38 && Math.abs(b - reference[offset + 2]) <= 38)) penPixels++;
  }
  return {changedInk, largestTile, penPixels};
}

function overviewFrameProblems(diff) {
  const problems = [];
  // Allow one-pixel encoded edges without hiding a local missing outline.
  if (diff.changedInk > 40 || diff.largestTile > 12) problems.push('ink differs from the approved whole board');
  if (diff.penPixels > 3) problems.push('pen present on the completed whole board');
  return problems;
}

module.exports = {overviewEndFrame, overviewHoldProblems, overviewFrameDiff, overviewFrameProblems};
