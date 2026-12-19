const MAX_OVERLAP = .2;
const MIN_TEXT_OPACITY = .2;
const SAMPLE_SECONDS = .25;

const area = ({width, height}) => width * height;
const totalArea = ({boxes}) => boxes.reduce((sum, box) => sum + area(box), 0);

function intersection(a, b) {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return width > 0 && height > 0 ? width * height : 0;
}

function frameProblems({caption, visible}) {
  const problems = [];
  if (caption && !visible.length) problems.push('Caption is visible over an empty board');
  const texts = visible.filter(mark => mark.kind === 'text' && mark.opacity > MIN_TEXT_OPACITY);
  for (const [i, text] of texts.entries()) {
    for (const other of texts.slice(i + 1)) {
      const overlap = text.boxes.flatMap(box => other.boxes.map(otherBox => intersection(box, otherBox)))
        .reduce((sum, value) => sum + value, 0);
      const fraction = overlap / Math.min(totalArea(text), totalArea(other));
      if (fraction > MAX_OVERLAP) {
        problems.push(`Text ${text.id} and ${other.id} overlap by ${Math.round(fraction * 100)}% of the smaller area`);
      }
    }
  }
  return problems;
}

function checkFrames(readFrame, fps, [start, end]) {
  const frames = new Set();
  for (let sample = 0; Math.round(start + sample * SAMPLE_SECONDS * fps) <= end; sample++) {
    frames.add(Math.round(start + sample * SAMPLE_SECONDS * fps));
  }
  frames.add(end);
  const problems = [...frames].flatMap(frame => frameProblems(readFrame(frame))
    .map(problem => `${((frame - start) / fps).toFixed(3)}s (frame ${frame}): ${problem}`));
  return {problems, sampled: frames.size};
}

function checkRestingViews(timeline, ink, fps, [start, end]) {
  const {boardInkFrame} = require('./board-model.cjs');
  const {restingInkProblems} = require('./check-sheet.cjs');
  return timeline.steps.flatMap(step => {
    if (step.type !== 'hold' || !step.cameraTo.focus || step.slideId.endsWith(':opening') ||
        Math.min(step.end, end + 1) - Math.max(step.start, start) < fps / 2) return [];
    const {drawings} = boardInkFrame(timeline, ink, Math.max(start, step.start));
    return restingInkProblems(step.cameraTo, drawings.flatMap(drawing => drawing.strokes))
      .map(problem => `${step.slideId} at ${(step.start / fps).toFixed(2)}s: ${problem}`);
  });
}

function narrationCameraProblems(timeline, cues, [start, end]) {
  const bySlide = new Map(cues.map(cue => [cue.id, cue]));
  const slideStarts = new Map(timeline.slides.map(slide => [slide.id, slide.start]));
  const rectKeys = ['x', 'y', 'width', 'height'];
  const sameRect = (a, b) => a === b || (a && b && rectKeys.every(key => a[key] === b[key]));
  return timeline.steps.flatMap((step, index) => {
    if (step.type !== 'camera' || !step.cameraTo.focus || step.end <= start || step.start > end ||
        step.slideId.endsWith(':opening')) return [];
    if (sameRect(step.cameraFrom, step.cameraTo) && sameRect(step.cameraFrom.focus, step.cameraTo.focus)) return [];
    const cue = bySlide.get(step.slideId);
    if (!cue) return [];
    if (step.cut) return step.start === slideStarts.get(step.slideId) ? []
      : [`${step.slideId}: camera cut must be at the narration boundary`];
    if (step.end <= cue.start || step.start >= cue.end) return [];
    const next = timeline.steps[index + 1];
    if (next?.slideId === step.slideId && next.type === 'draw' &&
        !sameRect(step.cameraFrom.focus, step.cameraTo.focus)) return [];
    return [`${step.slideId}: camera moves during narration without starting a drawing on a new page`];
  });
}

function restingTextProblems({active, camera, visible}, fps) {
  if (active.type !== 'hold' || active.slideId.endsWith(':opening')) return [];
  if (active.cameraTo.focus && active.end - active.start < fps / 2) return [];
  const spread = active.cameraTo.focus ? active.cameraTo.overview : camera.width >= 3840;
  return visible.flatMap(mark => {
    if (mark.kind !== 'text' || !mark.complete) return [];
    const minimum = spread ? 24 : {heading: 60, annotation: 34, body: active.cameraTo.focus ? 48 : 44}[mark.textRole ?? 'body'];
    const size = mark.textSize * 1920 / camera.width;
    return size < minimum - .01 ? [
      `${active.slideId}: ${mark.id} is ${size.toFixed(1)}px in a resting view (minimum ${minimum}px)`,
    ] : [];
  });
}

