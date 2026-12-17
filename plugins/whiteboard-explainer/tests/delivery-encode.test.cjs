const assert = require('node:assert/strict');
const {mkdtempSync, rmSync, writeFileSync} = require('node:fs');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const test = require('node:test');
const {deliveryProblems, hasFastStart} = require('../engine/scripts/check-delivery-encode.cjs');

test('browser delivery rejects unsupported encodes and excessive file sizes', () => {
  const evidence = {video: {codec_name: 'h264', profile: 'High', pix_fmt: 'yuv420p'},
    audio: [{codec_name: 'aac'}], requireAudio: true, seconds: 120, bytes: 15_000_000, fastStart: true};
  assert.deepEqual(deliveryProblems(evidence), []);
  for (const profile of ['Main', 'Constrained Baseline']) {
    assert.deepEqual(deliveryProblems({...evidence, video: {...evidence.video, profile}}), []);
  }
  for (const video of [
    {...evidence.video, codec_name: 'hevc'},
    {...evidence.video, profile: 'High 4:4:4 Predictive'},
    {...evidence.video, pix_fmt: 'yuvj420p'},
  ]) {
    assert.match(deliveryProblems({...evidence, video})[0], /Browser playback/);
  }
  assert.match(deliveryProblems({...evidence, audio: []})[0], /AAC/);
  assert.match(deliveryProblems({...evidence, bytes: 120_000_000})[0], /duration-based/);
});

test('fast start requires a valid moov header before any media payload', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'whiteboard-mp4-'));
  const file = join(scratch, 'atoms.mp4');
  const atom = (type, bytes = 8) => {
    const block = Buffer.alloc(bytes);
    block.writeUInt32BE(bytes);
    block.write(type, 4, 'ascii');
    return block;
  };
  const ftyp = atom('ftyp'), moov = atom('moov'), mdat = atom('mdat', 16);
  try {
    writeFileSync(file, Buffer.concat([ftyp, moov, mdat]));
    assert.ok(hasFastStart(file));
    for (const order of [[ftyp, mdat, moov], [ftyp, atom('free', 66000), moov, mdat], [ftyp, moov]]) {
      writeFileSync(file, Buffer.concat(order));
      assert.ok(!hasFastStart(file));
    }
  } finally {
    rmSync(scratch, {recursive: true, force: true});
  }
});
