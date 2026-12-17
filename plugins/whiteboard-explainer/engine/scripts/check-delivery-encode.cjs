const {execFileSync} = require('node:child_process');
const {closeSync, fstatSync, openSync, readSync} = require('node:fs');

const browserProfiles = new Set(['High', 'Main', 'Constrained Baseline']);
const maxSize = seconds => 2_000_000 + Math.ceil(seconds * 800_000);

function hasFastStart(file) {
  const handle = openSync(file, 'r');
  try {
    const length = fstatSync(handle).size;
    const header = Buffer.alloc(16);
    let moov = false, offset = 0;
    while (offset + 8 <= length) {
      if (readSync(handle, header, 0, 8, offset) !== 8) return false;
      const size = header.readUInt32BE(0), type = header.toString('ascii', 4, 8);
      let span = size || length - offset;
      if (size === 1) {
        if (readSync(handle, header, 8, 8, offset + 8) !== 8) return false;
        span = Number(header.readBigUInt64BE(8));
      }
      if (!Number.isSafeInteger(span) || span < (size === 1 ? 16 : 8) || span > length - offset) return false;
      if (type === 'mdat') return moov;
      if (type === 'moov') moov = offset < 65536;
      offset += span;
    }
    return false;
  } finally {
    closeSync(handle);
  }
}

function deliveryProblems({video, audio, requireAudio, seconds, bytes, fastStart}) {
  const problems = [];
  if (video?.codec_name !== 'h264' || !browserProfiles.has(video.profile) || video.pix_fmt !== 'yuv420p') {
    problems.push('Browser playback needs H.264 High, Main or Constrained Baseline with yuv420p');
  }
  if ((requireAudio || audio.length) && (!audio.length || audio.some(stream => stream.codec_name !== 'aac'))) {
    problems.push('Delivered audio must be AAC');
  }
  if (!fastStart) problems.push('MP4 must put the moov atom before media data near the start');
  if (!Number.isFinite(seconds) || seconds <= 0 || !Number.isFinite(bytes) || bytes <= 0 || bytes > maxSize(seconds)) {
    problems.push('MP4 size is outside the duration-based delivery limit');
  }
  return problems;
}

function checkDeliveryEncode(file, {requireAudio = true} = {}) {
  const {streams, format} = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries',
    'stream=codec_type,codec_name,profile,pix_fmt:format=size,duration', '-of', 'json', file], {encoding: 'utf8'}));
  const evidence = {video: streams.find(stream => stream.codec_type === 'video'),
    audio: streams.filter(stream => stream.codec_type === 'audio'), requireAudio,
    seconds: Number(format.duration), bytes: Number(format.size), fastStart: hasFastStart(file)};
  const problems = deliveryProblems(evidence);
  if (problems.length) throw new Error(file + ': ' + problems.join('\n'));
  return evidence;
}

module.exports = {checkDeliveryEncode, deliveryProblems, hasFastStart};
