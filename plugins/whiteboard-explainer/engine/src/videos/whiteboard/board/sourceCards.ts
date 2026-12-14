import {label, pen, type Stroke} from '../part1/chapterCore';
import {writingWidth} from '../kit';
import {colors} from './boardKit';
import {boxSeries, boxWidth, fitBoardCamera} from './boardParts';
import type {CameraRect} from './timeline';

export type Source = {
  id: string;
  name: string;
  shortName?: string;
  timelineName?: string;
  url: string;
} & (
  {kind: 'paper'; authors: string; venue: string; year: number}
  | {kind: 'implementation'; detail?: string; year?: number}
);

const tags = {
  en: {paper: 'Paper', implementation: 'Implementation'},
  ja: {paper: '\u8ad6\u6587', implementation: '\u5b9f\u88c5'},
};
type Language = keyof typeof tags;
const colorFor = (source: Source) => source.kind === 'paper' ? '#5147ba' : colors.teal;

function sourceRow(id: string, sources: readonly Source[], lang: Language, x: number, y: number, timeline = false) {
  if (!sources.length) return [];
  const cards = sources.map(source => {
    const date = source.kind === 'paper' ? `${source.venue} ${source.year}` : source.year;
    return {
      name: timeline ? source.timelineName ?? source.name : source.name,
      detail: source.kind === 'paper' ? timeline ? String(date) : source.authors : source.detail,
      metadata: timeline ? '' : [tags[lang][source.kind], date].filter(Boolean).join(' '),
    };
  });
  const size = 56;
  const small = timeline ? 46 : 44;
  const series = boxSeries(id, 'row', cards.map(({name, detail, metadata}) =>
    Math.max(boxWidth([name], size), boxWidth([detail ?? '', metadata], small))), x, 64);
  return cards.flatMap(({name, detail, metadata}, index) => {
    const cardId = id + '-' + sources[index].id;
    const center = series.positions[index];
    const color = colorFor(sources[index]);
    return [
      series.frame(index, cardId, y, 194, color),
      ...(metadata ? [label(cardId + '-metadata', metadata, center, y - 155, small, color)] : []),
      label(cardId + '-title', name, center, y - (detail ? 34 : 0), size, colors.ink, [cardId]),
      ...(detail ? [label(cardId + '-detail', detail, center, y + 32, small, color, [cardId])] : []),
    ];
  });
}

export function sourceCards(id: string, sources: readonly Source[], lang: Language, x = 960, y = 520) {
  return sourceRow(id, sources, lang, x, y);
}

export function sourceTimeline(
  id: string, title: string, sources: readonly Source[], lang: Language, x = 960, y = 488,
) {
  const byYear = (a: Source, b: Source) => (a.year ?? Infinity) - (b.year ?? Infinity);
  const papers = sources.filter(source => source.kind === 'paper').sort(byYear);
  const implementations = sources.filter(source => source.kind === 'implementation').sort(byYear);
  const twoRows = papers.length && implementations.length;
  const paperY = y + (twoRows ? -65 : 120);
  const implementationY = y + (twoRows ? 340 : 120);
  const paperRow = sourceRow(id + '-papers', papers, lang, x, paperY, true);
  const implementationRow = sourceRow(id + '-implementations', implementations, lang, x, implementationY, true);
  const paperCards = paperRow.flatMap(({mark}) => mark?.kind === 'enclosure' ? [mark] : []);
  const axisY = y + (twoRows ? 86 : 271);
  const first = paperCards[0];
  const last = paperCards.at(-1);
  const axis = first && last && first !== last ? [
    pen(id + '-axis', `M${first.x} ${axisY}H${last.x}`, '#5147ba', 4),
    ...paperCards.map(card => pen(card.id + '-tick', `M${card.x} ${axisY - 10}v20`, '#5147ba', 5)),
  ] : [];
  return [
    label(id + '-heading', title, x, y - (twoRows ? 365 : 180), 68, colors.ink),
    ...(papers.length ? [label(id + '-paper-tag', tags[lang].paper, x, paperY - 154, 46, colorFor(papers[0]))] : []),
    ...paperRow, ...axis,
    ...(implementations.length ? [
      label(id + '-implementation-tag', tags[lang].implementation, x, implementationY - 154, 46, colors.teal),
    ] : []),
    ...implementationRow,
  ];
}

export function sourceView(strokes: readonly Stroke[]) {
  return fitBoardCamera(strokes.flatMap(({mark}) => mark ? [mark] : []), 115, 95);
}

// Use the method's settled camera so the credit stays in the same screen corner.
export function pinnedSources(id: string, sources: readonly Source[], camera: CameraRect): Stroke[] {
  const scale = camera.width / 1920;
  const size = scale * 34;
  return sources.map((source, index) => {
    const name = source.shortName ?? source.name;
    const text = [name, source.year].filter(Boolean).join(' ');
    const x = camera.x + 1820 * scale - writingWidth(text, size) / 2;
    const y = camera.y + (82 + index * 51) * scale;
    const stroke = label(id + '-' + source.id, text, x, y, size, colorFor(source),
      [], id, undefined, 'annotation');
    stroke.mark!.frameNote = true;
    return {...stroke, draw: () => stroke.draw(1)};
  });
}
