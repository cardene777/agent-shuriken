import {Composition, useCurrentFrame} from 'remotion';
import story from '../story.json';
import {Stage} from './videos/styles-v2/frame';
import {CaptionBand} from './videos/whiteboard/board/BoardStage';
import {videoFrame} from './videos/whiteboard/board/pageFrame';
import {boardAccent, boardInk, connector, letter, pairMark, resultMark, symbol}
  from './videos/whiteboard/board/teachingDrawingParts';
import {enclosure, type Stroke} from './videos/whiteboard/part1/chapterCore';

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

type Group = {items: Stroke[][]; border?: Stroke};
type Sample = {id: string; title: string; template: string; split: 'x' | 'y'; groups: Group[]};

function wrongRow(id: string, name: string, y: number): Stroke[] {
  return [box(id, 8.5, y, 672, 194), word(id + '-object', name, 7.5, y - 37),
    word(id + '-verb', 'を見つけた', 7.5, y + 36),
    ...pairMark(id + '-pair', grid(9.5), y, .60),
    word(id + '-cross', '×', 10.5, y, 86)];
}

function people(): Group {
  const person = (id: string, name: string, column: number) => [
    box(id, column, 331, 540, 320),
    symbol(id + '-icon', 'person', grid(column), 286, 176),
    word(id + '-name', name, column, 422, 64),
  ];
  return {items: [person('marie', terms.marie, 3.5),
    [resultMark('same', '＝？', grid(6), 331, 84)],
    person('alias', terms.alias, 8.5)]};
}

const awardSentence = (id: string, top: number, gap: number) =>
  material[1].map((line, index) => [word(id + '-' + index, line, 6, top + index * gap, 64)]);

export const samples: Sample[] = [
  {id: 'bootstrap-patterns-caption-7', title: wrong.label!, template: 'Left-right comparison', split: 'x', groups: [
    {border: box('wrong-pattern-card', 3, 515, 432, 450), items: [
      [word('wrong-pattern', '間違った型', 3, 411, 66, boardAccent)],
      [...slot('wrong-person', '人', 2, 579, 104, 120), word('wrong-and', 'と', 3, 579, 82),
        ...slot('wrong-thing', '物', 4, 579, 104, 120)],
    ]},
    {items: [wrongRow('radium', terms.radium, 375), wrongRow('polonium', terms.polonium, 641)]},
  ]},
  {id: 'where-patterns-stop-caption-1', title: closing[0].label!, template: 'Statement-top + diagram-bottom', split: 'y', groups: [
    {border: box('award-document', 6, 319, 960, 250), items: awardSentence('award', 275, 87)},
    {items: [
      slot('award-person', '人', 3.5, 649, 328, 178),
      [...slot('award-year', '年', 6, 649, 328, 178), word('award-verb', '受けた', 6, 804, 72, boardAccent)],
      slot('award-prize', '賞', 8.5, 649, 328, 178),
    ]},
  ]},
  {id: 'where-patterns-stop-caption-2', title: closing[1].label!, template: 'Left-right comparison', split: 'y', groups: [
    people(),
    {border: box('award-evidence', 6, 717, 960, 248), items: [
      ...awardSentence('evidence', 643, 65),
      [...slot('evidence-person', '人', 4, 790, 156, 76),
        ...slot('evidence-year', '年', 5.5, 790, 156, 76), ...slot('evidence-prize', '賞', 7, 790, 156, 76),
        word('evidence-verb', '受けた', 8.5, 790)],
    ]},
  ]},
  {id: 'where-patterns-stop-caption-3', title: closing[2].label!, template: 'Center single', split: 'y', groups: [
    people(),
    {border: box('limits-card', 6, 717, 960, 248), items: [
      slot('limits-pattern', '型', 4, 717, 188, 155),
      [connector('limits-connection', point(grid(5) - 26, 717), point(grid(6.5) - 22, 717))],
      [word('limits-first', '型にない', 7.5, 679),
        word('limits-second', '言い回し', 7.5, 752), word('limits-cross', '×', 9, 717, 96)],
    ]},
  ]},
];

export const sampleStrokes = (group: Group) => [...group.border ? [group.border] : [], ...group.items.flat()];

function SampleFrame({caption, textOnly}: {caption: string; textOnly: boolean}) {
  const sample = samples[useCurrentFrame()];
  return <Stage background="#fffef8">
    {sample.groups.flatMap(sampleStrokes).filter(stroke => !textOnly || stroke.mark?.kind === 'text')
      .map(stroke => <g key={stroke.id}>{stroke.draw(1)}</g>)}
    {!textOnly && <CaptionBand caption={caption}/>}
  </Stage>;
}

export function SampleRoot() {
  return <Composition id="chapter-two-composition-sample" {...videoFrame} fps={30}
    durationInFrames={samples.length} component={SampleFrame} defaultProps={{caption: '', textOnly: false}}/>;
}
