import {getLength, getPointAtLength} from '@remotion/paths';
import {useCurrentFrame} from 'remotion';
import {Stage, Label} from '../../styles-v2/frame';
import type {Stroke} from '../part1/chapterCore';
import {drawSchedule, inkBounds} from './boardInk';
import {BoardAt} from './boardKit';
import {BoardWipe} from './BoardWipe';
import {clusterBounds, joinBounds, openEnclosure, wholeCamera, worldBounds, type ContinuousProof, type SheetArt} from './continuousSheet';
import {pageSize, videoFrame} from './pageFrame';
import {splitCaption, type BoardRect, type BoardTimeline, type NarrationTiming} from './timeline';

type Cue = {id: string; start: number; end: number};
type Draw = {art: SheetArt; stroke: Stroke; start: number; end: number};
type Beat = {line: string; start: number; end: number; camera: BoardRect; from?: BoardRect; panEnd: number;
  show: readonly string[]; draw: Draw[]; wipe?: {art: SheetArt; start: number; end: number}; whole?: true};
const clamp = (p: number) => Math.max(0, Math.min(1, p));

function finalEnclosure(id: string, box: BoardRect, index: number) {
  const padding = 49;
  return openEnclosure(id, {x: box.x - padding, y: box.y - padding,
    width: box.width + 2 * padding, height: box.height + 2 * padding}, index);
}

function viewOf(art: readonly SheetArt[]) {
  const box = joinBounds(art.flatMap(part => part.strokes.flatMap(stroke => worldBounds(part, stroke))));
  const width = Math.max(1320, box.width / .88, box.height * 1920 / 815);
  return {x: box.x + (box.width - width) / 2, y: box.y + box.height / 2 - width * 472 / 1920, ...pageSize(width / 1920)};
}

