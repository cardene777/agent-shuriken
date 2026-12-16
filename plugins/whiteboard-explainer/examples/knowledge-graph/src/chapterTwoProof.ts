import story from '../story.json';
import {sourceDocumentPage} from './videos/whiteboard/board/teachingParts';
import type {ContinuousProof, Overview, SheetArt, SheetWindow} from './videos/whiteboard/board/continuousSheet';
import {bubble, computer, connector, connectorLabel, documentStack, extractedValue, graphEdge, graphNode, highlightedSentence, letter,
  pairMark, paperSheet, patternSlot, researcher, resultMark, symbol, toolPart, type Hair, type Pose} from './videos/whiteboard/board/teachingDrawingParts';

const {terms} = story.example;
const chapter = story.chapters.find(item => item.id === 'extract-with-rules')!;
const p = (x: number, y: number) => ({x, y});

function publication(id: string, title: string, x: number, y: number) {
  const source = chapter.sources!.find(source => source.id === id);
  if (!source || source.kind !== 'paper' || !source.year) throw new Error('Missing publication for ' + id);
  return paperSheet(id, title, source.year, x, y);
}

function person(source: string, index: number, name: string, x: number, y: number, pose: Pose, hair: Hair, words: string) {
  return [...researcher(source + '-' + index, source, name, x, y, pose, hair),
    ...bubble(source + '-speech-' + index, words, x, y - 142)];
}

const hearst = [...person('hearst', 0, 'ハースト', 1300, 1091, 'pointing', 'wave', '文の形'),
  ...publication('hearst', '下位語', 1588, 1078)];
const spacy = toolPart('spacy', 'spaCy', 1005, 1090);
const dipre = [...person('dipre', 0, 'ブリン', 3045, 1220, 'holding', 'round', '組から型'),
  ...publication('dipre', 'DIPRE', 3318, 1197)];
const snowball = [
  ...person('snowball', 0, 'アギッチェイン', 2720, 1590, 'waving', 'arc', '型を探す'),
  ...person('snowball', 1, 'グラバーノ', 3015, 1590, 'thinking', 'side', '組を拾う'),
  ...publication('snowball', 'Snowball', 3302, 1582),
];

