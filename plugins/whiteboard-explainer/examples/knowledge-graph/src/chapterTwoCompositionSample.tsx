import {Composition, useCurrentFrame} from 'remotion';
import story from '../story.json';
import {Stage} from './videos/styles-v2/frame';
import {CaptionBand} from './videos/whiteboard/board/BoardStage';
import {videoFrame} from './videos/whiteboard/board/pageFrame';
import {boardAccent, boardInk, connector, letter, symbol}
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
type Sample = {id: string; title: string; template: string; groups: Group[]; links?: Stroke[]};

const middle = 515;
const patternX = 377;
const step = 355;
const railOffset = 151;
const outputOffset = 166;
const slotOffset = 116;
const patternSlotWidth = 120;
const pattern: Group = {items: [[
  ...slot('wrong-who', '人', patternX - slotOffset, middle, patternSlotWidth, 145, boardAccent),
  letter('wrong-and', 'と', patternX, middle, 64, boardAccent),
  ...slot('wrong-what', '物', patternX + slotOffset, middle, patternSlotWidth, 145, boardAccent),
]]};

function rejected(id: string, x: number, y: number) {
  return [
    symbol(id + '-person', 'person', x - 98, y, 43),
    pen(id + '-link', `M${x - 49} ${y}h20`, boardInk, 5),
    symbol(id + '-tag', 'tag', x + 18, y, 43),
    letter(id + '-cross', '×', x + 97, y, 86),
  ];
}

function turn(number: number, count: number): Group {
  const x = patternX + step * number;
  const top = middle - (count - 1) * 65;
  const bottom = middle + (count - 1) * 65;
  const first = top - 42;
  const last = bottom + 42;
  const rail = (offset: number, tip: number) => `M${x + offset + tip} ${first}
    Q${x + offset} ${first} ${x + offset} ${first + 12} V${last - 12}
    Q${x + offset} ${last} ${x + offset + tip} ${last}`;
  return {items: [[
    letter('turn-' + number, number + '回目', x, first - 48, 64),
    pen('turn-input-' + number, rail(-railOffset, 8), boardInk, 5),
    ...Array.from({length: count}, (_, i) => rejected('turn-' + number + '-' + i, x, top + i * 130)).flat(),
    ...number < 3 ? [pen('turn-output-' + number, rail(outputOffset, -8), boardInk, 5)] : [],
  ]]};
}

function repeatLink(id: string, start: number, end: number) {
  const x = (start + end) / 2;
  const y = middle - 52;
  return [
    connector(id, point(start, middle), point(end, middle)),
    pen(id + '-repeat', `M${x + 8} ${y - 8}a10 10 0 1 0 1 13 M${x + 9} ${y - 15}
      l1 9 -9 -1`, boardInk, 4),
  ];
}

const growth = [turn(1, 1), turn(2, 2), turn(3, 4)];
const repeats = [
  ...repeatLink('pattern-to-one', patternX + slotOffset + patternSlotWidth / 2, patternX + step - railOffset),
  ...repeatLink('one-to-two', patternX + step + outputOffset, patternX + 2 * step - railOffset),
  ...repeatLink('two-to-four', patternX + 2 * step + outputOffset, patternX + 3 * step - railOffset),
];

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
const awardSlots = words.flatMap(word => {
  const text = slots.get(word.index);
  return text ? [{...word, name: text, slotWidth: word.index === 2 ? 120 : 151}] : [];
});
const awardGroups = awardSlots.map(({index, text, x, center, width, name, slotWidth}) => ({items: [[
  leftLabel('award-word-' + index, text, x, sentenceY, sentenceSize, boardInk),
  pen('award-underline-' + index, `M${x + 5} ${underlineY}q${(width - 10) / 2} 4 ${width - 10} 0`, boardInk, 5),
  pen('award-stem-' + index, `M${center} ${underlineY + 2}v${slotY - 70 - underlineY - 2}`, boardInk, 5),
  ...slot('award-slot-' + index, name, center, slotY, slotWidth, 140),
]]}));
const slotGaps = awardSlots.slice(1).map(({center, slotWidth}, i) => {
  const previous = awardSlots[i];
  return {left: previous.center + previous.slotWidth / 2, right: center - slotWidth / 2};
});
const tailGap = Math.min(...slotGaps.map(gap => (gap.right - gap.left - 67) / 2));
const lastSlot = awardSlots.at(-1)!;
const awardParticles = words.filter(word => !slots.has(word.index)).flatMap(({index, text, x}, i) => [
  leftLabel('award-word-' + index, text, x, sentenceY, sentenceSize, boardInk),
  i < slotGaps.length ? letter('award-particle-' + index, text, (slotGaps[i].left + slotGaps[i].right) / 2, slotY, 67)
    : leftLabel('award-particle-' + index, 'を受けた', lastSlot.center + lastSlot.slotWidth / 2 + tailGap, slotY, 65, boardAccent),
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
      connector('identity-followup', point(1109, 627), point(1050, 425), {bend: point(1164, 476)}),
      letter('identity-signpost', '後の章', 960, 344, 65),
      pen('identity-signpost-underline', 'M867 407q99 4 186 0l-3 18', boardInk, 5),
    ] : [],
  ];
}

export const samples: Sample[] = [
  {id: 'bootstrap-patterns-caption-7', title: wrong.label!, template: 'Three passes, one → two → four',
    groups: [pattern, ...growth], links: repeats},
  {id: 'where-patterns-stop-caption-1', title: closing[0].label!, template: 'Words mapped to slots',
    groups: awardGroups, links: [symbol('award-document', 'paper', 960, 244, 188), ...awardParticles]},
  {id: 'where-patterns-stop-caption-2', title: closing[1].label!, template: 'Two distinct graph nodes',
    groups: branches, links: identity(false)},
  {id: 'where-patterns-stop-caption-3', title: closing[2].label!, template: 'Same graph, identity question deferred',
    groups: branches, links: identity(true)},
];

export const sampleStrokes = (group: Group) => group.items.flat();

type Layer = 'all' | 'marks' | 'lines';

function SampleFrame({caption, layer}: {caption: string; layer: Layer}) {
  const sample = samples[useCurrentFrame()];
  const strokes = [...sample.groups.flatMap(sampleStrokes), ...sample.links ?? []];
  const marks = (stroke: Stroke) => stroke.mark?.kind === 'text' || stroke.mark?.kind === 'icon';
  return <Stage background="#fffef8">
    {strokes.filter(stroke => layer === 'all' || marks(stroke) === (layer === 'marks'))
      .map(stroke => <g key={stroke.id}>{stroke.draw(1)}</g>)}
    {layer === 'all' && <CaptionBand caption={caption}/>}
  </Stage>;
}

export function SampleRoot() {
  return <Composition id="chapter-two-composition-sample" {...videoFrame} fps={30}
    durationInFrames={samples.length} component={SampleFrame} defaultProps={{caption: '', layer: 'all' as Layer}}/>;
}
