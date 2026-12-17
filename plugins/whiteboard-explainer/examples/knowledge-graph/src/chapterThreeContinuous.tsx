import {Composition, useCurrentFrame} from 'remotion';
import {Stage} from './videos/styles-v2/frame';
import {CaptionBand} from './videos/whiteboard/board/BoardStage';
import {PresentationInk, sectionHeading} from './videos/whiteboard/board/PresentationChrome';
import {drawSchedule} from './videos/whiteboard/board/boardInk';
import {BoardWipe, sketchedEraserAsset} from './videos/whiteboard/board/BoardWipe';
import {openEnclosure} from './videos/whiteboard/board/continuousSheet';
import {relationArrow, symbol, letter, boardInk, boardAccent} from './videos/whiteboard/board/teachingDrawingParts';
import {pen, type Stroke} from './videos/whiteboard/part1/chapterCore';
import {eraserForFrame, relationPath, planBoard, previewFrames, type ArrowProof, type Camera, type PreviewFrame, type Relation} from './videos/whiteboard/board/accumulatingBoard.cjs';
import {entityPalette} from './videos/whiteboard/board/entityPalette';
import {boxBoundary, writingWidth} from './videos/whiteboard/kit';
import {boardParts, chapterThree, title} from './chapterThreeStoryboard';

const {boxed, illustrated, illustratedIcon, document, sentence, publication, factTable,
  judgment, pier, flask, discovery, terms} = boardParts;
type Part = ReturnType<typeof boxed>;
type Point = {x: number; y: number};
type Ink = {anchor: Point; strokes: Stroke[]; discardable?: boolean; bounds?: Camera; arrow?: ArrowProof;
  text: {bounds: Camera; text: string}[]};
type Cue = {id: string; text: string; area: string; mode: string; add: string[]; reuse?: string[]; erase?: string[]; focus?: Point;
  duringPan?: string[]; compare?: string[]; evidence?: string; extent?: Camera};
