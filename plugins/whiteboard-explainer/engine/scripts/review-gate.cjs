const {existsSync, readFileSync} = require('node:fs');
const {createHash} = require('node:crypto');
const {basename, dirname, join, resolve} = require('node:path');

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

function requireStepReview(text, nextStep, {ledger, chapter, intake = false} = {}) {
  if (!Number.isInteger(nextStep) || nextStep < 1 || nextStep > reviewPoints.length + 1) {
    throw new Error('The next step must be between 1 and 6');
  }
  const points = intake ? reviewPoints.map((list, i) =>
    i === 0 ? [...list, 'script-links'] : i === 1 ? [...list, 'chapter-recap'] : list) : reviewPoints;
  const rolesFor = step => visualSteps.has(step) ? reviewers :
    intake && step === 1 ? ['first-viewer'] : [];
  const states = points.map(() => new Map());
  const rounds = reviewPoints.map(() => 0);
  for (const line of text.split(/\r?\n/u)) {
    if (!/^\|\s*\d/u.test(line)) continue;
    const [step, round, role, point, finding, fix, result, ...extra] = line.split('|').slice(1, -1).map(field => field.trim());
    const i = Number(step) - 1;
    const number = Number(round);
    const permitted = role === 'generator' ? points[i]?.includes(point) :
      rolesFor(i + 1).includes(role) && role === point;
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
    const blocked = points[i].filter(point => states[i].get('generator/' + point)?.result !== 'pass');
    for (const role of rolesFor(i + 1)) {
      const state = states[i].get(role + '/' + role);
      if (state?.result !== 'pass' || state.round !== rounds[i]) blocked.push(role);
    }
    if (blocked.length) throw new Error(`Step ${i + 1} is unreviewed or has open findings: ${blocked.join(', ')}`);
  }
  if (nextStep >= 5) requireStillApproval(ledger, chapter, rounds[2]);
  return rounds[2];
}

function requireFirstGlances(stills, record, round, {compareRevision = false, standaloneVisual = false} = {}) {
  if (!Array.isArray(stills) || !stills.length || record.round !== round ||
      !Array.isArray(record.views) || record.views.length !== stills.length) {
    throw new Error('First-viewer evidence must cover each still in the current round');
  }
  const entries = new Map(record.views.map(view => [view.file, view]));
  const previous = new Map((record.previous?.views ?? []).map(view => [view.file, view.sha256]));
  if (compareRevision && (!Number.isInteger(record.previous?.round) || record.previous.round >= round ||
      previous.size !== stills.length || stills.some(still => !/^[a-f0-9]{64}$/u.test(previous.get(still.file) ?? '')))) {
    throw new Error('A revised still review needs the prior drawing hashes for comparison');
  }
  for (const {file, sha256} of stills) {
    const view = entries.get(file);
    if (!view || view.sha256 !== sha256 || view.result !== 'pass' ||
        ![view.takeaway, view.entry, view.reason].every(value => typeof value === 'string' && value.trim())) {
      throw new Error('First-viewer must describe the takeaway, reading entry and reason for passing ' + file);
    }
    if (standaloneVisual) {
      const look = view.firstLook;
      const picture = look?.illustration;
      if (look?.beforeComparison !== true ||
          ![look.heading, look.composition].every(answer =>
            answer?.result === 'pass' && typeof answer.reason === 'string' && answer.reason.trim()) ||
          !['relevant', 'none-needed'].includes(picture?.result) ||
          ![picture.subject, picture.purpose].every(value => typeof value === 'string' && value.trim())) {
        throw new Error('First-viewer must verify heading, composition and illustration before comparing ' + file);
      }
    }
    if (previous.has(file) && previous.get(file) !== sha256 &&
        (!['clearer', 'as-clear'].includes(view.comparison?.result) ||
         typeof view.comparison?.reason !== 'string' || !view.comparison.reason.trim())) {
      throw new Error('First-viewer must confirm the revised drawing is at least as clear as its predecessor: ' + file);
    }
  }
}

