import {getBoundingBox, scalePath, translatePath} from '@remotion/paths';
import {Composition, useCurrentFrame} from 'remotion';
import story from '../story.json';
import {chapterTwoProof} from './chapterTwoProof';
import {Stage} from './videos/styles-v2/frame';
import {CaptionBand} from './videos/whiteboard/board/BoardStage';
import {videoFrame} from './videos/whiteboard/board/pageFrame';
import {boardAccent, boardInk, connector, letter, pairMark, symbol}
  from './videos/whiteboard/board/teachingDrawingParts';
import {writingWidth} from './videos/whiteboard/kit';
import {enclosure, leftLabel, pen, type Stroke} from './videos/whiteboard/part1/chapterCore';

const {material, terms} = story.example;
const chapter = story.chapters.find(chapter => chapter.id === 'extract-with-rules')!;
const closing = chapter.scenes.find(scene => scene.id === 'where-patterns-stop')!.captions;
const wrong = chapter.scenes.find(scene => scene.id === 'bootstrap-patterns')!.captions[6];
const point = (x: number, y: number) => ({x, y});
const slot = (id: string, text: string, x: number, y: number, width: number, height: number, color = boardInk) =>
  [enclosure(id, x, y, width, height, color), letter(id + '-label', text, x, y, 64, color)];

type Group = {items: Stroke[][]};
type Sample = {id: string; title: string; template: string; split: 'x' | 'y' | 'interleaved'; groups: Group[]; links?: Stroke[]};

const loopCamera = chapterTwoProof.animation!.windows['matching-sentence'];
const loopScale = videoFrame.width / loopCamera.width;
const loopPoint = (x: number, y: number) => point((x - loopCamera.x) * loopScale, (y - loopCamera.y) * loopScale);
function loopPath(d: string) {
  const original = getBoundingBox(d);
  const target = loopPoint(original.x1, original.y1);
  const scaled = scalePath(d, loopScale, loopScale);
  const scaledBounds = getBoundingBox(scaled);
  return translatePath(scaled, target.x - scaledBounds.x1, target.y - scaledBounds.y1);
}
const loopArrows = chapterTwoProof.art.find(item => item.id === 'pairs')!.strokes
  .filter(stroke => stroke.id === 'pair-to-pattern' || stroke.id === 'pattern-to-pair')
  .map(stroke => pen(stroke.id, loopPath(stroke.path!.d), boardInk, stroke.path!.width * loopScale));
const known = loopPoint(2651, 1131);
const who = loopPoint(2152, 1365);
const what = loopPoint(2350, 1365);
const wrongPattern = [
  ...slot('wrong-who', '人', who.x, who.y, 128, 123, boardAccent),
  letter('wrong-and', 'と', (who.x + what.x) / 2, who.y, 68, boardAccent),
  ...slot('wrong-what', '物', what.x, what.y, 128, 123, boardAccent),
];
const loop: Group = {items: [
  [...pairMark('known', known.x, known.y, loopScale), letter('known-label', '分かっている組', known.x, loopPoint(2651, 1220).y, 54)],
  loopArrows,
  wrongPattern,
]};

function rejected(id: string, x: number, y: number) {
  return [
    symbol(id + '-person', 'person', x - 78, y, 43),
    pen(id + '-link', `M${x - 29} ${y}h20`, boardInk, 5),
    symbol(id + '-tag', 'tag', x + 38, y, 43),
    letter(id + '-cross', '×', x + 117, y, 86),
  ];
}

const growth: Group = {items: [[
  ...rejected('turn-four-a', 356, 252), ...rejected('turn-four-b', 635, 252),
  ...rejected('turn-four-c', 356, 327), ...rejected('turn-four-d', 635, 327),
  connector('two-becomes-four', point(220, 426), point(220, 340)),
  ...rejected('turn-two-a', 356, 442), ...rejected('turn-two-b', 635, 442),
  connector('one-becomes-two', point(220, 650), point(220, 479)),
  ...rejected('turn-one', 398, 638), pen('first-outcome-base', 'M311 700q111 4 237 0', boardInk, 5),
  pen('outcome-turn', 'M311 700 Q220 704 220 650', boardInk, 5),
]]};
const growthLink = connector('wrong-produces-pairs', point(who.x - 64, who.y), point(548, 700),
  {bend: point(539, 728)});