const areas: Record<string, Point> = {
  source: {x: 0, y: 0}, wording: {x: 1810, y: 0}, learning: {x: 3620, y: 0},
  papers: {x: 0, y: 1160}, facts: {x: 1810, y: 1160}, scoring: {x: 3620, y: 1160},
};
const ink: Record<string, Ink> = {};
const cues: Cue[] = [];
const scaleStroke = (stroke: Stroke, x: number, y: number, scale: number) => ({
  ...stroke, draw: (progress: number) => <g transform={`translate(${x} ${y}) scale(${scale})`}>{stroke.draw(progress)}</g>,
});
function addStrokes(key: string, area: string, x: number, y: number, strokes: Stroke[], scale = 1) {
  const origin = areas[area];
  const anchor = {x: origin.x + x, y: origin.y + y};
  const text = strokes.flatMap(stroke => {
    const mark = stroke.mark;
    return mark?.kind === 'text' && mark.text ? [{text: mark.text, bounds: {
      x: anchor.x + (mark.x - mark.w / 2) * scale, y: anchor.y + (mark.y - mark.h / 2) * scale,
      width: mark.w * scale, height: mark.h * scale,
    }}] : [];
  });
  ink[key] = {anchor, text, strokes: strokes.map(stroke => scaleStroke(stroke, anchor.x, anchor.y, scale))};
  return key;
}
function place(key: string, area: string, item: Part, x: number, y: number, scale = .87) {
  const b = item.bounds;
  const dx = x - (b.x + b.width / 2) * scale, dy = y - (b.y + b.height / 2) * scale;
  addStrokes(key, area, dx, dy, item.strokes.map(stroke => ({
    ...stroke,
    draw: (p: number) => <>
      {item.highlights.filter(highlight => highlight.word === stroke.id)
        .map(highlight => <g key={highlight.id}>{highlight.draw(p)}</g>)}
      {stroke.draw(p)}
    </>,
  })), scale);
  ink[key].anchor = {x: areas[area].x + x, y: areas[area].y + y};
  ink[key].bounds = {x: ink[key].anchor.x - b.width * scale / 2, y: ink[key].anchor.y - b.height * scale / 2,
    width: b.width * scale, height: b.height * scale};
  return key;
}
function words(key: string, area: string, text: string, x: number, y: number, size = 54, color = boardInk) {
  addStrokes(key, area, x, y, [letter(key, text, 0, 0, size, color)]);
  const w = writingWidth(text, size), h = size * 1.25;
  ink[key].bounds = {x: ink[key].anchor.x - w / 2, y: ink[key].anchor.y - h / 2, width: w, height: h};
  return key;
}
type Side = 'left' | 'right' | 'top' | 'bottom';
type Port = [id: string, side: Side, offset?: number] | Point;
function edge(key: string, area: string, relation: Relation, source: Port, target: Port, caption?: string, color = boardInk, labelLift = 56) {
  const origin = areas[area];
  const local = ({x, y}: Point) => ({x: x - origin.x, y: y - origin.y});
  function port(endpoint: Port, minimum: number) {
    if (!Array.isArray(endpoint)) return {point: endpoint, boundary: () => minimum};
    const [id, side, offset = 0] = endpoint;
    const b = ink[id].bounds!;
    const center = local(ink[id].anchor);
    const w = b.width, h = b.height;
    const vertical = side === 'top' || side === 'bottom';
    return {point: {
      x: center.x + (vertical ? offset : (side === 'left' ? -1 : 1) * w / 2),
      y: center.y + (vertical ? (side === 'top' ? -1 : 1) * h / 2 : offset),
    }, boundary: boxBoundary({...center, w, h})};
  }
  const from = port(source, 16), to = port(target, 13);
  const {stroke, proof} = relationArrow(key, relation, from, to, color);
  const x = (from.point.x + to.point.x) / 2, y = (from.point.y + to.point.y) / 2;
  addStrokes(key, area, 0, 0, [stroke, ...caption ? [letter(key + '-label', caption, x, y - labelLift, 49, color)] : []]);
  ink[key].anchor = {x: origin.x + x, y: origin.y + y};
  ink[key].arrow = proof;
  return key;
}
function fan(key: string, area: string, root: string, children: string[], y: number) {
  const rootInk = ink[root];
  const x = rootInk.anchor.x - areas[area].x;
  const startY = rootInk.bounds!.y + rootInk.bounds!.height - areas[area].y + 16;
  const trunk = addStrokes(key + '-trunk', area, x, y, [pen(key + '-trunk', `M0 ${startY - y} V0`, boardInk)]);
  return [trunk, ...children.map((child, i) => edge(key + '-' + i, area, 'branching', {x, y}, [child, 'top']))];
}
function head(n: number, area: string, part = '', offset = 0) {
  const key = addStrokes('heading-' + n + part, area, 0, offset, sectionHeading({
    id: chapterThree.scenes[n].id + part, text: chapterThree.scenes[n].title,
  }));
  ink[key].anchor = {x: areas[area].x + 960, y: areas[area].y + 165 + offset};
  return key;
}
function cue(scene: number, index: number, area: string, mode: string, add: string[], options: Partial<Cue> = {}) {
  const caption = chapterThree.scenes[scene].captions[index];
  cues.push({id: caption.id, text: caption.text, area, mode, add, ...options});
}

// One origin for each piece of ink. Later captions identify it by key.
cues.push({id: 'title', text: chapterThree.openingCaptions[0], area: 'source', mode: 'read', focus: {x: 1810, y: -852},
  add: [addStrokes('title', 'wording', -1320, -1513, title.strokes, 2.38)]});
ink.title.anchor = {x: 2775, y: -335};
cues.push({id: 'opening', text: chapterThree.openingCaptions[1], area: 'source', mode: 'read', add: [
  place('stack', 'source', document('stack', 4, 1.48), 959, 347),
  place('quotation', 'source', sentence('quotation', discovery, 1140), 959, 555, .97),
]});
cue(0, 0, 'source', 'read', [head(0, 'source'), words('rule', 'source', '研究した', 959, 783),
  place('source-cross', 'source', judgment('source-cross'), 1152, 783, .72)], {reuse: ['quotation']});
ink.rule.discardable = true;
ink['source-cross'].discardable = true;
cue(0, 1, 'source', 'read', [place('pierre', 'source', pier('pierre'), 559, 770, .67),
  place('radium', 'source', flask('radium'), 1362, 770, .77),
  edge('discovery-edge', 'source', 'relation', ['pierre', 'right', 70], ['radium', 'left', 70], '発見した', entityPalette.thing)], {reuse: ['quotation'], erase: ['rule', 'source-cross']});
