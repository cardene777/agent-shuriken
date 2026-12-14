import story from '../story.json';
import {createWholeSheet, type Scene} from './videos/whiteboard/board/WholeSample';
import type {Source} from './videos/whiteboard/board/sourceCards';

export {FPS} from './videos/whiteboard/board/WholeSample';
export const boards = (story.chapters as (typeof story.chapters[number] & {sources?: Source[]})[])
  .map(chapter => createWholeSheet(chapter.id, chapter.title, chapter.scenes as Scene[],
    chapter.sources, 'lang' in story && story.lang === 'ja' ? 'ja' : 'en'));
