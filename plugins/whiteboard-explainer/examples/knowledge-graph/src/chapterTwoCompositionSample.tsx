import {Composition, useCurrentFrame} from 'remotion';
import story from '../story.json';
const captions = story.stillWords;
import {Stage} from './videos/styles-v2/frame';
import {CaptionBand} from './videos/whiteboard/board/BoardStage';
import {BoardWipe} from './videos/whiteboard/board/BoardWipe';
import {videoFrame} from './videos/whiteboard/board/pageFrame';
import {entityPalette} from './videos/whiteboard/board/entityPalette';
import {chapterTitleCard, PresentationInk, sectionHeading} from './videos/whiteboard/board/PresentationChrome';
import {illustrationInkWidth, referenceIllustration} from './videos/whiteboard/board/referenceIllustrations';
import {boardAccent, boardInk, connector, facingConnector, letter, sentenceTypeHighlights, symbol}
  from './videos/whiteboard/board/teachingDrawingParts';
import {Trace, writingWidth} from './videos/whiteboard/kit';
import {enclosure, leftLabel, pen, type Stroke} from './videos/whiteboard/part1/chapterCore';
import {designedStills, sourceKinds, type CompactRows, type SourceHighlights} from './chapterTwoCaptionDesigns';
import {frameRegions, layoutView, type RelationShape} from './videos/whiteboard/board/compositionLayout.cjs';
import approvedInk from './chapterTwoApprovedInk.json';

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
  compositeIllustrations?: readonly string[];
  illustratedContainers?: readonly string[];
  pairBoxPadding?: number;
  minimumIllustrationShare?: number;
  comparison?: boolean;
  relation?: string;
  shape?: string;
  treeLevels?: string[][];
  containment?: [string, string][];
  layoutShape?: RelationShape;
  compact?: CompactRows & {ink: {x: number; y: number; width: number; height: number}};
  sentenceRows?: CompactRows[];
  heading?: {id: string; text: string};
  highlights?: SourceHighlights;
};

type Node = {x: number; y: number; width: number; height: number; ink: Stroke[]};
function roundedBox(id: string, x: number, y: number, width: number, height: number, color = boardInk, strokeWidth = 7): Stroke {
  const left = -width / 2, right = width / 2, top = -height / 2, bottom = height / 2;
  const d = `M${left} 0V${top + 14}Q${left} ${top} ${left + 14} ${top}H${right - 14}
      Q${right} ${top} ${right} ${top + 14}V${bottom - 14}
      Q${right} ${bottom} ${right - 14} ${bottom}H${left + 14}Q${left} ${bottom} ${left} ${bottom - 14}Z`;
  const box = enclosure(id, x, y, width, height, color, [], false, d);
  return strokeWidth === 7 ? box : {...box, draw: p => <g transform={`translate(${x} ${y})`}>
    <Trace d={d} p={p} color={color} width={strokeWidth} tip/>
  </g>};
}

function patternRoot(): Node {
  const x = 960, y = 253, width = 320, height = 100;
  const size = 50, text = captions.wrongRule;
  const rule = letter('wrong-rule', text, x, y - 1, size, boardAccent);
  const colors = [entityPalette.person, boardInk, entityPalette.thing];
  const left = x - writingWidth(text, size) / 2;
  const pieces = [...text.matchAll(/\S+/g)].map(([word], i, spans) => {
      const start = left + writingWidth(text.slice(0, spans[i].index), size);
      return leftLabel(rule.id + '-' + i, word, start, y - 1, size, colors[i]);
    });
  return {x, y, width, height, ink: [
    roundedBox('wrong-pattern', x, y, width, height, boardAccent, 4.5),
    {...rule, draw: p => pieces.map(piece => <g key={piece.id}>{piece.draw(p)}</g>)},
  ]};
}

function rejected(id: string, x: number, y: number): Node {
  const width = 226, height = 76;
  const crossX = x + 73;
  const cross = pen(id + '-cross',
    `M${crossX - 15} ${y - 25}q5 15 28 48 M${crossX + 15} ${y - 15}q-8 13 -30 42`,
    boardInk, 7.5);
  return {x, y, width, height, ink: [
    roundedBox(id, x, y, width, height, boardInk, 4.5),
    referenceIllustration(id + '-person', 'peep-bun-head', x - 66, y, 56, entityPalette.person),
    referenceIllustration(id + '-flask', 'flask', x + 10, y, 56, entityPalette.thing),
    {...cross, mark: {id: cross.id, x: crossX, y: y + 4, w: 46, h: 72, kind: 'icon', parents: []}},
  ]};
}

