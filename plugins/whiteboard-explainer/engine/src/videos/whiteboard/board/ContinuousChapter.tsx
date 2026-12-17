import {getLength, getPointAtLength} from '@remotion/paths';
import {useCurrentFrame} from 'remotion';
import {Stage} from '../../styles-v2/frame';
import type {Stroke} from '../part1/chapterCore';
import {drawSchedule, inkBounds} from './boardInk';
import {BoardAt} from './boardKit';
import {BoardWipe} from './BoardWipe';
import {CaptionBand} from './BoardStage';
import {clusterBounds, joinBounds, openEnclosure, restingArtworkProblems, screenArtwork, wholeCamera, worldBounds, type ContinuousProof, type SheetArt} from './continuousSheet';
import {videoFrame} from './pageFrame';
import {splitCaption, type BoardRect, type BoardTimeline, type NarrationTiming} from './timeline';

type Cue = {id: string; start: number; end: number};
type Draw = {art: SheetArt; stroke: Stroke; start: number; end: number};
type Beat = {line: string; start: number; end: number; camera: BoardRect; from?: BoardRect; panEnd: number;
  show: readonly string[]; restingArt: readonly SheetArt[]; draw: Draw[]; wipe?: {art: SheetArt; start: number; end: number}; whole?: true};
const clamp = (p: number) => Math.max(0, Math.min(1, p));

function finalEnclosure(id: string, box: BoardRect, index: number) {
  const padding = 49;
  return openEnclosure(id, {x: box.x - padding, y: box.y - padding,
    width: box.width + 2 * padding, height: box.height + 2 * padding}, index);
}

export function overviewArtwork(proof: ContinuousProof) {
  const {overview, animation} = proof;
  if (!overview || !animation) throw new Error('An animated chapter needs an overview');
  const art = [...overview.art, ...overview.links.map(({stroke}) => ({id: stroke.id, x: 0, y: 0, scale: 1, strokes: [stroke]}))];
  const enclosures = animation.enclosures.map((id, index) => {
    const cluster = overview.clusters.find(cluster => cluster.id === id);
    if (!cluster) throw new Error('Unknown final enclosure ' + id);
    return {id: 'enclosure-' + id, x: 0, y: 0, scale: 1,
      strokes: [finalEnclosure(id, clusterBounds(overview.art, cluster.parts), index)]};
  });
  const whole = wholeCamera(overview);
  const height = whole.height * 1080 / 938;
  const width = height * 1920 / 1080;
  const camera = {x: whole.x + (whole.width - width) / 2,
    y: whole.y + whole.height / 2 - height * 469 / 1080, width, height};
  return {art, enclosures, camera};
}

