const {pageFrameProblems, singlePageCamera, videoFrame} = require('../src/videos/whiteboard/board/pageFrame');
const {sourceCamera} = require('../src/videos/whiteboard/board/sourcePages');

function methodCues(chapter, timeline, pages) {
  const {captions, introductions} = chapter.methodPreview;
  const slides = new Map(timeline.slides.map(slide => [slide.id, slide]));
  const cues = introductions.map(intro => {
    const slide = slides.get(intro.line);
    const page = pages.find(page => page.id === intro.page);
    const fact = chapter.sources?.find(item => item.id === intro.source);
    const line = captions[intro.line] ?? slide?.caption;
    const offset = line?.indexOf(intro.phrase) ?? -1;
    if (!page || !fact || !slide || !intro.phrase || offset < 0 || !intro.label?.trim()) {
      throw new Error(intro.source + ': select an approved source, a page, and a phrase in the naming line');
    }
    if (fact.kind === 'paper' && (!fact.year || !line.includes(fact.year + '年') ||
        !intro.people.length || intro.people.some(name => !line.includes(name)))) {
      throw new Error(intro.source + ': say the researchers and publication year in the naming line');
    }
    // These stills use text positions as planning cues. Audio alignment comes after script approval.
    const start = slide.start + Math.floor((slide.end - slide.start) * offset / line.length);
    return {...intro, year: fact.kind === 'paper' ? fact.year : undefined, start, end: slide.end, caption: line};
  });
  for (const cue of cues) {
    cue.end = Math.min(cue.end, ...cues.filter(item => item.line === cue.line && item.start > cue.start).map(item => item.start));
    if (cue.end <= cue.start) throw new Error(cue.source + ': illustration has no drawing interval');
  }
  return cues;
}

function planMethodCues(chapter, timeline, pages, tools) {
  const cues = methodCues(chapter, timeline, pages);
  const {authoredPageSize} = chapter.methodPreview;
  const look = {cues, rows: chapter.methodPreview.pageRows, heading: chapter.methodPreview.heading,
    arrowLabel: chapter.methodPreview.arrowLabel};
  const frames = tools.peopleFrames(pages, look);
  const frameIssues = [...frames].flatMap(([id, frame]) => {
    if (authoredPageSize) {
      const draft = {...frame, ...authoredPageSize};
      const issues = pageFrameProblems(id, draft, singlePageCamera(draft));
      if (issues.length) return issues;
    }
    return pageFrameProblems(id, frame, sourceCamera(frames, [id]));
  });
  if (frameIssues.length) throw new Error(frameIssues.join('\n'));
  for (const page of tools.peoplePageIds(look)) {
    const people = frames.get(tools.peopleId(page));
    const method = frames.get(page);
    const {from, to} = tools.planPeopleCamera(frames, page);
    const width = Math.max(method.x + method.width, people.x + people.width) - Math.min(method.x, people.x);
    const bottom = to.y + to.width * (videoFrame.height - 104) / videoFrame.width;
    if (from.width >= to.width || width / to.width < .85 ||
        [method, people].some(rect => rect.y < to.y || rect.y + rect.height > bottom)) {
      throw new Error(page + ': the pullback must show two complete frames spanning at least 85% of the video width');
    }
    checkMethodInk(tools.methodInk(cues.filter(cue => cue.page === page), people));
  }
  return look;
}

function checkMethodInk(groups) {
  for (const {cue, strokes} of groups) {
    if (cue.year) {
      const paper = strokes.find(stroke => stroke.paperFor === cue.source);
      const people = strokes.filter(stroke => stroke.personFor === cue.source);
      if (!paper || people.length !== cue.people.length || cue.people.some((name, i) => !strokes.some(stroke =>
          stroke.id === people[i].id.replace(/-head$/, '-name') && stroke.mark?.text === name)) ||
          !strokes.some(stroke => stroke.id === cue.source + '-year' && stroke.mark?.text === cue.year + '年')) {
        throw new Error(cue.source + ': draw the named researchers, paper sheet and year in the naming line');
      }
    } else if (!strokes.some(stroke => stroke.toolFor === cue.source && stroke.mark?.iconName === 'tool') ||
        !strokes.some(stroke => stroke.mark?.text === cue.label)) {
      throw new Error(cue.source + ': draw and label the tool in the naming line');
    }
  }
}

module.exports = {methodCues, planMethodCues, checkMethodInk};
