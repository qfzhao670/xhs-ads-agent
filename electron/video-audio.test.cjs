const test = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { sanitizeAudio, audibleRanges, musicFilter } = require('./video-audio.cjs')

test('audio edits stay within file and timeline bounds; old mixes keep their options', () => {
  const [clip] = sanitizeAudio([{ path: '/test.wav', sourceDuration: 10, start: 5, trimStart: 8, duration: 30, fadeIn: 4, fadeOut: 4, volume: Infinity }], 12)
  assert.equal(clip.duration, 2)
  assert.equal(clip.fadeIn, 1)
  assert.equal(clip.fadeOut, 1)
  assert.equal(clip.volume, 0)
  assert.equal(clip.ducking, false)
  assert.equal(sanitizeAudio([{ ...clip, loop: true, duration: 30 }], 12)[0].duration, 7)
  assert.deepEqual(sanitizeAudio([{ ...clip, start: 12 }], 12), [])
  assert.deepEqual(sanitizeAudio([clip], 0), [])
})

test('ducking follows kept original audio, overlapping transitions, and source availability', () => {
  const project = { audioMode: 'mute', sources: [{ id: 'a', hasAudio: true }, { id: 'b', hasAudio: false }], shots: [
    { sourceId: 'a', start: 0, end: 3 },
    { sourceId: 'a', start: 0, end: 3, sourceMuted: false },
    { sourceId: 'a', start: 0, end: 3, sourceMuted: false },
    { sourceId: 'b', start: 0, end: 3, sourceMuted: false },
    { sourceId: 'a', start: 0, end: 3, sourceMuted: false, sourceVolume: 0 },
  ] }
  assert.deepEqual(audibleRanges(project, () => 'fade', () => .4), [{ start: 2.6, end: 8.2 }])
})

function render(clip, ranges, sourceDuration = 8, total = 8) {
  const filter = musicFilter(clip, 0, 'out', total, ranges, sourceDuration)
  const result = spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', `sine=frequency=660:sample_rate=48000:duration=${sourceDuration}`, '-filter_complex', filter, '-map', '[out]', '-f', 'f32le', '-ac', '1', '-'], { maxBuffer: 8_000_000 })
  assert.equal(result.status, 0, result.stderr.toString())
  return result.stdout
}
function rms(buffer, start, duration = .2) {
  const lo = Math.round(start * 48000), hi = Math.min(buffer.length / 4, Math.round((start + duration) * 48000))
  let sum = 0
  for (let i = lo; i < hi; i++) sum += buffer.readFloatLE(i * 4) ** 2
  return Math.sqrt(sum / (hi - lo))
}
const clip = { name: 'test', start: 0, trimStart: 0, duration: 8, volume: .5, ducking: true, duckVolume: .25, fadeIn: 0, fadeOut: 0 }

test('rendered music lowers only across original sound and recovers smoothly', t => {
  if (spawnSync('ffmpeg', ['-version']).status !== 0) return t.skip('ffmpeg unavailable')
  const output = render(clip, [{ start: 2, end: 4 }])
  const normal = rms(output, 1)
  assert.ok(Math.abs(rms(output, 3) / normal - .25) < .02)
  assert.ok(Math.abs(rms(output, 6) / normal - 1) < .02)
  assert.ok(rms(output, 4.1) > rms(output, 3) && rms(output, 4.1) < normal)
  const disabled = render({ ...clip, ducking: false }, [{ start: 2, end: 4 }])
  assert.ok(Math.abs(rms(disabled, 3) / normal - 1) < .02)
  const delayed = render({ ...clip, start: 1, duration: 7 }, [{ start: 2, end: 4 }])
  assert.equal(rms(delayed, .2), 0)
  assert.ok(Math.abs(rms(delayed, 3) / normal - .25) < .02, 'duck times must remain on video timeline after delay')
})

test('looping a trimmed source covers the requested duration with fades at outer edges', t => {
  if (spawnSync('ffmpeg', ['-version']).status !== 0) return t.skip('ffmpeg unavailable')
  const output = render({ ...clip, loop: true, trimStart: .5, fadeIn: .5, fadeOut: 1 }, [], 2)
  assert.ok(Math.abs(output.length / 4 / 48000 - 8) < .01)
  assert.ok(rms(output, 6.2) > .04, 'music continues beyond the original file')
  assert.ok(rms(output, 0, .1) < rms(output, 1) * .3)
  assert.ok(rms(output, 7.9, .09) < rms(output, 6) * .2)
  assert.throws(() => musicFilter({ ...clip, trimStart: 10 }, 0, 'out', 8, [], 2), /截取起点/)
})
