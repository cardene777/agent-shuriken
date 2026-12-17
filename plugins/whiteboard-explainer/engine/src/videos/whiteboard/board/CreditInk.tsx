import {enclosure, icon, label, leftLabel, pen} from '../part1/chapterCore';
import {outline} from '../kit';
import {kindTag} from './boardParts';
import {colors} from './boardKit';
import {teachingColors} from './teachingParts';
import {creditInkSizes, creditLine, type Credit, type CreditLook} from './pageLayout';
import type {BoardRect} from './timeline';

const symbol = (credit: Credit) => credit.kind === 'paper' ? 'book' : 'tool';
const tint = (credit: Credit) => credit.kind === 'paper' ? teachingColors.violet : colors.teal;

export function CreditInk({credits, sources, footer, look}: {
  credits: readonly Credit[]; sources: readonly BoardRect[]; footer: BoardRect; look: CreditLook;
}) {
  if (!credits.length) return null;
  if (look === 'footnote') {
    const {x, y, width} = footer;
    const rule = pen('credit-rule', `M${x} ${y + 12}h${width}`, teachingColors.document, 4);
    return <g>
      {rule.draw(1)}
      {credits.map((credit, i) => {
        const baseline = y + 52 + i * 66;
        const glyph = icon('footnote-icon', symbol(credit), x + 30, baseline, 48, tint(credit));
        const text = leftLabel('footnote-text', creditLine(credit), x + 69, baseline, creditInkSizes.line, colors.ink);
        return <g key={credit.name}>{glyph.draw(1)}{text.draw(1)}</g>;
      })}
    </g>;
  }
  return <g>{credits.map((credit, i) => {
    const rect = sources[i];
    const sticky = look === 'sticky';
    const fill = credit.kind === 'paper' ? '#fff3cd' : '#e2f2eb';
    const x = rect.x + rect.width / 2;
    const y = rect.y + 103;
    const height = 154;
    const color = tint(credit);
    const box = enclosure('credit-frame', x, y, rect.width, height, color);
    const tag = kindTag(box.id, box.mark!, symbol(credit), credit.label, color, creditInkSizes.kind,
      sticky ? fill : '#fcfdfa');
    const name = label('credit-name', credit.name, x, y + (credit.year ? -17 : 3), creditInkSizes.name, color);
    const year = credit.year && label('credit-year', credit.year + '年', x, y + 43, creditInkSizes.year, colors.ink);
    return <g key={credit.name} transform={sticky ? `rotate(${i % 2 === 0 ? -2.5 : 2.5} ${x} ${y})` : undefined}>
      {sticky && <path d={outline(rect.width, height)} transform={`translate(${x} ${y})`} fill={fill}/>}
      {box.draw(1)}
      {tag.map(stroke => <g key={stroke.id}>{stroke.draw(1)}</g>)}
      {name.draw(1)}{year ? year.draw(1) : null}
    </g>;
  })}</g>;
}
