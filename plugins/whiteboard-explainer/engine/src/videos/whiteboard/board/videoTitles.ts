import {ink, teal, gold, writingWidth} from '../kit';
import {label, pen, type Stroke} from '../part1/chapterCore';
import {createBoardTimeline, type BoardTimeline, type BoardSlide} from './timeline';

type Scene = {id: string; title: string; captions: {text: string; narration?: string}[]};
type Chapter = {id: string; title: string; point?: string; openingNarration?: string; scenes: Scene[]};
type Sheet = {id: string; title: string; ink: Record<string, readonly Stroke[]>;
  timeline: BoardTimeline; byScene: Record<string, string[]>};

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
  return {
    opening: {id: chapter.id + ':opening', number: heading, title: headingText(chapter.title), point, narration},
    scenes: chapter.scenes.map((scene, index) => ({
      id: scene.id + ':heading', number: sceneNumber(number, index + 1), title: headingText(scene.title),
    })),
  };
}

type Title = ReturnType<typeof titleBoards>['opening'] | ReturnType<typeof titleBoards>['scenes'][number];

const words = new Intl.Segmenter('ja', {granularity: 'word'});
const lineStartPunctuation = /^[\u3001\u3002\u300d\u300f\uff09\uff01\uff1f,.!?)]/u;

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
    for (const {index} of words.segment(rest)) {
      if (index > hardBreak) break;
      const left = rest.slice(0, index).trimEnd();
      const right = rest.slice(index).trimStart();
      if (writingWidth(left, 1) >= limit / 2 && writingWidth(right, 1) >= 5 &&
          !lineStartPunctuation.test(right)) cut = index;
    }
    lines.push(rest.slice(0, cut).trimEnd());
    rest = rest.slice(cut).trimStart();
  }
  return [...lines, rest];
}

export function titleLines(title: Title) {
  return [
    {role: 'number', text: title.number, size: 76, color: teal},
    ...wrap(title.title, 16).map(text => ({role: 'title', text, size: 94, color: ink})),
    ...('point' in title ? wrap(title.point, 14).map(text => ({role: 'point', text, size: 48, color: ink})) : []),
  ];
}

function drawTitle(title: Title, x: number): Stroke[] {
  const lines = titleLines(title);
  const lineGap = 56;
  const underlineGap = 64;
  const height = lines.reduce((total, {size}) => total + size * 1.08, 0) +
    (lines.length - 1) * lineGap + underlineGap;
  let top = 488 - height / 2;
  const strokes = lines.map(({role, text, size, color}, index) => {
    const height = size * 1.08;
    const stroke = label(`${title.id}-${role}-${index}`, text, x, top + height / 2, size, color);
    top += height + lineGap;
    return stroke;
  });
  const baseline = top - lineGap + underlineGap;
  strokes.push(pen(title.id + '-underline', `M${x - 590} ${baseline}q295 -10 590 0t590 0`, gold, 8));
  return strokes;
}

export function withVideoTitles(sheet: Sheet, chapter: Chapter, number: number, fps: number, lang?: string): Sheet {
  const {opening, scenes} = titleBoards(chapter, number, lang);
  const ink = {...sheet.ink};
  const timeline = sheet.timeline;
  // Keep the title ink in its own camera view so it can be erased independently of the sheet.
  const camera = {x: Math.min(...timeline.steps.map(step => step.cameraFrom.x)) - 2000, y: 0,
    width: 1920, height: 1080};
  const showTitle = (title: Title): BoardSlide => {
    ink[title.id] = drawTitle(title, camera.x + camera.width / 2);
    return {id: title.id, caption: 'narration' in title ? title.narration ?? '' : '', keepFinalHold: true, steps: [
      {type: 'camera', to: camera, seconds: 1 / fps},
      {type: 'draw', ids: [title.id], seconds: 'point' in title ? 3.5 : 1.2},
      {type: 'hold', seconds: 2.5},
      {type: 'erase', ids: [title.id], seconds: .5},
    ]};
  };
  const byScene = Object.fromEntries(chapter.scenes.map((scene, index) =>
    [scene.id, [scenes[index].id, ...sheet.byScene[scene.id]]]));
  const headings = new Map(chapter.scenes.map((scene, index) => [sheet.byScene[scene.id][0], scenes[index]]));
  const slides = timeline.slides.flatMap(slide => {
    const heading = headings.get(slide.id);
    if (!heading) return [slide];
    const original = timeline.steps.find(step => step.start === slide.start)!;
    return [showTitle(heading), {...slide, steps: [
      {type: 'camera' as const, to: original.cameraFrom, seconds: 1 / fps},
      ...slide.steps,
    ]}];
  });
  return {...sheet, ink, byScene, timeline: createBoardTimeline([showTitle(opening), ...slides], fps, camera)};
}
