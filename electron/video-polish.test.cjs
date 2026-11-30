const test = require('node:test')
const assert = require('node:assert/strict')
const { normalizePlan, applyPlan, titleDuration } = require('./video-polish.cjs')
const project = () => ({ shots: [{ id: 'a', start: 0, end: 4 }, { id: 'b', start: 4, end: 8 }], visualOverlays: [], audioClips: [], version: 2, motionTransitions: true })
test('polish validates model fields without silently dropping the title', () => {
  const p = project(), plan = normalizePlan({ title: '<春>日自然里行走很长很长', style: 'script', position: 'outside', transitions: [null, { effect: 'evil', shotId: 'b' }] }, p)
  assert.equal([...plan.title].length, 8); assert.equal(plan.style, 'kinetic'); assert.equal(plan.position, 'center'); assert.equal(plan.duration, 2); assert.equal(plan.transitions[0].effect, 'none')
  assert.equal(plan.enabled, true); assert.equal(plan.openingShotId, 'a')
  assert.throws(() => normalizePlan({}, p), /标题/)
})
test('polish preserves authored and locked timelines', () => {
  const p = project(), plan = normalizePlan({ title: '春日同行', openingShotId: 'b' }, p)
  assert.equal(applyPlan(p, plan).shots[0].id, 'b'); assert.equal(p.shots[0].id, 'a')
  for (const changes of [{ editProtected: true }, { visualOverlays: [{ id: 'text' }] }, { audioClips: [{ id: 'audio' }] }, { shots: [{ ...p.shots[0], locked: true }, p.shots[1]] }]) {
    const authored = { ...p, ...changes }; assert.deepEqual(applyPlan(authored, plan).shots, authored.shots)
  }
})
test('existing text, missing or invalid opening IDs and short first shots still render an intro', () => {
  const p = project(); p.shots[0].end = .7
  for (const openingShotId of [undefined, 'nonexistent', 'a']) {
    const plan = normalizePlan({ title: '春日同行', existingTitle: true, openingShotId }, p)
    const result = applyPlan(p, plan)
    assert.equal(result.polish.title.enabled, true); assert.equal(result.shots[0].end, .7)
    assert.equal(result.polish.title.duration, 2)
  }
})
test('very short projects fit title duration including overlaps', () => {
  const p = project(); p.shots = [{ id: 'a', start: 0, end: .3 }, { id: 'b', start: 0, end: .3, transition: 'fade' }]
  assert.ok(Math.abs(titleDuration(p) - .5) < .0001)
  assert.equal(applyPlan(p, normalizePlan({ title: '春日同行' }, p)).polish.title.enabled, true)
})
test('legacy generated music is removed without touching original audio or authored tracks', () => {
  const p = { ...project(), audioMode: 'keep', audioClips: [{ id: 'polish-score' }, { id: 'manual' }] }
  const result = applyPlan(p, normalizePlan({ title: '春日同行' }, p))
  assert.deepEqual(result.audioClips, [{ id: 'manual' }]); assert.equal(result.audioMode, 'keep'); assert.equal(p.audioClips.length, 2)
})
test('polish adds a real title clip and repeated polish replaces it without duplicating', () => {
  const p = project(), plan = normalizePlan({ title: '春日同行', subtitle: '一起出发', style: 'brush' }, p)
  const first = applyPlan(p, plan)
  assert.deepEqual(first.visualOverlays[0], { id:'polish-title', type:'title', text:plan.title, subtitle:plan.subtitle, style:plan.style, position:plan.position, accent:plan.accent, start:0, end:first.polish.title.duration })
  const second = applyPlan(first, plan)
  assert.equal(second.visualOverlays.filter(item => item.id === 'polish-title').length, 1)
  assert.equal(second.polish.titleTrackVersion, 1)
})
test('legacy titles migrate once, preserve captions, and respect later edits or deletion', () => {
  const { migrateTitleTrack, syncTitleMetadata } = require('./video-polish.cjs')
  const p = project(); p.polish = { title:normalizePlan({ title:'旧片头' }, p) }; p.visualOverlays = [{ id:'caption', type:'text', text:'原字幕', start:0, end:2 }]
  migrateTitleTrack(p); migrateTitleTrack(p)
  assert.equal(p.visualOverlays.length, 2)
  Object.assign(p.visualOverlays[0], { text:'新片头', subtitle:'新副标题', style:'city', start:1, end:3 })
  syncTitleMetadata(p)
  assert.equal(p.polish.title.title, '新片头'); assert.equal(p.polish.title.duration, 2)
  p.visualOverlays.shift(); migrateTitleTrack(p); syncTitleMetadata(p)
  assert.equal(p.polish.title.enabled, false); assert.equal(p.visualOverlays.length, 1)
  assert.equal(p.visualOverlays[0].text, '原字幕')
})

test('semantic title lines must join to the title and survive generation', () => {
  const p = project()
  const plan = normalizePlan({ title: '科技模型研学', titleLines: ['科技模型', '研学'], style: 'kinetic' }, p)
  assert.deepEqual(applyPlan(p, plan).visualOverlays[0].lines, ['科技模型', '研学'])
  assert.equal(normalizePlan({ title: '科技模型研学', titleLines: ['错误', '分行'] }, p).lines, undefined)
})
