import {ink, teal, gold, writingWidth} from '../kit';
import {label, pen, type Stroke} from '../part1/chapterCore';
import {paceSlides} from './boardInk';
import type {ReviewPage} from './pageLayout';
import type {ContinuousProof} from './continuousSheet';
import {createBoardTimeline, splitCaption, type BoardTimeline, type BoardSlide} from './timeline';

type Scene = {id: string; title: string; captions: {text: string; narration?: string}[]};
type Chapter = {id: string; title: string; point?: string; openingNarration?: string;
  verbatimCaptions?: boolean; sourceDocuments?: string[]; scenes: Scene[]};
type Sheet = {id: string; title: string; ink: Record<string, readonly Stroke[]>;
  timeline: BoardTimeline; persistentSheet?: boolean; openingInk?: string[]; byScene: Record<string, string[]>;
  reviewPages?: readonly ReviewPage[]; continuousProof?: ContinuousProof};

export const headingText = (title: string) => title.replace(/[\u3001\u3002]/gu, '');
export const chapterNumber = (number: number, lang?: string) =>
  lang === 'ja' ? `\u7b2c${number}\u7ae0` : `Chapter ${number}`;
export const sceneNumber = (chapter: number, scene: number) => `${chapter}-${scene}`;

export function titleBoards(chapter: Chapter, number: number, lang?: string) {
  const heading = chapterNumber(number, lang);
  const firstCaption = chapter.scenes[0].captions[0];
  const point = chapter.point ?? firstCaption.text;
  const narration = firstCaption.narration
    ? chapter.openingNarration ?? `${heading}\u3001${chapter.title.replace(/\u3002+$/u, '')}\u3002${point}`
    : undefined;
  const spokenTitle = narration?.match(/^[^\u3002]+\u3002/u)?.[0];
  const caption = chapter.verbatimCaptions && narration ? narration
    : spokenTitle && headingText(spokenTitle).includes(headingText(chapter.title))
    ? narration!.slice(spokenTitle.length).trim() || point : point;
  return {
    opening: {id: chapter.id + ':opening', number: heading, title: headingText(chapter.title), point, narration, caption,
      documentSheet: Boolean(chapter.sourceDocuments?.length),
      captionParts: chapter.verbatimCaptions ? splitCaption(caption) : undefined},

  };
}

type Title = ReturnType<typeof titleBoards>['opening'];

const words = new Intl.Segmenter('ja', {granularity: 'word'});
const lineStartPunctuation = /^[\u3001\u3002\u300d\u300f\uff09\uff01\uff1f,.!?)]/u;
const lineStartParticle = /^(?:\u304b\u3089|\u307e\u3067|\u3088\u308a|[\u3092\u306b\u304c\u306f\u306e\u3068\u3067\u3078\u3082\u3084])/u;

function wrap(text: string, limit: number) {
  const lines: string[] = [];
  let rest = text.trim();
  while (writingWidth(rest, 1) > limit) {
    const chars = Array.from(rest);
    let end = 1;
    while (writingWidth(chars.slice(0, end + 1).join(''), 1) <= limit) end++;
    while (end > 1 && lineStartPunctuation.test(chars[end])) end--;
    const hardBreak = chars.slice(0, end).join('').length;
    let cut = hardBreak;
    let afterParticle = -1;
    for (const {index, segment} of words.segment(rest)) {
      if (index > hardBreak) break;
      const left = rest.slice(0, index).trimEnd();
      const right = rest.slice(index).trimStart();
      if (writingWidth(left, 1) < limit / 2 || lineStartPunctuation.test(right)) continue;
      if (writingWidth(right, 1) < 5 && index !== afterParticle) continue;
      const particle = right.match(lineStartParticle)?.[0];
      if (particle) {
        // Attaching a standalone particle can leave a final word shorter than the usual minimum.
        if (segment === particle) afterParticle = index + segment.length;
        continue;
      }
      cut = index;
    }
    lines.push(rest.slice(0, cut).trimEnd());
    rest = rest.slice(cut).trimStart();
  }
  return [...lines, rest];
}

