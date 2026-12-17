import {Composition, useCurrentFrame} from 'remotion';
import {getLength, getPointAtLength} from '@remotion/paths';
import story from '../story.json';
import chapter from '../chapter-three.json';
import {Stage} from './videos/styles-v2/frame';
import {writingWidth} from './videos/whiteboard/kit';
import {enclosure, pen, type Stroke} from './videos/whiteboard/part1/chapterCore';
import {CaptionBand} from './videos/whiteboard/board/BoardStage';
import {BoardWipe} from './videos/whiteboard/board/BoardWipe';
import {chapterTitleCard, PresentationInk, sectionHeading} from './videos/whiteboard/board/PresentationChrome';
import {inkBounds} from './videos/whiteboard/board/boardInk';
import {frame, frameRegions, layoutView, type RelationShape} from './videos/whiteboard/board/compositionLayout.cjs';
import {openEnclosure} from './videos/whiteboard/board/continuousSheet';
import {entityPalette, type EntityKind} from './videos/whiteboard/board/entityPalette';
import {referenceIllustration} from './videos/whiteboard/board/referenceIllustrations';
import {
  boardAccent, boardInk, connector, documentStack, facingConnector, highlightedSentence,
  judgmentStroke, letter, paperSheet, sentenceTypeHighlights, signpostBanner, symbol,
} from './videos/whiteboard/board/teachingDrawingParts';

const {material, terms} = story.example;
const kindOf = new Map<string, EntityKind>([
  [terms.pierre, 'person'], [terms.marie, 'person'], [terms.alias, 'person'], [terms.radium, 'thing'],
  [terms.radioactivity, 'thing'], [terms.university, 'place'], [terms.prize, 'award'], ['1903年', 'year'], ['人', 'person'], ['物', 'thing'], ['場所', 'place'], ['賞', 'award'], ['年', 'year'],
]);
const typeInk = (text: string) => {
  const kind = kindOf.get(text);
  return kind ? entityPalette[kind] : boardInk;
};
const discovery = [terms.pierre, 'は', terms.radium, 'を発見した。'];
const research = [terms.marie, 'は', terms.university, 'で', terms.radioactivity, 'を研究した。'];
const award = [terms.alias, 'は', '1903年', 'に', terms.prize, 'を受けた。'];
if ([research, award, discovery].some((parts, index) => parts.join('') !== material[index].join(''))) {
  throw new Error('Chapter 3 must quote the three original Curie documents verbatim');
}

type CenterBox = {x: number; y: number; width: number; height: number};
type Drawing = Parameters<typeof referenceIllustration>[1];
type Highlight = ReturnType<typeof sentenceTypeHighlights>[number];
type Box = CenterBox & {id: string};
type Attachment = {drawing: string; label: string};
type Art = ReturnType<typeof frameRegions>['art'];
type Part = {
  id: string; strokes: Stroke[]; bounds: CenterBox; port?: Box; highlights: Highlight[];
  attachment?: Attachment; subject?: {id: string; kind: 'person' | 'object'};
  quote?: boolean; count?: string[]; role?: 'banner' | 'paper' | 'symbol';
};
type Link = {from: string; to: string; direction: 'down' | 'right' | 'left'; label?: string; color?: string};
type View = {shape: RelationShape; rows: Part[][]; links: Link[]; mirrors?: boolean; enclosures?: string[]};
const FONT = 62;
const LABEL_HEIGHT = 136;

function fromInk(strokes: readonly Stroke[]): CenterBox {
  const bounds = strokes.map(stroke => inkBounds(stroke, 1)).filter(box => box !== undefined);
  if (!bounds.length) throw new Error('Every chapter 3 composition item needs visible ink');
  const left = Math.min(...bounds.map(box => box.x));
  const top = Math.min(...bounds.map(box => box.y));
  return {x: left, y: top, width: Math.max(...bounds.map(box => box.x + box.width)) - left,
    height: Math.max(...bounds.map(box => box.y + box.height)) - top};
}

function part(id: string, strokes: Stroke[], extra: Partial<Part> = {}): Part {
  return {id, strokes, bounds: fromInk(strokes), highlights: [], ...extra};
}

function labelWidth(text: string, size = FONT) {
  return Math.max(160, writingWidth(text, size) + 78);
}

