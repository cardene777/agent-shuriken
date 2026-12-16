import {useCurrentFrame} from 'remotion';
import {icon, leftLabel, pen, type Stroke} from '../part1/chapterCore';
import {boardInkFrame, type DrawStroke} from './boardInk';
import {BOARD, BoardAt} from './boardKit';
import {BoardStage} from './BoardStage';
import {CreditInk} from './CreditInk';
import {creditDetails, creditMetrics, gridPage, pageInkBounds, pageZones, placePageRows, type Credit, type PageLook as Look,
  type CreditLook, type ReviewPage} from './pageLayout';
import {planPageRelations, type PageRelation} from './pageRelations';
import {planSourceCamera, sourceCamera, sourceFrames, sourceHeading, sourceMetadata, sourceRelations, sourceSheet, sourceInset, sourceTextInset,
  type SourcePage, type SourcePageLook} from './sourcePages';
import type {BoardRect, BoardTimeline} from './timeline';
import {methodInk, type MethodCue} from './pictureStoryboard';

const ink = '#24343a';
const accent = '#356d71';
const secondary = '#53626a';

function FramedBorder({rect, ruleY}: {rect: BoardRect; ruleY: number}) {
  return <>
    <rect {...rect} rx={22} fill="#fbfcf9" fillOpacity={.94} stroke="#718b88" strokeWidth={6}/>
    <path d={`M${rect.x + 28} ${ruleY}H${rect.x + rect.width - 28}`} stroke="#bac9c3" strokeWidth={3}/>
  </>;
}

function SourceFrame({rect, page}: {rect: BoardRect; page: SourcePage}) {
  const x = rect.x + sourceInset;
  const titleY = rect.y + 62;
  return <g>
    <FramedBorder rect={rect} ruleY={rect.y + 105}/>
    {icon('sources-icon', 'book', x + 34, titleY, 74, accent).draw(1)}
    {leftLabel('sources-title', page.title, x + 92, titleY, 72, ink).draw(1)}
    {page.entries.map((entry, index) => {
      const y = rect.y + 285 + index * 484;
      const {heading, size} = sourceHeading(entry);
      return <g key={entry.name}>
        {index > 0 && pen('source-separator', `M${x} ${y - 144}h${rect.width - 2 * sourceInset}`, '#8da49f', 4).draw(1)}
        {icon('record-icon', entry.kind === 'paper' ? 'book' : 'tool', x + 42, y, 68, accent).draw(1)}
        {leftLabel('record-title', heading, x + sourceTextInset, y, size, ink).draw(1)}
        {sourceMetadata(entry).map(({icon: symbol, text, size: typeSize}, i) => {
          const baseline = y + 99 + i * 90;
          return <g key={text}>
            {symbol && icon('record-detail-icon', symbol, x + 45, baseline, 54, accent).draw(1)}
            {leftLabel('record-detail', text, x + sourceTextInset, baseline, typeSize, secondary).draw(1)}
          </g>;
        })}
      </g>;
    })}
  </g>;
}