cue(0, 2, 'source', 'read', [words('one-triple', 'source', '1組', 1005, 894)], {reuse: ['pierre', 'radium', 'discovery-edge']});
cue(0, 3, 'facts', 'pan', [
  place('triple-table', 'facts', factTable('triple-table', '発見した', [
    [terms.pierre, '発見した', terms.radium], [terms.marie, '研究した', terms.radioactivity], [terms.alias, '受けた', terms.prize],
  ]), 960, 706, .73),
  place('marie', 'facts', illustrated('marie', terms.marie, 'peep-bun', 279), 455, 340, .66),
  place('alias', 'facts', illustrated('alias', terms.alias, 'peep-curls', 279), 1465, 340, .66),
]);
cue(0, 4, 'papers', 'pan', [
  head(0, 'papers', '-papers'), place('banko', 'papers', illustrated('banko', 'バンコ', 'peep-bun', 345), 455, 421, .86),
  place('textrunner', 'papers', publication('textrunner', 'TextRunner', 2007, 642), 1055, 380, .86),
  edge('authored', 'papers', 'relation', ['banko', 'right', 40], ['textrunner', 'left', 40]),
]);
cue(0, 5, 'papers', 'read', [
  place('reverb', 'papers', publication('reverb', 'ReVerb', 2011, 556), 1055, 681, .80),
  edge('improve', 'papers', 'flow', ['textrunner', 'bottom'], ['reverb', 'top']),
]);
cue(0, 6, 'papers', 'read', [place('corenlp-tool', 'papers', illustratedIcon('corenlp-tool', 'CoreNLP', 'robot', 153), 1480, 754, .74),
  edge('tool-link', 'papers', 'flow', ['reverb', 'right'], ['corenlp-tool', 'left'])]);
cue(1, 0, 'wording', 'pan', [
  head(1, 'wording'), place('meaning', 'wording', boxed('meaning', '同じ意味', 360), 960, 330),
  ...['発見した', '見つけた', '見いだした'].map((label, i) =>
    place('verb-' + i, 'wording', boxed('verb-' + i, label, 320), 486 + i * 468, 680, .95)),
  ...fan('branch', 'wording', 'meaning', ['verb-0', 'verb-1', 'verb-2'], 486),
]);
cue(1, 1, 'wording', 'compare', [
  words('question', 'wording', 'どの矢印？', 959, 908, 71),
  edge('compare-link', 'wording', 'continuation', ['radium', 'right', 60], ['verb-0', 'left'])],
  {compare: ['source', 'wording'], evidence: 'どの矢印', extent: {x: 290, y: 118, width: 3133, height: 834},
    duringPan: ['compare-link'], reuse: ['discovery-edge', 'verb-0', 'verb-1', 'verb-2']});
ink.question.discardable = true;
cue(2, 0, 'facts', 'return', [head(2, 'facts', '-facts')], {reuse: ['triple-table']});
cue(2, 1, 'facts', 'read', [], {reuse: ['triple-table']});
cue(2, 2, 'facts', 'read', [words('same-people', 'facts', '同じ名前が出る文', 961, 267, 54)], {reuse: ['triple-table']});
cue(2, 3, 'learning', 'pan', [
  head(2, 'learning'), place('examples', 'learning', illustratedIcon('examples', '学ぶ例', 'book', 197), 950, 380, .87),
  ...[472, 950, 1428].map((x, i) =>
    place('sample-doc-' + i, 'learning', document('sample-doc-' + i, 0, .93), x, 687, .82)),
  ...fan('example-branch', 'learning', 'examples', ['sample-doc-0', 'sample-doc-1', 'sample-doc-2'], 525),
]);
cue(2, 4, 'wording', 'return', [words('learned', 'wording', '「発見した」と見分ける', 960, 884, 66)],
  {reuse: ['verb-0', 'verb-1', 'verb-2'], erase: ['question']});
cue(2, 5, 'learning', 'return', [place('mintz', 'learning', publication('mintz', 'ミンツたち', 2009, 495), 1378, 354, .76)], {reuse: ['examples']});
cue(2, 6, 'learning', 'read', [place('false-example', 'learning',
  sentence('false-example', [terms.pierre, 'は', terms.radium, 'について講演した。'], 1310), 865, 862, .86),
  place('false-cross', 'learning', judgment('false-cross'), 1582, 862, .69)]);
