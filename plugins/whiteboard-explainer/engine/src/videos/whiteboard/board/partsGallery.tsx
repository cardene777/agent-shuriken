import {openEnclosure} from './continuousSheet';
import {inkBounds} from './boardInk';
import {referenceDrawingNames, referenceIllustration} from './referenceIllustrations';
import {iconNames} from '../kit';
import {blackboardEraser, bubble, computer, connector, documentStack, graphEdge, graphNode, highlightedSentence, letter,
  pairMark, paperSheet, patternSlot, researcher, resultMark, symbol, toolPart} from './teachingDrawingParts';

export const galleryFrame = {width: 960, height: 540};
export const assetNames = {illustrations: referenceDrawingNames, icons: iconNames};

export function AssetGalleryDrawing({family, id}: {family: 'illustrations'; id: typeof referenceDrawingNames[number]} |
  {family: 'icons'; id: typeof iconNames[number]}) {
  const stroke = family === 'illustrations' ? referenceIllustration('sample', id, 180, 112, 158)
    : symbol('sample', id, 180, 112, 136);
  const box = inkBounds(stroke, 1)!;
  const scale = Math.min(300 / box.width, 170 / box.height);
  return <svg xmlns="http://www.w3.org/2000/svg" width={360} height={224} viewBox="0 0 360 224">
    <rect width={360} height={224} fill="#fffef8"/>
    <g transform={`translate(${180 - scale * (box.x + box.width / 2)} ${112 - scale * (box.y + box.height / 2)}) scale(${scale})`}>
      {stroke.draw(1)}
    </g>
  </svg>;
}
export const galleryEntries = [
  {id: 'researcher', ja: '研究者', en: 'Researcher'},
  {id: 'bubble', ja: '吹き出し', en: 'Speech bubble'},
  {id: 'paper', ja: '論文用紙', en: 'Paper sheet'},
  {id: 'stack', ja: '文書の束', en: 'Document stack'},
  {id: 'computer', ja: 'コンピューター', en: 'Computer'},
  {id: 'sentence', ja: '文と強調', en: 'Highlighted sentence'},
  {id: 'slots', ja: '型の空欄', en: 'Pattern slots'},
  {id: 'node', ja: 'グラフの項目', en: 'Graph node'},
  {id: 'edge', ja: '関係の矢印', en: 'Labelled edge'},
  {id: 'pair', ja: '組', en: 'Pair mark'},
  {id: 'marks', ja: '結果の記号', en: 'Result marks'},
  {id: 'tool', ja: 'ツール', en: 'Tool'},
  {id: 'connector', ja: '短い接続線', en: 'Short connector'},
  {id: 'enclosure', ja: '開いた囲み線', en: 'Open enclosure'},
  {id: 'eraser', ja: '黒板消し', en: 'Blackboard eraser'},
  {id: 'label', ja: '添え書き', en: 'Board label'},
  {id: 'peep-bun', ja: 'お団子髪の人物と顔', en: 'Peep with bun, bust and head', source: {
    name: 'Open Peeps 16', license: 'CC0 1.0',
    url: 'https://cdn.prod.website-files.com/5e51c674258ffe10d286d30a/5e535216550b76cb4af21e3d_peep-16.svg',
  }},
  {id: 'peep-curls', ja: '巻き髪の人物', en: 'Peep with curls', source: {
    name: 'Open Peeps 23', license: 'CC0 1.0',
    url: 'https://cdn.prod.website-files.com/5e51c674258ffe10d286d30a/5e535367f5fa1a2eedf59e1d_peep-23.svg',
  }},
  {id: 'flask', ja: 'フラスコ', en: 'Flask', source: {
    name: 'Tabler Icons', license: 'MIT',
    url: 'https://github.com/tabler/tabler-icons/blob/v3.46.0/icons/outline/flask.svg',
  }},
  {id: 'medal', ja: 'メダル', en: 'Medal', source: {
    name: 'Tabler Icons', license: 'MIT',
    url: 'https://github.com/tabler/tabler-icons/blob/v3.46.0/icons/outline/medal-2.svg',
  }},
] as const;

