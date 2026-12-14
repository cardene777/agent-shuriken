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

const {boards} = require('../src/boards');
const {boardTimelineState} = require('../src/videos/whiteboard/board/timeline');

function reviewFrames(scene) {
  const {timeline} = boards.find(({id}) => id === scene.id);
  return scene.captions.map((_, index) => {
    const id = captionId(scene, index);
    const hold = timeline.steps.find(step => step.type === 'hold' && step.slideId === id);
    return {id, frame: hold.end - 1};
  });
}

module.exports = {boards, boardTimelineState, reviewFrames};
