function speechBoardTiming(stops, natural, clips, phraseRanges, pace, fps) {
  const budgets = {}, pointing = {};
  const leads = stops.map((_, i) => natural.filter(frame => frame.i === i && frame.readingFrame === undefined).length);
  const counts = stops.map((_, i) => natural.filter(frame => frame.i === i).length);
  const settle = Math.ceil(.6 * fps);
  for (const [i, stop] of stops.entries()) {
    const clip = clips[stop.id];
    if (!clip || clip.text !== stop.text || clip.trials.at(-1)?.status !== 'match') {
      throw new Error('Missing verified speech for ' + stop.id);
    }
    const speech = Math.ceil(clip.seconds * fps);
    budgets[stop.id] = Math.max(counts[i], leads[i] + speech) + settle;
    for (const {phrase, markIds} of stop.pointsTo ?? []) {
      const range = phraseRanges[stop.id]?.[phrase];
      if (!range) throw new Error('Missing spoken interval for ' + phrase);
      const from = Math.ceil(range[0] * fps), until = Math.min(speech, Math.floor(range[1] * fps));
      if (until - from < 2 * markIds.length) throw new Error('Spoken interval too short to point to ' + phrase);
      markIds.forEach((id, index) => {
        const start = from + Math.floor((until - from) * index / markIds.length);
        const end = from + Math.floor((until - from) * (index + 1) / markIds.length);
        pointing[id] = {start, frames: end - start, phrase, cue: stop.id};
      });
    }
    if (pace[i] < 1 || budgets[stop.id] < leads[i] + Math.max(speech, pace[i]) + settle) {
      throw new Error('Camera moves before speech and drawing settle: ' + stop.id);
    }
  }
  return {budgets, pointing, leads, settle};
}

module.exports = {speechBoardTiming};