function labelBox(id: string, text: string, x: number, y: number, width = labelWidth(text), size = FONT) {
  return [enclosure(id, x, y, width, LABEL_HEIGHT, typeInk(text)), letter(id + '-text', text, x, y, size, typeInk(text))];
}

function boxed(id: string, text: string, width = labelWidth(text), banner = false): Part {
  width = Math.max(width, labelWidth(text));
  const strokes = banner
    ? [signpostBanner(id, 0, 0, width, LABEL_HEIGHT), letter(id + '-text', text, -12, 0, FONT)]
    : labelBox(id, text, 0, 0, width);
  return part(id, strokes, {port: {id, x: 0, y: 0, width, height: LABEL_HEIGHT}, role: banner ? 'banner' : undefined});
}

function illustrated(id: string, text: string, illustration: Drawing, height: number, width = labelWidth(text)): Part {
  const drawingId = id + '-drawing';
  const nameId = id + '-name';
  const image = referenceIllustration(drawingId, illustration, 0, -height / 2, height);
  const nameY = 33 + LABEL_HEIGHT / 2;
  return part(id, [image, ...labelBox(nameId, text, 0, nameY, width)], {
    port: {id: nameId, x: 0, y: nameY, width, height: LABEL_HEIGHT},
    attachment: {drawing: drawingId, label: nameId},
    subject: {id: drawingId, kind: illustration.startsWith('peep-') ? 'person' : 'object'},
  });
}

function illustratedIcon(id: string, text: string, name: Parameters<typeof symbol>[1], size: number) {
  const labelId = id + '-name';
  const drawingId = id + '-drawing';
  const image = symbol(drawingId, name, 0, -size / 2, size);
  const width = labelWidth(text);
  const inset = {robot: .12, graph: .09, search: .075, book: .11, check: .22, table: .07}[name as string] ?? .10;
  const nameY = 31 + LABEL_HEIGHT / 2 - size * inset;
  return part(id, [image, ...labelBox(labelId, text, 0, nameY, width)], {
    port: {id: labelId, x: 0, y: nameY, width, height: LABEL_HEIGHT},
    attachment: {drawing: drawingId, label: labelId}, subject: {id: drawingId, kind: 'object'},
  });
}

function document(id: string, sheets = 0, scale = .88) {
  const drawing = documentStack(id, 0, 0, '', scale, sheets);
  const {x, y, width, height} = fromInk(drawing);
  return part(id, drawing, {port: {id: id + '-top', x: x + width / 2, y: y + height / 2, width, height}});
}

function sentence(id: string, words: readonly string[], widthLimit = 1200, y = 0) {
  const size = Math.min(FONT, FONT * widthLimit / writingWidth(words.join(''), FONT));
  const text = highlightedSentence(id, words, 0, y, [], size);
  const {x, width} = fromInk(text);
  return part(id, [...text, pen(id + '-underline', 'M' + x + ' ' + (y + size + 11) + 'q' + width / 2 + ' 8 ' + width + ' 0', boardInk, 5)],
    {quote: true, highlights: sentenceTypeHighlights(text, kindOf)});
}

function publication(id: string, title: string, year: number | null, width = Math.max(430, labelWidth(title) + 28),
    height = 262, {size = FONT, titleOffset = -62, lineSpacing = 118} = {}) {
  const strokes = paperSheet(id, title, year ?? 0, 0, 0, width, height, size, boardInk,
    {lineSpacing, titleOffset: year ? titleOffset : 0, yearColor: entityPalette.year});
  return part(id, year ? strokes : strokes.filter(stroke => stroke.id !== id + '-year'),
    {port: {id: id + '-sheet', x: 0, y: 0, width, height}, role: 'paper'});
}

function factTable(id: string, relation: string, examples: string[][] = [[terms.pierre, relation, terms.radium]]) {
  const headers = ['人', 'つながり', '物'];
  const rows = [headers, ...examples];
  const widths = headers.map((_, i) => Math.max(...rows.map(row => labelWidth(row[i]))));
  const width = widths.reduce((sum, value) => sum + value, 0);
  const rowHeight = 130;
  const height = rows.length * rowHeight;
  const outline = enclosure(id, 0, 0, width, height, boardInk);
  const ruling = rows.slice(1).map((_, i) => pen(id + '-rule-row-' + i,
    'M' + (-width / 2) + ' ' + ((i + 1) * rowHeight - height / 2) + 'h' + width, boardInk, 5));
  let left = -width / 2;
  const columns = widths.flatMap((columnWidth, i) => {
    const x = left + columnWidth / 2;
    const cells = rows.map((row, j) => letter(id + '-row-' + j + '-cell-' + i, row[i],
      x, (j + .5) * rowHeight - height / 2, FONT, typeInk(j ? row[i] : rows[1][i])));
    const rule = i === 0 ? [] : [pen(id + '-rule-' + i, 'M' + left + ' ' + (-height / 2) + 'v' + height, boardInk, 5)];
    left += columnWidth;
    return [...rule, ...cells];
  });
  return part(id, [outline, ...ruling, ...columns], {port: {id, x: 0, y: 0, width, height}});
}

