import {Composition, useCurrentFrame} from 'remotion';
import story from '../story.json';
import {Stage} from './videos/styles-v2/frame';
import {CaptionBand} from './videos/whiteboard/board/BoardStage';
import {videoFrame} from './videos/whiteboard/board/pageFrame';
import {illustrationInkWidth, referenceIllustration} from './videos/whiteboard/board/referenceIllustrations';
import {boardAccent, boardInk, connector, letter, symbol}
  from './videos/whiteboard/board/teachingDrawingParts';
import {Trace, writingWidth} from './videos/whiteboard/kit';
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
  entities?: {box: string; name: string; icon: string}[];
};

type Node = {x: number; y: number; width: number; height: number; ink: Stroke[]};
function roundedBox(id: string, x: number, y: number, width: number, height: number, color = boardInk) {
  const left = -width / 2, right = width / 2, top = -height / 2, bottom = height / 2;
  return enclosure(id, x, y, width, height, color, [], false,
    `M${left} 0V${top + 14}Q${left} ${top} ${left + 14} ${top}H${right - 14}
      Q${right} ${top} ${right} ${top + 14}V${bottom - 14}
      Q${right} ${bottom} ${right - 14} ${bottom}H${left + 14}Q${left} ${bottom} ${left} ${bottom - 14}Z`);
}

function patternRoot(): Node {
  const x = 960, y = 204, width = 320, height = 106;
  return {x, y, width, height, ink: [
    roundedBox('wrong-pattern', x, y, width, height, boardAccent),
    letter('wrong-rule', '人 と 物', x, y - 2, 55, boardAccent),
  ]};
}

function rejected(id: string, x: number, y: number): Node {
  const width = 249, height = 104;
  const crossX = x + 81;
  const cross = pen(id + '-cross',
    `M${crossX - 10} ${y - 15}q10 13 20 30 M${crossX + 10} ${y - 15}q-10 13 -20 30`,
    boardInk, illustrationInkWidth);
  return {x, y, width, height, ink: [
    roundedBox(id, x, y, width, height),
    referenceIllustration(id + '-person', 'peep-bun-head', x - 73, y, 43),
    pen(id + '-link', `M${x - 27} ${y}h11`, boardInk, illustrationInkWidth),
    referenceIllustration(id + '-flask', 'flask', x + 28, y, 40),
    {...symbol(cross.id, 'cross', crossX, y, 58), draw: cross.draw},
  ]};
}

const root = patternRoot();
const turns = [
  [rejected('turn-1', 960, 436)],
  [rejected('turn-2-left', 568, 548), rejected('turn-2-right', 1352, 548)],
  [399, 773, 1147, 1521].map((x, i) => rejected('turn-3-' + i, x, 779)),
];
const tree = [root, ...turns.flat()].map(node => ({items: [node.ink]}));
const treeLinks = turns.flatMap((row, level) => row.map((child, i) => {
  const parent = level === 0 ? root : turns[level - 1][Math.floor(i / 2)];
  const side = Math.sign(child.x - parent.x);
  const from = level === 1 ? point(parent.x + side * parent.width / 2, parent.y)
    : point(parent.x + side * parent.width / 4, parent.y + parent.height / 2);
  const to = point(child.x, child.y - child.height / 2);
  return connector('branch-' + level + '-' + i, from, to, level === 0 ? {} : {bend: point(to.x, to.y - 42)});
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

const nameY = 664, nameHeight = 105;
const thingY = 285, thingHeight = 126;
const graph = [
  {id: 'left', x: 537, width: 536, name: terms.marie, objectX: 520, objectWidth: 450,
    object: terms.polonium, symbol: 'flask', person: 'peep-bun', rail: 407, relation: '発見した', labelX: 570},
  {id: 'right', x: 1420, width: 440, name: terms.alias, objectX: 1295, objectWidth: 645,
    object: terms.prize, symbol: 'medal', person: 'peep-curls', rail: 1510, relation: '受けた', labelX: 1380},
] as const;

const branches: Group[] = graph.map(({id, x, width, name, objectX, objectWidth, object, symbol: kind, person, rail, relation, labelX}) => ({items: [[
  enclosure(id + '-object-box', objectX, thingY, objectWidth, thingHeight, boardInk),
  referenceIllustration(id + '-object', kind, objectX - objectWidth / 2 + 68, thingY, 54),
  letter(id + '-object-name', object, objectX + 42, thingY, 56),
  connector(id + '-edge', point(rail, nameY - nameHeight / 2), point(rail, thingY + thingHeight / 2)),
  letter(id + '-edge-label', relation, labelX, 447, 56),
  roundedBox(id + '-person-box', x, nameY, width, nameHeight),
  referenceIllustration(id + '-person', person, x - width / 2 + 52, nameY - 1, 42),
  letter(id + '-name', name, x + 34, nameY - 1, 52),
]]}));
const entities = graph.flatMap(({id}) => [
  {box: id + '-object-box', name: id + '-object-name', icon: id + '-object'},
  {box: id + '-person-box', name: id + '-name', icon: id + '-person'},
]);

const leftDash = graph[0].x + graph[0].width / 2;
const rightDash = graph[1].x - graph[1].width / 2;
const identityX = (leftDash + rightDash) / 2;
const dashY = nameY;
const flagX = identityX + 1, flagY = 850, flagWidth = 202, flagHeight = 98;
const flagPort = flagY - 47;
const flagPath = 'M-101 -47H101L89 -42L101 -25V51H-101Z';
const followupFlag = {
  ...enclosure('identity-flag', flagX, flagY, flagWidth, flagHeight, boardInk, [], false, flagPath),
  draw: (p: number) => <g transform={`translate(${flagX} ${flagY})`}>
    <Trace d={flagPath} p={p} color={boardInk} width={3.5}/>
  </g>,
};
function identity(resolvedLater: boolean): Stroke[] {
  const color = resolvedLater ? boardAccent : boardInk;
  const dashes = [`M${leftDash} ${dashY}h40`, `M${leftDash + 57} ${dashY}h30`,
    `M${rightDash - 94} ${dashY}h37`, `M${rightDash - 40} ${dashY}h40`].join('');
  return [pen('possible-identity', dashes, color, 6),
    letter('identity-question', '＝？', identityX, dashY, 96, color),
    ...resolvedLater ? [
      connector('identity-followup', point(rightDash - 72, dashY), point(flagX + 46, flagPort),
        {bend: point(rightDash - 72, 745)}),
      followupFlag,
      letter('identity-signpost', '後の章', flagX, flagY + 1, 49),
    ] : [],
  ];
}

export const samples: Sample[] = [
  {id: 'bootstrap-patterns-caption-7', title: wrong.label!, template: 'A tree of wrong pairs',
    groups: tree, links: treeLinks},
  {id: 'where-patterns-stop-caption-1', title: closing[0].label!, template: 'Words mapped to slots',
    groups: awardGroups, links: [
      symbol('award-document', 'paper', 858, 232, 153),
      referenceIllustration('award-medal', 'medal', 1080, 232, 130),
      ...awardParticles,
    ],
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
