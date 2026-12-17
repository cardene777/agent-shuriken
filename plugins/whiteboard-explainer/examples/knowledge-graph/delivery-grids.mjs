import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';

const dir = resolve(process.argv[2]);
const picture = (file, name, selection, count) => {
  const columns = 5, rows = Math.ceil(count / columns);
  execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-i', file,
    '-vf', `select=${selection},scale=320:180,tile=${columns}x${rows}:padding=4:margin=4:color=white`,
    '-frames:v', '1', join(dir, 'review', name)], {stdio: 'inherit'});
};
const names = process.argv.slice(3);
for (const name of names.length ? names : ['ch1', 'ch1-male', 'ch2', 'ch2-male']) {
  if (!/^ch\d+(?:-male)?$/.test(name)) throw new Error('Invalid video filename: ' + name);
  const file = join(dir, 'video', name + '.mp4');
  const {fps, storyboard, retainedBoard} = JSON.parse(await readFile(file + '.narration.json', 'utf8'));
  picture(file, name + '-first-20s.png', `not(mod(n\\,${fps}))*lt(n\\,${fps * 20})`, 20);
  if (storyboard) {
    const frames = storyboard.wipes.map(({sample}) => `eq(n\\,${sample})`).join('+');
    picture(file, name + '-eraser-grid.png', frames, storyboard.wipes.length);
    if (names.length) {
      const rests = storyboard.views.map(({checkpoint}) => `eq(n\\,${checkpoint})`).join('+');
      picture(file, name + '-rest-grid.png', rests, storyboard.views.length);
    }
  }
  if (retainedBoard) {
    const {views, wipes} = retainedBoard;
    const at = frames => frames.map(sample => `eq(n\\,${sample})`).join('+');
    picture(file, name + '-rest-grid.png', at(views.map(view => view.rest)), views.length);
    if (wipes.length) picture(file, name + '-eraser-grid.png', at(wipes.map(wipe => Math.floor((wipe.start + wipe.end) / 2))), wipes.length);
    const pans = views.filter(view => view.motionFrames).map(view => view.start + Math.floor(view.motionFrames / 2));
    if (pans.length) picture(file, name + '-pan-grid.png', at(pans), pans.length);
  }
}