function judgment(id: string) {
  return part(id, [
    judgmentStroke(id + '-one', 'M-38 -38Q-11 -15 36 38'),
    judgmentStroke(id + '-two', 'M39 -32Q3 0 -35 42'),
  ], {role: 'symbol'});
}

const right = (from: string, to: string, label?: string, color?: string): Link => ({from, to, direction: 'right', label, color});
const down = (from: string, to: string): Link => ({from, to, direction: 'down'});
const view = (shape: RelationShape, rows: Part[][], links: Link[] = [], extra?: Partial<View>): View =>
  ({shape, rows, links, ...extra});
const pier = (id: string) => illustrated(id, terms.pierre, 'peep-curls', 278);
const flask = (id: string) => illustrated(id, terms.radium, 'flask', 171);
const trio = (id: string, scale = .88) => [0, 1, 2].map(index => document(id + '-' + index, 0, scale));
const symbolicFact = (id: string) => illustratedIcon(id, '分かっている事実', 'book', 216);

export const boardParts = {boxed, illustrated, illustratedIcon, document, sentence, publication, factTable,
  judgment, pier, flask, research, award, discovery, terms};

function discoveryGraph(quote: boolean, relation = '発見した') {
  const graph = [pier('discoverer'), flask('element')];
  return view('flow', [...quote ? [[sentence('source', discovery)]] : [], graph],
    [right('discoverer', 'element', relation, entityPalette.thing)]);
}

function process(title: string, to = '組') {
  return view('flow', [[document('input', 4, 1.22), illustratedIcon('extractor', title, 'robot', 256),
    boxed('output', to, labelWidth(to))], [sentence('example', discovery)]],
  [right('input', 'extractor'), right('extractor', 'output')]);
}

function lessonMismatch(phrase: readonly string[], spoken: string, expected: string) {
  const lines = [sentence('subject', phrase.slice(0, 2), 1240, -81), sentence('predicate', phrase.slice(2), 1240, 81)];
  const quote = part('source', lines.flatMap(line => line.strokes),
    {quote: true, highlights: lines.flatMap(line => line.highlights)});
  return view('flow', [[quote],
    [boxed('phrase', spoken, 440), judgment('mismatch'), boxed('pattern', expected, 440)]]);
}

function paperIntroduction(id: string, author: string, paper: string, year: number, hair: Drawing) {
  return view('flow', [[illustrated('author', author, hair, 320, 350), publication(id, paper, year, 642)]]);
}

