import {Composition, useCurrentFrame} from 'remotion';
import {Stage} from './videos/styles-v2/frame';
import {CaptionBand} from './videos/whiteboard/board/BoardStage';
import {PresentationInk, sectionHeading} from './videos/whiteboard/board/PresentationChrome';
import {BoardWipe} from './videos/whiteboard/board/BoardWipe';
import {openEnclosure} from './videos/whiteboard/board/continuousSheet';
import {connector, letter, boardInk, boardAccent} from './videos/whiteboard/board/teachingDrawingParts';
import {pen, type Stroke} from './videos/whiteboard/part1/chapterCore';
import {planBoard, previewFrames, type PreviewFrame} from './videos/whiteboard/board/accumulatingBoard.cjs';
import {boardParts, chapterThree, title} from './chapterThreeStoryboard';

const {boxed, illustrated, illustratedIcon, document, sentence, publication, factTable,
  judgment, pier, flask, discovery, terms} = boardParts;
type Part = ReturnType<typeof boxed>;
type Point = {x: number; y: number};
type Ink = {anchor: Point; strokes: Stroke[]; discardable?: boolean; bounds?: {x: number; y: number; width: number; height: number}};
type Cue = {id: string; text: string; area: string; mode: string; add: string[]; reuse?: string[]; erase?: string[]; focus?: Point;
  compare?: string[]; evidence?: string};
