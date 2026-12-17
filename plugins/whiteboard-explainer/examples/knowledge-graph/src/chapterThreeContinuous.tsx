import {Composition, useCurrentFrame} from 'remotion';
import {Stage} from './videos/styles-v2/frame';
import {CaptionBand} from './videos/whiteboard/board/BoardStage';
import {PresentationInk, sectionHeading} from './videos/whiteboard/board/PresentationChrome';
import {BoardWipe} from './videos/whiteboard/board/BoardWipe';
import {openEnclosure} from './videos/whiteboard/board/continuousSheet';
import {connector, letter, boardInk, boardAccent} from './videos/whiteboard/board/teachingDrawingParts';
import {type Stroke} from './videos/whiteboard/part1/chapterCore';
import {planBoard, previewFrames, type Camera, type PreviewFrame} from './videos/whiteboard/board/accumulatingBoard.cjs';
import {boardParts, chapterThree, title} from './chapterThreeStoryboard';

const {boxed, illustrated, illustratedIcon, document, sentence, publication, factTable,
  judgment, pier, flask, discovery, terms} = boardParts;
type Part = ReturnType<typeof boxed>;
type Point = {x: number; y: number};
type Ink = {anchor: Point; strokes: Stroke[]; discardable?: boolean; bounds?: Camera;
  text: {bounds: Camera; text: string}[]};
type Cue = {id: string; text: string; area: string; mode: string; add: string[]; reuse?: string[]; erase?: string[]; focus?: Point;
  compare?: string[]; evidence?: string; extent?: Camera};
const areas: Record<string, Point> = {
  source: {x: 0, y: 0}, wording: {x: 1810, y: 0}, scoring: {x: 3620, y: 0},
  papers: {x: 0, y: 1160}, facts: {x: 1810, y: 1160}, learning: {x: 3620, y: 1160},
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
  const w = (text.length + 1) * size, h = size * 1.25;
  ink[key].bounds = {x: ink[key].anchor.x - w / 2, y: ink[key].anchor.y - h / 2, width: w, height: h};
  return key;
}
function line(key: string, area: string, x: number, y: number, toX: number, toY: number, caption?: string) {
  return addStrokes(key, area, x, y, [
    connector(key, {x: 0, y: 0}, {x: toX - x, y: toY - y}),
    ...caption ? [letter(key + '-label', caption, (toX - x) / 2, (toY - y) / 2 - 48, 49)] : [],
  ]);
}
const head = (n: number, area: string) => addStrokes('heading-' + n, area, 0, 0, sectionHeading({
  id: chapterThree.scenes[n].id, text: chapterThree.scenes[n].title,
}));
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
  line('discovery-edge', 'source', 754, 840, 1254, 832, '発見した')], {reuse: ['quotation'], erase: ['rule', 'source-cross']});
cue(0, 2, 'source', 'read', [words('one-triple', 'source', '1組', 1005, 894)], {reuse: ['pierre', 'radium', 'discovery-edge']});
cue(0, 3, 'facts', 'pan', [
  place('marie', 'facts', illustrated('marie', terms.marie, 'peep-bun', 279), 523, 328, .72),
  place('alias', 'facts', illustrated('alias', terms.alias, 'peep-curls', 279), 1397, 328, .72),
  place('triple-table', 'facts', factTable('triple-table', '発見した', [
    [terms.pierre, '発見した', terms.radium], [terms.marie, '研究した', terms.radioactivity], [terms.alias, '受けた', terms.prize],
  ]), 960, 706, .73),
]);
cue(0, 4, 'papers', 'pan', [
  place('banko', 'papers', illustrated('banko', 'バンコ', 'peep-bun', 345), 455, 354, .92),
  place('textrunner', 'papers', publication('textrunner', 'TextRunner', 2007, 642), 1120, 303, .94),
  line('authored', 'papers', 587, 392, 804, 380),
]);
cue(0, 5, 'papers', 'read', [
  place('reverb', 'papers', publication('reverb', 'ReVerb', 2011, 556), 1120, 600, .80),
  line('improve', 'papers', 1120, 436, 1120, 483),
]);
cue(0, 6, 'papers', 'read', [place('corenlp-tool', 'papers', illustratedIcon('corenlp-tool', 'CoreNLP', 'robot', 153), 1505, 748, .74),
  line('tool-link', 'papers', 1351, 652, 1417, 700)]);