function checkInkEntries(timeline, ink, [start, end]) {
  const {boardTimelineState, drawInOrder} = require('./board-model.cjs');
  const problems = new Set();
  let previous = new Set();
  for (let frame = Math.max(0, start - 1); frame <= end; frame++) {
    const {active, drawings} = boardTimelineState(timeline, frame);
    const current = new Set();
    for (const {id, progress, together, frames, fixedPace} of drawings) {
      for (const stroke of drawInOrder(ink[id] ?? [], progress, together, frames, fixedPace)) {
        if (stroke.mark?.virtual && stroke.weight <= 0) continue;
        // Track ink even off camera so a pan over existing ink isn't an entrance.
        const key = JSON.stringify([id, stroke.id]);
        const draw = active.type === 'draw' && active.ids.includes(id);
        if (frame >= start && !previous.has(key) && (!draw || stroke.progress >= 1)) {
          problems.add(`${active.slideId} (frame ${frame}): ${stroke.id} enters without progressive drawing during ${active.type}`);
        }
        current.add(key);
      }
    }
    previous = current;
  }
  return [...problems];
}

function checkBoardContent(timeline, ink, [start, end], material = [], itemNames = []) {
  const {boardInkFrame} = require('./board-model.cjs');
  const {textWidth} = require('./readability.cjs');
  const materialLines = material.map(lines => lines.join(''));
  const problems = new Set();
  const shortWordLimit = 12;
  const names = new Set(itemNames.map(text => text.normalize('NFC')));
  for (let frame = start; frame <= end; frame++) {
    const {active, caption, visible, drawings} = boardInkFrame(timeline, ink, frame);
    const subtitle = caption.normalize('NFKC');
    const visibleIds = new Set(visible.map(mark => mark.id));
    // A sweep can reach a label after its source word.
    if (active.type === 'erase') {
      for (const {strokes} of drawings) for (const {id} of strokes) visibleIds.add(id);
    }
    for (const mark of visible) {
      if (!mark.text) continue;
      const isMaterial = mark.material && materialLines.some(sentence => sentence.includes(mark.text));
      const text = mark.text.trim().normalize('NFC');
      const prefix = `${active.slideId}: ${mark.id} (${text})`;
      if (names.has(text)) continue;
      const questionLabel = /[？?]$/u.test(text) && mark.parents?.some(id => visibleIds.has(id)) &&
        (text.length === 1 ? mark.spokenAs : mark.spokenAs === text.slice(0, -1));
      if (!isMaterial && ((/[\u3002\uff1f\uff01?!]$/u.test(text) && !questionLabel) || textWidth(text) > shortWordLimit)) {
        problems.add(`${prefix} must be a short board label (at most ${shortWordLimit} full-width units)`);
      }
      const normalized = text.normalize('NFKC');
      if (!mark.spokenAs && Array.from(normalized).length >= 6 && subtitle.includes(normalized)) {
        problems.add(`${prefix} is repeated in the visible caption`);
      }
    }
  }
  return [...problems];
}

function checkArrowEndpoints(timeline, ink, [start, end]) {
  const {boardInkFrame} = require('./board-model.cjs');
  const {arrowEndpointChecks} = require('./readability.cjs');
  const problems = new Set();
  for (const step of timeline.steps) {
    const frame = Math.min(step.end - 1, end);
    if (frame < start || step.start > end || step.type === 'erase' || step.type === 'turn') continue;
    const state = boardInkFrame(timeline, ink, frame);
    const visible = new Set(state.visible.filter(mark => mark.complete).map(mark => mark.id));
    const strokes = state.drawings.flatMap(item => item.strokes).filter(stroke => stroke.progress >= 1);
    const marks = new Map(strokes.flatMap(stroke => {
      const mark = stroke.markAt ? stroke.markAt(stroke.scheduled) : stroke.mark;
      return mark ? [[mark.id, mark]] : [];
    }));
    for (const {id, route} of strokes) {
      if (!route?.ports || !visible.has(id)) continue;
      for (const endpoint of [route.from, route.to]) {
        if (!marks.has(endpoint)) problems.add(`${step.slideId}: ${id} has no board endpoint ${endpoint}`);
      }
      arrowEndpointChecks(route, marks, (id, issue) => problems.add(`${step.slideId}: ${id}: ${issue}`));
    }
  }
  return [...problems];
}

