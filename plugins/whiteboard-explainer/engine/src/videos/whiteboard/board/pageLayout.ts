import type {IconName} from '../kit';
import {writingWidth} from '../kit';
import type {Stroke} from '../part1/chapterCore';
import {inkBounds} from './boardInk';
import {pageSize, videoFrame} from './pageFrame';
import type {BoardRect} from './timeline';

export type Credit = {name: string; year?: number; kind: 'paper' | 'tool'; label: string};
export type ReviewPage = {
  id: string;
  title: string;
  icon: IconName;
  rows: readonly (readonly string[])[];
  revisedContent?: readonly Stroke[];
  legacyOnly?: readonly string[];
  credits?: readonly Credit[];
};
export type PageLook = 'current' | 'framed' | 'rail' | 'connected';
export const creditLooks = ['ink', 'footnote', 'sticky'] as const;
export type CreditLook = typeof creditLooks[number];
export const creditInkSizes = {name: 56, year: 50, kind: 50, line: 52};

export function creditLine(credit: Credit) {
  return `${credit.name} ${creditDetails(credit)}`;
}

function inkCardWidth(credit: Credit) {
  return Math.max(284, writingWidth(credit.name, creditInkSizes.name) + 72,
    writingWidth(credit.label, creditInkSizes.kind) + 112);
}

export const pageGrid = {
  ...pageSize(1808 / videoFrame.width), marginX: 76, marginY: 38, gapX: 72, gapY: 48,
  padding: 56, header: 124, creditHeight: 104, creditWidth: 438, creditGap: 24, rowGap: 24,
};

export function gridPage(index: number, style?: PageLook): BoardRect {
  if (style === 'connected') {
    const slot = [0, 2, 1, 3][index];
    const size = pageSize(1650 / videoFrame.width);
    return {x: 80 + slot % 2 * (size.width + 380), y: 36 + Math.floor(slot / 2) * (size.height + 190), ...size};
  }
  const {width, height, marginX, marginY, gapX, gapY} = pageGrid;
  return {x: marginX + index % 2 * (width + gapX), y: marginY + Math.floor(index / 2) * (height + gapY), width, height};
}

export function pageZones(page: BoardRect, style: Exclude<PageLook, 'current'>, items: readonly Credit[], overview = true,
  creditLook?: CreditLook) {
  const {padding, header, creditHeight, creditWidth, creditGap} = pageGrid;
  const credits = items.length;
  if (style === 'connected') {
    const widths = items.map(credit => creditLook ? inkCardWidth(credit) : creditMetrics(credit, overview).width);
    const cardHeight = creditLook === 'footnote' ? Math.max(164, items.length * 66 + 28) : creditLook ? 188 : 164;
    const inset = 42;
    const cardGap = creditLook ? 36 : creditGap;
    const footer = {x: page.x + inset, y: page.y + page.height - cardHeight - 22,
      width: page.width - 2 * inset, height: cardHeight};
    let x = footer.x + footer.width - widths.reduce((sum, width) => sum + width, 0) - Math.max(0, credits - 1) * cardGap;
    const sources = widths.map(width => {
      const rect = {x, y: footer.y, width, height: cardHeight};
      x += width + cardGap;
      return rect;
    });
    return {title: {x: page.x + inset, y: page.y + 4, width: page.width - 2 * inset, height: 92},
      content: {x: page.x + inset, y: page.y + 104, width: page.width - 2 * inset,
        height: page.height - 122 - (credits ? cardHeight + 30 : 0)}, sources, footer};
  }
  const foot = style === 'framed' && credits ? creditHeight + 22 : 0;
  const right = page.x + page.width - padding;
  const title = {x: page.x + padding, y: page.y + 12,
    width: page.width - 2 * padding - (style === 'rail' && credits ? credits * (creditWidth + creditGap) : 0),
    height: header - 24};
  const content = {x: page.x + padding, y: page.y + header + 10,
    width: page.width - 2 * padding, height: page.height - header - 30 - foot};
  const sources = Array.from({length: credits}, (_, i) => ({
    x: right - (credits - i) * creditWidth - (credits - i - 1) * creditGap,
    y: style === 'framed' ? page.y + page.height - creditHeight - 20 : page.y + 10,
    width: creditWidth, height: creditHeight,
  }));
  return {title, content, sources, footer: undefined};
}

export function checkInkCredits(pages: readonly ReviewPage[]) {
  if (Object.values(creditInkSizes).some(size => size / 2 < 24)) throw new Error('Credit text must be 24px or more in the overview');
  for (const [index, page] of pages.entries()) {
    const credits = page.credits ?? [];
    const frame = gridPage(index, 'connected');
    for (const look of creditLooks) {
      const {sources, footer, content} = pageZones(frame, 'connected', credits, true, look);
      if (!footer || content.height <= 0) throw new Error(page.id + ': credit area exceeds the page');
      if (look === 'footnote') {
        if (credits.some(credit => writingWidth(creditLine(credit), creditInkSizes.line) + 85 > footer.width)) {
          throw new Error(page.id + ': footnote exceeds the content grid');
        }
      } else if (sources.some(source => source.x < footer.x)) {
        throw new Error(page.id + ': hand-drawn credits exceed the footer');
      }
    }
  }
}

