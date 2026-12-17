import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const args = process.argv.slice(2);
const chapterOneScreenshotsOnly = args.includes('--chapter-one-screenshots-only');
const authored = args.find(arg => arg.startsWith('--chapter='))?.slice('--chapter='.length);
const [project, reviewPath] = args.filter(arg => arg !== '--chapter-one-screenshots-only' &&
  !arg.startsWith('--chapter=')).map(path => resolve(path));
if (!project || !reviewPath) throw new Error('Pass the scaffolded project and review directory');
process.chdir(project);
const require = createRequire(join(project, 'package.json'));
const browser = await require('@remotion/renderer').openBrowser('chrome', {
  browserExecutable: process.env.WHITEBOARD_CHROME || null,
});
try {
  const page = (await browser.pages())[0] ?? await browser.newPage({
    context: {}, logLevel: 'error', indent: false, pageIndex: 0, onBrowserLog: null, onLog: () => {},
  });
  await page.setViewport({width: 1280, height: 800, deviceScaleFactor: 1});
  const url = pathToFileURL(join(reviewPath, 'index.html')).href;
  if (authored) {
    await page.goto({url, timeout: 15000});
    const start = await page.evaluate(chapter => {
      const picker = document.querySelector('#chapter');
      picker.querySelector('summary').click();
      picker.querySelector(`[data-chapter-option="${chapter}"]`).click();
      const panels = [...document.querySelectorAll('[data-chapter]:not([hidden])')];
      const menus = [...document.querySelectorAll('[data-toc-chapter]:not([hidden])')];
      const player = panels[0].querySelector('[data-player]');
      const video = player.querySelector('video');
      if (panels.length !== 1 || panels[0].dataset.chapter !== chapter || menus.length !== 1 ||
          menus[0].dataset.tocChapter !== chapter || player.querySelectorAll('video').length !== 1 ||
          player.querySelector('[data-voice]')) throw new Error('Expected one video in the visible chapter');
      const cues = JSON.parse(video.dataset.cues);
      const cue = cues[Math.floor(cues.length / 2)];
      video.muted = true;
      video.currentTime = cue.start + .12;
      player.scrollIntoView({block: 'center'});
      return cue.id;
    }, authored);
    const result = await page.evaluate(async ({chapter, cueId}) => {
      const player = document.querySelector(`[data-chapter="${chapter}"] [data-player]`);
      const track = player.querySelector('video');
      const cues = JSON.parse(track.dataset.cues);
      const cue = cues.find(cue => cue.id === cueId);
      for (let i = 0; i < 160 && (track.readyState < 2 || track.seeking || track.currentTime < cue.start ||
          track.currentTime >= cue.end); i++) await new Promise(resolve => setTimeout(resolve, 50));
      if (track.currentTime < cue.start || track.currentTime >= cue.end) throw new Error('Video seek missed its cue');
      const epoch = track.currentTime;
      const decoded = track.getVideoPlaybackQuality().totalVideoFrames;
      let presented = 0, callback;
      const count = () => {presented++; callback = track.requestVideoFrameCallback(count);};
      callback = track.requestVideoFrameCallback(count);
      try {
        await track.play();
        for (let i = 0; i < 80; i++) {
          const frames = track.getVideoPlaybackQuality().totalVideoFrames - decoded;
          if (track.currentTime > epoch + .15 && presented >= 2 && frames >= 2) {
            if (track.videoWidth !== 1920 || track.videoHeight !== 1080) throw new Error('Video dimensions differ');
            return {cueId, frames, presented, elapsed: track.currentTime - epoch};
          }
          await new Promise(resolve => setTimeout(resolve, 50));
        }
        throw new Error('Video failed to decode');
      } finally {
        track.cancelVideoFrameCallback(callback);
      }
    }, {chapter: authored, cueId: start});
    const {value: {data}} = await page._client().send('Page.captureScreenshot', {format: 'png'});
    await writeFile(join(reviewPath, 'ch3-player.png'), Buffer.from(data, 'base64'));
    console.log(JSON.stringify(result));
    process.exitCode = 0;
  } else {
  async function press(key, windowsVirtualKeyCode) {
    const event = {key, code: key, windowsVirtualKeyCode};
    await page._client().send('Input.dispatchKeyEvent', key === 'Enter'
      ? {...event, type: 'keyDown', text: '\r', unmodifiedText: '\r'}
      : {...event, type: 'rawKeyDown'});
    await page._client().send('Input.dispatchKeyEvent', {...event, type: 'keyUp'});
  }
  async function captureMenu(chapter, number) {
    const clip = await page.evaluate(({chapter, number}) => {
      const menu = document.querySelector('#toc');
      const visible = [...menu.querySelectorAll('[data-toc-chapter]:not([hidden])')];
      if (visible.length !== 1 || visible[0].dataset.tocChapter !== chapter ||
          !visible[0].querySelector('h2').textContent.startsWith(number + '. ')) {
        throw new Error('The menu must show the numbered current chapter only');
      }
      if (visible[0].querySelectorAll('a[aria-current="location"] .scene-marker').length !== 1) {
        throw new Error('The menu must indicate one current scene');
      }
      const {x, y, width, height} = menu.getBoundingClientRect();
      return {x: x + scrollX, y: y + scrollY, width, height, scale: 1};
    }, {chapter, number});
    const {value: {data}} = await page._client().send('Page.captureScreenshot', {format: 'png', clip});
    await writeFile(join(reviewPath, 'ch' + number + '-menu.png'), Buffer.from(data, 'base64'));
  }
  await page.goto({url: url + '#chapter-extract-with-rules', timeout: 15000});
  const played = await page.evaluate(async () => {
    const until = async (test, message) => {
      for (let i = 0; i < 160; i++) {
        if (test()) return;
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      throw new Error(message);
    };
    const players = [...document.querySelectorAll('[data-player]')];
    if (players.length < 2) throw new Error('Expected both chapter players');
    if (document.querySelectorAll('main > section[data-chapter]:not([hidden])').length !== 1 ||
        document.querySelector('#chapter-extract-with-rules').hidden) throw new Error('Only the linked chapter should be visible');
    for (const player of players) {
      const tracks = [...player.querySelectorAll('video')];
      if (tracks.length !== 1 || player.querySelector('[data-voice]')) throw new Error('Expected one video per chapter');
      await until(() => tracks[0].readyState >= 1, 'A review video could not be loaded');
    }
    const player = players[1];
    const active = () => player.querySelector('video');
    const stage = player.querySelector('.video-stage');
    const controls = player.querySelector('.playback');
    player.scrollIntoView({block: 'center'});
    for (const video of player.querySelectorAll('video')) video.muted = true;
    const cueId = 'bootstrap-patterns-caption-2';
    const cue = JSON.parse(active().dataset.cues).find(cue => cue.id === cueId);
    const bounds = stage.getBoundingClientRect(), bar = controls.getBoundingClientRect();
    if (bar.top < bounds.bottom - 1 || bar.bottom > innerHeight || bounds.top < 0) {
      throw new Error('The playing picture and controls must fit in separate rows at 1280 × 800');
    }
    active().currentTime = (cue.start + cue.end) / 2;
    await until(() => !active().seeking, 'The mid-chapter seek timed out');
    player.querySelector('[data-play]').click();
    await until(() => !active().paused, 'The female track did not play');
    return {cueId, time: active().currentTime, pictureBottom: bounds.bottom, controlsTop: bar.top};
  });
  async function screenshot(name) {
    const {value: {data}} = await page._client().send('Page.captureScreenshot', {format: 'png', captureBeyondViewport: false});
    await writeFile(join(reviewPath, name + '.png'), Buffer.from(data, 'base64'));
  }
  async function checkPlayback(chapter) {
    return page.evaluate(async ({chapter}) => {
      const track = document.querySelector(`#chapter-${chapter} [data-player] video`);
      const start = track.currentTime;
      const initial = track.getVideoPlaybackQuality().totalVideoFrames;
      let presentedFrames = 0;
      let callback;
      const count = () => {
        presentedFrames++;
        callback = track.requestVideoFrameCallback(count);
      };
      callback = track.requestVideoFrameCallback(count);
      try {
        for (let i = 0; i < 80; i++) {
          if (track.error) throw new Error(track.error.message);
          const decoded = track.getVideoPlaybackQuality().totalVideoFrames - initial;
          const elapsed = track.currentTime - start;
          if (elapsed >= .2 && decoded >= 2 && presentedFrames >= 2) {
            return {elapsed, decoded, presentedFrames, width: track.videoWidth, height: track.videoHeight};
          }
          await new Promise(resolve => setTimeout(resolve, 50));
        }
        throw new Error(chapter + ' did not advance and decode video frames');
      } finally {
        track.cancelVideoFrameCallback(callback);
      }
    }, {chapter});
  }
  const chapterTwoFemalePlayback = await checkPlayback('extract-with-rules');
  if (!chapterOneScreenshotsOnly) {
    assert.equal(await page.evaluate(() => document.querySelector('#toc a[aria-current="location"]:not([hidden])' +
      '[href="#scene-bootstrap-patterns"]')?.hash), '#scene-bootstrap-patterns');
    await screenshot('ch2-player-female');
    await page.evaluate(() => window.scrollTo(0, 0));
    await screenshot('review-ch2');
    await captureMenu('extract-with-rules', 2);
  }
  await page.goto({url: url + '#chapter-what-is-a-graph', timeout: 15000});
  const chapterOne = await page.evaluate(async () => {
    const player = document.querySelector('#chapter-what-is-a-graph [data-player]');
    const track = player.querySelector('video');
    const cues = JSON.parse(track.dataset.cues);
    const cue = cues[Math.floor(cues.length / 2)];
    player.scrollIntoView({block: 'center'});
    track.muted = true;
    track.currentTime = cue.start + .4 * (cue.end - cue.start);
    const picture = player.querySelector('.video-stage').getBoundingClientRect();
    const controls = player.querySelector('.playback').getBoundingClientRect();
    if (picture.top < 0 || controls.top < picture.bottom - 1 || controls.bottom > innerHeight) {
      throw new Error('Chapter 1 picture and controls do not fit in separate rows');
    }
    for (let i = 0; i < 160; i++) {
      if (track.error) throw Error('Chapter 1 video cannot be played: ' + track.error.message);
      if (track.readyState >= 2 && !track.seeking) {
        await track.play();
        return {cueId: cue.id, time: track.currentTime, pictureBottom: picture.bottom, controlsTop: controls.top};
      }
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw new Error('Chapter 1 mid-chapter seek timed out');
  });
  const chapterOneFemalePlayback = await checkPlayback('what-is-a-graph');
  await screenshot('ch1-player');
  await page.evaluate(() => window.scrollTo(0, 0));
  await screenshot('review-ch1');
  await captureMenu('what-is-a-graph', 1);
  const activeChapter = () => page.evaluate(() =>
    [...document.querySelectorAll('main > section[data-chapter]:not([hidden])')].map(section => section.dataset.chapter));
  const before = await activeChapter();
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    document.querySelector('#chapter summary').focus();
  });
  await press('ArrowDown', 40);
  assert.equal(await page.evaluate(() => document.querySelector('#chapter').open), true);
  await screenshot('review-chapter-popover');
  await press('Escape', 27);
  assert.equal(await page.evaluate(() => !document.querySelector('#chapter').open &&
    document.activeElement === document.querySelector('#chapter summary')), true);
  await press('ArrowDown', 40);
  await press('ArrowDown', 40);
  await press('Enter', 13);
  const picker = await activeChapter();
  const pageControls = await page.evaluate(() => {
    const menu = document.querySelector('#toc [data-toc-chapter]:not([hidden])');
    const link = menu.querySelector('a[href="#scene-bootstrap-patterns"]');
    const player = document.querySelector('main section:not([hidden]) [data-player]');
    const track = player.querySelector('video');
    const start = Number(link.dataset.start);
    link.click();
    document.querySelector('[data-language="en"]').click();
    const english = document.documentElement.lang === 'en' &&
      document.querySelector('[data-language="en"]').getAttribute('aria-pressed') === 'true' &&
      document.querySelector('#chapter summary').getAttribute('aria-label').startsWith('Chapter ');
    document.querySelector('[data-language="ja"]').click();
    return {chapter: menu.dataset.tocChapter, scene: menu.querySelector('[aria-current]').hash,
      sceneSeek: Math.abs(track.currentTime - start) < .2, english, language: document.documentElement.lang};
  });
  const paged = {before, picker, ...pageControls};
  assert.deepEqual(paged, {before: ['what-is-a-graph'], picker: ['extract-with-rules'], chapter: 'extract-with-rules',
    scene: '#scene-bootstrap-patterns', sceneSeek: true, english: true, language: 'ja'});
  await page.setViewport({width: 390, height: 844, deviceScaleFactor: 1});
  const mobile = await page.evaluate(() => {
    const toggle = document.querySelector('#toc-toggle');
    const menu = document.querySelector('#toc');
    const collapsed = getComputedStyle(menu).display === 'none';
    toggle.click();
    const expanded = getComputedStyle(menu).display !== 'none';
    toggle.click();
    return {collapsed, expanded,
      fits: document.documentElement.scrollWidth <= innerWidth};
  });
  assert.deepEqual(mobile, {collapsed: true, expanded: true, fits: true});
  let playerFrames = [];
  if (!chapterOneScreenshotsOnly) {
    await page.setViewport({width: 1280, height: 800, deviceScaleFactor: 1});
    const showPlayer = () => page.evaluate(() => window.scrollTo(0, 0));
    await page.evaluate(async cueId => {
      const player = document.querySelector('main section:not([hidden]) [data-player]');
      const video = player.querySelector('video');
      const cue = JSON.parse(video.dataset.cues).find(item => item.id === cueId);
      video.pause();
      const at = cue.start + .65 * (cue.end - cue.start);
      if (Math.abs(video.currentTime - at) > .01) await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Player screenshot seek timed out')), 5000);
        video.addEventListener('seeked', () => { clearTimeout(timeout); resolve(); }, {once: true});
        video.currentTime = at;
      });
    }, played.cueId);
    await showPlayer();
    await page.evaluate(() => document.querySelector('main section:not([hidden]) [data-speed] summary').focus());
    await press('ArrowDown', 40);
    assert.equal(await page.evaluate(() => document.querySelector('main section:not([hidden]) [data-speed]').open), true);
    await screenshot('player-speed-popover');
    await press('Escape', 27);
    assert.equal(await page.evaluate(() => {
      const speed = document.querySelector('main section:not([hidden]) [data-speed]');
      return !speed.open && document.activeElement === speed.querySelector('summary');
    }), true);
    await press('ArrowDown', 40);
    await press('ArrowDown', 40);
    await press('Enter', 13);
    assert.deepEqual(await page.evaluate(() => {
      const player = document.querySelector('main section:not([hidden]) [data-player]');
      const video = player.querySelector('video');
      return [video.playbackRate, player.querySelector('[data-rate][aria-pressed="true"]').textContent,
        player.querySelector('[data-speed]').open];
    }), [1.25, '1.25×', false]);
    for (const [width, height] of [[1280, 800], [1440, 900], [1920, 1080], [390, 844]]) {
      await page.setViewport({width, height, deviceScaleFactor: 1});
      await showPlayer();
      const frame = await page.evaluate(() => {
        const player = document.querySelector('main section:not([hidden]) [data-player]');
        const stage = player.querySelector('.video-stage');
        const track = player.querySelector('video');
        const controls = player.querySelector('.playback');
        const box = player.getBoundingClientRect(), picture = stage.getBoundingClientRect();
        const video = track.getBoundingClientRect(), bar = controls.getBoundingClientRect();
        const outer = getComputedStyle(player), top = getComputedStyle(stage), bottom = getComputedStyle(controls);
        const radii = [outer.borderTopLeftRadius, outer.borderTopRightRadius,
          outer.borderBottomLeftRadius, outer.borderBottomRightRadius];
        const near = (a, b) => Math.abs(a - b) < 1;
        return {width: innerWidth, inside: box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight,
          border: outer.borderLeftWidth === outer.borderRightWidth && parseFloat(outer.borderLeftWidth) > 0 &&
            near(picture.left - box.left, box.right - picture.right),
          corners: parseFloat(radii[0]) > 0 && radii.every(radius => radius === radii[0]) &&
            parseFloat(top.borderTopLeftRadius) > 0 && top.borderTopLeftRadius === top.borderTopRightRadius &&
            parseFloat(bottom.borderBottomLeftRadius) > 0 && bottom.borderBottomLeftRadius === bottom.borderBottomRightRadius,
          playerFit: near(video.left, picture.left) && near(video.right, picture.right) &&
            near(picture.height * 16 / 9, picture.width) && near(picture.bottom, bar.top)};
      });
      assert.deepEqual(frame, {width, inside: true, border: true, corners: true, playerFit: true});
      playerFrames.push(frame);
      await screenshot('player-' + width);
    }
    assert.equal(await page.evaluate(async () => {
      const speed = document.querySelector('main section:not([hidden]) [data-speed]');
      speed.open = true;
      await new Promise(resolve => requestAnimationFrame(resolve));
      const menu = speed.querySelector('.speed-options').getBoundingClientRect();
      return menu.left >= 0 && menu.right <= innerWidth && menu.top >= 0;
    }), true);
  }
  console.log(JSON.stringify({played, chapterOne, chapterOneFemalePlayback, chapterTwoFemalePlayback, paged, mobile, playerFrames}));
  }
} finally {
  await browser.close({silent: true});
}
