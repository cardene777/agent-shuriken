import type {BoardRect} from './timeline';
import {width, height} from './presentation-layout.json';

export const videoFrame = {width, height};
const pageInset = .025;
const maxEdgeMargin = .05;

export function pageSize(scale = 1) {
  return {width: videoFrame.width * scale, height: videoFrame.height * scale};
}

export function singlePageCamera(page: BoardRect): BoardRect {
  const scale = Math.max(page.width / videoFrame.width, page.height / videoFrame.height) / (1 - 2 * pageInset);
  const {width, height} = pageSize(scale);
  return {x: page.x + (page.width - width) / 2, y: page.y + (page.height - height) / 2, width, height};
}

export function pageFrameProblems(id: string, page: BoardRect, camera: BoardRect): string[] {
  const {width, height} = videoFrame;
  const aspectError = Math.abs((page.width / page.height) / (width / height) - 1);
  if (!Number.isFinite(aspectError) || aspectError > .02 || page.width <= 0 || page.height <= 0) {
    return [`${id}: page is ${page.width}×${page.height}; expected ${width}:${height} within 2%`];
  }
  const scale = camera.width / width;
  const left = (page.x - camera.x) / scale;
  const top = (page.y - camera.y) / scale;
  const right = width - left - page.width / scale;
  const bottom = height - top - page.height / scale;
  const outside = (margin: number, length: number) => !Number.isFinite(margin) || margin < -0.01 || margin > length * maxEdgeMargin;
  const issues: string[] = [];
  if ([left, right].some(margin => outside(margin, width))) {
    issues.push(`${id}: resting single-page view must fill the video width within a 5% margin per edge`);
  }
  if ([top, bottom].some(margin => outside(margin, height))) {
    issues.push(`${id}: resting single-page view must fill the video height within a 5% margin per edge`);
  }
  return issues;
}