const drawings = {
  researcher: () => (['pointing', 'holding', 'thinking', 'waving'] as const).flatMap((pose, i) => {
    const x = i % 2 === 0 ? 665 : 1220;
    const y = i < 2 ? 345 : 725;
    return [...researcher(pose, pose, ['指す', '持つ', '考える', '手を振る'][i], x, y, pose,
      (['wave', 'round', 'side', 'arc'] as const)[i], 1.2),
    ...(pose === 'holding' ? paperSheet('held-paper', 'DIPRE', 1998, x + 325, y + 10) : []),
    ...(pose === 'pointing' ? patternSlot('pointed-slot', '人', x + 292, y + 15) : [])];
  }),
  bubble: () => [...bubble('small', '文の形', 650, 520, 60), ...bubble('wide', '型を見つける', 1260, 520, 60)],
  paper: () => [...paperSheet('paper', '下位語', 1992, 640, 540, 300), ...paperSheet('dipre', 'DIPRE', 1998, 1270, 540, 300)],
  stack: () => [...documentStack('small', 645, 520, '', 1.57, 2), ...documentStack('large', 1260, 520, '1万', 1.57, 5)],
  computer: () => [...computer('question', 640, 545, 'question', 1.45), ...computer('ready', 1280, 545, 'ready', 1.45)],
  sentence: () => highlightedSentence('sentence', ['マリー・キュリー', 'は', 'パリ大学', 'で', '放射能', 'を研究した。'],
    960, 540, ['マリー・キュリー', 'パリ大学', '放射能'], 52),
  slots: () => (['人', '場所', '物', '年'] as const).flatMap((kind, i) => patternSlot(kind, kind, 480 + i * 320, 540, 175)),
  node: () => [...graphNode('person', 'マリー・キュリー', '人', 570, 548, 505), ...graphNode('place', 'パリ大学', '場所', 1300, 548, 330)],
  edge: () => [...graphNode('person', 'マリー・キュリー', '人', 492, 550, 490),
    ...graphEdge('relation', {x: 760, y: 550}, {x: 1258, y: 550}, '研究した場所', {x: 1007, y: 490}),
    ...graphNode('place', 'パリ大学', '場所', 1450, 550, 338)],
  pair: () => pairMark('pair', 960, 540, 2),
  marks: () => [resultMark('no', '×', 525, 540, 107), resultMark('yes', '✓', 960, 540, 107), resultMark('same', '＝？', 1395, 540, 107)],
  tool: () => toolPart('spacy', 'spaCy', 960, 540),
  connector: () => [
    symbol('left', 'paper', 430, 510, 130), connector('straight', {x: 520, y: 510}, {x: 810, y: 510}, {accent: true}),
    symbol('right', 'tag', 900, 510, 130),
    symbol('below', 'person', 1085, 590, 130), connector('curve', {x: 1175, y: 590}, {x: 1470, y: 510}, {bend: {x: 1340, y: 582}}),
    symbol('above', 'tag', 1557, 510, 130),
  ],
  enclosure: () => [...documentStack('documents', 690, 536, '1万'), ...computer('computer', 1220, 522, 'ready', .75),
    openEnclosure('boundary', {x: 510, y: 417, width: 840, height: 254})],
  eraser: () => blackboardEraser('eraser', 960, 540, 148, 245),
  label: () => [letter('large', '研究した場所', 960, 445, 69), letter('small', 'パリ大学', 960, 602, 48)],
  'peep-bun': () => [referenceIllustration('bust', 'peep-bun', 840, 540, 218),
    referenceIllustration('head', 'peep-bun-head', 1080, 540, 126)],
  'peep-curls': () => [referenceIllustration('bust', 'peep-curls', 960, 540, 218)],
  flask: () => [referenceIllustration('flask', 'flask', 960, 540, 191)],
  medal: () => [referenceIllustration('medal', 'medal', 960, 540, 191)],
};

export function PartsGallery({partId}: {partId: keyof typeof drawings}) {
  const strokes = drawings[partId]();
  const boxes = strokes.flatMap(stroke => inkBounds(stroke, 1) ?? []);
  const left = Math.min(...boxes.map(box => box.x)), top = Math.min(...boxes.map(box => box.y));
  const right = Math.max(...boxes.map(box => box.x + box.width)), bottom = Math.max(...boxes.map(box => box.y + box.height));
  const scale = Math.min(776 / (right - left), 328 / (bottom - top), 1.45);
  const x = (galleryFrame.width - scale * (left + right)) / 2;
  const y = (galleryFrame.height - scale * (top + bottom)) / 2;
  return <svg {...galleryFrame} viewBox="0 0 960 540" style={{display: 'block', background: '#fffef8', fontFamily: 'system-ui, sans-serif'}}>
    <g transform={`translate(${x} ${y}) scale(${scale})`}>{strokes.map(stroke => <g key={stroke.id}>{stroke.draw(1)}</g>)}</g>
  </svg>;
}