ink['false-example'].discardable = true;
ink['false-cross'].discardable = true;
cue(3, 0, 'learning', 'read', [words('certainty', 'learning', '組ごとに確かさの点', 944, 862, 65)],
  {erase: ['false-example', 'false-cross'], reuse: ['examples']});
cue(3, 1, 'scoring', 'pan', [head(3, 'scoring', '', -12), place('nell', 'scoring', publication('nell', 'NELL', 2010, 510), 593, 334, .83),
  place('certain', 'scoring', boxed('certain', '確かな組', 370), 1340, 453),
  edge('learn-loop', 'scoring', 'relation', ['nell', 'right', -25], ['certain', 'left', -16], '学ぶ', boardInk, 78),
  edge('learn-return', 'scoring', 'repetition', ['certain', 'bottom', -70], ['nell', 'right', 48])]);
cue(3, 2, 'scoring', 'read', [
  place('vault', 'scoring', publication('vault', 'Knowledge Vault', 2014, 665), 720, 622, .70),
  ...[540, 710].map((y, i) => {
    const key = 'reading-' + i;
    addStrokes(key, 'scoring', 255, y, [symbol(key, 'paper', 0, 0, 76)]);
    ink[key].bounds = {x: ink[key].anchor.x - 36, y: ink[key].anchor.y - 38, width: 72, height: 76};
    return key;
  }),
  ...[540, 710].map((y, i) => {
    const id = 'merge-input-' + i;
    return addStrokes(id, 'scoring', 0, 0, [
      pen(id, relationPath('converge', {x: 309, y}, {x: 390, y: 622}), boardInk),
    ]);
  }),
  edge('combine', 'scoring', 'merging', {x: 390, y: 622}, ['vault', 'left']),
]);
cue(3, 3, 'scoring', 'read', [place('score', 'scoring', boxed('score', '組ごとの点', 373), 1340, 622),
  edge('scoring-edge', 'scoring', 'flow', ['vault', 'right'], ['score', 'left'])]);
cue(3, 4, 'scoring', 'read', [words('deepdive', 'scoring', 'DeepDive', 640, 823, 60)], {reuse: ['score']});
cue(3, 5, 'scoring', 'read', [words('result', 'scoring', '点付きの組', 1340, 823, 55),
  edge('deepdive-edge', 'scoring', 'relation', ['deepdive', 'right'], ['result', 'left'], '計算する')], {reuse: ['score']});
cue(3, 6, 'facts', 'return', [words('separate', 'facts', '＝？', 960, 382, 69, boardAccent)], {reuse: ['marie', 'alias']});
cue(3, 7, 'scoring', 'return', [place('following', 'scoring', boxed('following', '次の章　文を読むモデル', 1640, true), 977, 921, .78)], {reuse: ['score']});

const scenes = [
  ['source', {x: 152, y: 95, width: 1616, height: 876}],
  ['wording', {x: 152, y: 95, width: 1616, height: 876}],
  ['scoring', {x: 152, y: 95, width: 1616, height: 876}],
  ['papers', {x: 152, y: 95, width: 1616, height: 876}],
  ['facts', {x: 152, y: 95, width: 1616, height: 876}],
  ['learning', {x: 152, y: 95, width: 1616, height: 876}],
] as const;
cues.push({id: 'overview', text: chapterThree.point, area: 'scoring', mode: 'overview',
  extent: {x: 0, y: -595, width: 5460, height: 2840},
  add: [
    ...scenes.map(([area, bounds], i) => addStrokes('outline-' + area, area, 0, 0,
      [openEnclosure('overview-' + area, {...bounds, x: 170, width: 1532}, i)])),
  ]});

export const stops = planBoard(areas, ink, cues);
const fps = 24;
const endSceneTwo = cues.findIndex(stop => stop.mode === 'compare') + 1;
const timeline = (cameras?: Camera[]) => stops.map((stop, i) => ({...stop, camera: cameras?.[i] ?? stop.camera}));
const cueStrokes = (stop: Cue) => stop.add.filter(id => !stop.duringPan?.includes(id)).flatMap(id => ink[id].strokes);
const animate = (plan: typeof stops, cueFrames?: BoardProps['cueFrames']) => previewFrames(plan, stop =>
  cueFrames ? Math.max(1, drawSchedule(cueStrokes(stop), 0, fps).at(-1)?.end ?? 0) :
    Math.max(22, stop.add.reduce((count, key) => count + ink[key].strokes.length * 4, 0)), endSceneTwo, cueFrames);