function checkDrawSpeed(timeline, ink, fps, [start, end]) {
  require('./board-model.cjs');
  const {drawSchedule, drawWork, drawRate} = require('../src/videos/whiteboard/board/boardInk');
  const problems = [];
  const previous = {};
  for (const step of timeline.steps) {
    if (step.type !== 'draw' || step.end <= start || step.start > end) continue;
    const each = (step.end - step.start) / step.ids.length;
    for (const [index, id] of step.ids.entries()) {
      const begin = Math.round(each * index);
      const frames = Math.round(each * (index + 1)) - begin;
      const schedule = drawSchedule(ink[id] ?? [], frames, fps, step.fixedPace ?? false);
      if (schedule.at(-1)?.end > frames - 2) problems.push(step.slideId + ': ' + id + ' has too few frames to draw each mark');
      for (const {stroke, start, end} of schedule) {
        for (const [unit, amount] of Object.entries(drawWork(stroke))) {
          if (!amount) continue;
          const duration = end - start;
          const rate = amount * fps / duration;
          const slowest = amount * fps / (duration + .5);
          const fastest = duration === 1 ? Infinity : amount * fps / (duration - .5);
          const {min, max} = drawRate[unit];
          if (fastest < min || slowest > max) {
            problems.push(`${step.slideId}: ${stroke.id} draws at ${rate.toFixed(1)} ${unit}/s (range ${min}–${max})`);
          }
          const absoluteStart = step.start + begin + start;
          const neighbor = previous[unit];
          if (neighbor && absoluteStart - neighbor.end <= fps / 3 &&
              Math.max(slowest / neighbor.fastest, neighbor.slowest / fastest) > 1.35) {
            problems.push(`${step.slideId}: visible speed jump between ${neighbor.id} and ${stroke.id} (${unit}/s)`);
          }
          previous[unit] = {slowest, fastest, end: step.start + begin + end, id: stroke.id};
        }
      }
    }
  }
  return problems;
}

function pointingProblems(timeline, ink, line, cue, pointing = {}, fps = 30) {
  const {boardInkFrame} = require('./board-model.cjs');
  const problems = [];
  for (const pointer of line.pointsTo ?? []) {
    const seconds = pointing[pointer.phrase];
    if (!pointer.draws && (!Number.isFinite(seconds) || seconds < 0 || cue.start + seconds * fps >= cue.end)) {
      problems.push(`${line.id}: missing phoneme alignment for "${pointer.phrase}"`);
      continue;
    }
    const frame = pointer.draws ? cue.end - 1 : cue.start + Math.floor(seconds * fps);
    const state = boardInkFrame(timeline, ink, frame);
    for (const id of pointer.ink) {
      const drawn = state.drawings.find(group => group.id === id && !group.erased);
      const complete = drawn && ink[id]?.length && ink[id].every(stroke =>
        stroke.mark?.virtual || state.visible.some(mark => mark.groupId === id && mark.id === stroke.id && mark.complete));
      const documentFrames = new Set(ink[id]?.filter(stroke => stroke.mark?.material)
        .flatMap(stroke => stroke.mark.parents));
      const documentComplete = [...documentFrames].every(parent =>
        state.visible.some(mark => mark.id === parent && mark.kind === 'enclosure' && mark.complete) &&
        Object.values(ink).flat().filter(stroke => stroke.mark?.kind === 'icon' && stroke.mark.parents.includes(parent))
          .every(stroke => state.visible.some(mark => mark.id === stroke.id && mark.complete)));
      const announced = !pointer.draws || timeline.steps.some(step => step.type === 'draw' &&
        step.slideId === line.id && step.ids.includes(id) && step.start < cue.end && step.end > cue.start);
      if (!complete || !documentComplete || !announced) {
        problems.push(`${line.id}: "${pointer.phrase}" points to ${id}, which is not fully drawn and visible ${pointer.draws ? 'by the end of the announced drawing' : 'when the pointing phrase is spoken'}`);
      }
    }
  }
  return problems;
}