const drawings: Omit<SheetArt, 'x' | 'y' | 'scale'>[] = [
  {id: 'reading', strokes: [
    ...documentStack('documents', 415, 305, '1万', 1.32, 5),
    connector('to-computer', p(648, 316), p(835, 316)),
    ...computer('computer', 1034, 311, 'question', 1.13),
  ]},
  {id: 'sentence', strokes: [
    ...highlightedSentence('research', [terms.marie, 'は', terms.university, 'で', terms.radioactivity, 'を研究した。'],
      725, 615, [terms.marie, terms.university, terms.radioactivity], 46),
  ]},
  {id: 'patterns', introductions: {hearst, spacy}, strokes: [
    ...patternSlot('who', '人', 538, 793), letter('particle-one', 'は', 629, 793, 40),
    ...patternSlot('where', '場所', 751, 793), letter('particle-two', 'で', 868, 793, 40),
    ...patternSlot('what', '物', 962, 793), letter('phrase', 'を研究した', 1159, 793, 46),
    ...hearst, ...spacy,
  ]},
  {id: 'discovery', strokes: [
    ...patternSlot('who', '人', 1390, 877), letter('particle', 'は', 1476, 877, 38),
    ...patternSlot('what', '物', 1582, 877), letter('phrase', 'を発見した', 1528, 949, 44),
  ]},
  {id: 'graph', strokes: [
    ...graphNode('pierre', terms.pierre, '人', 2065, 877, 468),
    ...graphNode('marie', terms.marie, '人', 2065, 630, 468),
    ...graphNode('university', terms.university, '場所', 2755, 494, 285),
    ...graphNode('subject', terms.radioactivity, '物', 2755, 752, 285),
    ...graphEdge('studied-at', p(2320, 616), p(2591, 510), '研究した場所', p(2445, 477)),
    ...graphEdge('studied', p(2320, 644), p(2591, 740), '研究した', p(2454, 760)),
    ...graphEdge('discovered', p(2320, 877), p(2591, 921), '発見した', p(2440, 813)),
  ]},
  {id: 'radium', strokes: graphNode('radium', terms.radium, '物', 2755, 925, 285)},
  {id: 'known', strokes: [
    ...pairMark('known', 2651, 1131), letter('known-label', '分かっている組', 2651, 1220, 42),
  ]},
  {id: 'pairs', introductions: {dipre, snowball}, strokes: [
    connector('pair-to-pattern', p(2485, 1149), p(2108, 1310), {bend: p(2225, 1135), accent: true}),
    connector('pattern-to-pair', p(2406, 1378), p(2815, 1131), {bend: p(3010, 1360), accent: true}),
    ...dipre, ...snowball,
  ]},
  {id: 'new-pattern', strokes: [
    ...patternSlot('who', '人', 2164, 1365, 100), letter('particle', 'は', 2246, 1365, 36),
    ...patternSlot('what', '物', 2330, 1365, 100), letter('form', 'を見つけた', 2224, 1434),
  ]},
  {id: 'wrong', strokes: [
    ...chapter.teachingMaterial!.flatMap((words, index) =>
      highlightedSentence('other-' + index, words, 1440, 1540 + 110 * index, [], 48)),
    ...[1580, 1722].flatMap((y, index) => [
      ...pairMark('bad-' + index, 2050, y, .89), resultMark('cross-' + index, '×', 2255, y, 72),
    ]),
  ]},
  {id: 'wrong-pattern', strokes: [
    ...patternSlot('who', '人', 1650, 1365), letter('and', 'と', 1742, 1365, 39),
    ...patternSlot('thing', '物', 1842, 1365), letter('bad-pattern', '間違った型', 1742, 1434, 42),
  ]},
  {id: 'limits', strokes: [
    symbol('marie', 'person', 270, 1245, 128), symbol('alias', 'person', 860, 1245, 128),
    letter('marie-name', terms.marie, 270, 1372), letter('alias-name', terms.alias, 860, 1372),
    resultMark('same-question', '＝？', 565, 1250, 84),
    ...patternSlot('pattern', '型', 300, 1720), letter('outside-label', '型にない言い回し', 615, 1720),
    resultMark('outside', '×', 877, 1720, 84), connectorLabel('next-chapter', '次の章', 1210, 1720, 44),
  ]},
];
const art: SheetArt[] = drawings.map(drawing => ({...drawing, x: 0, y: 0, scale: 1}));

function view(id: string, title: string, lines: string[], include: string[], x: number, y: number, width: number): SheetWindow {
  return {id, title, lines, focus: id, include, camera: {x, y, width, height: width * 9 / 16}};
}

function place(id: string, strokes: SheetArt['strokes'], x = 0, y = 0): SheetArt {
  return {id, x, y, scale: 1, strokes};
}