const scenes = [
  [
    () => lessonMismatch(discovery, 'を発見した', 'を研究した'),
    () => discoveryGraph(true),
    () => discoveryGraph(false),
    () => view('focus', [[document('other-doc-a'), document('other-doc-b')],
      [factTable('other-triples', '研究した', [[terms.marie, '研究した', terms.radioactivity], [terms.alias, '受けた', terms.prize]])]]),
    () => paperIntroduction('textrunner', 'バンコ', 'TextRunner', 2007, 'peep-bun'),
    () => view('flow', [[publication('reverb', 'ReVerb', 2011, 535), illustratedIcon('verbs', '動詞の取り方', 'search', 279)]],
      [right('reverb', 'verbs')]),
    () => process('CoreNLP'),
  ],
  [
    () => verbChoices(false),
    () => verbChoices(true),
  ],
  [
    () => view('flow', [[symbolicFact('known')], [factTable('fact', '発見した')]]),
    () => view('flow', [[document('source-page', 2, 1.25)], [factTable('fact', '発見した')]]),
    () => view('correspondence', [[sentence('person-in-source', [terms.pierre, 'は']), sentence('object-in-source', [terms.radium, 'を発見した。'])],
      [illustrated('pierre', terms.pierre, 'peep-curls', 242), flask('radium')]]),
    () => view('tree', [[illustratedIcon('examples', '学ぶ例', 'book', 210)], trio('examples-doc', 1.17)],
      trio('examples-doc').map(doc => down('examples', doc.id))),
    () => view('flow', [[boxed('find', '見つけた'), boxed('discover', '発見した'), boxed('see', '見いだした')],
      [factTable('learned', '発見した')]], ['find', 'discover', 'see'].map(id => down(id, 'learned'))),
    () => paperIntroduction('mintz-paper', 'ミンツ', '事実で教える', 2009, 'peep-curls'),
    () => lessonMismatch([terms.pierre, 'は', terms.radium, 'について講演した。'], '講演した', '発見した'),
  ],
  [
    () => view('flow', [[factTable('scored', '発見した')],
      [illustratedIcon('confidence', '確かさ', 'table', 208)]]),
    () => view('cycle', [[publication('nell', 'NELL', 2010, 573, 400), publication('known', '確かさが高い組', null, 520, 400)]],
      [right('nell', 'known'), {from: 'known', to: 'nell', direction: 'left', label: '学ぶ'}]),
    () => view('flow', [trio('reading', 1.18), [publication('vault', 'Knowledge Vault', 2014, 690)]],
      trio('reading').map(doc => down(doc.id, 'vault'))),
    () => view('flow', [[pier('pierre'), flask('radium')],
      [boxed('certain', '発見した　確か', 500), boxed('uncertain', '講演した　要確認', 531)]]),
    () => process('DeepDive', '確かさ付きの組'),
    () => process('動詞と事実'),
    () => view('comparison', [[illustrated('marie', terms.marie, 'peep-bun', 320, labelWidth(terms.marie)),
      illustrated('alias', terms.alias, 'peep-curls', 320, labelWidth(terms.marie))]], [], {mirrors: true}),
    () => process('学習したモデル'),
  ],
];

function verbChoices(question: boolean) {
  return view('flow', [
    [question ? publication('names', 'どの矢印？', null, 1120) : factTable('names', '同じ意味')],
    [boxed('found', '発見した', 325), boxed('found-other', '見つけた', 325), boxed('found-again', '見いだした', 325)],
  ], ['found', 'found-other', 'found-again'].map(id => down('names', id)));
}

function overview() {
  return view('flow', [
    [sentence('overview-example', discovery, 1275)],
    [illustratedIcon('verb', '動詞で拾う', 'graph', 240), illustratedIcon('fact', '事実で教える', 'table', 231),
      illustratedIcon('score', '点で選ぶ', 'check', 287)],
  ], [right('verb', 'fact'), right('fact', 'score')], {enclosures: ['score']});
}

export const chapterThree = chapter;
export const title = chapterTitleCard(chapter as Parameters<typeof chapterTitleCard>[0], chapter.number, 'ja');
export const stops = chapter.scenes.flatMap((scene, index) => scene.captions.map((cue, j) => ({
  ...cue, scene: {id: scene.id, text: scene.title}, view: scenes[index][j](),
})));
export const openingStop = {id: 'opening', label: '型を決めずに拾う', scene: undefined,
  text: chapter.openingCaptions[1], narration: chapter.openingCaptions[1], view: process('言葉を読む')};
export const overviewStop = {id: 'overview', label: '第3章のまとめ', scene: undefined,
  text: chapter.point, narration: chapter.point, view: overview()};
export const boardStops = [openingStop, ...stops, overviewStop];