export function planContinuousChapter(proof: ContinuousProof, cues: readonly Cue[], fps: number) {
  if (!proof.overview || !proof.animation) throw new Error('An animated chapter needs an overview and beats');
  const {overview, animation} = proof;
  const linkArt = overview.links.map(({stroke}) => ({id: stroke.id, x: 0, y: 0, scale: 1, strokes: [stroke]}));
  const permanent = overview.art.flatMap(item => {
    const stages = animation.stages?.[item.id];
    if (!stages) return [item];
    const ids = Object.values(stages).flat();
    if (ids.length !== item.strokes.length || new Set(ids).size !== ids.length || item.strokes.some(stroke => !ids.includes(stroke.id))) {
      throw new Error(item.id + ': animation stages must cover the drawing exactly once');
    }
    return Object.entries(stages).map(([id, selection]) => ({...item, id,
      strokes: item.strokes.filter(stroke => selection.includes(stroke.id))}));
  });
  const art = new Map([...permanent, ...linkArt, ...animation.temporary].map(item => [item.id, item]));
  const enclosureArt = animation.enclosures.map((id, index) => {
    const cluster = overview.clusters.find(cluster => cluster.id === id);
    if (!cluster) throw new Error('Unknown final enclosure ' + id);
    const bounds = clusterBounds(overview.art, cluster.parts);
    return {id: 'enclosure-' + id, x: 0, y: 0, scale: 1, strokes: [finalEnclosure(id, bounds, index)]};
  });
  const whole = wholeCamera(overview);
  const height = whole.height * 1080 / 938;
  const width = height * 1920 / 1080;
  const finalCamera = {x: whole.x + (whole.width - width) / 2,
    y: whole.y + whole.height / 2 - height * 469 / 1080, width, height};
  const beats: Beat[] = [];
  const drawn = new Map<string, number>();
  const erased = new Set<string>();
  for (const entry of animation.beats) {
    const cue = cues.find(cue => cue.id === entry.line);
    if (!cue) throw new Error('Missing narration cue ' + entry.line);
    const previous = beats.at(-1);
    const show = entry.overview ? [...permanent.map(part => part.id), ...linkArt.map(part => part.id)] : entry.show;
    const lookup = (id: string) => {
      const item = art.get(id);
      if (!item) throw new Error(entry.line + ': unknown drawing ' + id);
      return item;
    };
    const erase = entry.erase ? lookup(entry.erase) : undefined;
    const next = (entry.draw ?? []).map(lookup).concat(entry.overview ? enclosureArt : []);
    if (!entry.overview && next.some(item => !show.includes(item.id))) throw new Error(entry.line + ': pen drawing outside the current view');
    const camera = entry.overview ? finalCamera : viewOf([...show.map(lookup), ...erase ? [erase] : []]);
    const motion = previous && !erase && next.length && (camera.x !== previous.camera.x ||
      camera.y !== previous.camera.y || camera.width !== previous.camera.width);
    const panEnd = cue.start + (motion ? Math.round(fps * (entry.overview ? 1.1 : .65)) : 0);
    const wipe = erase ? {art: erase, start: cue.start, end: cue.start + Math.round(fps * .82)} : undefined;
    if (wipe) {
      if (!drawn.has(wipe.art.id) || erased.has(wipe.art.id)) throw new Error(entry.line + ': eraser target must still be on the board');
      erased.add(wipe.art.id);
    }
    for (const id of entry.requires ?? []) {
      if (!(Number(drawn.get(id)) <= cue.start) || !show.includes(id) || erased.has(id)) {
        throw new Error(entry.line + ': pointing phrase needs completed visible ink ' + id);
      }
    }
    let cursor = Math.max(panEnd, wipe?.end ?? 0);
    const draw = next.flatMap(item => {
      if (drawn.has(item.id)) throw new Error(entry.line + ': drawing already on board ' + item.id);
      const strokes = drawSchedule(item.strokes, 0, fps, true).map(({stroke, start, end}) =>
        ({art: item, stroke, start: cursor + start, end: cursor + end}));
      cursor = (strokes.at(-1)?.end ?? cursor) + 1;
      drawn.set(item.id, cursor - 1);
      return strokes;
    });
    if (cursor > cue.end + 1) throw new Error(entry.line + ': fixed-speed drawing needs ' + (cursor - cue.end) + ' additional frames');
    if (entry.overview) {
      if (animation.temporary.some(item => drawn.has(item.id) && !erased.has(item.id))) {
        throw new Error(entry.line + ': erase temporary ink before the final pullback');
      }
      const missing = show.filter(id => !drawn.has(id) || erased.has(id));
      if (missing.length) throw new Error(entry.line + ': unfinished final drawings ' + missing.join(', '));
    }
    beats.push({line: entry.line, start: cue.start, end: cue.end, camera, from: motion ? previous.camera : undefined,
      panEnd, show: [...show, ...entry.overview ? enclosureArt.map(item => item.id) : []], draw, wipe, whole: entry.overview});
  }
  if (beats.length !== cues.length - 1 || cues.slice(1).some((cue, index) => cue.id !== beats[index].line)) {
    throw new Error('The chapter drawing plan must cover the approved narration in order');
  }
  return beats;
}

export function enclosureProblems(proof: ContinuousProof) {
  if (!proof.animation || !proof.overview) return [];
  const {overview, animation} = proof;
  const issues: string[] = [];
  const boxes = animation.enclosures.flatMap((id, index) => {
    const cluster = overview.clusters.find(cluster => cluster.id === id);
    if (!cluster) {
      issues.push('Unknown enclosure ' + id);
      return [];
    }
    const stroke = finalEnclosure(id, clusterBounds(overview.art, cluster.parts), index);
    const path = stroke.path!.d;
    const bounds = inkBounds(stroke, 1)!;
    const length = getLength(path);
    const points = Array.from({length: Math.ceil(length / 6) + 1}, (_, i) =>
      getPointAtLength(path, Math.min(i * 6, length))).filter(point => point !== null);
    return [{id, points, bounds}];
  });
  for (const [i, a] of boxes.entries()) {
    for (const b of boxes.slice(i + 1)) {
      const overlaps = a.bounds.x < b.bounds.x + b.bounds.width && b.bounds.x < a.bounds.x + a.bounds.width &&
        a.bounds.y < b.bounds.y + b.bounds.height && b.bounds.y < a.bounds.y + a.bounds.height;
      if (overlaps || a.points.some(p => b.points.some(q => Math.hypot(p.x - q.x, p.y - q.y) < 16))) {
        issues.push(a.id + ': enclosure touches ' + b.id);
      }
    }
    for (const item of overview.art) for (const stroke of item.strokes) for (const box of worldBounds(item, stroke)) {
      if (a.points.some(p => p.x >= box.x - 10 && p.x <= box.x + box.width + 10 &&
          p.y >= box.y - 10 && p.y <= box.y + box.height + 10)) issues.push(a.id + ': enclosure crosses ' + item.id + '/' + stroke.id);
    }
  }
  const selected = new Set(animation.enclosures);
  if (selected.size >= overview.clusters.length) issues.push('Use final enclosures selectively');
  if (overview.clusters.filter(cluster => selected.has(cluster.id)).map(cluster => cluster.id).join() !== animation.enclosures.join()) {
    issues.push('Draw final enclosures in reading order, once each');
  }
  return issues;
}