export function planContinuousChapter(proof: ContinuousProof, {cues, timeline}: {cues: readonly Cue[]; timeline: BoardTimeline}, fps: number) {
  if (!proof.animation) throw new Error('An animated chapter needs beats');
  const {animation} = proof;
  const whole = overviewArtwork(proof);
  const links = proof.links.map(({stroke}) => ({id: stroke.id, x: 0, y: 0, scale: 1, strokes: [stroke]}));
  const stageIds = new Map<string, string[]>();
  const sourceArt = [...proof.art, ...links, ...animation.temporary];
  const parts = sourceArt.flatMap(item => {
    const stages = animation.stages?.[item.id];
    if (!stages) return [item];
    const ids = Object.values(stages).flat();
    if (ids.length !== item.strokes.length || new Set(ids).size !== ids.length || item.strokes.some(stroke => !ids.includes(stroke.id))) {
      throw new Error(item.id + ': animation stages must cover the drawing exactly once');
    }
    stageIds.set(item.id, Object.keys(stages));
    return Object.entries(stages).map(([id, selection]) => ({...item, id,
      strokes: item.strokes.filter(stroke => selection.includes(stroke.id))}));
  });
  const byId = new Map(parts.map(item => [item.id, item]));
  if (byId.size !== parts.length) throw new Error('Repeated chapter drawing ID');
  const beats: Beat[] = [];
  const drawn = new Map<string, number>();
  const erased = new Set<string>();
  const completed = new Set<string>();
  const artworkProblems: string[] = [];
  for (const [index, entry] of animation.beats.entries()) {
    const cue = cues.find(cue => cue.id === entry.line);
    if (!cue) throw new Error('Missing narration cue ' + entry.line);
    const afterTitle = entry.afterTitle && timeline.steps.find(step => step.slideId === cues[0].id && step.type === 'erase');
    if (entry.afterTitle && (index !== 0 || !afterTitle)) throw new Error('The opening drawing must follow the title wipe');
    const start = afterTitle ? afterTitle.end : cue.start + Math.round((entry.offset ?? 0) * fps);
    const nextEntry = animation.beats[index + 1];
    const end = nextEntry?.line === entry.line ? cue.start + Math.round((nextEntry.offset ?? 0) * fps) : cue.end;
    const previous = beats.at(-1);
    if (start >= end || (previous && previous.end > start)) throw new Error(entry.line + ': overlapping drawing beats');
    const screen = proof.screens.find(view => view.id === entry.window);
    const camera = entry.overview ? whole.camera : screen?.camera ?? animation.windows[entry.window];
    if (!camera) throw new Error(entry.line + ': unknown storyboard window ' + entry.window);
    const lookup = (id: string) => {
      const item = byId.get(id);
      if (!item) throw new Error(entry.line + ': unknown drawing ' + id);
      return item;
    };
    const screenArt = screen ? screenArtwork(proof, screen) : [];
    const screenIds = screenArt.flatMap(item => stageIds.get(item.id) ?? [item.id]);
    const visible = entry.overview ? whole.art : (entry.show ?? screenIds).map(lookup);
    const show = visible.map(item => item.id);
    const erase = entry.erase ? lookup(entry.erase) : undefined;
    const next = entry.overview ? whole.enclosures : (entry.draw ?? []).map(lookup);
    if (!entry.overview && next.some(item => !show.includes(item.id))) throw new Error(entry.line + ': pen drawing outside the current view');
    const changed = previous && (camera.x !== previous.camera.x || camera.y !== previous.camera.y || camera.width !== previous.camera.width);
    const motion = changed && (next.length || erase || entry.overview);
    const panEnd = start + (motion ? Math.round(fps * (entry.overview ? 1.1 : .65)) : 0);
    const wipe = erase ? {art: erase, start: panEnd, end: panEnd + Math.round(fps * .82)} : undefined;
    if (erase) {
      if (!drawn.has(erase.id) || erased.has(erase.id)) throw new Error(entry.line + ': eraser target must still be on the board');
      erased.add(erase.id);
    }
    for (const id of entry.requires ?? []) {
      if (!(Number(drawn.get(id)) <= start) || !show.includes(id) || erased.has(id)) {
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
    if (cursor >= end) throw new Error(entry.line + ': fixed-speed drawing needs ' + (cursor - end + 1) + ' additional frames');
    if (entry.overview) {
      if (animation.temporary.some(item => drawn.has(item.id) && !erased.has(item.id))) {
        throw new Error(entry.line + ': erase temporary ink before the final pullback');
      }
    } else {
      const missing = show.filter(id => !drawn.has(id) || erased.has(id));
      if (missing.length) throw new Error(entry.line + ': missing resting ink ' + missing.join(', '));
    }
    let restingArt = [...visible, ...entry.overview ? whole.enclosures : []];
    if (screen && screenIds.length === show.length && screenIds.every(id => show.includes(id))) {
      restingArt = screenArt;
      completed.add(screen.id);
    }
    artworkProblems.push(...restingArtworkProblems(restingArt, camera).map(problem => entry.line + ': ' + problem));
    beats.push({line: entry.line, start, end, camera, from: motion ? previous.camera : undefined,
      panEnd, show: [...show, ...entry.overview ? whole.enclosures.map(item => item.id) : []], restingArt, draw, wipe, whole: entry.overview});
  }
  if (cues.slice(1).map(cue => cue.id).join() !== [...new Set(beats.map(beat => beat.line))].join()) {
    throw new Error('The chapter drawing plan must cover the approved narration in order');
  }
  const missingScreens = proof.screens.filter(screen => !completed.has(screen.id));
  if (missingScreens.length) throw new Error('Chapter video never rests on storyboard screens: ' + missingScreens.map(screen => screen.id).join(', '));
  if (artworkProblems.length) throw new Error(artworkProblems.join('\n'));
  return beats;
}

export function continuousCaption(frame: number, cues: readonly Cue[], narration: NarrationTiming, fps: number) {
  const cue = cues.find(cue => frame >= cue.start && frame < cue.end);
  const audio = cue && narration[cue.id];
  return cue && audio && splitCaption(audio.caption ?? audio.text ?? '')
    .filter((_, i) => !i || frame >= cue.start + Math.round((audio.pointing?.['caption:' + i] ?? 0) * fps)).at(-1);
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
  const wipe = beat.wipe && frame >= beat.wipe.start && frame < beat.wipe.end ? beat.wipe : undefined;
  const shown = new Set(fraction < 1 ? [...beats[index - 1]?.show ?? [], ...beat.show] : beat.show);
  const strokes = (beat.whole ? beat.draw : past.flatMap(item => item.draw))
    .filter(item => (shown.has(item.art.id) || item.art.id === wipe?.art.id) && !erased.has(item.art.id) && frame >= item.start);
  const paint = (item: Draw) => <g key={item.art.id + '/' + item.stroke.id}
    transform={`translate(${item.art.x} ${item.art.y}) scale(${item.art.scale})`}>{item.stroke.draw(clamp((frame - item.start + 1) / (item.end - item.start)))}</g>;
  const caption = continuousCaption(frame, cues, narration, fps);
  const scale = videoFrame.width / camera.width;
  const wipeBox = wipe && joinBounds(wipe.art.strokes.flatMap(stroke => worldBounds(wipe.art, stroke)));
  return <Stage background="#fffef8">
    <g transform={`scale(${scale}) translate(${-camera.x} ${-camera.y})`}>
      {beat.whole && beat.restingArt.filter(art => !art.id.startsWith('enclosure-')).map(art =>
        <g key={art.id} transform={`translate(${art.x} ${art.y}) scale(${art.scale})`}>
          {art.strokes.map(stroke => <g key={stroke.id}>{stroke.draw(1)}</g>)}
        </g>)}
      {strokes.filter(item => item.art.id !== wipe?.art.id).map(paint)}
      {wipe && wipeBox && <BoardWipe area={{x: wipeBox.x + wipeBox.width / 2, y: wipeBox.y + wipeBox.height / 2,
        w: wipeBox.width + 16, h: wipeBox.height + 16}} p={(frame - wipe.start + 1) / (wipe.end - wipe.start + 1)}
        camera={camera} sketched>{strokes.filter(item => item.art.id === wipe.art.id).map(paint)}</BoardWipe>}
    </g>
    {caption && <CaptionBand caption={caption}/>}
  </Stage>;
}