const mid = (part: CenterBox) => ({x: part.x + part.width / 2, y: part.y + part.height / 2});
export function placement(view: View, art: Art) {
  const hasVertical = view.links.some(link => link.direction === 'down');
  const hasHorizontal = view.links.some(link => link.direction !== 'down');
  const labelled = view.links.some(link => link.label && view.shape !== 'cycle');
  const paired = view.rows.some(row => row.length === 2 && row.every(item => item.attachment));
  const xPad = labelled ? 195 : hasHorizontal ? view.enclosures ? 92 : 102 : paired ? 92 : 0;
  const yPad = hasVertical ? 104 : view.enclosures ? 47 : 0;
  const artWidth = Math.min(art.width - 32, art.width * (view.mirrors ? .96 : view.enclosures ? .745 : .782) + xPad);
  const tightArt = {x: art.x + (art.width - artWidth) / 2, y: art.y + art.height * .091 - (view.enclosures ? art.height * .031 : 0),
    width: artWidth, height: art.height * .818 + yPad};
  tightArt.y -= yPad / 2;
  const plan = layoutView(view.shape, view.rows.map(row => row.map(({id, bounds}) => ({
    id, width: bounds.width + xPad, height: bounds.height + yPad,
  }))), tightArt, {minScale: .66});
  const placed = view.rows.flat().map(part => {
    const target = plan.items.find(item => item.id === part.id)!;
    const centre = mid(target);
    const local = mid(part.bounds);
    return {...part, x: centre.x - local.x * plan.scale, y: centre.y - local.y * plan.scale};
  });
  const port = (id: string): Box => {
    const p = placed.find(part => part.id === id);
    if (!p?.port) throw new Error('No bound connector port for ' + id);
    return {...p.port, x: p.x + p.port.x * plan.scale, y: p.y + p.port.y * plan.scale,
      width: p.port.width * plan.scale, height: p.port.height * plan.scale};
  };
  const links = view.links.map((edge, index) => {
    const a = port(edge.from), b = port(edge.to);
    const id = 'relation-' + index;
    let arrow = facingConnector(id, a, b, edge.direction);
    if (view.shape === 'cycle') {
      const displacement = index === 0 ? -40 : 40;
      const edgeY = (a.y + b.y) / 2 + displacement * 1.9;
      const bend = {x: (a.x + b.x) / 2, y: edgeY + displacement};
      arrow = facingConnector(id, {...a, y: edgeY}, {...b, y: edgeY}, edge.direction, bend);
    } else if (edge.color) {
      const {from, to} = arrow.connector;
      const bend = {x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 - 144};
      arrow = {...connector(id, from, to, {color: edge.color, bend}), facing: arrow.facing,
        arrowShaft: 'M' + from.x + ' ' + from.y + 'Q' + bend.x + ' ' + bend.y + ' ' + to.x + ' ' + to.y,
        arrowTargets: arrow.arrowTargets};
    }
    const {from, to} = arrow.connector;
    const length = getLength(arrow.arrowShaft!);
    const midpoint = getPointAtLength(arrow.arrowShaft!, length / 2);
    if (!midpoint) throw new Error('Cannot place a relation with an empty shaft: ' + id);
    const {x, y} = midpoint;
    const dx = to.x - from.x, dy = to.y - from.y, distance = Math.hypot(dx, dy);
    const labelOffset = view.shape === 'cycle' ? 58 : edge.color ? 76 : 92;
    const label = edge.label ? letter(id + '-label', edge.label, x + labelOffset * dy / distance,
      y - labelOffset * dx / distance, FONT * plan.scale, edge.color) : undefined;
    return {arrow, label, length};
  });
  const enclosures = (view.enclosures ?? []).map((id, i) => {
    const item = placed.find(part => part.id === id)!;
    return openEnclosure('overview-' + id, {x: item.x + item.bounds.x * plan.scale,
      y: item.y + item.bounds.y * plan.scale, width: item.bounds.width * plan.scale,
      height: item.bounds.height * plan.scale}, i);
  });
  const mismatch = placed.find(part => part.id === 'mismatch');
  const judgeLine = mismatch ? connector('judged-pair',
    {x: port('phrase').x + port('phrase').width / 2, y: port('phrase').y},
    {x: port('pattern').x - port('pattern').width / 2, y: port('pattern').y}, {arrow: false}) : undefined;
  return {placed, links, enclosures, judgeLine, scale: plan.scale};
}

export function drawingFor(index: number) {
  const stop = boardStops[index];
  if (!stop) return title.strokes;
  const {art} = frameRegions({headed: !!stop.scene});
  const {placed, links, enclosures, judgeLine, scale} = placement(stop.view, art);
  return [
    ...judgeLine ? [judgeLine] : [],
    ...placed.flatMap(part => part.strokes.map(stroke => ({
      ...stroke,
      draw: (progress: number) => <g transform={`translate(${part.x} ${part.y}) scale(${scale})`}>
        {part.highlights.filter(highlight => highlight.word === stroke.id)
          .map(highlight => <g key={highlight.id}>{highlight.draw(progress)}</g>)}
        {stroke.draw(progress)}
      </g>,
    }))),
    ...links.flatMap(({arrow, label}) => label ? [arrow, label] : [arrow]),
    ...enclosures,
  ];
}

