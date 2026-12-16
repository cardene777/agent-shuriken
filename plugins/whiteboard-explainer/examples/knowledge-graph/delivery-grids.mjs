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
for (const name of ['ch1', 'ch1-male', 'ch2', 'ch2-male']) {
  const file = join(dir, 'video', name + '.mp4');
  const {fps, storyboard} = JSON.parse(await readFile(file + '.narration.json', 'utf8'));
  picture(file, name + '-first-20s.png', `not(mod(n\\,${fps}))*lt(n\\,${fps * 20})`, 20);
  if (storyboard) {
    const frames = storyboard.wipes.map(({sample}) => `eq(n\\,${sample})`).join('+');
    picture(file, name + '-eraser-grid.png', frames, storyboard.wipes.length);
  }
}
