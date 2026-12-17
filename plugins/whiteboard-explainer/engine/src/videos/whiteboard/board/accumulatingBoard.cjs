const WIDTH = 1920, HEIGHT = 1080;
const STATES = ['read', 'pan', 'return', 'compare', 'overview'];
const inside = (camera, point) => point.x >= camera.x && point.y >= camera.y &&
  point.x <= camera.x + camera.width && point.y <= camera.y + camera.height;
const readingCamera = ({x, y}) => ({x, y, width: WIDTH, height: HEIGHT});
const boundsCamera = (areas, pad = 30) => {
  const left = Math.min(...areas.map(a => a.x)), right = Math.max(...areas.map(a => a.x + a.width));
  const top = Math.min(...areas.map(a => a.y)), bottom = Math.max(...areas.map(a => a.y + a.height));
  const width = Math.max(right - left + 2 * pad, (bottom - top + 2 * pad) * WIDTH / HEIGHT);
  const height = width * HEIGHT / WIDTH;
  return {x: (left + right - width) / 2, y: (top + bottom - height) / 2, width, height};
};

function planBoard(areas, ink, cues) {
  const used = new Set();
  const active = new Set();
  const seen = new Set();
  return cues.map((cue, i) => {
    if (!STATES.includes(cue.mode) || !areas[cue.area]) throw new Error('Unknown board destination: ' + cue.id);
    const compare = cue.mode === 'compare', overview = cue.mode === 'overview';
    if (compare && (new Set(cue.compare).size !== 2 || !cue.compare.includes(cue.area) ||
        cue.compare.some(id => !seen.has(id)) || !cue.evidence || !cue.text.includes(cue.evidence))) {
      throw new Error('A comparison must reference two previously drawn areas and its caption: ' + cue.id);
    }
    if (overview && i !== cues.length - 1) throw new Error('Whole board is reserved for the ending');
    if (cue.mode === 'return' && (!seen.has(cue.area) || !cue.reuse?.length)) throw new Error('A return must reuse existing ink');
    if (cue.mode === 'pan' && seen.has(cue.area)) throw new Error('Use a return when revisiting an area');
    if (cue.mode === 'pan' && i) {
      const prior = areas[cues[i - 1].area], next = areas[cue.area];
      if (Math.abs(prior.x - next.x) > WIDTH * 1.36 || Math.abs(prior.y - next.y) > HEIGHT * 1.12) {
        throw new Error('New drawing must be in adjacent free space: ' + cue.id);
      }
    }
    const camera = overview ? boundsCamera(cue.extent ? [cue.extent] : Object.values(areas).map(readingCamera), 86) :
      compare ? boundsCamera(cue.extent ? [cue.extent] : cue.compare.map(id => ({x: areas[id].x + 190, y: areas[id].y + 110,
        width: 1500, height: 845})), 50) : readingCamera(cue.focus ?? areas[cue.area]);
    for (const key of cue.reuse ?? []) {
      if (!active.has(key) || !inside(camera, ink[key].anchor)) throw new Error('Reused ink must already exist in the view: ' + key);
    }
    const before = [...active];
    for (const key of cue.erase ?? []) {
      if (!active.has(key) || !ink[key].discardable) throw new Error('Only discarded ink can be erased: ' + key);
      active.delete(key);
    }
    for (const key of cue.add ?? []) {
      if (!ink[key] || used.has(key) || ink[key].frame || !inside(camera, ink[key].anchor)) {
        throw new Error('Ink must be uniquely written on the board with no view frame: ' + key);
      }
      used.add(key);
      active.add(key);
    }
    seen.add(cue.area);
    return {...cue, camera, before, active: [...active]};
  });
}

function previewFrames(stops, penFrames, limit) {
  const frames = [];
  for (const [i, stop] of stops.slice(0, limit).entries()) {
    const previous = stops[i - 1]?.camera;
    const moving = previous && Object.keys(previous).some(k => previous[k] !== stop.camera[k]);
    const width = previous?.width ?? stop.camera.width;
    const move = moving ? Math.min(13, Math.max(11,
      Math.ceil(Math.hypot(previous.x - stop.camera.x, previous.y - stop.camera.y) / 94))) : 0;
    for (let tick = 1; tick <= move; tick++) {
      const t = tick / move, ease = t * t * (3 - 2 * t);
      const camera = Object.fromEntries(Object.keys(previous).map(key => [key, previous[key] + (stop.camera[key] - previous[key]) * ease]));
      frames.push({i, camera, progress: 0, moving: true});
    }
    if (stop.erase?.length) for (let j = 1; j <= 14; j++) frames.push({i, camera: stop.camera, progress: 0, erase: j / 14});
    const draw = Math.max(1, penFrames(stop, width));
    for (let j = 1; j <= draw; j++) frames.push({i, camera: stop.camera, progress: j / draw});
    for (let j = 0; j < 13; j++) frames.push({i, camera: stop.camera, progress: 1});
  }
  return frames;
}

function fitRest(camera, art, bounds, comparison = false) {
  const w = bounds.right - bounds.left, h = bounds.bottom - bounds.top;
  const min = Math.max(.603 * art.width / w, .505 * art.height / h);
  const max = comparison ? Math.min(.989 * art.width / w, .90 * art.height / h)
    : Math.min(.795 * art.width / w, .795 * art.height / h);
  const factor = min <= max ? Math.max(min, Math.min(1, max)) : max;
  const map = camera.width / WIDTH;
  const width = camera.width / factor;
  const scale = width / WIDTH;
  return {width, height: width * HEIGHT / WIDTH,
    x: camera.x + ((bounds.left + bounds.right) / 2) * map - (art.x + art.width / 2) * scale,
    y: camera.y + ((bounds.top + bounds.bottom) / 2) * map - (art.y + art.height / 2) * scale};
}

module.exports = {planBoard, previewFrames, fitRest};
