import {writingWidth} from '../kit';
import type {ReviewPage} from './pageLayout';
import type {PageRelation} from './pageRelations';
import type {BoardRect} from './timeline';

export type SourceEntry = {
  row: string;
  kind: 'paper' | 'tool';
  name: string;
  title?: string;
  authors?: string;
  year?: string;
  venue?: string;
  detail?: string;
};

export type SourcePage = {
  page: string; id: string; title: string; line: string; phrase: string; entries: SourceEntry[];
};
export type SourcePageLook = {pages: SourcePage[]; rows: string[][]; label: string};

export const sourceInset = 50;
export const sourceTextInset = 100;
export const sourceText = {name: 92, detail: 76, metadata: 76};

export function sourceFrames(pages: readonly ReviewPage[], sources: readonly SourcePage[],
  rows: readonly (readonly string[])[]) {
  const ids = [...pages, ...sources].map(({id}) => id);
  const framed = rows.flat();
  if (!rows.length || rows.some(row => !row.length) ||
      new Set(ids).size !== ids.length || new Set(framed).size !== framed.length ||
      framed.length !== ids.length || framed.some(id => !ids.includes(id))) {
    throw new Error('Assign every frame to exactly one source sheet cell');
  }
  const frames = new Map(rows.flatMap((row, y) => row.map((id, x): [string, BoardRect] => [
    id, {x: 80 + 2030 * x, y: 36 + 1440 * y, width: 1650, height: 1240},
  ])));
  for (const source of sources) {
    const main = frames.get(source.page);
    const evidence = frames.get(source.id)!;
    if (!pages.some(page => page.id === source.page) || !main ||
        main.y !== evidence.y || Math.abs(main.x - evidence.x) !== 2030 || !source.entries.length || source.entries.length > 2) {
      throw new Error(source.id + ': place one source page beside its content page');
    }
    for (const entry of source.entries) {
      const {heading, size} = sourceHeading(entry);
      const lines = [[heading, size], ...sourceMetadata(entry).map(({text, size}) => [text, size])] as [string, number][];
      if (lines.some(([text, size]) => writingWidth(text, size) + 4 > evidence.width - sourceInset * 2 - sourceTextInset)) {
        throw new Error(source.id + ': source information must fit on one line at reading size');
      }
    }
  }
  return frames;
}

export function sourceSheet(frames: ReadonlyMap<string, BoardRect>) {
  return {
    width: Math.max(...[...frames.values()].map(rect => rect.x + rect.width)) + 80,
    height: Math.max(...[...frames.values()].map(rect => rect.y + rect.height)) + 44,
  };
}

export function sourceHeading(entry: SourceEntry) {
  return {heading: entry.title ?? entry.name, size: entry.kind === 'tool' ? 74 : sourceText.name};
}

export function sourceMetadata(entry: SourceEntry) {
  const calendar = [entry.year, entry.venue].filter(Boolean).join(' · ');
  return [
    ...entry.authors ? [{icon: 'person' as const, text: entry.authors, size: sourceText.metadata}] : [],
    ...calendar ? [{icon: 'calendar' as const, text: calendar, size: sourceText.metadata}] : [],
    ...entry.detail ? [{text: entry.detail, size: sourceText.detail}] : [],
  ];
}

export const sourceRelations = (sources: readonly SourcePage[], label: string): PageRelation[] =>
  sources.map(({page: from, id: to, line, phrase}) => ({from, to, label, line, phrase}));

export function sourceCamera(frames: ReadonlyMap<string, BoardRect>, ids: readonly string[]) {
  const selected = ids.map(id => {
    const frame = frames.get(id);
    if (!frame) throw new Error('Unknown source view ' + id);
    return frame;
  });
  const left = Math.min(...selected.map(frame => frame.x));
  const top = Math.min(...selected.map(frame => frame.y));
  const right = Math.max(...selected.map(frame => frame.x + frame.width));
  const bottom = Math.max(...selected.map(frame => frame.y + frame.height));
  const width = Math.max((right - left) / .95, (bottom - top) * 1920 / 912);
  return {x: (left + right - width) / 2, y: (top + bottom - width * 976 / 1920) / 2, width, height: width * 9 / 16};
}

export function planSourceCamera(frames: ReadonlyMap<string, BoardRect>, source: SourcePage) {
  return {line: source.line, after: source.phrase, from: sourceCamera(frames, [source.page]),
    to: sourceCamera(frames, [source.page, source.id])};
}
