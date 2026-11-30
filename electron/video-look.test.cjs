const test = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { normalizeLook, lookFilter, transitionAccents } = require('./video-look.cjs')
const { normalizePlan, applyPlan } = require('./video-polish.cjs')
const fixture = () => ({ version: 1, shots: Array.from({ length: 4 }, (_, index) => ({ id: String(index), start: 0, end: 4, transition: 'none' })), visualOverlays: [], audioClips: [] })
test('visual plans bound model output, reject unknown shots and handle missing fields', () => {
  const p = fixture()
  const look = normalizeLook({ palette: 'evil', shots: [null, { shotId: 'unknown' }, { shotId: '1', exposure: 90, warmth: -5, focusX: 'nan', motion: 'bad;filter' }, { shotId: '1' }] }, p, 'invalid')
  assert.equal(look.shots.length, 1); assert.equal(look.theme, 'kinetic'); assert.equal(look.palette, 'cool')
  assert.deepEqual([look.shots[0].exposure, look.shots[0].warmth, look.shots[0].focusX, look.shots[0].motion], [.035, -.025, .5, 'none'])
  assert.deepEqual(normalizeLook(null, p).shots, [])
})
test('poster typography, avoids authored captions, and stays editable across repeated polish', () => {
  const p = fixture()
  const plan = normalizePlan({ title: '科技模型研学', style: 'editorial', look: { shots: p.shots.map(shot => ({ shotId: shot.id, label: '模型陈列' })) } }, p)
  const first = applyPlan(p, plan)
  assert.equal(first.visualOverlays[0].end, 2)
  assert.equal(first.visualOverlays[0].position, 'center')
  assert.equal(first.visualOverlays.filter(item => item.variant === 'label').length, 3)
  assert.equal(first.visualOverlays.at(-1).variant, 'outro')
  assert.deepEqual(applyPlan(first, plan).visualOverlays, first.visualOverlays)
  const occupied = applyPlan({ ...p, visualOverlays: [{ id: 'manual', type: 'text', text: '字幕', start: 2, end: 16 }] }, plan)
  assert.equal(occupied.visualOverlays.filter(item => item.variant).length, 0)

})
test('locked shots preserve their picture, all motion modes render at the intended duration', t => {
  if (spawnSync('ffmpeg', ['-version']).status !== 0) return t.skip('ffmpeg unavailable')
  const p = fixture(), shot = p.shots[0]
  for (const motion of ['none', 'push', 'pull', 'left', 'right', 'punch']) {
    p.polish = { look: normalizeLook({ palette: 'cool', shots: [{ shotId: shot.id, motion }] }, p) }
    assert.equal(lookFilter(p, { ...shot, locked: true }, 160, 90), '')
    const result = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=0x234567:s=160x90:r=30:d=4,drawgrid=width=20:height=20:thickness=2:color=white', '-vf', lookFilter(p, shot, 160, 90), '-f', 'framemd5', '-'], { encoding: 'utf8' })
    assert.equal(result.status, 0, `${motion}: ${result.stderr}`)
    const frames = result.stdout.split('\n').filter(line => line.startsWith('0,'))
    assert.equal(frames.length, 120, 'motion must retain four seconds at 30 fps')
    const hashes = frames.map(line => line.split(',').at(-1).trim())
    if (motion === 'none') assert.equal(hashes[0], hashes.at(-1))
    else assert.notEqual(hashes[0], hashes.at(-1), 'virtual camera must change the framing')
  }
})

test('transition accents follow edited shot boundaries, avoid locked shots and authored text', () => {
  const p = fixture(); p.polish = { look: normalizeLook({}, p) }
  const effects = transitionAccents(p)
  assert.deepEqual(effects.map(item => item.at), [4, 8, 12])
  p.shots[0].end = 3
  assert.deepEqual(transitionAccents(p).map(item => item.at), [3, 7, 11])
  p.shots[1].locked = true
  assert.deepEqual(transitionAccents(p).map(item => item.at), [11])
  p.visualOverlays = [{ id: 'manual', start: 10, end: 12 }]
  assert.deepEqual(transitionAccents(p), [])
})
