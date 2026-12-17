const {readFileSync} = require('node:fs');

const reviewPoints = [
  ['sources', 'japanese', 'continuity', 'captions'],
  ['breaks', 'structure', 'scope'],
  ['artwork', 'lettering', 'geometry', 'visual-reference'],
  ['camera', 'ink-order', 'speech-timing'],
  ['video-evidence', 'both-voices', 'regression', 'review-player'],
];

function requireStepReview(text, nextStep) {
  if (!Number.isInteger(nextStep) || nextStep < 1 || nextStep > reviewPoints.length + 1) {
    throw new Error('The next step must be between 1 and 6');
  }
  const states = reviewPoints.map(() => new Map());
  const rounds = reviewPoints.map(() => 0);
  for (const line of text.split(/\r?\n/u)) {
    if (!/^\|\s*\d/u.test(line)) continue;
    const [step, round, point, finding, fix, result, ...extra] = line.split('|').slice(1, -1).map(field => field.trim());
    const i = Number(step) - 1;
    const number = Number(round);
    if (!reviewPoints[i]?.includes(point) || !Number.isInteger(number) || number < 1 ||
        number < rounds[i] || !finding || !fix || !/^(pass|open)$/u.test(result) || extra.length) {
      throw new Error('Invalid review row: ' + line);
    }
    if (states[i].get(point)?.round === number) throw new Error('Repeated review point in round: ' + point);
    rounds[i] = number;
    states[i].set(point, {result, round: number});
  }
  for (let i = 0; i < nextStep - 1; i++) {
    const blocked = reviewPoints[i].filter(point => states[i].get(point)?.result !== 'pass');
    if (blocked.length) throw new Error(`Step ${i + 1} is unreviewed or has open findings: ${blocked.join(', ')}`);
  }
}

if (require.main === module) {
  try {
    const [file, nextStep, ...extra] = process.argv.slice(2);
    if (!file || !nextStep || extra.length) throw new Error('Usage: node review-gate.cjs <chapter-review-log.md> <next-step>');
    requireStepReview(readFileSync(file, 'utf8'), Number(nextStep));
    console.log('Previous production steps are clear');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = {requireStepReview};