export function titleLines(title: Title) {
  return [
    {role: 'number', text: title.number, size: title.documentSheet ? 48 : 76, color: teal},
    ...wrap(title.title, 16).map(text => ({role: 'title', text,
      size: title.documentSheet ? 75 * 1920 / 2240 : Math.max(94, Math.min(180, 450 / writingWidth(text, 1))), color: ink})),
  ];
}

export function drawTitle(title: Title, x: number, centerY = 488, scale = 1): Stroke[] {
  const lines = titleLines(title).map(line => ({...line, size: line.size * scale}));
  const lineGap = 50 * scale;
  const underlineGap = 22 * scale;
  const height = lines.reduce((total, {size}) => total + size * 1.08, 0) +
    (lines.length - 1) * lineGap + underlineGap;
  let top = centerY - height / 2;
  const strokes = lines.map(({role, text, size, color}, index) => {
    const height = size * 1.08;
    const stroke = label(`${title.id}-${role}-${index}`, text, x, top + height / 2, size, color);
    if (title.narration?.includes(text)) stroke.mark!.spokenAs = text;
    top += height + lineGap;
    return stroke;
  });
  const lastTitle = strokes.at(-1)!.mark!;
  const titleWidth = writingWidth(lastTitle.text!, lastTitle.textSize!);
  const halfWidth = titleWidth * .54;
  const baseline = top - lineGap + underlineGap;
  strokes.push(pen(title.id + '-underline',
    `M${x - halfWidth} ${baseline}q${halfWidth / 2} ${-10 * scale} ${halfWidth} 0t${halfWidth} 0`, gold,
    Math.min(8 * scale, titleWidth * .06)));
  return strokes;
}

export function withVideoTitles(sheet: Sheet, chapter: Chapter, number: number, fps: number, lang?: string): Sheet {
  const {opening} = titleBoards(chapter, number, lang);
  const ink = {...sheet.ink};
  const timeline = sheet.timeline;
  const firstCamera = timeline.steps[0].cameraFrom;
  const openingInk = sheet.openingInk ?? [];
  // When opening ink shares the reading area, erase only the title and start the cards in place.
  const camera = openingInk.length ? firstCamera : {x: Math.min(...timeline.steps.map(step => step.cameraFrom.x)) - 2000, y: 0,
    width: 1920, height: 1080};
  const showOpening = (title: Title): BoardSlide => {
    const scale = camera.width / 1920;
    const x = camera.x + camera.width / 2;
    ink[title.id] = drawTitle(title, x, camera.y + 488 * scale, scale);
    const labels = ink[title.id].flatMap(stroke => stroke.mark ?? []);
    const titleWidth = Math.max(...labels.map(label => label.w));
    const titleHeight = Math.max(...labels.map(label => label.y + label.h / 2)) -
      Math.min(...labels.map(label => label.y - label.h / 2)) + 26;
    const width = title.documentSheet ? camera.width
      : Math.min(camera.width, Math.max(590, titleWidth / .64, titleHeight * 1920 / (976 * .77)));
    const view = {x: x - width / 2, y: camera.y + 488 * scale * (1 - width / camera.width),
      width, height: width * 9 / 16};
    return {id: title.id, caption: title.caption, captionParts: title.captionParts, steps: [
      {type: 'camera', to: view, seconds: 1 / fps},
      {type: 'draw', ids: [title.id], seconds: 1.2},
      openingInk.length ? {type: 'hold', seconds: 1.65, minimum: 'fill'} : {type: 'hold', seconds: 2.5},
      {type: 'erase', ids: [title.id], seconds: .28},
      ...openingInk.length ? [
        {type: 'draw' as const, ids: openingInk, seconds: 5},
        {type: 'hold' as const, seconds: 2.5},
      ] : [],
    ]};
  };
  const [first, ...rest] = timeline.slides;
  const slides = [showOpening(opening), openingInk.length ? first : {...first, steps: [
    {type: sheet.persistentSheet ? 'turn' as const : 'camera' as const, to: firstCamera,
      seconds: sheet.persistentSheet ? 1.1 : 1 / fps}, ...first.steps,
  ]}, ...rest];
  return {...sheet, ink, timeline: createBoardTimeline(paceSlides(slides, ink, fps), fps, camera)};
}