const root = patternRoot();
const turns = [
  [rejected('turn-1', 960, 461)],
  [rejected('turn-2-left', 568, 587), rejected('turn-2-right', 1352, 587)],
  [399, 773, 1147, 1521].map((x, i) => rejected('turn-3-' + i, x, 757)),
];
const tree = [root, ...turns.flat()].map(node => ({items: [node.ink]}));
const treeLinks = turns.flatMap((row, level) => row.map((child, i) => {
  const parent = level === 0 ? root : turns[level - 1][Math.floor(i / 2)];
  return facingConnector('branch-' + level + '-' + i, {...parent, id: parent.ink[0].id},
    {...child, id: child.ink[0].id}, 'down');
}));

const phrase = [terms.alias, captions.topic, captions.awardYear, captions.inYear, terms.prize, captions.receivedFull];
if (phrase.join('') !== material[1].join('')) throw new Error('Award example must match the source document');
const sentenceSize = 56;
let left = (videoFrame.width - writingWidth(phrase.join(''), sentenceSize)) / 2;
const words = phrase.map((text, index) => {
  const x = left;
  const width = writingWidth(text, sentenceSize);
  left += width;
  return {text, index, x, center: x + width / 2, width};
});
const slots = new Map([[0, captions.person], [2, captions.year], [4, captions.prize]]);
const sentenceY = 425;
const slotY = 717;
const underlineY = 484;
const awardSlots = words.flatMap(word => {
  const text = slots.get(word.index);
  const widths: Record<number, number> = {0: 168, 2: 188, 4: 224};
  return text ? [{...word, name: text, slotWidth: widths[word.index]}] : [];
});
const awardGroups = awardSlots.map(({index, text, x, center, width, name, slotWidth}) => ({items: [[
  leftLabel('award-word-' + index, text, x, sentenceY, sentenceSize, boardInk),
  pen('award-underline-' + index, `M${x + 5} ${underlineY}q${(width - 10) / 2} 4 ${width - 10} 0`, boardInk, 5),
  pen('award-stem-' + index, `M${center} ${underlineY + 2}v${slotY - 70 - underlineY - 2}`, boardInk, 5),
  ...slot('award-slot-' + index, name, center, slotY, slotWidth, 140, entityPalette[sourceKinds.get(text)!]),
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
    : leftLabel('award-particle-' + index, captions.receivedObject, lastSlot.center + lastSlot.slotWidth / 2 + tailGap, slotY, 65, boardAccent),
]);

const centerX = videoFrame.width / 2;
const mirror = (x: number) => videoFrame.width - x;
const graphSize = .93;
const nameY = 688, nameHeight = 103, labelWidth = 472, labelSize = 52;
const personX = 678, objectX = 338;
const peopleY = 475, objectY = 297, objectLabelY = 453, objectLabelHeight = 106;
const leftRelation = {from: point(599, 529), bend: point(462, 542), to: point(410, 506)};
const graph = [
  {id: 'left', place: (x: number) => x, name: terms.marie, person: 'peep-bun',
    object: terms.polonium, symbol: 'flask', relation: captions.discovered},
  {id: 'right', place: mirror, name: terms.alias, person: 'peep-curls',
    object: terms.prize, symbol: 'medal', relation: captions.received},
] as const;

function relationArrow(g: typeof graph[number], color = boardInk) {
  const reflect = ({x, y}: {x: number; y: number}) => point(g.place(x), y);
  const from = reflect(leftRelation.from), bend = reflect(leftRelation.bend), to = reflect(leftRelation.to);
  const arrowShaft = `M${from.x} ${from.y} Q${bend.x} ${bend.y} ${to.x} ${to.y}`;
  return {...connector(g.id + '-edge', from, to, {bend, color}), arrowShaft,
    arrowTargets: [g.id + '-person', g.id + '-object-box']};
}
const branches: Group[] = graph.map(g => {
  const person = entityPalette.person;
  const object = entityPalette[g.symbol === 'medal' ? 'award' : 'thing'];
  return {items: [[
    referenceIllustration(g.id + '-object', g.symbol, g.place(objectX), objectY, 156 * graphSize),
    roundedBox(g.id + '-object-box', g.place(objectX), objectLabelY, labelWidth, objectLabelHeight, object, 4.5),
    letter(g.id + '-object-name', g.object, g.place(objectX), objectLabelY - 1, labelSize, object),
    referenceIllustration(g.id + '-person', g.person, g.place(personX), peopleY, 270 * graphSize),
    roundedBox(g.id + '-person-box', g.place(personX), nameY, Math.ceil(writingWidth(g.name, labelSize)) + 50, nameHeight, person, 4.5),
    letter(g.id + '-name', g.name, g.place(personX), nameY - 1, labelSize, person),
    relationArrow(g, object),
    letter(g.id + '-edge-label', g.relation, g.place(467), 582, labelSize, object),
  ]]};
});
const entities = graph.flatMap(({id}) => [
  {box: id + '-object-box', labels: [id + '-object-name'], illustration: id + '-object', gap: 24},
  {box: id + '-person-box', labels: [id + '-name'], illustration: id + '-person', gap: 24},
]);
const graphIllustrations = graph.flatMap(({id}) => [id + '-person', id + '-object']);

const dashY = 510;
const flagX = centerX, flagY = 830, flagWidth = 214, flagHeight = 86;
const flagHalf = flagHeight / 2;
const flagPort = flagY - flagHalf;
const flagPath = `M-103 ${flagHalf}H-108Q-112 0 -108 ${-flagHalf}H105L92 0L105 ${flagHalf}H100`;
const followupFlag = {
  ...enclosure('identity-flag', flagX, flagY, flagWidth, flagHeight, boardInk, [], false, flagPath),
  draw: (p: number) => <g transform={`translate(${flagX} ${flagY})`}>
    <Trace d={flagPath} p={p} color={boardInk} width={4.5} tip/>
  </g>,
};
function identity(resolvedLater: boolean): Stroke[] {
  const color = resolvedLater ? boardAccent : boardInk;
  const leftDashes = [767, 807, 847];
  const dashes = leftDashes.map((x, index) => {
    const length = index === leftDashes.length - 1 ? 35 : 24;
    return `M${x} ${dashY}h${length}M${mirror(x + length)} ${dashY}h${length}`;
  }).join('');
  const question = {...letter('identity-question', '＝？', centerX, dashY, 67, color), judge: 'possible-identity'};
  return [pen('possible-identity', dashes, color, 7), question,
    ...resolvedLater ? [
      connector('identity-followup', point(centerX, dashY + 56), point(centerX, flagPort)),
      followupFlag,
      letter('identity-signpost', captions.laterChapter, flagX - 6, flagY + 5, 49),
    ] : [],
  ];
}

export const samples: Sample[] = [
  {id: 'bootstrap-patterns-caption-7', title: wrong.label!, template: 'A tree of wrong pairs',
    groups: tree, links: treeLinks, pairBoxPadding: 5,
    treeLevels: [[root.ink[0].id], ...turns.map(row => row.map(node => node.ink[0].id))],
    containment: turns.flatMap(row => row.flatMap(node => node.ink.slice(1)
      .map((part): [string, string] => [node.ink[0].id, part.id]))),
    mainIllustrations: turns.flat().flatMap(node => node.ink.filter(stroke => stroke.mark?.kind === 'icon').map(stroke => stroke.id))},
  {id: 'where-patterns-stop-caption-1', title: closing[0].label!, template: 'Words mapped to slots',
    groups: awardGroups, links: [
      symbol('award-document', 'paper', 856, 281, 188),
      referenceIllustration('award-medal', 'medal', 1075, 281, 163),
      ...awardParticles,
    ],
    mainIllustrations: ['award-document', 'award-medal'],
    highlights: sentenceTypeHighlights(awardGroups.flatMap(group => group.items.flat())
      .filter(stroke => stroke.id.startsWith('award-word-')), sourceKinds),
    sentenceRows: [{rows: [['award-slot-0', 'award-particle-1', 'award-slot-2', 'award-particle-3',
      'award-slot-4', 'award-particle-5']], text: ['award-particle-1', 'award-particle-3', 'award-particle-5']}],
    textUnits: [words.map(({index}) => 'award-word-' + index),
      ['award-slot-0-label', 'award-particle-1', 'award-slot-2-label', 'award-particle-3',
        'award-slot-4-label', 'award-particle-5']]},
  {id: 'where-patterns-stop-caption-2', title: closing[1].label!, template: 'Illustrated entities with bound relations',
    groups: branches, links: identity(false), entities, comparison: true, mainIllustrations: graphIllustrations, minimumIllustrationShare: 50},
  {id: 'where-patterns-stop-caption-3', title: closing[2].label!, template: 'The same graph with a follow-up flag',
    groups: branches, links: identity(true), entities, comparison: true,
    mainIllustrations: graphIllustrations, illustratedContainers: ['identity-flag'], minimumIllustrationShare: 50},
];

export const sampleStrokes = (group: Group) => group.items.flat();

const orderedIds = ['opening', ...chapter.scenes.flatMap(scene => scene.captions.map((_, i) =>
  scene.id + '-caption-' + (i + 1))), 'whole-captioned'];
const approvedShapes: Record<string, RelationShape> = {
  'bootstrap-patterns-caption-7': 'tree',
  'where-patterns-stop-caption-1': 'correspondence',
  'where-patterns-stop-caption-2': 'comparison',
  'where-patterns-stop-caption-3': 'comparison',
};
const measuredInk = new Map(approvedInk.map(({id, ink, alignment}) => [id, {ink, alignment}]));

export function compositionFor(sample: Sample, headingShift = 0) {
  const data = measuredInk.get(sample.id);
  if (!data || !sample.layoutShape) throw new Error('Missing artwork geometry or relation shape for ' + sample.id);
  const [x, y, width, height] = data.ink;
  const regions = frameRegions({headed: !!sample.heading, headingShift});
  const compound = {id: sample.id, ...(sample.compact?.ink ?? {x, y, width, height})};
  return {...layoutView(sample.layoutShape, [[compound]], regions.art, {compound,
  }), regions};
}

const transform = ({x, y, scale}: ReturnType<typeof compositionFor>) =>
  `translate(${x} ${y}) scale(${scale})`;
const otherTreeLevels: Record<string, string[][]> = {
  'read-by-pattern-caption-1': [['few-0', 'few-1', 'few-2'], ['many-0', 'many-1', 'many-2']],
  'bootstrap-patterns-caption-1': [['author'], ['variant-0-outline', 'variant-1-outline', 'variant-2-outline']],
};
export const titleCard = chapterTitleCard(chapter, story.chapters.indexOf(chapter) + 1, story.lang);
export const chapterSamples: Sample[] = orderedIds.map(id => {
  const scene = id === 'whole-captioned' ? chapter.scenes.at(-1) : chapter.scenes.find(scene => id.startsWith(scene.id + '-caption-'));
  const heading = scene && {id: scene.id, text: scene.title};
  const approved = samples.find(sample => sample.id === id);
  if (approved) return {...approved, heading, layoutShape: approvedShapes[id]};
  const design = designedStills.find(still => still.id === id);
  if (!design) throw new Error('Missing composition for ' + id);
  const title = chapter.scenes.flatMap(scene => scene.captions.map((caption, i) => ({
    id: scene.id + '-caption-' + (i + 1), title: caption.label ?? scene.title,
  }))).find(item => item.id === id)?.title ?? (id === 'opening' ? captions.chapterOpening : captions.chapterOverview);
  const compositeIllustrations = design.strokes.filter(stroke => /-(top|screen|rim)$/.test(stroke.id))
    .map(stroke => stroke.id.replace(/-(top|screen|rim)$/, ''));
  const layoutShape = id === 'opening' || id === 'whole-captioned' ? 'focus'
    : design.shape === 'mirror' ? 'comparison' : design.shape === 'slots' ? 'correspondence'
    : design.shape === 'cycle' || design.shape === 'tree' ? design.shape : 'flow';
  return {
    heading, layoutShape,
    id, title, template: design.relation, relation: design.relation, shape: design.shape,
    groups: [{items: [design.strokes]}], textUnits: design.textUnits,
    mainIllustrations: design.strokes.filter(stroke => stroke.mark?.kind === 'icon').map(stroke => stroke.id),
    compositeIllustrations, treeLevels: otherTreeLevels[id], compact: design.compact, highlights: design.highlights,
  };
});

const colorSampleIds = new Set(['fill-the-pattern-caption-1', 'fill-the-pattern-caption-2', 'fill-the-pattern-caption-3',
  'bootstrap-patterns-caption-7', 'where-patterns-stop-caption-2']);
export const chapterColorSamples = chapterSamples.filter(sample => colorSampleIds.has(sample.id));

type Layer = 'all' | 'body' | 'marks' | 'lines' | 'boxes' | 'non-pair-lines';

function SampleFrame({caption, layer, chapterLayout, headingShift = 0, colorSample = false}: {
  caption: string; layer: Layer; chapterLayout: boolean; headingShift?: number; colorSample?: boolean;
}) {
  const sample = (colorSample ? chapterColorSamples : chapterLayout ? chapterSamples : samples)[useCurrentFrame()];
  const strokes = [...sample.groups.flatMap(sampleStrokes), ...sample.links ?? []];
  const marks = (stroke: Stroke) => stroke.mark?.kind === 'text' || stroke.mark?.kind === 'icon';
  return <Stage background="#fffef8">
    {layer === 'all' && sample.heading && <g transform={`translate(0 ${headingShift})`}>
      <PresentationInk strokes={sectionHeading(sample.heading)} progress={1}/></g>}
    <g transform={layer === 'all' && chapterLayout ? transform(compositionFor(sample, headingShift)) : undefined}>
    {layer === 'all' && sample.highlights?.map(stroke => <g key={stroke.id}>{stroke.draw(1)}</g>)}
    {strokes.filter(stroke => layer === 'all' || layer === 'body' || (layer === 'boxes' ? stroke.mark?.kind === 'enclosure' : marks(stroke) === (layer === 'marks'))
      && (layer !== 'non-pair-lines' || !/^turn-/.test(stroke.id)))
      .map(stroke => <g key={stroke.id}>{stroke.draw(1)}</g>)}
    </g>
    {layer === 'all' && <CaptionBand caption={caption}/>}
  </Stage>;
}

type Picture = {sample: number; caption: string; progress: number; headingProgress?: number; headingShift?: number;
  erase?: number; legacyPace?: boolean};
function ApprovedChapter({pictures}: {pictures: Picture[]}) {
  const {sample, caption, progress, headingProgress = progress, headingShift = 0, erase, legacyPace} = pictures[useCurrentFrame()];
  const view = chapterSamples[sample];
  const strokes = view ? [...view.groups.flatMap(sampleStrokes), ...view.links ?? []].map(stroke => {
    const highlights = view.highlights?.filter(highlight => highlight.word === stroke.id);
    if (!highlights?.length) return stroke;
    return {...stroke, draw: (p: number) => <>
      {highlights.map(highlight => <g key={highlight.id}>{highlight.draw(p)}</g>)}
      {stroke.draw(p)}
    </>};
  }) : titleCard.strokes;
  const plan = view && compositionFor(view, headingShift);
  const box = plan?.items[0] ?? {x: 505, y: 385, width: 910, height: 250};
  const body = <g transform={plan ? transform(plan) : undefined}>
    <PresentationInk strokes={strokes} progress={progress} legacyPace={legacyPace}/>
  </g>;
  return <Stage background="#fffef8">
    {view?.heading && <g transform={`translate(0 ${headingShift})`}>
      <PresentationInk strokes={sectionHeading(view.heading)} progress={headingProgress} legacyPace={legacyPace}/></g>}
    {erase === undefined ? body : <BoardWipe camera={{x: 0, y: 0, ...videoFrame}}
      area={{x: box.x + box.width / 2, y: box.y + box.height / 2, w: box.width + 24, h: box.height + 24}}
      p={erase} sketched>{body}</BoardWipe>}
    {caption && <CaptionBand caption={caption}/>}
  </Stage>;
}

export function SampleRoot() {
  return <>
    <Composition id="chapter-two-composition-sample" {...videoFrame} fps={30} durationInFrames={samples.length}
      component={SampleFrame} defaultProps={{caption: '', layer: 'all' as Layer, chapterLayout: false}}/>
    <Composition id="chapter-two-caption-designs" {...videoFrame} fps={30} durationInFrames={chapterSamples.length}
      component={SampleFrame} defaultProps={{caption: '', layer: 'all' as Layer, chapterLayout: true}}/>
    <Composition id="chapter-two-color-sample" {...videoFrame} fps={30} durationInFrames={chapterColorSamples.length}
      component={SampleFrame} defaultProps={{caption: '', layer: 'all' as Layer, chapterLayout: true, colorSample: true}}/>
    <Composition id="chapter-two-approved" {...videoFrame} fps={30} durationInFrames={1}
      component={ApprovedChapter} defaultProps={{pictures: [{sample: -1, caption: '', progress: 0}]}}
      calculateMetadata={({props}) => ({durationInFrames: props.pictures.length})}/>
  </>;
}