const areas: Record<string, Point> = {
  source: {x: 0, y: 0}, facts: {x: 2520, y: 0}, papers: {x: 2520, y: 1060},
  wording: {x: 0, y: 1060}, learning: {x: 4220, y: 1060}, scoring: {x: 4220, y: 2120},
};
const ink: Record<string, Ink> = {};
const cues: Cue[] = [];
const scaleStroke = (stroke: Stroke, x: number, y: number, scale: number) => ({
  ...stroke, draw: (progress: number) => <g transform={`translate(${x} ${y}) scale(${scale})`}>{stroke.draw(progress)}</g>,
});
function addStrokes(key: string, area: string, x: number, y: number, strokes: Stroke[], scale = 1) {
  const origin = areas[area];
  const anchor = {x: origin.x + x, y: origin.y + y};
  ink[key] = {anchor, strokes: strokes.map(stroke => scaleStroke(stroke, anchor.x, anchor.y, scale))};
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
cues.push({id: 'title', text: chapterThree.openingCaptions[0], area: 'source', mode: 'read', focus: {x: -652, y: -336},
  add: [addStrokes('title', 'source', -173, -67, title.strokes, .50)]});
ink.title.anchor = {x: 307, y: 181};
cues.push({id: 'opening', text: chapterThree.openingCaptions[1], area: 'source', mode: 'read', add: [
  place('stack', 'source', document('stack', 4, 1.1), 380, 393),
  place('quotation', 'source', sentence('quotation', discovery, 1140), 1098, 398, .91),
]});
cue(0, 0, 'source', 'read', [head(0, 'source'), words('rule', 'source', '研究した', 1380, 535),
  place('source-cross', 'source', judgment('source-cross'), 1570, 535, .72)], {reuse: ['quotation']});
ink.rule.discardable = true;
ink['source-cross'].discardable = true;
cue(0, 1, 'source', 'read', [place('pierre', 'source', pier('pierre'), 555, 748),
  place('radium', 'source', flask('radium'), 1390, 748),
  line('discovery-edge', 'source', 810, 824, 1250, 824, '発見した')], {reuse: ['quotation'], erase: ['rule', 'source-cross']});
cue(0, 2, 'source', 'read', [words('one-triple', 'source', '1組', 1005, 872)], {reuse: ['pierre', 'radium', 'discovery-edge']});
cue(0, 3, 'facts', 'pan', [
  place('marie', 'facts', illustrated('marie', terms.marie, 'peep-bun', 279), 606, 300, .74),
  place('alias', 'facts', illustrated('alias', terms.alias, 'peep-curls', 279), 1324, 300, .74),
  place('triple-table', 'facts', factTable('triple-table', '発見した', [
    [terms.pierre, '発見した', terms.radium], [terms.marie, '研究した', terms.radioactivity], [terms.alias, '受けた', terms.prize],
  ]), 965, 678, .70),
]);
cue(0, 4, 'papers', 'pan', [
  place('banko', 'papers', illustrated('banko', 'バンコ', 'peep-bun', 316), 560, 362, .92),
  place('textrunner', 'papers', publication('textrunner', 'TextRunner', 2007, 612), 1190, 339, .88),
]);
cue(0, 5, 'papers', 'read', [
  place('reverb', 'papers', publication('reverb', 'ReVerb', 2011, 556), 1145, 615, .88),
  line('improve', 'papers', 1145, 465, 1145, 490),
]);
cue(0, 6, 'papers', 'read', [place('corenlp', 'papers', illustratedIcon('corenlp', 'CoreNLP', 'robot', 199), 594, 703, .89),
  line('tool-link', 'papers', 895, 640, 764, 679)]);
cue(1, 0, 'wording', 'pan', [
  head(1, 'wording'), place('meaning', 'wording', boxed('meaning', '同じ意味', 360), 960, 330),
  ...['発見した', '見つけた', '見いだした'].flatMap((label, i) => {
    const x = 440 + i * 522;
    return [place('verb-' + i, 'wording', boxed('verb-' + i, label, 320), x, 680, .95),
      line('branch-' + i, 'wording', 960 + (i - 1) * 104, 400, x, 604)];
  }),
]);
cue(1, 1, 'wording', 'compare', [words('question', 'wording', 'どの矢印？', 959, 831, 68)],
  {compare: ['source', 'wording'], evidence: 'どの矢印', reuse: ['discovery-edge', 'verb-0', 'verb-1', 'verb-2']});
cue(2, 0, 'facts', 'return', [words('known', 'facts', '分かっている事実', 965, 162, 65)], {reuse: ['triple-table']});
cue(2, 1, 'facts', 'read', [addStrokes('first-row', 'facts', 350, 644, [
  pen('first-row', 'M28 -34 Q-11 -34 -10 -14 L-10 14 Q-10 32 28 33', '#7c64aa', 7),
])], {reuse: ['triple-table']});
cue(2, 2, 'facts', 'read', [words('same-people', 'facts', '同じ名前が出る文', 966, 242, 56)], {reuse: ['triple-table']});
cue(2, 3, 'learning', 'pan', [
  head(2, 'learning'), place('examples', 'learning', illustratedIcon('examples', '学ぶ例', 'book', 197), 950, 350, .87),
  ...[472, 950, 1428].flatMap((x, i) => [
    place('sample-doc-' + i, 'learning', document('sample-doc-' + i, 0, .93), x, 687, .82),
    line('example-branch-' + i, 'learning', 950 + 100 * (i - 1), 495, x, 602),
  ]),
]);
cue(2, 4, 'wording', 'return', [words('learned', 'wording', '「発見した」と見分ける', 954, 928, 56)], {reuse: ['verb-0', 'verb-1', 'verb-2']});
cue(2, 5, 'learning', 'return', [place('mintz', 'learning', publication('mintz', 'ミンツたち', 2009, 495), 1378, 354, .76)], {reuse: ['examples']});
cue(2, 6, 'learning', 'read', [place('false-example', 'learning',
  sentence('false-example', [terms.pierre, 'は', terms.radium, 'について講演した。'], 1310), 865, 862, .86),
  place('false-cross', 'learning', judgment('false-cross'), 1582, 862, .69)]);
ink['false-example'].discardable = true;
ink['false-cross'].discardable = true;
cue(3, 0, 'learning', 'read', [words('certainty', 'learning', '組ごとに確かさの点', 944, 862, 65)],
  {erase: ['false-example', 'false-cross'], reuse: ['examples']});
cue(3, 1, 'scoring', 'pan', [head(3, 'scoring'), place('nell', 'scoring', publication('nell', 'NELL', 2010, 490), 534, 390, .88),
  place('certain', 'scoring', boxed('certain', '確かな組', 339), 1234, 390),
  line('learn-loop', 'scoring', 796, 391, 1060, 391, '学ぶ')]);
cue(3, 2, 'scoring', 'read', [place('vault', 'scoring', publication('vault', 'Knowledge Vault', 2014, 663), 586, 664, .88)]);
cue(3, 3, 'scoring', 'read', [place('score', 'scoring', boxed('score', '組ごとの点', 370), 1247, 670),
  line('scoring-edge', 'scoring', 903, 669, 1054, 669)]);
cue(3, 4, 'scoring', 'read', [words('deepdive', 'scoring', 'DeepDive', 580, 881, 65),
  line('deepdive-edge', 'scoring', 787, 858, 1079, 858, '計算する')], {reuse: ['score']});
cue(3, 5, 'scoring', 'read', [words('result', 'scoring', '点付きの組', 1252, 857, 56)], {reuse: ['score']});
cue(3, 6, 'facts', 'return', [words('separate', 'facts', '＝？', 965, 348, 72, boardAccent)], {reuse: ['marie', 'alias']});
cue(3, 7, 'facts', 'read', [words('following', 'facts', '次の章　文を読むモデル', 966, 929, 49)], {reuse: ['triple-table']});

const scenes = [
  ['source', {x: 122, y: 102, width: 1552, height: 872}],
  ['wording', {x: 226, y: 104, width: 1484, height: 882}],
  ['learning', {x: 245, y: 104, width: 1450, height: 856}],
  ['scoring', {x: 219, y: 104, width: 1460, height: 842}],
] as const;
cues.push({id: 'overview', text: chapterThree.point, area: 'facts', mode: 'overview',
  add: [
    ...scenes.map(([area, bounds], i) => addStrokes('outline-' + area, area, 0, 0,
      [openEnclosure('overview-' + area, bounds, i)])),
    line('wording-bridge', 'source', 954, 989, 954, 1137),
  ]});

export const stops = planBoard(areas, ink, cues);
const fps = 24;
const endSceneTwo = cues.findIndex(stop => stop.mode === 'compare') + 1;
export const motion = previewFrames(stops, (stop: Cue) =>
  Math.max(22, (stop.add ?? []).reduce((count, key) => count + ink[key].strokes.length * 4, 0)), endSceneTwo);
export const evidence = {areas, stops, ink: Object.fromEntries(Object.entries(ink).map(([id, item]) =>
  [id, {anchor: item.anchor, bounds: item.bounds, discardable: item.discardable}]))};

const draw = (ids: string[]) => ids.flatMap(id =>
  ink[id].strokes.map((stroke, i) => <g key={id + i}>{stroke.draw(1)}</g>));
function Board({view}: {view: 'stops' | 'motion' | 'whole'}) {
  const frame = useCurrentFrame();
  const index = view === 'whole' ? stops.length - 1 : frame;
  const shot: PreviewFrame = view === 'motion' ? motion[index] : {i: index, camera: stops[index].camera, progress: 1};
  const stop = stops[shot.i];
  const pending = shot.progress < 1 || shot.moving;
  const erased: string[] = stop.erase ?? [];
  const erase = shot.erase;
  const stable = pending ? stop.before.filter((id: string) => shot.moving || !erased.includes(id)) : stop.active;
  const {x, y, width} = shot.camera;
  const scale = 1920 / width;
  return <Stage background="#fffef8">
    <g transform={`scale(${scale}) translate(${-x} ${-y})`}>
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
      component={Board} defaultProps={{view: 'motion' as const}}/>
    <Composition id="continuous-whole" width={1920} height={1080} fps={fps} durationInFrames={1}
      component={Board} defaultProps={{view: 'whole' as const}}/>
  </>;
}

function Plan(_props: {data: typeof evidence}) {
  return null;
}