export const motion = animate(stops);
export const evidence = {areas, stops, ink: Object.fromEntries(Object.entries(ink).map(([id, item]) =>
  [id, {anchor: item.anchor, bounds: item.bounds, discardable: item.discardable, text: item.text, arrow: item.arrow}])),
  eraserAsset: sketchedEraserAsset, previewCues: stops.slice(0, endSceneTwo).map(stop => stop.id)};

const sharedViewLinks = new Set(stops.filter(stop => stop.mode === 'compare').flatMap(stop => stop.duringPan ?? []));
const draw = (ids: string[]) => ids.flatMap(id =>
  ink[id].strokes.map((stroke, i) => <g key={id + i}>{stroke.draw(1)}</g>));
type BoardProps = {view: 'stops' | 'motion' | 'whole'; cameras?: Camera[]; cueFrames?: Record<string, number>};
function Board({view, cameras, cueFrames}: BoardProps) {
  const frame = useCurrentFrame();
  const plan = cameras ? timeline(cameras) : stops;
  const index = view === 'whole' ? plan.length - 1 : frame;
  const shot: PreviewFrame = view === 'motion' ? (cameras || cueFrames ? animate(plan, cueFrames) : motion)[index]
    : {i: index, camera: plan[index].camera, progress: 1};
  const stop = plan[shot.i];
  const pending = shot.progress < 1 || shot.moving;
  const erased: string[] = stop.erase ?? [];
  const erase = shot.erase;
  const wipe = eraserForFrame(stop, shot, ink);
  const visible = pending ? stop.before.filter(id => shot.moving || !erased.includes(id)) : stop.active;
  if (pending && !shot.moving) visible.push(...(stop.duringPan ?? []));
  const stable = visible.filter(id => !sharedViewLinks.has(id) || shot.moving || stop.mode === 'compare' || stop.mode === 'overview');
  const {x, y, width} = shot.camera;
  const scale = 1920 / width;
  const area = areas[stop.area];
  const window = shot.moving || stop.mode === 'overview' || stop.id === 'title' ? undefined
    : stop.mode === 'compare' ? stop.extent : {...area, width: 1810, height: 1100};
  return <Stage background="#fffef8">
    {window && <defs><clipPath id="active-board-window">
      <rect x={window.x} y={window.y} width={window.width} height={window.height}/>
    </clipPath></defs>}
    <g transform={`scale(${scale}) translate(${-x} ${-y})`} clipPath={window ? 'url(#active-board-window)' : undefined}>
      {draw(stable)}
      {wipe && <BoardWipe area={wipe.area} camera={shot.camera} p={erase!} sketched>{draw(erased)}</BoardWipe>}
      {shot.moving && stop.duringPan?.map(id => <g key={id}>{ink[id].strokes[0].draw(shot.transition ?? 0)}</g>)}
      {pending && !shot.moving && <PresentationInk strokes={(stop.add ?? []).filter(id => !stop.duringPan?.includes(id))
        .flatMap((id: string) => ink[id].strokes)} progress={shot.progress} legacyPace paceFps={cueFrames ? fps : 30}/>}
    </g>
    {!shot.moving && view !== 'whole' && <CaptionBand caption={stop.text}/>}
  </Stage>;
}

export function ContinuousRoot() {
  return <>
    <Composition id="continuous-plan" width={1920} height={1080} fps={fps} durationInFrames={1}
      component={Plan} defaultProps={{data: evidence}}/>
    <Composition id="continuous-stops" width={1920} height={1080} fps={fps} durationInFrames={stops.length}
      component={Board} defaultProps={{view: 'stops' as const}}/>
    <Composition id="continuous-motion" width={1920} height={1080} fps={fps} durationInFrames={motion.length}
      component={Board} defaultProps={{view: 'motion' as const}}
      calculateMetadata={({props}) => ({durationInFrames: props.cameras || props.cueFrames ? animate(timeline(props.cameras), props.cueFrames).length : motion.length})}/>
    <Composition id="continuous-whole" width={1920} height={1080} fps={fps} durationInFrames={1}
      component={Board} defaultProps={{view: 'whole' as const}}/>
  </>;
}

function Plan(_props: {data: typeof evidence}) {
  return null;
}