export function ContinuousChapter({beats, timeline, ink, narration, cues, fps}: {beats: readonly Beat[];
  timeline: BoardTimeline; ink: Readonly<Record<string, readonly Stroke[]>>;
  narration: NarrationTiming; cues: readonly Cue[]; fps: number}) {
  const frame = useCurrentFrame();
  const nextBeat = beats.findIndex(beat => beat.start > frame);
  const index = (nextBeat < 0 ? beats.length : nextBeat) - 1;
  if (index < 0) return <BoardAt timeline={timeline} inkById={ink} frame={frame} sketchedWipe/>;
  const beat = beats[index];
  const fraction = beat.from ? clamp((frame - beat.start) / (beat.panEnd - beat.start)) : 1;
  const zoomProgress = fraction * fraction * (3 - 2 * fraction);
  const camera = beat.from ? {
    x: beat.from.x + (beat.camera.x - beat.from.x) * zoomProgress,
    y: beat.from.y + (beat.camera.y - beat.from.y) * zoomProgress,
    width: beat.from.width + (beat.camera.width - beat.from.width) * zoomProgress,
    height: beat.from.height + (beat.camera.height - beat.from.height) * zoomProgress,
  } : beat.camera;
  const past = beats.slice(0, index + 1);
  const erased = new Set(past.flatMap(item => item.wipe && frame >= item.wipe.end ? [item.wipe.art.id] : []));
  const wipe = beat.wipe && frame < beat.wipe.end ? beat.wipe : undefined;
  const shown = new Set(fraction < 1 ? [...beats[index - 1]?.show ?? [], ...beat.show] : beat.show);
  const strokes = past.flatMap(item => item.draw)
    .filter(item => (shown.has(item.art.id) || item.art.id === wipe?.art.id) && !erased.has(item.art.id) && frame >= item.start);
  const paint = (item: Draw) => <g key={item.art.id + '/' + item.stroke.id}
    transform={`translate(${item.art.x} ${item.art.y}) scale(${item.art.scale})`}>{item.stroke.draw(clamp((frame - item.start + 1) / (item.end - item.start)))}</g>;
  const cue = cues.find(cue => cue.id === beat.line)!;
  const audio = narration[beat.line];
  const parts = splitCaption(audio.caption ?? audio.text ?? '');
  const caption = frame < cue.end ? parts.filter((_, i) => !i || frame >= cue.start + Math.round((audio.pointing?.['caption:' + i] ?? 0) * fps)).at(-1) : '';
  const scale = videoFrame.width / camera.width;
  const wipeBox = wipe && joinBounds(wipe.art.strokes.flatMap(stroke => worldBounds(wipe.art, stroke)));
  return <Stage background="#fffef8">
    <g transform={`scale(${scale}) translate(${-camera.x} ${-camera.y})`}>
      {strokes.filter(item => item.art.id !== wipe?.art.id).map(paint)}
      {wipe && wipeBox && <BoardWipe area={{x: wipeBox.x + wipeBox.width / 2, y: wipeBox.y + wipeBox.height / 2,
        w: wipeBox.width + 16, h: wipeBox.height + 16}} p={(frame - wipe.start + 1) / (wipe.end - wipe.start + 1)}
        camera={camera} sketched>{strokes.filter(item => item.art.id === wipe.art.id).map(paint)}</BoardWipe>}
    </g>
    {caption && <><rect x={70} y={980} width={1780} height={70} rx={18} fill="#293531"/>
      <Label x={960} y={1015} fill="#fffef8" fontSize={36}>{caption}</Label></>}
  </Stage>;
}
