import story from '../story.json';
import {boards, FPS} from './boards';
import {withVideoTitles} from './videos/whiteboard/board/videoTitles';

export const videoBoards = story.chapters.map((chapter, index) => {
  const sheet = boards.find(board => board.id === chapter.id);
  if (!sheet) throw new Error('Missing board for chapter ' + chapter.id);
  return withVideoTitles(sheet, chapter, index + 1, FPS, 'lang' in story ? String(story.lang) : undefined);
});
