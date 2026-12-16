const {readFileSync, writeFileSync} = require('node:fs');
const {execFileSync} = require('node:child_process');
const {createRequire} = require('node:module');
const {join, resolve} = require('node:path');

const [project, file, pixelsFile, ledger] = process.argv.slice(2);
const local = createRequire(join(resolve(project), 'package.json'));
const {readStory} = local('./scripts/story.cjs');
const {videoBoards, FPS, timeNarration, boardInkFrame} = local('./scripts/board-model.cjs');
const {narrationLines, narrationTiming} = local('./scripts/narration.cjs');
const {openingReport, checkTitles} = local('./scripts/check-titles.cjs');
const {captionMetrics, captionProblems, headingMetrics, presentationPixels} = local('./scripts/check-presentation.cjs');
const {verifyApprovals} = local('./scripts/approved-proofs.cjs');
const {checkCurveStrokes} = local('./scripts/check-pen-motion.cjs');
const {checkDeliveryEncode} = local('./scripts/check-delivery-encode.cjs');
const {drawSchedule} = local('./src/videos/whiteboard/board/boardInk');
const proof = JSON.parse(readFileSync(pixelsFile, 'utf8'));
const report = JSON.parse(readFileSync(file + '.narration.json', 'utf8'));
const story = readStory(), chapter = story.chapters[0];
const lines = narrationLines(story, chapter);
const board = videoBoards.find(item => item.id === chapter.id);
const {timeline, cues} = timeNarration(board.timeline, narrationTiming(lines, report.clips), FPS);
const opening = openingReport(file, story, chapter);
writeFileSync(file + '.opening.json', JSON.stringify(opening) + '\n');

const frame = index => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-ss', (index / FPS).toFixed(9),
  '-i', file, '-an', '-frames:v', '1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], {maxBuffer: 6500000});
const fullPixels = (data, match) => {
  let result = 0;
  for (let y = 54; y < 975; y++) for (let x = 96; x < 1824; x++) {
    const i = (y * 1920 + x) * 3;
    result += Number(match(data[i], data[i + 1], data[i + 2]));
  }
  return result;
};
const wipes = timeline.steps.flatMap(step => {
  if (!['erase', 'partial-erase'].includes(step.type)) return [];
  const middle = Math.floor((step.start + step.end) / 2);
  const visible = fullPixels(frame(middle), (r, g, b) =>
    Math.abs(r - 186) < 6 && Math.abs(g - 199) < 6 && Math.abs(b - 191) < 6);
  return [{id: step.slideId, frame: middle, visible}];
});

const windows = [], captionFrames = [], start = frame(0);
const empty = fullPixels(start, (r, g, b) => r + g + b < 530) === 0;
let last = '';
for (let index = 0; index < timeline.duration; index++) {
  const {caption} = boardInkFrame(timeline, board.ink, index);
  const speaking = cues.some(({start, end}) => start <= index && index < end);
  const visibleCaption = speaking ? caption : '';
  windows.push(Boolean(visibleCaption));
  if (visibleCaption && visibleCaption !== last) captionFrames.push({frame: index, text: visibleCaption});
  last = visibleCaption;
}
const captionFaults = captionFrames.flatMap(({frame: index, text}) =>
  captionProblems(captionMetrics(frame(index), text)).map(problem => index + ': ' + problem));
const stripWidth = 160, stripHeight = 3, stride = stripWidth * stripHeight * 3;
const strips = execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-i', file, '-an',
  '-vf', 'format=rgb24,crop=160:3:880:986', '-f', 'rawvideo', '-'], {maxBuffer: 32 * 1024 * 1024});
const sync = strips.length === timeline.duration * stride && windows.every((hasCaption, index) => {
  let inside = 0;
  for (let i = index * stride; i < (index + 1) * stride; i += 3) {
    if (Math.abs(strips[i] - 104) <= 8 && Math.abs(strips[i + 1] - 116) <= 8 &&
        Math.abs(strips[i + 2] - 124) <= 8) inside++;
  }
  return (inside >= stripWidth) === hasCaption;
});
const draw = timeline.steps.filter(step => step.type === 'draw');
const cadence = draw.every(step => step.fixedPace && step.ids.every(id => {
  const end = drawSchedule(board.ink[id], 0, FPS).at(-1)?.end;
  return end && end + 2 === step.end - step.start;
}));
const penIssues = checkCurveStrokes(Object.entries(board.ink).map(([id, strokes]) => ({id, strokes})), FPS);
const baseline = JSON.parse(readFileSync(ledger, 'utf8')).decisions.filter(item => item.legacyBaseline)
  .map(item => item.check);
const preserved = proof.verifiedFrames === timeline.duration &&
  (proof.outsideAuthorizedPixelDifferences === 0 ||
    (proof.minimumLumaPsnr >= 42 && proof.minimumPicturePsnr >= 43));
const evidence = {...Object.fromEntries(baseline.map(key => [key, 'baseline'])),
  titleCard: !checkTitles(board, story).length && empty,
  pen: !penIssues.length && proof.changedFrames > 0,
  fixedPenCadence: cadence,
  captionStyle: !captionFaults.length && sync,
  captionSpeech: lines.every(line => !line.caption || line.caption === line.text),
  eraserProof: wipes.length > 0 && wipes.every(event => event.visible >= 100),
  eraserEvents: wipes.length > 0 && wipes.every(event => event.visible >= 100),
  browserDelivery: !!checkDeliveryEncode(file),
  reviewChapterPages: local('./scripts/make-pages.cjs').reviewChapterPages(
    readFileSync(join(project, 'out/review/index.html'), 'utf8'), story.chapters.length),
};
console.log(JSON.stringify({evidence, proof, wipes, cadence, captionFaults, sync, penIssues,
  captionSamples: captionFrames.length, drawGroups: draw.length, headingReference: headingMetrics(presentationPixels(frame(330)).heading)}));
verifyApprovals(ledger, evidence, 'video', {legacy: true, preserved});
