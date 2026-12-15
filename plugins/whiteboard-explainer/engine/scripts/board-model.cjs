const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const ts = require('typescript');
const {readStory, captionId} = require('./story.cjs');

readStory();
const config = ts.readConfigFile(join(__dirname, '..', 'tsconfig.json'), ts.sys.readFile);
const {options} = ts.convertCompilerOptionsFromJson(config.config.compilerOptions, join(__dirname, '..'));
for (const extension of ['.ts', '.tsx']) {
  require.extensions[extension] = (module, file) => {
    const {outputText} = ts.transpileModule(readFileSync(file, 'utf8'), {
      compilerOptions: {...options, module: ts.ModuleKind.CommonJS, moduleResolution: ts.ModuleResolutionKind.Node10},
      fileName: file,
    });
    module._compile(outputText, file);
  };
}

const {boards, FPS} = require('../src/boards');
const {videoBoards} = require('../src/videoBoards');
const {chapterNumber, headingText, sceneNumber, titleBoards, titleLines} = require('../src/videos/whiteboard/board/videoTitles');
const {boardTimelineState, isPan, timeNarration} = require('../src/videos/whiteboard/board/timeline');
const {boardInkFrame, drawInOrder, inkBounds, inFocus, teachingViewport} = require('../src/videos/whiteboard/board/boardInk');

function sceneBoard(sceneId) {
  return videoBoards.find(board => Object.hasOwn(board.byScene, sceneId));
}

function reviewFrames(scene) {
  const {timeline} = sceneBoard(scene.id);
  return scene.captions.map((_, index) => {
    const id = captionId(scene, index);
    const hold = timeline.steps.findLast(step => step.type === 'hold' && step.slideId === id);
    return {id, frame: hold.end - 1};
  });
}

function sceneRange(sceneId, timeline = sceneBoard(sceneId).timeline) {
  const board = sceneBoard(sceneId);
  const ids = board.byScene[sceneId];
  const first = timeline.slides.find(slide => slide.id === ids[0]);
  const last = timeline.slides.find(slide => slide.id === ids.at(-1));
  return {compositionId: board.id, frameRange: [first.start, last.end - 1]};
}

module.exports = {boards, videoBoards, FPS, boardTimelineState, boardInkFrame, drawInOrder, isPan, reviewFrames,
  sceneRange, sceneBoard, timeNarration, chapterNumber, headingText, sceneNumber, titleBoards, titleLines,
  inkBounds, inFocus, teachingViewport};
