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
  entities?: {box: string; labels: string[]; illustration: string; gap: number}[];
  mainIllustrations: readonly string[];
  pairBoxPadding?: number;
  minimumIllustrationShare?: number;
};

type Node = {x: number; y: number; width: number; height: number; ink: Stroke[]};
function roundedBox(id: string, x: number, y: number, width: number, height: number, color = boardInk, strokeWidth = 7): Stroke {
  const left = -width / 2, right = width / 2, top = -height / 2, bottom = height / 2;
  const d = `M${left} 0V${top + 14}Q${left} ${top} ${left + 14} ${top}H${right - 14}
      Q${right} ${top} ${right} ${top + 14}V${bottom - 14}
      Q${right} ${bottom} ${right - 14} ${bottom}H${left + 14}Q${left} ${bottom} ${left} ${bottom - 14}Z`;
  const box = enclosure(id, x, y, width, height, color, [], false, d);
  return strokeWidth === 7 ? box : {...box, draw: p => <g transform={`translate(${x} ${y})`}>
    <Trace d={d} p={p} color={color} width={strokeWidth}/>
  </g>};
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
    `M${crossX - 15} ${y - 25}q5 15 28 48 M${crossX + 15} ${y - 15}q-8 13 -30 42`,
    boardInk, 7.5);
  return {x, y, width, height, ink: [
    roundedBox(id, x, y, width, height),
    referenceIllustration(id + '-person', 'peep-bun-head', x - 72, y, 66),
    referenceIllustration(id + '-flask', 'flask', x + 13, y, 65),
    {...cross, mark: {id: cross.id, x: crossX, y: y + 4, w: 46, h: 72, kind: 'icon', parents: []}},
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

const nameY = 695, nameHeight = 102;
const peopleY = 462, objectY = 295;
const prizeLines = ['ノーベル', '物理学賞'];
if (prizeLines.join('') !== terms.prize) throw new Error('The medal label must match the source title.');

const graph = [
  {id: 'left', personX: 698, bustX: 722, personY: peopleY, nameY, width: 468, name: terms.marie, person: 'peep-bun',
    objectX: 434, objectLabelWidth: 327, objectLabelY: 452, objectLabelHeight: 102,
    object: [terms.polonium], symbol: 'flask',
    relation: '発見した', relationAt: point(385, 578), from: point(645, 554), to: point(447, 503), bend: point(467, 531)},
  {id: 'right', personX: 1240, bustX: 1240, personY: 528, nameY: 773, width: 368, name: terms.alias, person: 'peep-curls',
    objectX: 1504, objectLabelWidth: 270, objectLabelY: 477, objectLabelHeight: 152,
    object: prizeLines, symbol: 'medal',
    relation: '受けた', relationAt: point(1525, 650), from: point(1313, 632), to: point(1486, 553), bend: point(1468, 608)},
] as const;

const objectLabelIds = (g: typeof graph[number]) => g.object.map((_, i) => g.id + '-object-name-' + i);
function relationArrow(g: typeof graph[number]) {
  const {bend} = g;
  const tip = `${g.to.x} ${g.to.y}`;
  const shaft = `M${g.from.x} ${g.from.y} Q${bend.x} ${bend.y} ${tip}`;
  return {...connector(g.id + '-edge', g.from, g.to, {bend}), arrowShaft: shaft,
    arrowTargets: [g.id + '-person', g.id + '-object-box']};
}
const branches: Group[] = graph.map(g => ({items: [[
  referenceIllustration(g.id + '-object', g.symbol, g.objectX, objectY, 147),
  roundedBox(g.id + '-object-box', g.objectX, g.objectLabelY, g.objectLabelWidth, g.objectLabelHeight, boardInk, 4.5),
  ...g.object.map((line, i) => letter(objectLabelIds(g)[i], line, g.objectX,
    g.objectLabelY + (i - (g.object.length - 1) / 2) * 53 - (i === 0 ? 1 : 3), g.id === 'right' && i === 0 ? 55 : 51)),
  referenceIllustration(g.id + '-person', g.person, g.bustX, g.personY, 298),
  roundedBox(g.id + '-person-box', g.personX, g.nameY, g.width, nameHeight, boardInk, 4.5),
  letter(g.id + '-name', g.name, g.personX, g.nameY - 1, 52),
  relationArrow(g),
  letter(g.id + '-edge-label', g.relation, g.relationAt.x, g.relationAt.y, 51),
]]}));
const entities = graph.flatMap(g => [
  {box: g.id + '-object-box', labels: objectLabelIds(g), illustration: g.id + '-object', gap: 24},
  {box: g.id + '-person-box', labels: [g.id + '-name'], illustration: g.id + '-person', gap: 24},
]);
const graphIllustrations = graph.flatMap(({id}) => [id + '-person', id + '-object']);
const graphTextUnits = graph.filter(g => g.object.length > 1).map(objectLabelIds);

const identityX = 960, dashY = 550;
const flagX = 896, flagY = 847, flagWidth = 214, flagHeight = 100;
const flagPort = flagY - 50;
const flagPath = 'M-108 -50H105L92 0L105 50H-108Q-112 0 -108 -50Z';
const followupFlag = {
  ...enclosure('identity-flag', flagX, flagY, flagWidth, flagHeight, boardInk, [], false, flagPath),
  draw: (p: number) => <g transform={`translate(${flagX} ${flagY})`}>
    <Trace d={flagPath} p={p} color={boardInk} width={4.5}/>
  </g>,
};
function identity(resolvedLater: boolean): Stroke[] {
  const color = resolvedLater ? boardAccent : boardInk;
  const dashes = [`M845 ${dashY}h10`, `M1069 ${dashY}h12`].join('');
  return [pen('possible-identity', dashes, color, 6),
    letter('identity-question', '＝？', identityX, dashY, 92, color),
    ...resolvedLater ? [
      connector('identity-followup', point(1075, dashY), point(flagX + 49, flagPort),
        {bend: point(1043, 698)}),
      followupFlag,
      letter('identity-signpost', '後の章', flagX - 6, flagY - 1, 49),
    ] : [],
  ];
}

export const samples: Sample[] = [
  {id: 'bootstrap-patterns-caption-7', title: wrong.label!, template: 'A tree of wrong pairs',
    groups: tree, links: treeLinks, pairBoxPadding: 10,
    mainIllustrations: turns.flat().flatMap(node => node.ink.filter(stroke => stroke.mark?.kind === 'icon').map(stroke => stroke.id))},
  {id: 'where-patterns-stop-caption-1', title: closing[0].label!, template: 'Words mapped to slots',
    groups: awardGroups, links: [
      symbol('award-document', 'paper', 856, 245, 188),
      referenceIllustration('award-medal', 'medal', 1075, 245, 163),
      ...awardParticles,
    ],
    mainIllustrations: ['award-document', 'award-medal'],
    textUnits: [words.map(({index}) => 'award-word-' + index)]},
  {id: 'where-patterns-stop-caption-2', title: closing[1].label!, template: 'Illustrated entities with bound relations',
    groups: branches, links: identity(false), entities, textUnits: graphTextUnits, mainIllustrations: graphIllustrations, minimumIllustrationShare: 50},
  {id: 'where-patterns-stop-caption-3', title: closing[2].label!, template: 'The same graph with a follow-up flag',
    groups: branches, links: identity(true), entities, textUnits: graphTextUnits, mainIllustrations: graphIllustrations, minimumIllustrationShare: 50},
];

export const sampleStrokes = (group: Group) => group.items.flat();

type Layer = 'all' | 'marks' | 'lines' | 'boxes' | 'non-pair-lines';

function SampleFrame({caption, layer}: {caption: string; layer: Layer}) {
  const sample = samples[useCurrentFrame()];
  const strokes = [...sample.groups.flatMap(sampleStrokes), ...sample.links ?? []];
  const marks = (stroke: Stroke) => stroke.mark?.kind === 'text' || stroke.mark?.kind === 'icon';
  return <Stage background="#fffef8">
    {strokes.filter(stroke => layer === 'all' || (layer === 'boxes' ? stroke.mark?.kind === 'enclosure' : marks(stroke) === (layer === 'marks'))
      && (layer !== 'non-pair-lines' || !/^turn-/.test(stroke.id)))
      .map(stroke => <g key={stroke.id}>{stroke.draw(1)}</g>)}
    {layer === 'all' && <CaptionBand caption={caption}/>}
  </Stage>;
}

export function SampleRoot() {
  return <Composition id="chapter-two-composition-sample" {...videoFrame} fps={30}
    durationInFrames={samples.length} component={SampleFrame} defaultProps={{caption: '', layer: 'all' as Layer}}/>;
}
