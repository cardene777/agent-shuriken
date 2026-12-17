const {readFileSync} = require('node:fs');

function verifyApprovals(file, evidence, scope, {legacy = false, preserved = false, boardStillsOnly = false,
  retainedBoard = false, features = []} = {}) {
  if (boardStillsOnly && scope !== 'canvas') throw new Error('Board stills are checked only in the canvas phase');
  const {version, decisions} = JSON.parse(readFileSync(file, 'utf8'));
  if (version !== 1 || !Array.isArray(decisions) || !decisions.length) throw new Error('Invalid approval ledger');
  const ids = new Set(), checks = new Set();
  for (const {id, decision, check, phase, legacyBaseline, retainedBoardOnly, feature} of decisions) {
    if (!id || !decision || !check || !['proof', 'video', 'canvas', 'sample', 'plan'].includes(phase) || ids.has(id) || checks.has(check)) {
      throw new Error('Invalid or repeated approval entry: ' + id);
    }
    ids.add(id);
    checks.add(check);
    if (retainedBoardOnly && !retainedBoard) continue;
    if (feature && !features.includes(feature)) continue;
    if (phase !== scope && (phase !== 'proof' || boardStillsOnly || scope === 'sample' || scope === 'plan')) continue;
    if (legacy && legacyBaseline && preserved && evidence[check] === 'baseline') continue;
    if (!Object.hasOwn(evidence, check) || evidence[check] !== true) throw new Error('Unverified owner approval: ' + id + ' (' + check + ')');
  }
  for (const check of Object.keys(evidence)) {
    if (!checks.has(check)) throw new Error('Approval evidence has no ledger entry: ' + check);
  }
  return [...ids];
}

module.exports = {verifyApprovals};
