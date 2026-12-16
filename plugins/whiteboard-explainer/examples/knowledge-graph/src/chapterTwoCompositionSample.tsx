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
type Sample = {
  id: string; title: string; template: string; groups: Group[]; links?: Stroke[];
  textUnits?: string[][];
  entities?: {box: string; name: string}[];
};

type Node = {x: number; y: number; width: number; height: number; ink: Stroke[]};
function patternRoot(): Node {
  const x = 585, y = 212, width = 320, height = 116;
  return {x, y, width, height, ink: [
    enclosure('wrong-pattern', x, y, width, height, boardAccent),
    letter('wrong-rule', '人 と 物', x, y - 4, 55, boardAccent),
  ]};
}

function rejected(id: string, x: number, y: number): Node {
  const width = 256, height = 80;
  return {x, y, width, height, ink: [
    enclosure(id, x, y, width, height, boardInk),
    symbol(id + '-person', 'person', x - 74, y - 1, 27),
    pen(id + '-link', `M${x - 30} ${y}h12`, boardInk, 5),
    symbol(id + '-tag', 'tag', x + 32, y, 27),
    symbol(id + '-cross', 'cross', x + 82, y + 1, 29),
  ]};
}

const root = patternRoot();
const turns = [
  [rejected('turn-1', 960, 431)],
  [rejected('turn-2-left', 600, 612), rejected('turn-2-right', 1320, 612)],
  [420, 780, 1140, 1500].map((x, i) => rejected('turn-3-' + i, x, 793)),
];
const tree = [root, ...turns.flat()].map(node => ({items: [node.ink]}));
const treeLinks = turns.flatMap((row, level) => row.map((child, i) => {
  const parent = level === 0 ? root : turns[level - 1][Math.floor(i / 2)];
  const port = Math.sign(child.x - parent.x) * parent.width * (level === 0 ? .4 : .25);
  const to = point(child.x, child.y - child.height / 2);
  return connector('branch-' + level + '-' + i, point(parent.x + port, parent.y + parent.height / 2),
    to, {bend: point(to.x, to.y - 42)});
}));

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

const nameY = 665, nameHeight = 110;
const thingY = 285, thingHeight = 126;
const graph = [
  {id: 'left', x: 527, width: 493, name: terms.marie, objectX: 520, objectWidth: 450,
    object: terms.polonium, symbol: 'tag', rail: 407, relation: '発見した', labelX: 570},
  {id: 'right', x: 1433, width: 381, name: terms.alias, objectX: 1295, objectWidth: 645,
    object: terms.prize, symbol: 'trophy', rail: 1510, relation: '受けた', labelX: 1380},
] as const;

const branches: Group[] = graph.map(({id, x, width, name, objectX, objectWidth, object, symbol: kind, rail, relation, labelX}) => ({items: [[
  enclosure(id + '-object-box', objectX, thingY, objectWidth, thingHeight, boardInk),
  symbol(id + '-object', kind, objectX - objectWidth / 2 + 68, thingY, 63),
  letter(id + '-object-name', object, objectX + 42, thingY, 56),
  connector(id + '-edge', point(rail, nameY - nameHeight / 2), point(rail, thingY + thingHeight / 2)),
  letter(id + '-edge-label', relation, labelX, 447, 56),
  symbol(id + '-person', 'person', x, 532, 76),
  enclosure(id + '-person-box', x, nameY, width, nameHeight, boardInk),
  letter(id + '-name', name, x, nameY, 54),
]]}));
const entities = graph.flatMap(({id}) => [
  {box: id + '-object-box', name: id + '-object-name'}, {box: id + '-person-box', name: id + '-name'},
]);

const leftDash = graph[0].x + graph[0].width / 2;
const rightDash = graph[1].x - graph[1].width / 2;
const identityX = (leftDash + rightDash) / 2;
const dashY = nameY;
const flagY = 848, flagWidth = 230, flagHeight = 108;
const flagPort = flagY - 58;
function identity(resolvedLater: boolean): Stroke[] {
  const color = resolvedLater ? boardAccent : boardInk;
  const dashes = [`M${leftDash} ${dashY}h42`, `M${leftDash + 62} ${dashY}h49`,
    `M${rightDash - 111} ${dashY}h49`, `M${rightDash - 42} ${dashY}h42`].join('');
  return [pen('possible-identity', dashes, color, 6),
    letter('identity-question', '＝？', identityX, dashY, 96, color),
    ...resolvedLater ? [
      connector('identity-followup', point(rightDash - 88, dashY), point(identityX, flagPort),
        {bend: point(rightDash - 88, 737)}),
      enclosure('identity-flag', identityX, flagY, flagWidth, flagHeight, boardInk, [], false,
        'M-115 -58Q-8 -61 115 -58L100 0L115 50Q-3 54 -115 50Z'),
      letter('identity-signpost', '後の章', identityX - 8, flagY - 4, 50),
    ] : [],
  ];
}

export const samples: Sample[] = [
  {id: 'bootstrap-patterns-caption-7', title: wrong.label!, template: 'A tree of wrong pairs',
    groups: tree, links: treeLinks},
  {id: 'where-patterns-stop-caption-1', title: closing[0].label!, template: 'Words mapped to slots',
    groups: awardGroups, links: [symbol('award-document', 'paper', 960, 244, 188), ...awardParticles],
    textUnits: [words.map(({index}) => 'award-word-' + index)]},
  {id: 'where-patterns-stop-caption-2', title: closing[1].label!, template: 'Boxed entities and bound relations',
    groups: branches, links: identity(false), entities},
  {id: 'where-patterns-stop-caption-3', title: closing[2].label!, template: 'The same graph with a follow-up flag',
    groups: branches, links: identity(true), entities},
];

export const sampleStrokes = (group: Group) => group.items.flat();

type Layer = 'all' | 'marks' | 'lines' | 'boxes';

function SampleFrame({caption, layer}: {caption: string; layer: Layer}) {
  const sample = samples[useCurrentFrame()];
  const strokes = [...sample.groups.flatMap(sampleStrokes), ...sample.links ?? []];
  const marks = (stroke: Stroke) => stroke.mark?.kind === 'text' || stroke.mark?.kind === 'icon';
  return <Stage background="#fffef8">
    {strokes.filter(stroke => layer === 'all' || (layer === 'boxes' ? stroke.mark?.kind === 'enclosure' : marks(stroke) === (layer === 'marks')))
      .map(stroke => <g key={stroke.id}>{stroke.draw(1)}</g>)}
    {layer === 'all' && <CaptionBand caption={caption}/>}
  </Stage>;
}

export function SampleRoot() {
  return <Composition id="chapter-two-composition-sample" {...videoFrame} fps={30}
    durationInFrames={samples.length} component={SampleFrame} defaultProps={{caption: '', layer: 'all' as Layer}}/>;
}
