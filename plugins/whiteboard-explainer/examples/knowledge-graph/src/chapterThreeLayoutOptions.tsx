import {Composition, useCurrentFrame} from 'remotion';
import {Stage} from './videos/styles-v2/frame';
import {CaptionBand} from './videos/whiteboard/board/BoardStage';
import {entityPalette} from './videos/whiteboard/board/entityPalette';
import {boardAccent} from './videos/whiteboard/board/teachingDrawingParts';
import {makeAccumulatingChapter} from './accumulatingChapter';
import {boardParts, chapterThree} from './chapterThreeStoryboard';

const {boxed, discovery, document, factTable, flask, illustratedIcon, judgment, pier, publication,
  sentence, terms} = boardParts;
const areas = {page: {x: 0, y: 0}};
const {ink, place, edge, head, pointAt, words} = makeAccumulatingChapter(chapterThree, areas, ['page'], undefined,
  {x: 0, y: 0, width: 1920, height: 1080});
type Art = {id: string; heading: string; main: string[]; support: string[]};
type Review = {unit: number; caption: string; single: Art; split: [Art, Art]};
const all = (art: Art) => [art.heading, ...art.main, ...art.support];

function art(id: string, scene: number, main: string[], support: string[] = [], title?: string): Art {
  return {id, heading: title ? words(id + '-heading', 'page', title, 960, 165, 66, '#5140ae')
    : head(scene, 'page', '-' + id), main, support};
}

function pair(id: string, y: number, judged: boolean, scale = 1) {
  const left = place(id + '-pierre', 'page', pier(id + '-pierre'), 543, y, .86 * scale);
  const right = place(id + '-radium', 'page', flask(id + '-radium'), 1374, y + 24, .95 * scale);
  const forward = edge(id + '-discover', 'page', 'relation', [left, 'right', judged ? -26 : 0],
    [right, 'left', judged ? -26 : 0], judged ? '発見した　確か' : '発見した', entityPalette.thing, 94);
  if (!judged) return [left, right, forward];
  return [left, right, forward, edge(id + '-check', 'page', 'relation', [left, 'right', 16],
    [right, 'left', 16], '講演した　要確認', boardAccent, -111, (a, b) =>
      `M${a.x} ${a.y} Q${(a.x + b.x) / 2} ${(a.y + b.y) / 2 + 68} ${b.x} ${b.y}`, true)];
}

function historyBand() {
  const runner = words('u2a-runner', 'page', 'TextRunner', 537, 809, 53);
  const reverb = words('u2a-reverb', 'page', 'ReVerb', 963, 809, 55);
  const tool = words('u2a-tool', 'page', 'CoreNLP', 1464, 809, 55);
  return [runner, reverb, tool, words('u2a-author', 'page', 'バンコたち　2007年', 537, 879, 42),
    words('u2a-year', 'page', '2011年', 963, 879, 43),
    edge('u2a-next', 'page', 'straight', [runner, 'right'], [reverb, 'left']),
    edge('u2a-today', 'page', 'straight', [reverb, 'right'], [tool, 'left'])];
}

function history(id: string, y: number, scale: number) {
  const start = place(id + '-textrunner', 'page', publication(id + '-textrunner', 'TextRunner', 2007, 440, 228), 378, y, scale);
  const reform = place(id + '-reverb', 'page', publication(id + '-reverb', 'ReVerb', 2011, 396, 228), 951, y, scale);
  const tool = place(id + '-corenlp', 'page', boxed(id + '-corenlp', 'CoreNLP', 383), 1542, y, scale);
  return [start, reform, tool, edge(id + '-next', 'page', 'straight', [start, 'right'], [reform, 'left']),
    edge(id + '-today', 'page', 'straight', [reform, 'right'], [tool, 'left']),
    words(id + '-credit', 'page', 'バンコたち', 378, y + scale * 114 + 45, 46)];
}

function table(id: string, y: number, scale: number) {
  const key = place(id + '-table', 'page', factTable(id + '-table', '発見した'), 960, y, scale);
  const marks = pointAt(key, '事実の表', [terms.pierre, '発見した', terms.radium]).markIds;
  return [key, ...marks];
}

function examples(id: string, y: number) {
  const known = place(id + '-book', 'page', illustratedIcon(id + '-book', '学ぶ例が集まる', 'book', 140), 640, y, .91);
  const docs = place(id + '-documents', 'page', document(id + '-documents', 3, 1.08), 1300, y + 33, .94);
  return [known, docs, edge(id + '-gather', 'page', 'relation', [known, 'right'], [docs, 'left'], undefined)];
}

function counterexample(id: string, x: number, y: number, scale: number) {
  return [
    place(id + '-quote', 'page', sentence(id + '-quote', [terms.radium, 'について講演した'], 1000), x, y, scale),
    place(id + '-judgment', 'page', judgment(id + '-judgment'), x + 468 * scale, y, .62),
  ];
}

