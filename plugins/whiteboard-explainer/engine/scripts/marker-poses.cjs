const identity = [1, 0, 0, 1, 0, 0];
const multiply = ([a, b, c, d, e, f], [g, h, i, j, k, l]) =>
  [a*g+c*h, b*g+d*h, a*i+c*j, b*i+d*j, a*k+c*l+e, b*k+d*l+f];

function transform(value) {
  let matrix = identity;
  for (const [, name, parameters] of (value ?? '').matchAll(/(translate|scale|rotate|matrix)\(([^)]+)\)/g)) {
    const [x, y, z, ...rest] = parameters.split(/[ ,]+/).map(Number);
    if (name === 'translate') matrix = multiply(matrix, [1, 0, 0, 1, x, y ?? 0]);
    if (name === 'scale') matrix = multiply(matrix, [x, 0, 0, y ?? x, 0, 0]);
    if (name === 'rotate') {
      const angle = x * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
      const about = y === undefined ? [c, s, -s, c, 0, 0] :
        [c, s, -s, c, y - c*y + s*z, z - s*y - c*z];
      matrix = multiply(matrix, about);
    }
    if (name === 'matrix') matrix = multiply(matrix, [x, y, z, ...rest]);
  }
  return matrix;
}

// Read the emitted SVG, including parent transforms, rather than guessing
// where the marker should have been from the timeline's elapsed fraction.
function markerPoses(markup) {
  const stack = [identity], markers = [];
  for (const [tag] of markup.matchAll(/<\/?g\b[^>]*>/g)) {
    if (tag.startsWith('</')) {
      stack.pop();
      continue;
    }
    const matrix = multiply(stack.at(-1), transform(tag.match(/\btransform="([^"]+)"/)?.[1]));
    if (!tag.endsWith('/>')) stack.push(matrix);
    if (tag.includes('data-marker-tip=')) markers.push({x: matrix[4], y: matrix[5],
      angle: Math.atan2(matrix[1], matrix[0]) * 180 / Math.PI});
  }
  return markers;
}

module.exports = {markerPoses};