function checkVideo(compositionId, frameRange, narration = {}, lines = []) {
  const {videoBoards, FPS, boardInkFrame, isPan, timeNarration, titleBoards} = require('./board-model.cjs');
  const {checkTitles, openingCaptionProblems} = require('./check-titles.cjs');
  const {checkSheet, verbatimCaptionProblems} = require('./check-sheet.cjs');
  const board = videoBoards.find(board => board.id === compositionId);
  const {timeline: original, ink} = board;
  const {timeline, cues} = timeNarration(original, narration, FPS);
  if (board.continuousProof?.animation && cues.length && !frameRange) {
    const {checkAnimatedPlan} = require('./check-animated-chapter.cjs');
    checkAnimatedPlan(board, {timeline, cues}, lines, FPS);
    return;
  }
  const range = frameRange ?? [0, timeline.duration - 1];
  const {problems, sampled} = checkFrames(frame => boardInkFrame(timeline, ink, frame), FPS, range);
  problems.push(...checkRestingViews(timeline, ink, FPS, range));
  problems.push(...narrationCameraProblems(timeline, cues, range));
  problems.push(...checkTitles(board), ...openingCaptionProblems(board));
  problems.push(...checkInkEntries(timeline, ink, range));
  problems.push(...require('./check-writing-order.cjs').checkWritingOrder(timeline, ink, FPS, range));
  problems.push(...checkArrowEndpoints(timeline, ink, range));
  const story = require('./story.cjs').readStory();
  const {example} = story;
  const index = story.chapters.findIndex(chapter => chapter.id === compositionId);
  const chapter = story.chapters[index];
  const {opening} = titleBoards(chapter, index + 1, story.lang);
  problems.push(...verbatimCaptionProblems(original, chapter, opening));
  problems.push(...checkSheet(timeline, ink, chapter, example?.material, FPS, opening));
  const material = [...example?.material ?? [], ...chapter.teachingMaterial ?? []];
  problems.push(...checkBoardContent(timeline, ink, range, material, Object.values(example?.terms ?? {})));
  problems.push(...checkDrawSpeed(timeline, ink, FPS, range));
  const byId = new Map(cues.map(cue => [cue.id, cue]));
  let previousEnd = range[0];
  const restingProblems = new Set();
  for (const line of lines) {
    const cue = byId.get(line.id);
    if (!cue) {
      problems.push('Missing verified audio for ' + line.id);
      continue;
    }
    if (cue.start < previousEnd) problems.push('Overlapping audio at ' + line.id);
    if (cue.start < range[0] || cue.end > range[1] + 1 || cue.start >= cue.end) {
      problems.push('Audio outside the selected video: ' + line.id);
    }
    for (let frame = cue.start; frame < cue.end; frame++) {
      const state = boardInkFrame(timeline, ink, frame);
      if (chapter.persistentSheet) {
        for (const problem of restingTextProblems(state, FPS)) restingProblems.add(problem);
      }
      const parts = line.captionParts;
      const part = parts?.findLast((_, index) => !index ||
        cue.start + Math.round(narration[line.id].pointing?.['caption:' + index] * FPS) <= frame);
      const expected = part ?? line.caption ?? line.text;
      if (state.active.slideId !== line.id || (state.visible.length && state.active.type !== 'erase' &&
          state.active.type !== 'turn' && !isPan(state.active) &&
          state.caption !== expected)) {
        problems.push('Audio outside its caption at frame ' + frame + ': ' + line.id);
        break;
      }
    }
    problems.push(...pointingProblems(timeline, ink, line, cue, narration[line.id]?.pointing, FPS));
    previousEnd = cue.end;
  }
  problems.push(...restingProblems);
  if (problems.length) {
    throw new Error(`Video check failed for ${compositionId} (sampled ${sampled} frames):\n${problems.join('\n')}`);
  }
  const audio = lines.length ? `, ${lines.length} timed audio cues` : '';
  console.log(`Video check passed for ${compositionId} (${sampled} frames sampled every ${SAMPLE_SECONDS}s${audio})`);
}

function checkAudioSilence(file, lines, cues, fps, pauses = []) {
  const {spawnSync} = require('node:child_process');
  const result = spawnSync('ffmpeg', ['-nostdin', '-hide_banner', '-i', file,
    '-af', 'silencedetect=noise=-45dB:d=0.5', '-vn', '-f', 'null', '-'], {encoding: 'utf8'});
  if (result.status !== 0) throw new Error(result.error?.message ?? result.stderr);
  const intervals = [...result.stderr.matchAll(/silence_start: (\S+)[\s\S]*?silence_end: (\S+)/g)]
    .map(([, start, end]) => ({start: Number(start), end: Number(end)}));
  const problems = [];
  for (const {start, end} of intervals) {
    const duration = end - start;
    if (start <= 1 / 48000 && duration > .5) problems.push(`Opening silence ${duration.toFixed(3)}s exceeds 0.5s`);
    for (let i = 1; i < cues.length; i++) {
      const boundary = (cues[i - 1].end + cues[i].start) / (2 * fps);
      if (start > boundary || end < boundary) continue;
    const approved = pauses.find(pause => pause.after === cues[i - 1].id);
    const limit = (lines[i - 1].scene === lines[i].scene ? .5 : .8) + (approved?.frames ?? 0) / fps;
      if (duration > limit) problems.push(`${lines[i].id}: silence ${duration.toFixed(3)}s exceeds ${limit}s (${start.toFixed(3)}–${end.toFixed(3)}s)`);
    }
  }
  if (problems.length) throw new Error(problems.join('\n'));
}

