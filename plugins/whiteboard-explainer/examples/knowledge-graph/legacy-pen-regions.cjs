const {readFileSync} = require('node:fs');
const {join, resolve} = require('node:path');
const {createRequire} = require('node:module');
const [project, video] = process.argv.slice(2);
const requireProject = createRequire(join(resolve(project), 'package.json'));
const {createElement} = requireProject('react');
const {renderToStaticMarkup} = requireProject('react-dom/server');
const {FPS, videoBoards, timeNarration, boardInkFrame} = requireProject('./scripts/board-model.cjs');
const {readStory} = requireProject('./scripts/story.cjs');
const {narrationLines, narrationTiming} = requireProject('./scripts/narration.cjs');
const {markerPoses} = requireProject('./scripts/marker-poses.cjs');
const {SmoothMarkerPath} = requireProject('./src/videos/whiteboard/kit');
const story = readStory(), chapter = story.chapters[0];
const report = JSON.parse(readFileSync(video + '.narration.json', 'utf8'));
const board = videoBoards.find(item => item.id === chapter.id);
const {timeline, cues} = timeNarration(board.timeline, narrationTiming(narrationLines(story, chapter), report.clips), FPS);
const regions = Array.from({length: timeline.duration}, (_, frame) => {
  const {drawings, camera, caption} = boardInkFrame(timeline, board.ink, frame);
  const scale = 1920 / camera.width;
  const patches = drawings.flatMap(({strokes}) => strokes.flatMap(stroke => {
    if (stroke.progress >= 1 || stroke.progress <= 0) return [];
    const pose = value => markerPoses(renderToStaticMarkup(
      createElement('svg', null, createElement(SmoothMarkerPath.Provider, {value}, stroke.draw(stroke.progress)))));
    const old = pose(false), updated = pose(true);
    if (JSON.stringify(old) === JSON.stringify(updated)) return [];
    return [...old, ...updated].map(({x, y}) => {
      const px = scale * (x - camera.x), py = scale * (y - camera.y);
      const radius = 58 * scale + 10;
      return [Math.max(0, Math.floor((px - radius) / 2) * 2),
        Math.max(0, Math.floor((py - radius) / 2) * 2),
        Math.min(1920, Math.ceil((px + radius) / 2) * 2),
        Math.min(976, Math.ceil((py + radius) / 2) * 2)];
    }).filter(([left, top, right, bottom]) => right > left && bottom > top);
  }));
  if (caption && !cues.some(({start, end}) => start <= frame && frame < end)) patches.push([60, 976, 1860, 1040]);
  return patches;
});
console.log(JSON.stringify(regions));
