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
const nameSize = 56;
const nameWidth = 480;
const lineGap = 64;

function timelineTag(id: string, kind: Source['kind'], lang: Language, x: number, y: number, color: string) {
  const stroke = label(id, tags[lang][kind], x, y, 46, color);
  stroke.mark!.sourceTimeline = kind;
  return stroke;
}

function wrapName(name: string): string[] {
  if (writingWidth(name, nameSize) <= nameWidth) return [name];

  // Prefer a word boundary. For names without spaces, split between graphemes.
  const words = name.trim().split(/\s+/u);
  const units = words.length > 1 ? words : Array.from(new Intl.Segmenter().segment(name), ({segment}) => segment);
  const separator = words.length > 1 ? ' ' : '';
  let best = [name];
  let narrowest = Infinity;
  for (let split = 1; split < units.length; split++) {
    const lines = [units.slice(0, split).join(separator), units.slice(split).join(separator)];
    const widest = Math.max(writingWidth(lines[0], nameSize), writingWidth(lines[1], nameSize));
    if (widest < narrowest) {
      best = lines;
      narrowest = widest;
    }
  }
  return best;
}

function sourceRow(id: string, sources: readonly Source[], lang: Language, x: number, timeline = false) {
  const cards = sources.map(source => {
    const date = source.kind === 'paper' ? `${source.venue} ${source.year}` : source.year;
    return {
      name: wrapName(timeline ? source.timelineName ?? source.name : source.name),
      detail: source.kind === 'paper' ? source.authors : source.detail,
      metadata: timeline ? String(date ?? '') : [tags[lang][source.kind], date].filter(Boolean).join(' '),
    };
  });
  const small = timeline ? 46 : 44;
  const fitSize = (text: string, size: number) => timeline
    ? Math.min(size, nameWidth / writingWidth(text, 1))
    : size;
  const series = boxSeries(id, 'row', cards.map(({name, detail, metadata}) => Math.max(
    boxWidth(name, nameSize),
    boxWidth([detail ?? ''], fitSize(detail ?? '', small)),
    boxWidth([metadata], fitSize(metadata, small)),
  )), x, timeline ? 48 : 64);
  const height = (timeline ? 232 : 194) + (cards.some(({name}) => name.length > 1) ? 76 : 0);
  const draw = (y: number) => cards.flatMap(({name, detail, metadata}, index) => {
    const cardId = id + '-' + sources[index].id;
    const center = series.positions[index];
    const color = colorFor(sources[index]);
    const frame = series.frame(index, cardId, y, height, color);
    frame.mark!.sourceCard = true;
    const nameLines = name.map((text, i) => ({
      text, suffix: i === 0 ? 'title' : 'title-' + (i + 1), size: nameSize, color: colors.ink,
    }));
    if (timeline) {
      frame.mark!.sourceTimeline = sources[index].kind;
      const lines = [
        ...nameLines,
        {text: detail, suffix: 'detail', size: fitSize(detail ?? '', small), color},
        {text: metadata, suffix: 'metadata', size: fitSize(metadata, small), color},
      ].filter((line): line is typeof line & {text: string} => Boolean(line.text));
      return [frame, ...lines.map((line, i) => label(
        cardId + '-' + line.suffix, line.text, center, y + (i - (lines.length - 1) / 2) * lineGap,
        line.size, line.color, [cardId],
      ))];
    }
    const lines = nameLines.length + Number(Boolean(detail));
    const lineY = (index: number) => y + (index - (lines - 1) / 2) * lineGap;
    return [
      frame,
      ...(metadata ? [label(cardId + '-metadata', metadata, center, y - height / 2 - 58, small, color)] : []),
      ...nameLines.map((line, i) => label(
        cardId + '-' + line.suffix, line.text, center, lineY(i), nameSize, colors.ink, [cardId],
      )),
      ...(detail ? [label(cardId + '-detail', detail, center, lineY(name.length), small, color, [cardId])] : []),
    ];
  });
  return {height, draw};
}

export function sourceCards(id: string, sources: readonly Source[], lang: Language, x = 960, y = 520) {
  return sourceRow(id, sources, lang, x).draw(y);
}

export function sourceTimeline(id: string, sources: readonly Source[], lang: Language, x = 960, y = 488, title?: string) {
  const byYear = (a: Source, b: Source) => (a.year ?? Infinity) - (b.year ?? Infinity);
  const papers = sources.filter(source => source.kind === 'paper').sort(byYear);
  const implementations = sources.filter(source => source.kind === 'implementation').sort(byYear);
  const paperLayout = sourceRow(id + '-papers', papers, lang, x, true);
  const implementationLayout = sourceRow(id + '-implementations', implementations, lang, x, true);
  const rowOffset = papers.length && implementations.length
    ? (paperLayout.height + implementationLayout.height) / 4 + 69 : 0;
  const paperY = y - rowOffset;
  const implementationY = y + rowOffset;
  const paperTagY = paperY - paperLayout.height / 2 - 57;
  const implementationTagY = implementationY - implementationLayout.height / 2 - 57;
  const paperRow = paperLayout.draw(paperY);
  const cards = paperRow.flatMap(({mark}) => mark?.kind === 'enclosure' ? [mark] : []);
  const first = cards[0];
  const last = cards.at(-1);
  const axisY = paperY + paperLayout.height / 2 + 38;
  const accent = '#5147ba';
  return [
    ...(title ? [label(id + '-heading', title, x, (papers.length ? paperTagY : implementationTagY) - 112, 68, colors.ink)] : []),
    ...(first && last ? [
      timelineTag(id + '-paper-tag', 'paper', lang, x, paperTagY, accent),
      ...paperRow,
      pen(id + '-axis', `M${first.x - first.w / 4} ${axisY}H${last.x + last.w / 4}`, accent, 4),
      ...cards.map(card => pen(card.id + '-tick', `M${card.x} ${axisY - 10}v20`, accent, 5)),
    ] : []),
    ...(implementations.length ? [
      timelineTag(id + '-implementation-tag', 'implementation', lang, x, implementationTagY, colors.teal),
      ...implementationLayout.draw(implementationY),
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
