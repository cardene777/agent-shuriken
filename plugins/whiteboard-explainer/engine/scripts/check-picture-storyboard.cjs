const {getLength} = require('@remotion/paths');

function inkShare(ink, writingWidth) {
  let text = 0;
  let picture = 0;
  for (const stroke of ink) {
    const mark = stroke.mark;
    if (mark?.text) {
      // Estimate painted area from glyph coverage and visible stroke length.
      text += writingWidth(mark.text, mark.textSize) * mark.textSize * .24;
    } else {
      const length = stroke.inkLength ?? (stroke.path ? getLength(stroke.path.d) : 0);
      picture += length * (stroke.path?.width ?? 7);
    }
  }
  return picture ? text / (text + picture) : 1;
}

function checkPictureStoryboard(chapter, plan, writingWidth) {
  const configuration = chapter.pictureFirst;
  const captions = new Map(chapter.scenes.flatMap(scene =>
    scene.captions.map(({text, narration}, i) => {
      if (text !== narration) throw new Error(scene.id + ': caption must equal speech');
      return [scene.id + '-caption-' + (i + 1), text];
    })));
  for (const [id, value] of Object.entries(configuration.captions)) {
    if (!captions.has(id) || typeof value !== 'string' || !value.trim()) throw new Error('Invalid picture-first caption ' + id);
    captions.set(id, value);
  }
  const seen = new Map();
  const beats = new Set();
  for (const beat of plan.beats) {
    if (beats.has(beat.id) || !/^[a-z][a-z0-9-]*$/.test(beat.id) || !beat.lines.length) {
      throw new Error('A storyboard beat needs its own ID and caption lines');
    }
    beats.add(beat.id);
    for (const line of beat.lines) {
      if (!captions.has(line) || seen.has(line)) throw new Error('Duplicate or unknown storyboard line ' + line);
      seen.set(line, beat);
    }
    for (const stroke of beat.ink) {
      const mark = stroke.mark;
      if (mark?.text && !beat.sentence && (mark.text.includes('・') || writingWidth(mark.text, 1) > 12)) {
        throw new Error(beat.id + ': use short labels without dot joins');
      }
    }
    const share = inkShare(beat.ink, writingWidth);
    if (share === 1 || (!beat.sentence && share > .4)) {
      throw new Error(beat.id + ': text ink share exceeds 40% or the beat needs a picture');
    }
  }
  if ([...captions.keys()].some(id => !seen.has(id)) || plan.whole.length !== 4 ||
      new Set(plan.whole).size !== 4 || plan.whole.some(id => !beats.has(id))) {
    throw new Error('Cover every line and select four distinct drawings for the whole sheet');
  }
  const overview = plan.whole.flatMap(id => plan.beats.find(beat => beat.id === id).ink);
  if (inkShare(overview, writingWidth) > .4) throw new Error('Whole-sheet text ink share exceeds 40%');
  for (const {line, source, people} of configuration.introductions) {
    const fact = chapter.sources?.find(item => item.id === source);
    const beat = seen.get(line);
    const caption = captions.get(line);
    if (!fact || !beat || !caption) throw new Error('Introduction needs an approved source and its own cue');
    if (fact.kind === 'paper') {
      const peopleInk = beat.ink.filter(stroke => stroke.personFor === source);
      const paper = beat.ink.find(stroke => stroke.paperFor === source);
      if (!people.length || peopleInk.length < people.length || people.some(name => !caption.includes(name) ||
          !beat.ink.some(stroke => stroke.mark?.text === name && peopleInk.some(person =>
            stroke.id === person.id.replace(/-head$/, '-name')))) ||
          !caption.includes(fact.year + '年') || !paper || !beat.ink.some(stroke =>
            stroke.id === paper.id.replace(/-sheet$/, '-year') && stroke.mark?.text === fact.year + '年')) {
        throw new Error(source + ': name the year and draw the named researchers and paper with this line');
      }
    } else if (!beat.ink.some(stroke => stroke.toolFor === source && stroke.mark?.iconName === 'tool')) {
      throw new Error(source + ': draw the named tool with this line');
    }
  }
  return captions;
}

module.exports = {checkPictureStoryboard};