if (require.main === module) {
  const {existsSync, readFileSync} = require('node:fs');
  const {join, resolve} = require('node:path');
  const {readStory, selectStory} = require('./story.cjs');
  const {videoBoards, FPS, sceneRange, timeNarration} = require('./board-model.cjs');
  const {voiceOption, narrationLines, narrationTiming, videoName, voiceVideoName, sidecar, trackDuration} = require('./narration.cjs');
  const {verifyRenderedOpening} = require('./check-titles.cjs');
  const {checkDeliveryEncode} = require('./check-delivery-encode.cjs');
  const args = process.argv.slice(2);
  try {
    const visualOnly = args.includes('--visual-only');
    const {voice, selection} = voiceOption(args.filter(arg => arg !== '--visual-only'));
    const ledger = join(__dirname, '../approved.json');
    if (!visualOnly && (!selection.length || selection[0] === '--chapter') && existsSync(ledger)) {
      const {boardReview} = JSON.parse(readFileSync(ledger, 'utf8'));
      const review = process.env.WHITEBOARD_REVIEW_DIR ? resolve(process.env.WHITEBOARD_REVIEW_DIR) : join(__dirname, '../out/review');
      const outputs = Object.keys(boardReview?.chapters ?? {}).map((id, index) => ({
        id, file: join(review, '../video', voiceVideoName(`ch${index + 1}.mp4`, voice)),
        board: join(review, `ch${index + 1}${boardReview.unitBoards?.[id] ? '-unit' : ''}-board`),
      })).filter(({id}) => !selection.length || id === selection[1]);
      const boardReport = file => existsSync(sidecar(file)) && JSON.parse(readFileSync(sidecar(file), 'utf8'));
      if (outputs.length && outputs.every(({file}) => {
        const report = boardReport(file);
        return report?.retainedBoard || report?.freeDrawing;
      })) {
        const {checkRetainedVideo} = require('./check-retained-video.cjs');
        for (const {file, board, id} of outputs) {
          if (boardReport(file).freeDrawing) {
            const authored = require('./authored-chapter.cjs').authoredChapter(id)?.chapter;
            const chapters = readStory().chapters;
            const configured = chapters.findIndex(chapter => chapter.id === id);
            const chapter = authored?.id === id ? authored :
              configured >= 0 ? {...chapters[configured], number: configured + 1} : null;
            if (chapter?.id !== id) throw new Error('Missing authored chapter for free drawing: ' + id);
            const {checkFreeDrawingVideo} = require('./check-free-drawing-video.cjs');
            console.log(JSON.stringify(checkFreeDrawingVideo(file, review, chapter, voice)));
          } else {
            console.log(JSON.stringify(checkRetainedVideo(file, board, ledger, voice, checkAudioSilence)));
          }
        }
        return;
      }
    }
    const {authoredChapter, checkAuthoredVideo} = require('./authored-chapter.cjs');
    const authored = authoredChapter();
    if (!visualOnly && selection[0] === '--chapter' && selection.length === 2 && authored?.chapter.id === selection[1]) {
      const filename = voiceVideoName(`ch${authored.chapter.number}.mp4`, voice);
      checkAuthoredVideo(authored, join(__dirname, '../out/video', filename), join(__dirname, '../out/review'), voice, checkAudioSilence);
      return;
    }
    const story = readStory();
    const {chapters} = selectStory(story, selection, 'check:video');
    const scene = selection[0] === '--scene' ? chapters[0].scenes[0] : undefined;
    for (const chapter of chapters) {
      const original = videoBoards.find(board => board.id === chapter.id).timeline;
      const lines = visualOnly ? [] : narrationLines(story, chapter, scene);
      const file = join(__dirname, '..', 'out', 'video', videoName(story, chapter, scene, voice));
      if (!visualOnly && existsSync(file)) checkDeliveryEncode(file, {requireAudio: lines.length > 0});
      let timing = {};
      let storyboard;
      if (lines.length) {
        const reportFile = sidecar(file);
        let report;
        try {
          report = JSON.parse(readFileSync(reportFile, 'utf8'));
        } catch (error) {
          if (error.code !== 'ENOENT') throw error;
          throw new Error('Missing narration report for ' + chapter.id + ' (' + voice + '). Render it first.');
        }
        storyboard = report.storyboard;
        if (!scene && existsSync(file)) verifyRenderedOpening(file, story, chapter);
        if (report.voice !== voice) throw new Error('Narration report voice does not match ' + voice);
        timing = narrationTiming(lines, report.clips);
        const unverified = lines.filter(line => {
          const verdict = report.clips[line.id].trials.at(-1);
          return verdict.status !== 'match' || !['whole', 'split'].includes(verdict.method);
        });
        if (unverified.length) {
          throw new Error(`Missing phoneme verification (${voice}): ${unverified.map(line => line.id).join(', ')}`);
        }
        const seconds = trackDuration(file);
        const videoSeconds = trackDuration(file, 'v:0');
        const {timeline, cues} = timeNarration(original, timing, FPS);
        const range = scene ? sceneRange(scene.id, timeline).frameRange : [0, timeline.duration - 1];
        const pauses = storyboard?.pauses ?? [];
        const duration = (range[1] - range[0] + 1 + pauses.reduce((sum, pause) => sum + pause.frames, 0)) / FPS;
        if (Math.abs(seconds - duration) > 1 / FPS || Math.abs(videoSeconds - duration) > 1 / FPS) {
          throw new Error('Rendered streams do not match the verified timeline: ' + file);
        }
        let shift = 0;
        const expectedCues = cues.map(cue => {
          const shifted = {...cue, start: cue.start - range[0] + shift, end: cue.end - range[0] + shift};
          const pause = pauses.find(pause => pause.after === cue.id);
          if (pause) {
            if (!Number.isInteger(pause.frames) || pause.frames < 1 ||
                pause.at !== cue.end || pause.outputAt !== shifted.end) {
              throw new Error(cue.id + ': pause must follow the verified speech');
            }
            shift += pause.frames;
          }
          return shifted;
        });
        if (pauses.some((pause, i) => pauses.findIndex(item => item.after === pause.after) !== i ||
            !cues.some(cue => cue.id === pause.after))) throw new Error('Unknown or duplicate drawing pause');
        if (report.fps !== FPS || JSON.stringify(report.cues) !== JSON.stringify(expectedCues)) {
          throw new Error('Rendered cue report does not match the verified timeline: ' + file);
        }
        checkAudioSilence(file, lines, expectedCues, FPS, pauses);
        if (!scene) {
          const board = videoBoards.find(board => board.id === chapter.id);
          if (storyboard) {
            const {continuousCaption} = require('../src/videos/whiteboard/board/ContinuousChapter');
            const expected = [];
            let last = '';
            for (let frame = 0; frame < Math.round(duration * FPS); frame++) {
              const text = continuousCaption(frame, expectedCues, timing, FPS) ?? '';
              if (text && text !== last) expected.push({frame, text});
              last = text;
            }
            if (lines.some(line => line.caption && line.caption !== line.text) ||
                JSON.stringify(storyboard.captions) !== JSON.stringify(expected)) {
              throw new Error('Storyboard captions do not match the verified narration');
            }
            require('./check-approved-storyboard.cjs').checkApprovedStoryboard(file, join(__dirname, '../out/review'), report);
          } else if (board.continuousProof?.animation) {
            require('./check-animated-chapter.cjs').checkAnimatedFrames(file, board, {timeline, cues}, FPS);
          } else {
            require('./check-rendered-view.cjs').checkRenderedViews(file, timeline, FPS);
          }
        }
      }
      if (storyboard) continue;
      if (!lines.length && !visualOnly && !scene && existsSync(file)) verifyRenderedOpening(file, story, chapter);
      const {timeline} = timeNarration(original, timing, FPS);
      checkVideo(chapter.id, scene && sceneRange(scene.id, timeline).frameRange, timing, lines);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = {checkAudioSilence, checkBoardContent, checkDrawSpeed, checkFrames, checkInkEntries, checkVideo,
  frameProblems, narrationCameraProblems, pointingProblems};