function requireReviewedStills(root, log, round, options) {
  const chapter = /^(ch[1-9]\d*)\.md$/u.exec(log)?.[1];
  if (!chapter) throw new Error('Expected a numbered chapter review log');
  const review = join(root, 'review');
  const html = readFileSync(join(review, chapter + '-free-drawing.html'), 'utf8');
  const paths = [...html.matchAll(/<img src="((?:ch[1-9]\d*-free-drawing)\/(?:part-\d+|title)\.svg)"/gu)]
    .map(([, file]) => ({file, sha256: createHash('sha256').update(readFileSync(join(review, file))).digest('hex')}));
  const record = JSON.parse(readFileSync(join(root, 'review-log', chapter + '-first-viewer.json'), 'utf8'));
  requireFirstGlances(paths, record, round, options);
}

function requireIntakeStillApproval(root, log, chapter, round) {
  const ledger = JSON.parse(readFileSync(join(root, 'approved.json'), 'utf8'));
  const approved = ledger.stillApprovals?.[chapter];
  requireStillApproval(ledger, chapter, round);
  if (approved.decision !== 'approved') throw new Error('Record the owner’s explicit still approval');
  const page = join(root, 'review', basename(log, '.md') + '-free-drawing.html');
  const digest = createHash('sha256').update(readFileSync(page)).digest('hex');
  if (approved.reviewSha256 !== digest) {
    throw new Error('Record the owner’s approval for the reviewed still page and transcript hash');
  }
}

function requireChapterStepReview(root, log, chapter, nextStep) {
  const intake = existsSync(join(root, 'intake.json'));
  const ledger = nextStep >= 4 ? JSON.parse(readFileSync(join(root, 'approved.json'), 'utf8')) : undefined;
  const round = requireStepReview(readFileSync(join(root, 'review-log', log), 'utf8'), nextStep,
    {ledger, chapter, intake});
  if (nextStep >= 4) {
    const comparisonFrom = ledger?.stillComparisons?.[chapter];
    requireReviewedStills(root, log, round, {compareRevision: Number.isInteger(comparisonFrom) && round >= comparisonFrom,
      standaloneVisual: ledger?.standaloneVisualReview === true});
  }
  if (intake && nextStep >= 5) requireIntakeStillApproval(root, log, chapter, round);
  return round;
}

if (require.main === module) {
  try {
    const [file, nextStep, ledger, chapter, ...extra] = process.argv.slice(2);
    if (!file || !nextStep || Boolean(ledger) !== Boolean(chapter) || extra.length) {
      throw new Error('Usage: node review-gate.cjs <chapter-review-log.md> <next-step> [<approved.json> <chapter-id>]');
    }
    const log = basename(file);
    const logDirectory = dirname(resolve(file));
    const root = dirname(logDirectory);
    const intake = existsSync(join(root, 'intake.json'));
    const decisions = ledger ? JSON.parse(readFileSync(ledger, 'utf8')) : undefined;
    const round = requireStepReview(readFileSync(file, 'utf8'), Number(nextStep),
      {chapter, ledger: decisions, intake});
    if (Number(nextStep) >= 4 && basename(logDirectory) === 'review-log' && /^ch[1-9]\d*\.md$/u.test(log)) {
      const comparisonFrom = decisions?.stillComparisons?.[chapter];
      requireReviewedStills(root, log, round, {
        compareRevision: Number.isInteger(comparisonFrom) && round >= comparisonFrom,
        standaloneVisual: decisions?.standaloneVisualReview === true});
    }
    if (intake && Number(nextStep) >= 5) requireIntakeStillApproval(root, log, chapter, round);
    console.log('Previous production steps are clear');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = {requireStepReview, requireChapterStepReview, requireFirstGlances, requireIntakeStillApproval};