cue(1, 0, 'wording', 'pan', [
  head(1, 'wording'), place('meaning', 'wording', boxed('meaning', '同じ意味', 360), 960, 330),
  ...['発見した', '見つけた', '見いだした'].flatMap((label, i) => {
    const x = 486 + i * 468;
    return [place('verb-' + i, 'wording', boxed('verb-' + i, label, 320), x, 680, .95),
      line('branch-' + i, 'wording', 960 + (i - 1) * 104, 400, x, 604)];
  }),
]);
cue(1, 1, 'wording', 'compare', [words('question', 'wording', 'どの矢印？', 959, 908, 71)],
  {compare: ['source', 'wording'], evidence: 'どの矢印', extent: {x: 290, y: 118, width: 3133, height: 834},
    reuse: ['discovery-edge', 'verb-0', 'verb-1', 'verb-2']});
cue(2, 0, 'facts', 'return', [place('known', 'facts', boxed('known', '分かっている事実', 565), 960, 152, .76)], {reuse: ['triple-table']});
cue(2, 1, 'facts', 'read', [], {reuse: ['triple-table']});
cue(2, 2, 'facts', 'read', [words('same-people', 'facts', '同じ名前が出る文', 961, 267, 54)], {reuse: ['triple-table']});
cue(2, 3, 'learning', 'pan', [
  head(2, 'learning'), place('examples', 'learning', illustratedIcon('examples', '学ぶ例', 'book', 197), 950, 380, .87),
  ...[472, 950, 1428].flatMap((x, i) => [
    place('sample-doc-' + i, 'learning', document('sample-doc-' + i, 0, .93), x, 687, .82),
    line('example-branch-' + i, 'learning', 950 + 100 * (i - 1), 525, x, 602),
  ]),
]);
cue(2, 4, 'wording', 'return', [words('learned', 'wording', '「発見した」と見分ける', 1420, 903, 41)], {reuse: ['verb-0', 'verb-1', 'verb-2']});
cue(2, 5, 'learning', 'return', [place('mintz', 'learning', publication('mintz', 'ミンツたち', 2009, 495), 1378, 354, .76)], {reuse: ['examples']});
cue(2, 6, 'learning', 'read', [place('false-example', 'learning',
  sentence('false-example', [terms.pierre, 'は', terms.radium, 'について講演した。'], 1310), 865, 862, .86),
  place('false-cross', 'learning', judgment('false-cross'), 1582, 862, .69)]);
ink['false-example'].discardable = true;
ink['false-cross'].discardable = true;
cue(3, 0, 'learning', 'read', [words('certainty', 'learning', '組ごとに確かさの点', 944, 862, 65)],
  {erase: ['false-example', 'false-cross'], reuse: ['examples']});
cue(3, 1, 'scoring', 'pan', [head(3, 'scoring'), place('nell', 'scoring', publication('nell', 'NELL', 2010, 510), 593, 334, .83),
  place('certain', 'scoring', boxed('certain', '確かな組', 370), 1340, 453),
  line('learn-loop', 'scoring', 815, 337, 1165, 440, '学ぶ')]);
cue(3, 2, 'scoring', 'read', [place('vault', 'scoring', publication('vault', 'Knowledge Vault', 2014, 665), 652, 571, .70)]);
cue(3, 3, 'scoring', 'read', [place('score', 'scoring', boxed('score', '組ごとの点', 373), 1340, 610),
  line('scoring-edge', 'scoring', 904, 565, 1160, 602)]);
cue(3, 4, 'scoring', 'read', [words('deepdive', 'scoring', 'DeepDive', 650, 743, 60),
  line('deepdive-edge', 'scoring', 845, 745, 1149, 745, '計算する')], {reuse: ['score']});
cue(3, 5, 'scoring', 'read', [words('result', 'scoring', '点付きの組', 1340, 745, 55)], {reuse: ['score']});
cue(3, 6, 'facts', 'return', [words('separate', 'facts', '＝？', 960, 382, 69, boardAccent)], {reuse: ['marie', 'alias']});
cue(3, 7, 'scoring', 'return', [place('following', 'scoring', boxed('following', '次の章　文を読むモデル', 1640, true), 977, 889, .78)], {reuse: ['score']});

