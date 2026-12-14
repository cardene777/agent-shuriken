import story from '../story.json';
import {iconStrokes} from './videos/whiteboard/board/icons';
import {heading, SMALL, smallSlide} from './videos/whiteboard/board/boardParts';
import {colors} from './videos/whiteboard/board/boardKit';
import {createBoardTimeline} from './videos/whiteboard/board/timeline';
import {icon, label, type Stroke} from './videos/whiteboard/part1/chapterCore';

export const FPS = 30;

export const boards = story.chapters.flatMap(chapter => chapter.scenes.map(scene => {
  const ink: Record<string, Stroke[]> = {[scene.id]: heading(scene.id, scene.title)};
  const slides = scene.captions.map((caption, index) => {
    const id = scene.id + '-caption-' + (index + 1);
    const iconName = caption.icon as keyof typeof iconStrokes;
    if (!Object.hasOwn(iconStrokes, iconName)) throw new Error('Unknown board icon: ' + caption.icon);
    ink[id] = [
      icon(id + '-icon', iconName, 960, 504, 138, colors.teal),
      label(id + '-label', caption.label, 960, 652, 58, colors.ink),
    ];
    return smallSlide(id, caption.text, scene.id, [[[id], 1.2]], {
      hold: 2.5,
      keep: index === scene.captions.length - 1,
    });
  });
  return {id: scene.id, ink, timeline: createBoardTimeline(slides, FPS, SMALL)};
}));
