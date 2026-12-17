import {Composition, useCurrentFrame} from 'remotion';
import {Trace, writingWidth} from './videos/whiteboard/kit';
import {Stage} from './videos/styles-v2/frame';
import {ArrowPart, designArrow, traceBrushSeries} from './videos/whiteboard/board/ArrowPart';
import {arrowDesignProblems, arrowWidth, type ArrowBox} from './videos/whiteboard/board/arrowDesign.cjs';
import {compareBrush} from './videos/whiteboard/board/brushProfile.cjs';
import {boardInk, letter} from './videos/whiteboard/board/teachingDrawingParts';
import {enclosure} from './videos/whiteboard/part1/chapterCore';

type Box = ArrowBox & {label: string};
const box = (id: string, label: string, x: number, y: number, w = 330, h = 134): Box => ({id, label, x, y, w, h});
const note = (label: string, x: number, y: number): Box => box(label, label, x, y, label.length * 49, 49);
const edge = (id: string, kind: string, d: string, source?: string, target?: string) => designArrow({id, kind, d, source, target});

const fan = {
  id: 'fan', title: '枝分かれ',
  boxes: [box('root', '同じ意味', 960, 292), box('a', '発見した', 510, 788),
    box('b', '見つけた', 960, 788), box('c', '見いだした', 1410, 788)],
  routes: [
    edge('trunk', 'fan', 'M960 372 L960 520', 'root'),
    edge('left', 'fan', 'M960 520 C780 538 510 551 510 708', undefined, 'a'),
    edge('middle', 'fan', 'M960 520 L960 708', undefined, 'b'),
    edge('right', 'fan', 'M960 520 C1140 538 1410 551 1410 708', undefined, 'c'),
  ],
  junctions: [{x: 960, y: 520}],
};
const merge = {
  id: 'merge', title: '合流',
  boxes: [box('a', '読み方 A', 510, 292), box('b', '読み方 B', 960, 292),
    box('c', '読み方 C', 1410, 292), box('end', '一つの結果', 960, 788)],
  routes: [
    edge('left', 'merge', 'M510 372 C510 560 740 560 960 560', 'a'),
    edge('middle', 'merge', 'M960 372 L960 560', 'b'),
    edge('right', 'merge', 'M1410 372 C1410 560 1180 560 960 560', 'c'),
    edge('trunk', 'merge', 'M960 560 L960 708', undefined, 'end'),
  ],
  junctions: [{x: 960, y: 560}],
};
type Example = {
  id: string; title: string; boxes: Box[]; routes: ReturnType<typeof designArrow>[];
  labels?: Box[]; junctions?: {x: number; y: number}[];
};
const examples: Example[] = [
  {id: 'straight', title: '直線', boxes: [box('a', '原文', 540, 540), box('b', '取り出した組', 1380, 540)],
    routes: [edge('extract', 'straight', 'M718 540 H1202', 'a', 'b')], labels: [note('拾う', 960, 443)]},
  {id: 'arc', title: '浅い弧', boxes: [box('a', 'ピエール・キュリー', 510, 555, 490), box('b', 'ラジウム', 1380, 555)],
    routes: [edge('discover', 'arc', 'M768 555 Q1005 420 1202 555', 'a', 'b')], labels: [note('発見した', 990, 432)]},
  {id: 'elbow', title: '角を丸めた折れ線', boxes: [box('a', '事実の表', 550, 358), box('b', '学ぶ例', 1300, 788)],
    routes: [edge('read', 'elbow', 'M728 358 H1195 Q1300 358 1300 463 V708', 'a', 'b')]},
  fan,
  merge,
  {id: 'return', title: '繰り返し', boxes: [box('a', 'NELL', 540, 520), box('b', '確かな組', 1380, 520)],
    routes: [edge('learn', 'return', 'M688 440 C790 218 1140 218 1232 440', 'a', 'b'),
      edge('repeat', 'return', 'M1232 600 C1140 822 790 822 688 600', 'b', 'a')],
    labels: [note('学ぶ', 960, 205), note('次に使う', 960, 825)]},
  {id: 'sweep', title: '離れた領域をつなぐ弧', boxes: [box('a', '分かっている事実', 430, 715, 460),
    box('b', '学ぶ例', 1500, 365)],
    routes: [edge('link', 'sweep', 'M673 715 Q1045 710 1322 365', 'a', 'b')]},
  {id: 'paper-flow', title: '論文からツールへ', boxes: [box('a', 'TextRunner 2007', 365, 397, 520),
    box('b', 'ReVerb 2011', 985, 397, 366), box('c', 'CoreNLP', 1510, 757)],
    routes: [edge('improve', 'straight', 'M638 397 H789', 'a', 'b'),
      edge('test', 'elbow', 'M1181 397 H1402 Q1510 397 1510 505 V677', 'b', 'c')]},
];
const parts = examples.map(example => example.boxes.map(item => ({
  outline: enclosure(item.id, item.x, item.y, item.w, item.h, boardInk),
  text: letter(item.id + '-text', item.label, item.x, item.y, 49),
})));
const data = examples.map((example, frame) => {
  const boxInk = parts[frame].map(({outline}) => traceBrushSeries(outline.outlinePath!, 7));
  const ink = example.routes.flatMap(arrow => arrow.traces.map(({d, phase}, i) => ({
    id: arrow.proof.id + (i ? '-wing-' + i : '-shaft'),
    ...compareBrush(traceBrushSeries(d, arrow.proof.width, phase), boxInk),
  })));
  return {
    id: example.id, title: example.title, ink,
    problems: [
      ...example.boxes.filter(item => item.w - writingWidth(item.label, 49) < 32)
        .map(item => item.id + ': box text needs at least 16 px on each side'),
      ...arrowDesignProblems(example.routes.map(arrow => arrow.proof), example.boxes,
        example.labels ?? [], example.junctions ?? []),
      ...ink.flatMap(trace => trace.problems.map(problem => trace.id + ': ' + problem)),
    ],
  };
});

function Gallery() {
  const frame = useCurrentFrame();
  const example = examples[frame];
  const boxes = parts[frame];
  return <Stage background="#fffef8">
    {boxes.map(({outline, text}) => <g key={outline.id}>{outline.draw(1)}{text.draw(1)}</g>)}
    {example.routes.map(design => <ArrowPart key={design.proof.id} design={design}/>)}
    {example.junctions?.map(({x, y}) => <Trace key={x} d={`M${x - 2} ${y - 2} l4 4`} color={boardInk} width={arrowWidth * 1.7}/>)}
    {example.labels?.map(item => <g key={item.id}>{letter(item.id, item.label, item.x, item.y, 49).draw(1)}</g>)}
  </Stage>;
}

export function ArrowGalleryRoot() {
  return <>
    <Composition id="arrows" width={1920} height={1080} fps={24} durationInFrames={examples.length} component={Gallery}/>
    <Composition id="arrow-audit" width={1920} height={1080} fps={24} durationInFrames={1}
      component={Audit} defaultProps={{data}}/>
  </>;
}
function Audit(_props: {data: typeof data}) { return null; }