function systems(id: string, y: number, scale: number) {
  const items = [
    ['NELL', 2010, 360, '次の学びに使う'],
    ['Knowledge Vault', 2014, 575, '読み方を合わせる'],
    ['DeepDive', null, 400, '信頼度を計算する'],
  ] as const;
  return items.flatMap(([name, year, width, note], i) => {
    const x = 397 + i * 563;
    const key = id + '-' + i;
    return [place(key, 'page', publication(key, name, year, width, 228), x, y, scale),
      words(key + '-note', 'page', note, x, y + scale * 114 + 33, 47)];
  });
}

function systemsBand() {
  const items = [['NELL', '次の学びに使う'], ['Knowledge Vault', '読み方を合わせる'], ['DeepDive', '信頼度を計算する']];
  return items.flatMap(([title, note], i) => {
    const x = 487 + i * 473;
    return [words('u5a-system-' + i, 'page', title, x, 817, 54),
      words('u5a-purpose-' + i, 'page', note, x, 885, 43)];
  });
}

function quote(id: string, y: number) {
  return place(id + '-quote', 'page', sentence(id + '-quote', discovery, 1400), 960, y, .98);
}

const reviews: Review[] = [
  {unit: 2, caption: chapterThree.scenes[0].captions.at(-1)!.text,
    single: art('u2a', 0, pair('u2a', 493, false), historyBand()),
    split: [
      art('u2b1', 0, [quote('u2b1', 336), ...pair('u2b1', 607, false)]),
      art('u2b2', 0, history('u2b2-history', 570, 1.00), [], '手法の変遷'),
    ]},
  {unit: 4, caption: chapterThree.scenes[2].captions.at(-1)!.text,
    single: art('u4a', 2, table('u4a', 476, .97), [
      place('u4a-examples', 'page', illustratedIcon('u4a-examples', '学ぶ例が集まる', 'book', 122), 519, 797, .73),
      place('u4a-cross', 'page', judgment('u4a-cross'), 960, 751, .60),
      words('u4a-lecture', 'page', '講演した文も混ざる', 960, 860, 45),
      words('u4a-mintz', 'page', 'ミンツたち', 1388, 802, 48),
      words('u4a-year', 'page', '2009年', 1388, 860, 42),
    ]),
    split: [
      art('u4b1', 2, [...table('u4b1', 416, 1.02), ...examples('u4b1', 718)]),
      art('u4b2', 2, counterexample('u4b2', 888, 475, 1.17), [
        place('u4b2-mintz', 'page', publication('u4b2-mintz', 'ミンツたち', 2009, 470, 220), 960, 770, .92),
      ], '同じ名前でも別の内容'),
    ]},
  {unit: 5, caption: chapterThree.scenes[3].captions[5].text,
    single: art('u5a', 3, pair('u5a', 455, true, .86), systemsBand()),
    split: [
      art('u5b1', 3, pair('u5b1', 583, true)),
      art('u5b2', 3, systems('u5b2-systems', 565, .99), [], '信頼度の使い方'),
    ]},
];

const frames = reviews.flatMap(review => [
  {id: review.single.id, parts: [review.single], caption: review.caption},
  ...review.split.map(page => ({id: page.id, parts: [page], caption: review.caption})),
  {id: 'u' + review.unit + 'b-pullback', parts: review.split, caption: review.caption},
]);
const measurements = frames.map(({id, parts}) => ({
  id, pages: parts.map(page => ({
    main: page.main.filter(key => ink[key].kind !== 'reference').map(key => ink[key].bounds),
    support: page.support.map(key => ink[key].bounds),
    arrowLengths: [...page.main, ...page.support].flatMap(key => ink[key].arrow ? [ink[key].arrow!.proof.length] : []),
  })),
}));

function ReviewFrame() {
  const {parts, caption} = frames[useCurrentFrame()];
  return <Stage background="#fffef8">
    {parts.map((page, i) => <g key={page.id}
      transform={parts.length > 1 ? `translate(${i === 0 ? 54 : 980} 247) scale(.46)` : undefined}>
      {all(page).flatMap(id => ink[id].strokes.map((stroke, j) => <g key={id + j}>{stroke.draw(1)}</g>))}
    </g>)}
    <CaptionBand caption={caption}/>
  </Stage>;
}

function Proof(_props: {data: typeof measurements}) {return null;}

export function LayoutOptionsRoot() {
  return <>
    <Composition id="ch3-layout-options" width={1920} height={1080} fps={30} durationInFrames={frames.length} component={ReviewFrame}/>
    <Composition id="ch3-layout-option-data" width={1920} height={1080} fps={30} durationInFrames={1}
      component={Proof} defaultProps={{data: measurements}}/>
  </>;
}
