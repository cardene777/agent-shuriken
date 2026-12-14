import story from '../story.json';
import {createWholeSheet, type Scene} from './videos/whiteboard/board/WholeSample';

export {FPS} from './videos/whiteboard/board/WholeSample';
export const boards = story.chapters.map(chapter => createWholeSheet(chapter.id, chapter.title, chapter.scenes as Scene[]));