const overview: Overview = {
  art: [
    place('reading-machine', drawings[0].strokes),
    place('reading-sentence', drawings[1].strokes),
    place('method-pattern', art.find(item => item.id === 'patterns')!.strokes.slice(0, 9), 960, -170),
    place('discovery-pattern', art.find(item => item.id === 'discovery')!.strokes, 770, -77),
    place('method-sources', [...hearst, ...spacy], 620, -65),
    place('graph-marie', graphNode('marie', terms.marie, '人', 2950, 414, 468)),
    place('graph-pierre', graphNode('pierre', terms.pierre, '人', 2950, 800, 468)),
    place('graph-university', graphNode('university', terms.university, '場所', 3595, 294, 285)),
    place('graph-subject', graphNode('subject', terms.radioactivity, '物', 3595, 551, 285)),
    place('graph-radium', graphNode('radium', terms.radium, '物', 3595, 808, 285)),
    place('graph-edges', [
      ...graphEdge('studied-at', p(3205, 397), p(3430, 312), '研究した場所', p(3310, 266)),
      ...graphEdge('studied', p(3205, 432), p(3430, 539), '研究した', p(3350, 424)),
      ...graphEdge('discovered', p(3205, 801), p(3430, 807), '発見した', p(3320, 747)),
    ]),
    place('known-pair', art.find(item => item.id === 'known')!.strokes, 840, 36),
    place('learned-pattern', art.find(item => item.id === 'new-pattern')!.strokes, 612, 56),
    place('learning-loop', [
      connector('pair-to-pattern', p(3318, 1228), p(2760, 1360), {bend: p(2940, 1212), accent: true}),
      connector('pattern-to-pair', p(3015, 1428), p(3485, 1304), {bend: p(3260, 1414), accent: true}),
    ]),
    place('dipre-source', dipre, 270, 421),
    place('snowball-source', snowball, 130, 352),
    place('wrong-pattern-shapes', art.find(item => item.id === 'wrong-pattern')!.strokes, 490, 56),
    place('wrong-sentences', chapter.teachingMaterial!.flatMap((words, i) =>
      highlightedSentence('other-' + i, words, 1920, 1570 + 105 * i, [], 48))),
    place('wrong-pairs', [1680, 2150].flatMap((x, i) =>
      [...pairMark('bad-' + i, x, 1840, .89), resultMark('cross-' + i, '×', x + 180, 1840, 72)])),
    place('limits-names', art.find(item => item.id === 'limits')!.strokes.slice(0, 5), 0, 320),
    place('limits-handoff', art.find(item => item.id === 'limits')!.strokes.slice(5), 0, 134),
  ],
  clusters: [
    {id: 'reading', parts: ['reading-machine', 'reading-sentence']},
    {id: 'patterns', parts: ['method-pattern', 'discovery-pattern', 'method-sources']},
    {id: 'graph', parts: ['graph-marie', 'graph-pierre', 'graph-university', 'graph-subject', 'graph-radium', 'graph-edges']},
    {id: 'pairs', parts: ['known-pair', 'learned-pattern', 'learning-loop', 'dipre-source', 'snowball-source']},
    {id: 'wrong', parts: ['wrong-pattern-shapes', 'wrong-sentences', 'wrong-pairs']},
    {id: 'limits', parts: ['limits-names', 'limits-handoff']},
  ],
  labels: ['studied-at', 'studied', 'discovered'].map(edge => ({
    label: {art: 'graph-edges', stroke: edge + '-label'}, own: {art: 'graph-edges', stroke: edge}, above: true,
  })),
  links: [
    {from: {art: 'reading-sentence', stroke: 'research-5'}, to: {art: 'method-pattern', stroke: 'who-outline'},
      stroke: connector('reading-to-pattern', p(1278, 615), p(1412, 586), {bend: p(1347, 613), accent: true})},
    {from: {art: 'discovery-pattern', stroke: 'what-outline'}, to: {art: 'graph-pierre', stroke: 'pierre-outline'},
      stroke: connector('discovery-to-graph', p(2430, 800), p(2691, 800), {accent: true})},
    {from: {art: 'graph-radium', stroke: 'radium-outline'}, to: {art: 'known-pair', stroke: 'known-tag'},
      stroke: connector('radium-to-known', p(3595, 865), p(3595, 1110), {accent: true})},
    {from: {art: 'learned-pattern', stroke: 'who-outline'}, to: {art: 'wrong-pattern-shapes', stroke: 'thing-outline'},
      stroke: connector('learned-to-wrong', p(2704, 1421), p(2413, 1421), {accent: true})},
    {from: {art: 'limits-handoff', stroke: 'outside'}, to: {art: 'limits-handoff', stroke: 'next-chapter'},
      stroke: connector('whole-handoff', p(943, 1854), p(1120, 1854), {accent: true})},
  ],
};

const study = ['study-nodes', 'study-edges'];
const discovery = ['discovery', 'pierre', 'radium', 'discovery-edge', 'pattern-to-graph'];
const pattern = ['sentence', 'research-pattern', 'sentence-to-pattern'];
const pairs = ['radium', 'known', 'new-pattern', 'graph-to-pair'];
const names = ['limits-names'];
const documentPage = sourceDocumentPage('three-documents', '3つの文書', story.example.material.slice(0, 3).map(words => words.join('')),
  p(725, 123), '#283330', '#283330', 1, {first: 158, spacing: 160, width: 1250, textSize: 42});
const searchDocument = sourceDocumentPage('search-document', '', [chapter.teachingMaterial![0].join('')],
  p(2410, 1140), '#283330', '#283330', 1, {first: 167, spacing: 0, width: 1230, textSize: 48}).documents[0];
const windowAt = (x: number, y: number, width: number) => ({x, y, width, height: width * 9 / 16});
const strokeIds = (id: string, filter: (id: string) => boolean) =>
  art.find(item => item.id === id)!.strokes.filter(stroke => filter(stroke.id)).map(stroke => stroke.id);
const isSource = new Set([...hearst, ...spacy].map(stroke => stroke.id));
const pairSources = new Set([...dipre, ...snowball].map(stroke => stroke.id));

