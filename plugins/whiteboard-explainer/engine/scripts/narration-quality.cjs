function narrationQuality(clips, {allowUnverified = false} = {}) {
  const report = {transcription: [], unverified: []};
  for (const [id, clip] of Object.entries(clips)) {
    const acoustic = clip.acoustic;
    const verdict = clip.trials?.at(-1)?.status;
    if (verdict === 'match' && (!acoustic || acoustic.status === 'match')) continue;
    if (verdict === 'mismatch' && acoustic?.status === 'transcription') {
      const proof = acoustic.transcription;
      if (proof?.accepted === true && proof.source?.trim() && proof.transcription?.trim() &&
          Array.isArray(proof.targets) && proof.targets.length &&
          proof.targets.every(target => typeof target === 'string' && target && clip.text.includes(target))) {
        report.transcription.push(id);
        continue;
      }
    }
    if (verdict !== 'mismatch' || acoustic?.status !== 'mismatch' || !allowUnverified) {
      throw new Error('Incorrect verified clip for ' + id);
    }
    report.unverified.push(id);
  }
  return report;
}

module.exports = {narrationQuality};