const scenes = [
  ['source', {x: 152, y: 95, width: 1616, height: 876}],
  ['wording', {x: 152, y: 95, width: 1616, height: 876}],
  ['scoring', {x: 152, y: 95, width: 1616, height: 876}],
  ['papers', {x: 152, y: 95, width: 1616, height: 876}],
  ['facts', {x: 152, y: 95, width: 1616, height: 876}],
  ['learning', {x: 152, y: 95, width: 1616, height: 876}],
] as const;
cues.push({id: 'overview', text: chapterThree.point, area: 'facts', mode: 'overview',
  extent: {x: 0, y: -595, width: 5460, height: 2840},
  add: [
    ...scenes.map(([area, bounds], i) => addStrokes('outline-' + area, area, 0, 0,
      [openEnclosure('overview-' + area, {...bounds, x: 170, width: 1532}, i)])),
  ]});

export const stops = planBoard(areas, ink, cues);
const fps = 24;
const endSceneTwo = cues.findIndex(stop => stop.mode === 'compare') + 1;
const timeline = (cameras?: Camera[]) => stops.map((stop, i) => ({...stop, camera: cameras?.[i] ?? stop.camera}));
const animate = (plan: typeof stops) => previewFrames(plan, (stop: Cue) =>
  Math.max(22, (stop.add ?? []).reduce((count, key) => count + ink[key].strokes.length * 4, 0)), endSceneTwo);
export const motion = animate(stops);
export const evidence = {areas, stops, ink: Object.fromEntries(Object.entries(ink).map(([id, item]) =>
  [id, {anchor: item.anchor, bounds: item.bounds, discardable: item.discardable, text: item.text}]))};

const draw = (ids: string[]) => ids.flatMap(id =>
  ink[id].strokes.map((stroke, i) => <g key={id + i}>{stroke.draw(1)}</g>));
type BoardProps = {view: 'stops' | 'motion' | 'whole'; cameras?: Camera[]};
function Board({view, cameras}: BoardProps) {
  const frame = useCurrentFrame();
  const plan = cameras ? timeline(cameras) : stops;
  const index = view === 'whole' ? plan.length - 1 : frame;
  const shot: PreviewFrame = view === 'motion' ? (cameras ? animate(plan) : motion)[index]
    : {i: index, camera: plan[index].camera, progress: 1};
  const stop = plan[shot.i];
  const pending = shot.progress < 1 || shot.moving;
  const erased: string[] = stop.erase ?? [];
  const erase = shot.erase;
  const stable = pending ? stop.before.filter((id: string) => shot.moving || !erased.includes(id)) : stop.active;
  const {x, y, width} = shot.camera;
  const scale = 1920 / width;
  const comparison = !shot.moving && stop.mode === 'compare' && stop.extent;
  return <Stage background="#fffef8">
    {comparison && <defs><clipPath id="comparison-window">
      <rect x={comparison.x} y={comparison.y} width={comparison.width} height={comparison.height}/>
    </clipPath></defs>}
    <g transform={`scale(${scale}) translate(${-x} ${-y})`} clipPath={comparison ? 'url(#comparison-window)' : undefined}>
      {draw(stable)}
      {!shot.moving && erase !== undefined && erased.map(id => {
        const b = ink[id].bounds!;
        return <BoardWipe key={id} area={{x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width + 12, h: b.height + 12}}
          camera={shot.camera} p={erase} sketched>{draw([id])}</BoardWipe>;
      })}
      {pending && !shot.moving && <PresentationInk strokes={(stop.add ?? []).flatMap((id: string) => ink[id].strokes)}
        progress={shot.progress} legacyPace/>}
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
      calculateMetadata={({props}) => ({durationInFrames: props.cameras ? animate(timeline(props.cameras)).length : motion.length})}/>
    <Composition id="continuous-whole" width={1920} height={1080} fps={fps} durationInFrames={1}
      component={Board} defaultProps={{view: 'whole' as const}}/>
  </>;
}

function Plan(_props: {data: typeof evidence}) {
  return null;
}