const phrase = [terms.alias, 'は', '1903年', 'に', terms.prize, 'を受けた。'];
if (phrase.join('') !== material[1].join('')) throw new Error('Award example must match the source document');
const sentenceSize = 56;
let left = (videoFrame.width - writingWidth(phrase.join(''), sentenceSize)) / 2;
const words = phrase.map((text, index) => {
  const x = left;
  const width = writingWidth(text, sentenceSize);
  left += width;
  return {text, index, x, center: x + width / 2, width};
});
const slots = new Map([[0, '人'], [2, '年'], [4, '賞']]);
const sentenceY = 401;
const slotY = 717;
const underlineY = 460;
const awardGroups = words.filter(word => slots.has(word.index)).map(({index, text, x, center, width}) => ({items: [[
  leftLabel('award-word-' + index, text, x, sentenceY, sentenceSize, boardInk),
  pen('award-underline-' + index, `M${x + 5} ${underlineY}q${(width - 10) / 2} 4 ${width - 10} 0`, boardInk, 5),
  pen('award-stem-' + index, `M${center} ${underlineY + 2}v${slotY - 70 - underlineY - 2}`, boardInk, 5),
  ...slot('award-slot-' + index, slots.get(index)!, center, slotY, index === 2 ? 120 : 151, 140),
]]}));
const awardParticles = words.filter(word => !slots.has(word.index)).flatMap(({index, text, x, center}) => [
  leftLabel('award-word-' + index, text, x, sentenceY, sentenceSize, boardInk),
  letter('award-particle-' + index, text === 'を受けた。' ? 'を受けた' : text, center, slotY,
    index === 5 ? 65 : 67, index === 5 ? boardAccent : boardInk),
]);

function branch(side: 'left' | 'right'): Group {
  const leftSide = side === 'left';
  const x = leftSide ? 672 : 1248;
  const outer = leftSide ? 528 : 1392;
  return {items: [
    [symbol(side + '-object', leftSide ? 'tag' : 'trophy', outer, 249, 146),
      letter(side + '-object-name', leftSide ? terms.polonium : terms.prize, outer, 362, 60)],
    [connector(side + '-edge', point(x + (leftSide ? -48 : 48), 518), point(outer, 424)),
      letter(side + '-edge-label', leftSide ? '発見した' : '受けた', leftSide ? 382 : 1513, 469, 61)],
    [symbol(side + '-person', 'person', x, 636, 208),
      letter(side + '-name', leftSide ? terms.marie : terms.alias, x, 777, 66)],
  ]};
}

const branches = [branch('left'), branch('right')];
function identity(resolvedLater: boolean): Stroke[] {
  const color = resolvedLater ? boardAccent : boardInk;
  const dash = 'M810 627h38M875 627h39M941 627h38M1006 627h39M1072 627h38';
  return [pen('possible-identity', dash, color, 7),
    letter('identity-question', '＝？', 960, 546, 106, color),
    ...resolvedLater ? [
      connector('identity-followup', point(974, 627), point(974, 794)),
      letter('identity-signpost', '後の章', 960, 851, 65),
    ] : [],
  ];
}

export const samples: Sample[] = [
  {id: 'bootstrap-patterns-caption-7', title: wrong.label!, template: 'Multiplication through the existing loop',
    split: 'interleaved', groups: [growth, loop], links: [growthLink]},
  {id: 'where-patterns-stop-caption-1', title: closing[0].label!, template: 'Words mapped to slots', split: 'x',
    groups: awardGroups, links: [symbol('award-document', 'paper', 960, 244, 188), ...awardParticles]},
  {id: 'where-patterns-stop-caption-2', title: closing[1].label!, template: 'Two distinct graph nodes',
    split: 'x', groups: branches, links: identity(false)},
  {id: 'where-patterns-stop-caption-3', title: closing[2].label!, template: 'Same graph, identity question deferred',
    split: 'x', groups: branches, links: identity(true)},
];

export const sampleStrokes = (group: Group) => group.items.flat();

type Layer = 'all' | 'marks' | 'lines' | 'group';

function SampleFrame({caption, layer, group}: {caption: string; layer: Layer; group: number}) {
  const sample = samples[useCurrentFrame()];
  const strokes = layer === 'group' ? sampleStrokes(sample.groups[group])
    : [...sample.groups.flatMap(sampleStrokes), ...sample.links ?? []];
  const marks = (stroke: Stroke) => stroke.mark?.kind === 'text' || stroke.mark?.kind === 'icon';
  return <Stage background="#fffef8">
    {strokes.filter(stroke => layer === 'all' || layer === 'group' || marks(stroke) === (layer === 'marks'))
      .map(stroke => <g key={stroke.id}>{stroke.draw(1)}</g>)}
    {layer === 'all' && <CaptionBand caption={caption}/>}
  </Stage>;
}

export function SampleRoot() {
  return <Composition id="chapter-two-composition-sample" {...videoFrame} fps={30}
    durationInFrames={samples.length} component={SampleFrame} defaultProps={{caption: '', layer: 'all' as Layer, group: -1}}/>;
}