const animation: NonNullable<ContinuousProof['animation']> = {
  enclosures: ['patterns', 'pairs'],
  windows: {
    'pattern-close': windowAt(104, 354, 1260),
    'pattern-example': windowAt(40, 520, 1370),
    'study-graph': windowAt(1755, 326, 1270),
    'known-pair': windowAt(2180, 778, 1070),
    'matching-sentence': windowAt(1650, 780, 1510),
    'award-example': windowAt(95, 1205, 1260),
  },
  stages: {
    patterns: {
      'research-pattern': strokeIds('patterns', id => !isSource.has(id)),
      'pattern-sources': [...isSource],
    },
    graph: {
      'study-nodes': strokeIds('graph', id => /^(marie|university|subject)-/.test(id)),
      'study-edges': strokeIds('graph', id => id.startsWith('studied')),
      pierre: strokeIds('graph', id => id.startsWith('pierre-')),
      'discovery-edge': strokeIds('graph', id => id.startsWith('discovered')),
    },
    pairs: {
      'learning-loop': strokeIds('pairs', id => !pairSources.has(id)),
      'pair-sources': [...pairSources],
    },
    wrong: {
      'wrong-sentence-one': strokeIds('wrong', id => id.startsWith('other-0-')),
      'wrong-sentence-two': strokeIds('wrong', id => id.startsWith('other-1-')),
      'wrong-pairs': strokeIds('wrong', id => /^(bad|cross)-/.test(id)),
    },
    limits: {
      'limits-names': art.find(item => item.id === 'limits')!.strokes.slice(0, 5).map(stroke => stroke.id),
      'limits-pattern': ['pattern-outline', 'pattern-kind', 'outside-label', 'outside'],
      'limits-handoff': ['next-chapter'],
    },
  },
  temporary: [
    place('source-documents', [...documentPage.title, ...documentPage.documents.flatMap(({outline, words}) => [...outline, ...words])]),
    place('filled-words', [
      ...extractedValue('person-value', terms.marie, p(378, 1000), p(538, 837), 46),
      ...extractedValue('place-value', terms.university, p(750, 1000), p(751, 837), 46),
      ...extractedValue('subject-value', terms.radioactivity, p(1040, 1000), p(962, 837), 46),
    ]),
    place('nonmatch', [
      connector('contrast', p(1159, 829), p(1049, 900), {accent: true}),
      letter('found', '発見した', 1030, 938), resultMark('no', '×', 1175, 938, 54),
    ]),
    place('search-example', [symbol('search', 'search', 2410, 1080, 155), ...searchDocument.outline, ...searchDocument.words]),
    place('award-example', [...highlightedSentence('award', story.example.material[1], 720, 1502, [], 46),
      ...patternSlot('person', '人', 404, 1622), letter('particle', 'は', 504, 1622, 40),
      ...patternSlot('year', '年', 611, 1622), letter('signed', 'に', 704, 1622, 40),
      ...patternSlot('award', '物', 799, 1622), letter('received', 'を受けた', 973, 1622, 46)]),
  ],
  beats: [
    {line: 'read-by-pattern-caption-1', afterTitle: true, window: 'reading', show: ['source-documents'], draw: ['source-documents']},
    {line: 'read-by-pattern-caption-2', window: 'reading', erase: 'source-documents', draw: ['reading', 'sentence']},
    {line: 'read-by-pattern-caption-3', window: 'pattern-close', show: pattern,
      draw: ['research-pattern', 'sentence-to-pattern'], requires: ['sentence']},
    {line: 'read-by-pattern-caption-4', window: 'pattern-close', show: pattern, requires: ['research-pattern']},
    {line: 'fill-the-pattern-caption-1', window: 'pattern-example', show: [...pattern, 'filled-words'], draw: ['filled-words']},
    {line: 'fill-the-pattern-caption-2', window: 'study-graph', show: study, draw: study},
    {line: 'fill-the-pattern-caption-3', window: 'pattern-example', show: [...pattern, 'nonmatch'], erase: 'filled-words', draw: ['nonmatch']},
    {line: 'fill-the-pattern-caption-4', window: 'graph', draw: discovery},
    {line: 'fill-the-pattern-caption-5', window: 'patterns', draw: ['pattern-sources']},
    {line: 'bootstrap-patterns-caption-1', window: 'patterns', erase: 'nonmatch'},
    {line: 'bootstrap-patterns-caption-2', window: 'known-pair', show: ['radium', 'known', 'graph-to-pair'],
      draw: ['known', 'graph-to-pair']},
    {line: 'bootstrap-patterns-caption-3', window: 'matching-sentence', show: ['search-example'], draw: ['search-example']},
    {line: 'bootstrap-patterns-caption-4', window: 'matching-sentence', show: pairs, erase: 'search-example', draw: ['new-pattern']},
    {line: 'bootstrap-patterns-caption-5', window: 'matching-sentence', show: [...pairs, 'learning-loop'],
      draw: ['learning-loop'], requires: ['new-pattern']},
    {line: 'bootstrap-patterns-caption-6', window: 'pairs', draw: ['pair-sources']},
    {line: 'bootstrap-patterns-caption-7', window: 'wrong',
      draw: ['wrong-pattern', 'wrong-sentence-one', 'wrong-sentence-two', 'wrong-pairs', 'new-to-wrong']},
    {line: 'where-patterns-stop-caption-1', window: 'award-example', show: ['award-example'], draw: ['award-example']},
    {line: 'where-patterns-stop-caption-2', window: 'limits', show: ['award-example', ...names], draw: names, requires: ['award-example']},
    {line: 'where-patterns-stop-caption-3', window: 'limits', show: [...names, 'limits-pattern'],
      erase: 'award-example', draw: ['limits-pattern'], requires: names},
    {line: 'where-patterns-stop-caption-4', window: 'limits', draw: ['limits-handoff', 'to-next-chapter']},
    {line: 'where-patterns-stop-caption-4', window: 'whole', overview: true, offset: 3.2},
  ],
};
export const chapterTwoProof: ContinuousProof = {
  art, overview, animation,
  screens: [
    view('reading', '読みきれない', ['read-by-pattern-caption-2'], ['sentence'], 0, 0, 1450),
    view('patterns', '文の型', ['read-by-pattern-caption-4', 'fill-the-pattern-caption-5'], ['sentence', 'discovery'], 68, 492, 1810),
    view('graph', '図になる', ['fill-the-pattern-caption-2', 'fill-the-pattern-caption-4'], ['discovery', 'radium'], 1230, 340, 1820),
    view('pairs', '型を増やす', ['bootstrap-patterns-caption-4', 'bootstrap-patterns-caption-6'], ['radium', 'known', 'new-pattern'], 1805, 786, 1920),
    view('wrong', '間違いも増える', ['bootstrap-patterns-caption-7'], ['new-pattern', 'wrong-pattern'], 850, 1100, 1680),
    view('limits', '届かない所', ['where-patterns-stop-caption-3', 'where-patterns-stop-caption-4'], [], 0, 1050, 1460),
  ],
  links: [
    {showIn: 'patterns', reason: '文の場所を型に入れる', from: {art: 'sentence', stroke: 'research-2'},
      to: {art: 'patterns', stroke: 'where-outline'}, stroke: connector('sentence-to-pattern', p(737, 659), p(751, 731), {accent: true})},
    {showIn: 'graph', reason: '発見の型から人物を図に入れる', from: {art: 'discovery', stroke: 'what-outline'},
      to: {art: 'graph', stroke: 'pierre-outline'}, stroke: connector('pattern-to-graph', p(1660, 877), p(1810, 877), {accent: true})},
    {showIn: 'pairs', reason: '図のラジウムを分かっている組に戻す', from: {art: 'radium', stroke: 'radium-outline'},
      to: {art: 'known', stroke: 'known-tag'}, stroke: connector('graph-to-pair', p(2755, 984), p(2755, 1072), {accent: true})},
    {showIn: 'wrong', reason: '組から作る型が間違いを増やすこともある', from: {art: 'new-pattern', stroke: 'who-outline'},
      to: {art: 'wrong-pattern', stroke: 'thing-outline'}, stroke: connector('new-to-wrong', p(2093, 1365), p(1918, 1365), {accent: true})},
    {showIn: 'limits', reason: '型にない言い回しを次の章で扱う', from: {art: 'limits', stroke: 'outside'},
      to: {art: 'limits', stroke: 'next-chapter'}, stroke: connector('to-next-chapter', p(943, 1720), p(1120, 1720), {accent: true})},
  ],
};
