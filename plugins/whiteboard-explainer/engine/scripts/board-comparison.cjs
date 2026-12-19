const digits = /-?(?:\d+(?:\.\d+)?|\.\d+)/gu;
const horizontal = (x, y, end, ink) => ['scope', `M ${x} ${y} H ${end}`, ink];
const txt = (value, x, y, size = 43) => ['text', String(value), x, y, size];
const readNumbers = mark => (mark?.[1]?.match(digits) ?? []).map(Number);
const near = (a, b) => Math.abs(a - b) <= 0.02;
const positive = value => Number.isFinite(value) && value > 0;
const barHeight = 64;
const rowPitch = 174;
const valueSize = 41;
const valueWidth = value => Array.from(value).reduce((width, char) =>
  width + (/^[\x20-\x7e]$/u.test(char) ? .57 : 1), 0) * valueSize + 8;

function comparisonMarks(chart, x, y, width) {
  if (!positive(width) || !Number.isFinite(x) || !Number.isFinite(y)) throw new Error('Invalid chart area');
  if (chart.kind === 'bars') {
    const {title, rows, maximum, unit = ''} = chart;
    if (!title || !positive(maximum) || rows.length !== 2 ||
        rows.some(([label, value]) => !label || !Number.isFinite(value) || value < 0 || value > maximum)) {
      throw new Error('A bar comparison needs a measure, a shared scale and two nonnegative values');
    }
    return [['text-left', title, x, y - 135, 45],
      ...rows.flatMap(([label, value], index) => {
        const rowY = y + index * rowPitch;
        const end = x + width * value / maximum;
        const ink = index ? 'place' : 'thing';
        const valueText = value + unit;
        return [['text-left', label, x, rowY - 37, 43],
          ['comparison-bar', `M ${x} ${rowY} H ${end} v ${barHeight} H ${x} Z`, ink],
          ['text-left', valueText, x + width - valueWidth(valueText), rowY - 37, valueSize]];
      }),
      ['scope', `M ${x - 13} ${y - 106} V ${y + 258} H ${x + width}`, 'thing'],
      txt('0\u304b\u3089' + maximum + unit, x + width - 130, y + 294, 38)];
  }
  const {minimum, maximum, lower, upper, mean, title, unit = ''} = chart;
  if (chart.kind !== 'interval' || !title ||
      ![minimum, maximum, lower, upper, mean].every(Number.isFinite) ||
      !(minimum <= lower && lower <= mean && mean <= upper && upper <= maximum && minimum < 0 && maximum > 0)) {
    throw new Error('An interval needs ordered values and a scale containing the zero reference');
  }
  const at = value => x + width * (value - minimum) / (maximum - minimum);
  const tick = (value, top, size, ink) => ['scope', `M ${at(value)} ${top} v ${size}`, ink];
  const signed = value => value > 0 ? '+' + value : String(value).replace('-', '−');
  return [['text-left', title, x, y - 106, 45], horizontal(x, y + 32, x + width, 'thing'),
    tick(0, y - 75, 152, 'thing'), txt('0', at(0), y + 112),
    horizontal(at(lower), y, at(upper), 'place'),
    tick(lower, y - 17, 34, 'place'), tick(upper, y - 17, 34, 'place'),
    tick(mean, y - 14, 28, 'place'), txt(signed(lower), at(lower), y - 49),
    txt(signed(upper), at(upper), y - 49), txt('\u5e73\u5747 ' + signed(mean) + unit, at(mean), y - 49)];
}

function checkComparisonMarks(chart, marks) {
  const {width} = chart;
  if (!positive(width)) throw new Error('A comparison needs a positive scale width');
  if (chart.kind === 'bars') {
    const rows = [marks[2], marks[5]].map(readNumbers);
    if (rows.some(([start, , end, , back], i) =>
      !near(end - start, width * chart.rows[i][1] / chart.maximum) || !near(back, start)) ||
      !near(rows[0][0], rows[1][0])) throw new Error('Bar lengths must be proportional and start at the same zero');
    const [, , , axisEnd] = readNumbers(marks[7]);
    if (!near(axisEnd, rows[0][0] + width)) throw new Error('The horizontal axis must show the common scale');
    const [, , , titleY, titleSize] = marks[0];
    const textHalfHeight = size => size / 2;
    const titleGap = marks[1][3] - textHalfHeight(marks[1][4]) - titleY - textHalfHeight(titleSize);
    for (const [index, [start, top, , height]] of rows.entries()) {
      const [label, bar, value] = marks.slice(1 + index * 3, 4 + index * 3);
      const labelGap = top - label[3] - textHalfHeight(label[4]);
      if (labelGap < 12 || (!index && titleGap < 2 * labelGap)) {
        throw new Error('Leave twice the label-to-bar gap above the first label');
      }
      if (bar[0] !== 'comparison-bar' || bar[2] !== (index ? 'place' : 'thing') || height < 58) {
        throw new Error('Use substantial filled bars in gray and green');
      }
      if (value[0] !== 'text-left' || value[4] !== valueSize || value[2] < start ||
          value[2] + valueWidth(value[1]) > axisEnd + 0.02) {
        throw new Error('Keep every value label inside the axis width');
      }
    }
    return;
  }
  const [x, , right] = readNumbers(marks[1]);
  const [, , high] = readNumbers(marks[4]);
  const at = value => x + width * (value - chart.minimum) / (chart.maximum - chart.minimum);
  if (!near(right - x, width) ||
      ![0, chart.lower, chart.upper, chart.mean].every((v, i) => near(readNumbers(marks[[2, 5, 6, 7][i]])[0], at(v))) ||
      !near(readNumbers(marks[4])[0], at(chart.lower)) || !near(high, at(chart.upper))) {
    throw new Error('Interval and zero marker must share one linear scale');
  }
}

module.exports = {comparisonMarks, checkComparisonMarks};
