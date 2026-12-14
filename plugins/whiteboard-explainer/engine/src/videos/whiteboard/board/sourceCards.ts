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

function timelineTag(id: string, kind: Source['kind'], lang: Language, x: number, y: number, color: string) {
  const stroke = label(id, tags[lang][kind], x, y - 173, 46, color);
  stroke.mark!.sourceTimeline = kind;
  return stroke;
}

function sourceRow(id: string, sources: readonly Source[], lang: Language, x: number, y: number, timeline = false) {
  if (!sources.length) return [];
  const cards = sources.map(source => {
    const date = source.kind === 'paper' ? `${source.venue} ${source.year}` : source.year;
    return {
      name: timeline ? source.timelineName ?? source.name : source.name,
      detail: source.kind === 'paper' ? source.authors : source.detail,
      metadata: timeline ? String(date ?? '') : [tags[lang][source.kind], date].filter(Boolean).join(' '),
    };
  });
  const small = timeline ? 46 : 44;
  const fitSize = (text: string, size: number) => timeline
    ? Math.min(size, 480 / writingWidth(text, 1))
    : size;
  const series = boxSeries(id, 'row', cards.map(({name, detail, metadata}) => Math.max(
    boxWidth([name], fitSize(name, 56)),
    boxWidth([detail ?? ''], fitSize(detail ?? '', small)),
    boxWidth([metadata], fitSize(metadata, small)),
  )), x, timeline ? 48 : 64);
  return cards.flatMap(({name, detail, metadata}, index) => {
    const cardId = id + '-' + sources[index].id;
    const center = series.positions[index];
    const color = colorFor(sources[index]);
    const frame = series.frame(index, cardId, y, timeline ? 232 : 194, color);
    if (timeline) {
      frame.mark!.sourceTimeline = sources[index].kind;
      const lines = [
        {text: name, suffix: 'title', size: 56, color: colors.ink},
        {text: detail, suffix: 'detail', size: small, color},
        {text: metadata, suffix: 'metadata', size: small, color},
      ].filter((line): line is typeof line & {text: string} => Boolean(line.text));
      return [frame, ...lines.map((line, i) => label(
        cardId + '-' + line.suffix, line.text, center, y + (i - (lines.length - 1) / 2) * 60,
        fitSize(line.text, line.size), line.color, [cardId],
      ))];
    }
    return [
      frame,
      ...(metadata ? [label(cardId + '-metadata', metadata, center, y - 155, small, color)] : []),
      label(cardId + '-title', name, center, y - (detail ? 34 : 0), 56, colors.ink, [cardId]),
      ...(detail ? [label(cardId + '-detail', detail, center, y + 32, small, color, [cardId])] : []),
    ];
  });
}

export function sourceCards(id: string, sources: readonly Source[], lang: Language, x = 960, y = 520) {
  return sourceRow(id, sources, lang, x, y);
}

export function sourceTimeline(id: string, sources: readonly Source[], lang: Language, x = 960, y = 488) {
  const byYear = (a: Source, b: Source) => (a.year ?? Infinity) - (b.year ?? Infinity);
  const papers = sources.filter(source => source.kind === 'paper').sort(byYear);
  const implementations = sources.filter(source => source.kind === 'implementation').sort(byYear);
  const rowOffset = papers.length && implementations.length ? 185 : 0;
  const paperY = y - rowOffset;
  const implementationY = y + rowOffset;
  const paperRow = sourceRow(id + '-papers', papers, lang, x, paperY, true);
  const cards = paperRow.flatMap(({mark}) => mark?.kind === 'enclosure' ? [mark] : []);
  const first = cards[0];
  const last = cards.at(-1);
  const axisY = paperY + 154;
  const accent = '#5147ba';
  return [
    ...(first && last ? [
      timelineTag(id + '-paper-tag', 'paper', lang, x, paperY, accent),
      ...paperRow,
      pen(id + '-axis', `M${first.x - first.w / 4} ${axisY}H${last.x + last.w / 4}`, accent, 4),
      ...cards.map(card => pen(card.id + '-tick', `M${card.x} ${axisY - 10}v20`, accent, 5)),
    ] : []),
    ...(implementations.length ? [
      timelineTag(id + '-implementation-tag', 'implementation', lang, x, implementationY, colors.teal),
      ...sourceRow(id + '-implementations', implementations, lang, x, implementationY, true),
    ] : []),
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
