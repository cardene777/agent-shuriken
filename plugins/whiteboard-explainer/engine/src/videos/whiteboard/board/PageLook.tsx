import {useCurrentFrame} from 'remotion';
import {icon, leftLabel, type Stroke} from '../part1/chapterCore';
import {boardInkFrame, type DrawStroke} from './boardInk';
import {BOARD, BoardAt} from './boardKit';
import {BoardStage} from './BoardStage';
import {creditDetails, gridPage, pageInkBounds, pageZones, placePageRows, type Credit, type PageLook as Look,
  type ReviewPage} from './pageLayout';
import type {BoardRect, BoardTimeline} from './timeline';

const ink = '#24343a';
const accent = '#356d71';
const secondary = '#53626a';

function Plate({strokes}: {strokes: readonly DrawStroke[]}) {
  return <>{strokes.map(stroke => <g key={stroke.id} opacity={stroke.opacity}>{stroke.draw(stroke.progress)}</g>)}</>;
}

function CreditCard({credit, rect}: {credit: Credit; rect: BoardRect}) {
  const symbol = icon('source-kind', credit.kind === 'paper' ? 'book' : 'tool',
    rect.x + 47, rect.y + rect.height / 2, 63, accent);
  const name = leftLabel('source-name', credit.name, rect.x + 91, rect.y + 27, 50, ink);
  const details = leftLabel('source-details', creditDetails(credit), rect.x + 91, rect.y + 76, 48, secondary);
  return <g>
    <rect {...rect} rx={12} fill="#edf2ee" stroke="#b2c1ba" strokeWidth={2}/>
    {symbol.draw(1)}{name.draw(1)}{details.draw(1)}
  </g>;
}

function GridPage({rect, page, rows, style}: {rect: BoardRect; page: ReviewPage; rows: DrawStroke[][];
  style: Exclude<Look, 'current'>}) {
  const {title, content, sources} = pageZones(rect, style, page.credits?.length ?? 0);
  const position = title.y + title.height / 2;
  const symbol = icon('page-subject', page.icon, title.x + 32, position, 70, accent);
  const heading = leftLabel('page-title', page.title, title.x + 87, position, 64, ink);
  const bounds = rows.map(pageInkBounds);
  const placements = placePageRows(bounds, content);
  return <g>
    {style === 'framed' ? <>
      <rect {...rect} rx={22} fill="#fbfcf9" fillOpacity={.94} stroke="#718b88" strokeWidth={6}/>
      <path d={`M${rect.x + 28} ${content.y - 16}H${rect.x + rect.width - 28}`} stroke="#bac9c3" strokeWidth={3}/>
    </> : <>
      <rect {...rect} fill="#f9fbf7" fillOpacity={.9}/>
      <path d={`M${rect.x} ${rect.y + rect.height}V${rect.y}H${rect.x + rect.width}`}
        fill="none" stroke="#839e97" strokeWidth={5}/>
      <rect x={rect.x} y={rect.y} width={title.width + 30} height={110} fill="#e2eeea"/>
      <path d={`M${rect.x + 4} ${rect.y}v110`} stroke={accent} strokeWidth={13}/>
    </>}
    {symbol.draw(1)}{heading.draw(1)}
    {rows.map((row, i) => {
      const {placed, scale} = placements[i];
      const from = bounds[i];
      return <g key={page.rows[i][0]} transform={`translate(${placed.x} ${placed.y}) scale(${scale}) translate(${-from.x} ${-from.y})`}>
        <Plate strokes={row}/>
      </g>;
    })}
    {page.credits?.map((credit, i) => <CreditCard key={credit.name} credit={credit} rect={sources[i]}/>)}
  </g>;
}

function closeCamera(box: BoardRect, minimumWidth = 1920) {
  const width = Math.max(minimumWidth, box.width * 1920 / 1810, box.height * 1920 / 920);
  return {x: box.x + (box.width - width) / 2, y: box.y + (box.height - width * 976 / 1920) / 2,
    width, height: width * 9 / 16};
}

export function PageLook({timeline, inkById, pages, style, page}: {
  timeline: BoardTimeline; inkById: Readonly<Record<string, readonly Stroke[]>>; pages: readonly ReviewPage[];
  style: Look; page: string;
}) {
  const frame = useCurrentFrame();
  if (style === 'current' && !page) return <BoardAt frame={frame} timeline={timeline} inkById={inkById} showWholeCaption/>;
  const state = boardInkFrame(timeline, inkById, frame);
  const groups = new Map(state.drawings.map(group => [group.id, group.strokes]));
  const collect = (ids: readonly string[]) => ids.flatMap(id => {
    const strokes = groups.get(id);
    if (!strokes?.length) throw new Error('The review frame is missing completed ink ' + id);
    return strokes;
  });
  const selected = pages.map((spec, index) => ({spec, rect: gridPage(index)})).filter(({spec}) => !page || spec.id === page);
  if (!selected.length) throw new Error('Unknown review page ' + page);
  if (style === 'current') {
    const {spec} = selected[0];
    const strokes = collect([...spec.rows.flat(), ...spec.legacyOnly ?? []]);
    return <BoardStage board={BOARD} camera={closeCamera(pageInkBounds(strokes))} caption="">
      <Plate strokes={strokes}/>
    </BoardStage>;
  }
  const camera = page ? closeCamera(selected[0].rect) : {x: 0, y: 0, ...BOARD};
  return <BoardStage board={BOARD} camera={camera} caption={page ? '' : state.caption} showWholeCaption>
    {selected.map(({spec, rect}) => <GridPage key={spec.id} style={style} page={spec}
      rect={rect} rows={spec.rows.map(collect)}/>)}
  </BoardStage>;
}
