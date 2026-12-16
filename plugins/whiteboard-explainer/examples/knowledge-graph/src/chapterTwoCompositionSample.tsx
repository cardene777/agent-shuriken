import {Composition, useCurrentFrame} from 'remotion';
import story from '../story.json';
import {Stage} from './videos/styles-v2/frame';
import {CaptionBand} from './videos/whiteboard/board/BoardStage';
import {videoFrame} from './videos/whiteboard/board/pageFrame';
import {boardAccent, boardInk, connector, letter, resultMark, symbol}
  from './videos/whiteboard/board/teachingDrawingParts';
import {enclosure, leftLabel, pen, type Stroke} from './videos/whiteboard/part1/chapterCore';

const {material, terms} = story.example;
const chapter = story.chapters.find(chapter => chapter.id === 'extract-with-rules')!;
const closing = chapter.scenes.find(scene => scene.id === 'where-patterns-stop')!.captions;
const wrong = chapter.scenes.find(scene => scene.id === 'bootstrap-patterns')!.captions[6];
const point = (x: number, y: number) => ({x, y});
const columns = 12;
const grid = (column: number) => 96 + column * (1728 / columns);
const word = (id: string, text: string, column: number, y: number, size = 66, color = boardInk) =>
  letter(id, text, grid(column), y, size, color);
const box = (id: string, column: number, y: number, width: number, height: number) =>
  enclosure(id, grid(column), y, width, height, boardInk);
const slot = (id: string, text: string, column: number, y: number, width: number, height: number) =>
  [box(id, column, y, width, height), word(id + '-label', text, column, y)];

type Group = {items: Stroke[][]};
type Sample = {id: string; title: string; template: string; split: 'x' | 'y'; groups: Group[]; links?: Stroke[]};

function wrongRow(id: string, name: string, y: number): Stroke[] {
  return [leftLabel(id + '-sentence', name + 'を見つけた', grid(5), y, 60, boardInk),
    symbol(id + '-person', 'person', grid(9.5), y, 44),
    symbol(id + '-object', 'tag', grid(10), y, 44),
    letter(id + '-cross', '×', grid(10.5) + 11, y, 88, boardInk)];
}

function people(): Group {
  const person = (id: string, name: string, column: number) => [
    symbol(id + '-icon', 'person', grid(column), 290, 250),
    word(id + '-name', name, column, 463, 72),
  ];
  return {items: [person('marie', terms.marie, 3.5),
    [resultMark('same', '＝？', grid(6), 290, 110)],
    person('alias', terms.alias, 8.5)]};
}

const awardSentence = (id: string, top: number, gap: number) =>
  material[1].map((line, index) => [word(id + '-' + index, line, 6, top + index * gap, 64)]);

const evidenceSlots = () => [
  ...slot('evidence-person', '人', 3.5, 809, 174, 128),
  ...slot('evidence-year', '年', 5.5, 809, 174, 128),
  ...slot('evidence-prize', '賞', 7.5, 809, 174, 128),
  word('evidence-verb', '受けた', 9.5, 809),
];

const outcomeGuide = pen('outcome-guide', 'M785 347 Q778 347 778 364 L778 680 Q778 697 785 697', boardInk, 7);

export const samples: Sample[] = [
  {id: 'bootstrap-patterns-caption-7', title: wrong.label!, template: 'Left-right comparison', split: 'x', groups: [
    {items: [
      [word('wrong-pattern', '間違った型', 2.75, 395, 64, boardAccent)],
      [...slot('wrong-person', '人', 1.75, 526, 128, 140), word('wrong-and', 'と', 2.75, 526, 72),
        ...slot('wrong-thing', '物', 3.75, 526, 128, 140)],
    ]},
    {items: [[word('outcome-label', '抽出結果', 9.75, 258, 64)], [outcomeGuide],
      wrongRow('radium', terms.radium, 347), wrongRow('polonium', terms.polonium, 697)]},
  ], links: [connector('wrong-pattern-to-outcomes', point(grid(3.75) + 68, 526), point(776, 526))]},
  {id: 'where-patterns-stop-caption-1', title: closing[0].label!, template: 'Statement-top + diagram-bottom', split: 'y', groups: [
    {items: [[symbol('award-document', 'paper', grid(6), 246, 168)], ...awardSentence('award', 378, 80)]},
    {items: [
      slot('award-person', '人', 3.5, 669, 328, 178),
      [...slot('award-year', '年', 6, 669, 328, 178), word('award-verb', '受けた', 6, 821, 72, boardAccent)],
      slot('award-prize', '賞', 8.5, 669, 328, 178),
    ]},
  ]},
  {id: 'where-patterns-stop-caption-2', title: closing[1].label!, template: 'Left-right comparison', split: 'y', groups: [
    people(),
    {items: [...awardSentence('evidence', 615, 68), evidenceSlots()]},
  ]},
  {id: 'where-patterns-stop-caption-3', title: closing[2].label!, template: 'Center single', split: 'y', groups: [
    people(),
    {items: [
      slot('limits-pattern', '型', 3.5, 743, 230, 255),
      [connector('limits-connection', point(grid(3.5) + 118, 743), point(grid(7) - 50, 743))],
      [word('limits-first', '型にない', 8, 701, 74),
        word('limits-second', '言い回し', 8, 782, 74), word('limits-cross', '×', 9.5, 743, 92)],
    ]},
  ]},
];

export const sampleStrokes = (group: Group) => group.items.flat();

function SampleFrame({caption, layer}: {caption: string; layer: 'all' | 'marks' | 'lines'}) {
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
    durationInFrames={samples.length} component={SampleFrame} defaultProps={{caption: '', layer: 'all' as 'all' | 'marks' | 'lines'}}/>;
}
