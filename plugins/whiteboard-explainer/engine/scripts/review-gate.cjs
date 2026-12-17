const {readFileSync} = require('node:fs');
const {join} = require('node:path');

const reviewPoints = [
  ['sources', 'japanese', 'continuity', 'captions'],
  ['breaks', 'structure', 'scope'],
  ['artwork', 'lettering', 'geometry', 'visual-reference'],
  ['camera', 'ink-order', 'speech-timing'],
  ['video-evidence', 'both-voices', 'regression', 'review-player'],
];
const visualSteps = new Set([3, 5]);
const reviewers = ['independent', 'first-viewer'];

function requireStillApproval(ledger, chapter, round) {
  const approval = chapter && ledger?.stillApprovals?.[chapter];
  if (!['approved', 'waived'].includes(approval?.decision) ||
      approval.round !== round ||
      typeof approval?.evidence !== 'string' || !approval.evidence.trim()) {
    throw new Error('Before rendering, record the owner’s still approval or explicit waiver for the chapter');
  }
}

function requireStepReview(text, nextStep, {ledger, chapter} = {}) {
  if (!Number.isInteger(nextStep) || nextStep < 1 || nextStep > reviewPoints.length + 1) {
    throw new Error('The next step must be between 1 and 6');
  }
  const states = reviewPoints.map(() => new Map());
  const rounds = reviewPoints.map(() => 0);
  for (const line of text.split(/\r?\n/u)) {
    if (!/^\|\s*\d/u.test(line)) continue;
    const [step, round, role, point, finding, fix, result, ...extra] = line.split('|').slice(1, -1).map(field => field.trim());
    const i = Number(step) - 1;
    const number = Number(round);
    const permitted = role === 'generator' ? reviewPoints[i]?.includes(point) :
      visualSteps.has(i + 1) && reviewers.includes(role) && role === point;
    if (!permitted || !Number.isInteger(number) || number < 1 ||
        number < rounds[i] || !finding || !fix || !/^(pass|open)$/u.test(result) || extra.length) {
      throw new Error('Invalid review row: ' + line);
    }
    const key = role + '/' + point;
    if (states[i].get(key)?.round === number) throw new Error('Repeated review point in round: ' + key);
    rounds[i] = number;
    states[i].set(key, {result, round: number});
  }
  for (let i = 0; i < nextStep - 1; i++) {
    const blocked = reviewPoints[i].filter(point => states[i].get('generator/' + point)?.result !== 'pass');
    if (visualSteps.has(i + 1)) {
      for (const role of reviewers) {
        const state = states[i].get(role + '/' + role);
        if (state?.result !== 'pass' || state.round !== rounds[i]) blocked.push(role);
      }
    }
    if (blocked.length) throw new Error(`Step ${i + 1} is unreviewed or has open findings: ${blocked.join(', ')}`);
  }
  if (nextStep >= 5) requireStillApproval(ledger, chapter, rounds[2]);
}

function requireChapterStepReview(root, log, chapter, nextStep) {
  const ledger = nextStep >= 5 ? JSON.parse(readFileSync(join(root, 'approved.json'), 'utf8')) : undefined;
  requireStepReview(readFileSync(join(root, 'review-log', log), 'utf8'), nextStep, {ledger, chapter});
}

if (require.main === module) {
  try {
    const [file, nextStep, ledger, chapter, ...extra] = process.argv.slice(2);
    if (!file || !nextStep || Boolean(ledger) !== Boolean(chapter) || extra.length) {
      throw new Error('Usage: node review-gate.cjs <chapter-review-log.md> <next-step> [<approved.json> <chapter-id>]');
    }
    requireStepReview(readFileSync(file, 'utf8'), Number(nextStep), {
      chapter, ledger: ledger ? JSON.parse(readFileSync(ledger, 'utf8')) : undefined,
    });
    console.log('Previous production steps are clear');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = {requireStepReview, requireChapterStepReview};