export function pageInkBounds(ink: readonly Stroke[]): BoardRect {
  const boxes = ink.flatMap(stroke => inkBounds(stroke, 1) ?? []);
  if (!boxes.length) throw new Error('A review page row needs visible ink');
  const x = Math.min(...boxes.map(box => box.x));
  const y = Math.min(...boxes.map(box => box.y));
  return {x, y, width: Math.max(...boxes.map(box => box.x + box.width)) - x,
    height: Math.max(...boxes.map(box => box.y + box.height)) - y};
}

export function placePageRows(rows: readonly BoardRect[], content: BoardRect) {
  const gaps = (rows.length - 1) * pageGrid.rowGap;
  const height = rows.reduce((sum, row) => sum + row.height, 0);
  const width = Math.max(...rows.map(row => row.width));
  const scale = Math.min(content.width / width, (content.height - gaps) / height, 1);
  const x = content.x + (content.width - width * scale) / 2;
  let y = content.y + (content.height - gaps - height * scale) / 2;
  return rows.map(row => {
    const placed = {x, y, width: row.width * scale, height: row.height * scale};
    y += placed.height + pageGrid.rowGap;
    return {placed, scale};
  });
}

export function checkPageLayout(pages: readonly ReviewPage[], known: ReadonlyMap<string, readonly Stroke[]>, connected = false) {
  const ids = new Set<string>();
  const ink = new Set<string>();
  if (pages.length < 1 || pages.length > 4) throw new Error('The review grid holds one to four pages');
  for (const [index, page] of pages.entries()) {
    if (!/^[a-z][a-z0-9-]*$/.test(page.id) || page.id === 'whole' || ids.has(page.id) ||
        !page.title.trim() || !page.icon) throw new Error('Each page needs a unique ID, title and subject icon');
    ids.add(page.id);
    if (!page.rows.length || page.rows.some(row => !row.length)) throw new Error(page.id + ': each page needs content rows');
    for (const id of [...page.rows.flat(), ...page.legacyOnly ?? []]) {
      if (!known.has(id) || ink.has(id)) throw new Error(page.id + ': unknown or repeated ink group ' + id);
      ink.add(id);
    }
    const credits = page.credits ?? [];
    const {title} = pageZones(gridPage(index), 'rail', credits);
    if (writingWidth(page.title, 64) > title.width - 92) throw new Error(page.id + ': title runs into the credit area');
    for (const credit of credits) {
      if (!credit.name.trim() || !credit.label.trim() || !['paper', 'tool'].includes(credit.kind) ||
          (credit.kind === 'paper' && !Number.isInteger(credit.year))) throw new Error(page.id + ': incomplete source credit');
      if (writingWidth(credit.name, 50) > pageGrid.creditWidth - 108 ||
          writingWidth(creditDetails(credit), 48) > pageGrid.creditWidth - 108) {
        throw new Error(page.id + ': source credit exceeds its fixed width');
      }
    }
    const rows = page.rows.map(ids => ids.flatMap(id => known.get(id)!));
    const bounds = rows.map(pageInkBounds);
    const styles = connected ? ['framed', 'connected'] as const : ['framed', 'rail'] as const;
    for (const style of styles) {
      const frame = gridPage(index, style);
      const {content, sources} = pageZones(frame, style, credits);
      if (sources.some(source => source.x < frame.x + 42)) throw new Error(page.id + ': credits exceed their frame');
      const proofRows = style === 'connected' && page.revisedContent ? [page.revisedContent] : rows;
      const placements = placePageRows(proofRows === rows ? bounds : proofRows.map(pageInkBounds), content);
      for (const [row, strokes] of proofRows.entries()) {
        const {scale} = placements[row];
        if (scale <= 0 || strokes.some(({mark}) => mark?.kind === 'text' && !mark.virtual &&
            (mark.textRole ?? 'body') === 'body' && mark.textSize! * scale / 2 < 24)) {
          throw new Error(page.id + ': ' + style + ' leaves less than 24px for body text in the overview');
        }
      }
    }
  }
}

export const creditDetails = ({year, label}: Credit) => year ? `${year}年 ${label}` : label;

export function creditMetrics(credit: Credit, overview: boolean) {
  const name = overview ? 76 : 44;
  const details = overview ? 56 : 32;
  const textInset = 112;
  const padding = 28;
  return {name, details, textInset, padding,
    width: Math.ceil(Math.max(writingWidth(credit.name, name), writingWidth(creditDetails(credit), details))) + textInset + padding};
}