function Plate({strokes}: {strokes: readonly DrawStroke[]}) {
  return <>{strokes.filter(stroke => stroke.progress > 0).map(stroke =>
    <g key={stroke.id} opacity={stroke.opacity}>{stroke.draw(stroke.progress)}</g>)}</>;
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

function PaddedCredit({credit, rect, overview}: {credit: Credit; rect: BoardRect; overview: boolean}) {
  const {name, details, textInset} = creditMetrics(credit, overview);
  const symbol = icon('source-kind', credit.kind === 'paper' ? 'book' : 'tool',
    rect.x + 58, rect.y + rect.height / 2, overview ? 67 : 56, accent);
  const title = leftLabel('source-name', credit.name, rect.x + textInset, rect.y + 52, name, ink);
  const meta = leftLabel('source-details', creditDetails(credit), rect.x + textInset, rect.y + 120, details, '#59696c');
  return <g>
    <rect {...rect} rx={15} fill="#edf2ee" stroke="#b2c1ba" strokeWidth={2}/>
    {symbol.draw(1)}{title.draw(1)}{meta.draw(1)}
  </g>;
}

function GridPage({rect, page, rows, style, overview, creditLook, methods, frame}: {
  rect: BoardRect; page: ReviewPage; rows: DrawStroke[][]; style: Exclude<Look, 'current'>;
  overview: boolean; creditLook?: CreditLook; methods?: MethodCue[]; frame?: number;
}) {
  const credits = page.credits ?? [];
  const {title, content, sources, footer} = pageZones(rect, style, credits, overview, creditLook);
  const position = title.y + title.height / 2;
  const symbol = icon('page-subject', page.icon, title.x + 32, position, 70, accent);
  const heading = leftLabel('page-title', page.title, title.x + 87, position, 64, ink);
  const bounds = rows.map(pageInkBounds);
  const placements = placePageRows(bounds, content);
  return <g>
    {style !== 'rail' ? <FramedBorder rect={rect} ruleY={content.y - 16}/> : <>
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
    {methods && footer ? methodInk(methods, footer).map(({cue, strokes}) => {
      const progress = Math.min(1, Math.max(0, ((frame ?? cue.end) - cue.start) / (cue.end - cue.start)));
      return <g key={cue.source}>{strokes.map((stroke, i) => {
        const drawn = Math.min(1, Math.max(0, progress * strokes.length - i));
        return drawn > 0 && <g key={stroke.id}>{stroke.draw(drawn)}</g>;
      })}</g>;
    }) : creditLook && footer ? <CreditInk credits={credits} sources={sources} footer={footer} look={creditLook}/>
      : credits.map((credit, i) => style === 'connected'
      ? <PaddedCredit key={credit.name} credit={credit} rect={sources[i]} overview={overview}/>
      : <CreditCard key={credit.name} credit={credit} rect={sources[i]}/>)}
  </g>;
}

function closeCamera(box: BoardRect, minimumWidth = 1920) {
  const width = Math.max(minimumWidth, box.width * 1920 / 1810, box.height * 1920 / 920);
  return {x: box.x + (box.width - width) / 2, y: box.y + (box.height - width * 976 / 1920) / 2,
    width, height: width * 9 / 16};
}

export function PageLook({timeline, inkById, pages, style, page, relations, creditLook, sourceLook, methods}: {
  timeline: BoardTimeline; inkById: Readonly<Record<string, readonly Stroke[]>>; pages: readonly ReviewPage[];
  style: Look; page: string; relations: readonly PageRelation[]; creditLook?: CreditLook; sourceLook?: SourcePageLook;
  methods?: MethodCue[];
}) {
  const frame = useCurrentFrame();
  if (style === 'current' && !page) return <BoardAt frame={frame} timeline={timeline} inkById={inkById} showWholeCaption/>;
  const state = boardInkFrame(timeline, inkById, frame);
  const groups = new Map(state.drawings.map(group => [group.id, group.strokes]));
  const completed = methods && frame < timeline.duration - 1
    ? new Map(boardInkFrame(timeline, inkById, timeline.duration - 1).drawings.map(group => [group.id, group.strokes]))
    : undefined;
  const collect = (ids: readonly string[]) => ids.flatMap(id => {
    const strokes = (completed ?? groups).get(id);
    if (!strokes?.length) throw new Error('The review frame is missing completed ink ' + id);
    if (completed) {
      const visible = new Map(groups.get(id)?.map(stroke => [stroke.id, stroke]));
      return strokes.map(stroke => visible.get(stroke.id) ?? {...stroke, progress: 0});
    }
    return strokes;
  });
  if (sourceLook) {
    const frames = sourceFrames(pages, sourceLook.pages, sourceLook.rows);
    const paired = page && sourceLook.pages.find(source => source.page === page);
    if (page && !paired) throw new Error('Unknown source pair ' + page);
    const ids = paired ? [paired.page, paired.id] : [...frames.keys()];
    const arrows = planPageRelations(pages, [...relations, ...sourceRelations(sourceLook.pages, sourceLook.label)],
      new Map(timeline.slides.map(slide => [slide.id, slide.caption])), frames)
      .filter(({from, to}) => ids.includes(from) && ids.includes(to));
    const camera = paired ? planSourceCamera(frames, paired).to : sourceCamera(frames, ids);
    return <BoardStage board={sourceSheet(frames)} camera={camera}
      caption={paired ? '' : state.caption} showWholeCaption>
      {pages.filter(spec => ids.includes(spec.id)).map(spec => {
        const rows = spec.revisedContent
          ? [spec.revisedContent.map(stroke => ({...stroke, progress: 1, opacity: 1, scheduled: 1}))] : spec.rows.map(collect);
        return <GridPage key={spec.id} style="connected" page={{...spec, credits: []}}
          rect={frames.get(spec.id)!} rows={rows} overview={!paired}/>;
      })}
      {sourceLook.pages.filter(source => ids.includes(source.id)).map(source =>
        <SourceFrame key={source.id} rect={frames.get(source.id)!} page={source}/>)}
      {arrows.flatMap(({strokes}) => strokes.map(stroke => <g key={stroke.id}>{stroke.draw(1)}</g>))}
    </BoardStage>;
  }
  const selected = pages.map((spec, index) => ({spec, rect: gridPage(index, style)})).filter(({spec}) => !page || spec.id === page);
  if (!selected.length) throw new Error('Unknown review page ' + page);
  if (style === 'current') {
    const {spec} = selected[0];
    const strokes = collect([...spec.rows.flat(), ...spec.legacyOnly ?? []]);
    return <BoardStage board={BOARD} camera={closeCamera(pageInkBounds(strokes))} caption="">
      <Plate strokes={strokes}/>
    </BoardStage>;
  }
  const camera = page ? closeCamera(selected[0].rect) : {x: 0, y: 0, ...BOARD};
  const arrows = style === 'connected' && !page
    ? planPageRelations(pages, relations, new Map(timeline.slides.map(slide => [slide.id, slide.caption]))) : [];
  return <BoardStage board={BOARD} camera={camera} caption={page ? '' : state.caption} showWholeCaption>
    {selected.map(({spec, rect}) => {
      const rows = style === 'connected' && spec.revisedContent
        ? [spec.revisedContent.map(stroke => ({...stroke, progress: 1, opacity: 1, scheduled: 1}))] : spec.rows.map(collect);
      return <GridPage key={spec.id} style={style} page={spec} rect={rect} rows={rows} overview={!page}
        methods={methods?.filter(cue => cue.page === spec.id)} frame={frame} creditLook={creditLook}/>;
    })}
    {arrows.flatMap(({strokes}) => strokes.map(stroke => <g key={stroke.id}>{stroke.draw(1)}</g>))}
  </BoardStage>;
}