const movingInk = [drawingFor(-1), ...boardStops.map((_, index) => drawingFor(index))];

type Shot = {index: number; progress: number; erase?: number; headingShift?: number;
  layer?: 'all' | 'marks' | 'lines' | 'art'; caption?: string; headingProgress?: number; captionOnly?: boolean};
function Still({shots}: {shots: Shot[]}) {
  const {index, progress, erase, headingShift = 0, layer = 'all', caption, headingProgress = progress, captionOnly} =
    shots[useCurrentFrame()];
  if (captionOnly) return <Stage background="transparent"><CaptionBand caption={caption ?? ''}/></Stage>;
  const stop = boardStops[index];
  const output = {width: frame.width, height: frame.height};
  const wipe = (body: React.ReactNode, area: Art) => erase === undefined ? body : <BoardWipe
    area={{x: area.x + area.width / 2, y: area.y + area.height / 2, w: area.width, h: area.height}}
    camera={{x: 0, y: 0, ...output}} p={erase} sketched>{body}</BoardWipe>;
  if (!stop) return <Stage background="#fffef8">
    {wipe(<PresentationInk strokes={title.strokes} progress={progress} legacyPace/>,
      {x: 400, y: 318, width: 1120, height: 314})}
    <CaptionBand caption={caption ?? (progress === 1 ? chapter.openingCaptions[0] : '')}/>
  </Stage>;
  const {art} = frameRegions({headed: !!stop.scene, headingShift});
  const {placed, links, enclosures, judgeLine, scale} = placement(stop.view, art);
  const visible = (stroke: Stroke) => layer === 'marks' ? stroke.mark?.kind === 'text' || stroke.mark?.kind === 'icon'
    : layer === 'lines' ? stroke.mark?.kind !== 'text' && stroke.mark?.kind !== 'icon' : true;
  const marks = [...links.flatMap(({arrow, label}) => label ? [arrow, label] : [arrow]), ...enclosures].filter(visible);
  const groups = [...placed.map(part => part.strokes.filter(visible)), marks];
  const weights = groups.map(group => group.reduce((sum, stroke) => sum + Math.max(.75, stroke.weight), 0));
  const writePoint = progress * weights.reduce((sum, weight) => sum + weight, 0);
  let written = 0;
  const progressByGroup = weights.map(weight => {
    const result = progress === 1 ? 1 : weight ? Math.max(0, Math.min(1, (writePoint - written) / weight)) : 0;
    written += weight;
    return result;
  });
  const body = <>
    {judgeLine && layer !== 'marks' && progress === 1 && judgeLine.draw(1)}
    {placed.map((part, index) => <g key={part.id} transform={'translate(' + part.x + ' ' + part.y + ') scale(' + scale + ')'}>
      {layer === 'all' && progressByGroup[index] > 0 && part.highlights.map(stroke =>
        <g key={stroke.id}>{stroke.draw(progressByGroup[index])}</g>)}
      <PresentationInk strokes={groups[index]} progress={progressByGroup[index]} legacyPace/>
    </g>)}
    <PresentationInk strokes={marks} progress={progressByGroup.at(-1)!} legacyPace/>
  </>;
  const chrome = layer === 'all' && stop.scene;
  return <Stage background="#fffef8">
    {chrome && <g transform={'translate(' + (['learn-from-facts', 'score-triples'].includes(chrome.id) ? 3 : 0) + ' ' + headingShift + ')'}>
      <PresentationInk strokes={sectionHeading(chrome)} progress={headingProgress} legacyPace/>
    </g>}
    {wipe(caption !== undefined && progress < 1
      ? <PresentationInk strokes={movingInk[index + 1]} progress={progress} legacyPace/> : body, art)}
    {layer === 'all' && <CaptionBand caption={caption ?? (progress === 1 ? stop.text : '')}/>}
  </Stage>;
}

export function ChapterThreeRoot() {
  return <Composition id="chapter-three-stills" width={frame.width} height={frame.height} fps={30} durationInFrames={1}
    component={Still} defaultProps={{shots: [{index: -1, progress: 1}]}}
    calculateMetadata={({props}) => ({durationInFrames: props.shots.length})}/>;
}
