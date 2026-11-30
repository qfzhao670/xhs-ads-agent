const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const os = require('node:os')
const { randomUUID } = require('node:crypto')
const { themes, transitionAccents } = require('./video-look.cjs')
const { normalizePlan, applyPlan, syncTitleMetadata } = require('./video-polish.cjs')
const fixture = () => ({ id: randomUUID(), name: '测试', version: 1, sources: [], aspect: '16:9', audioMode: 'mute', shots: Array.from({ length: 4 }, (_, index) => ({ id: String(index), start: 0, end: 4, transition: 'none' })), visualOverlays: [], audioClips: [] })
function polished() {
  const p = fixture()
  const result = applyPlan(p, normalizePlan({ title: '科技模型研学', look: { shots: p.shots.map(shot => ({ shotId: shot.id, label: '展品细节' })) } }, p))
  syncTitleMetadata(result)
  return result
}
test('the five styles are shared by the model catalogue and validated plans', () => {
  assert.deepEqual(Object.keys(themes), ['kinetic', 'pop', 'ink', 'neon', 'cinema'])
  for (const style of Object.keys(themes)) {
    const p = fixture(), plan = normalizePlan({ title: '科技模型研学', style }, p)
    assert.equal(plan.style, style); assert.equal(plan.look.theme, style); assert.equal(plan.accent, themes[style].accent)
  }
})
test('master style and color propagate to all AI visuals and cuts without changing authored content', () => {
  const p = polished()
  p.visualOverlays.push({ id: 'manual', type: 'title', text: '自定义', style: 'ink', accent: '#123456', start: 5, end: 6 })
  const baseline = p.visualOverlays.map(({ style, accent, ...content }) => content)
  for (const style of Object.keys(themes)) {
    p.visualOverlays[0].style = style
    syncTitleMetadata(p)
    for (const clip of p.visualOverlays.filter(clip => clip.id.startsWith('polish-'))) {
      assert.equal(clip.style, style); assert.equal(clip.accent, themes[style].accent)
    }
    assert.equal(p.polish.look.theme, style)
    assert.ok(transitionAccents(p).every(cut => cut.theme === style && cut.accent === themes[style].accent))
    assert.deepEqual(p.visualOverlays.map(({ style, accent, ...content }) => content), baseline)
    assert.equal(p.visualOverlays.at(-1).style, 'ink')
  }
  p.visualOverlays[0].accent = '#abcdef'; syncTitleMetadata(p)
  assert.ok(p.visualOverlays.filter(clip => clip.id.startsWith('polish-')).every(clip => clip.accent === '#abcdef'))
  p.visualOverlays = p.visualOverlays.filter(clip => clip.id !== 'polish-title')
  syncTitleMetadata(p)
  assert.equal(p.polish.title.enabled, false)
  assert.equal(p.polish.look.theme, 'cinema', 'deleting the master must not promote unrelated manual text')
  assert.ok(!p.visualOverlays.some(clip => clip.id === 'polish-title'))
})
test('saving only the intro style updates descendants, invalidates preview, and persists on reopening', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'style-sync-'))
  try {
    const p = polished(); p.previewVersion = p.version; p.status = 'ready'
    const folder = path.join(root, '宣传视频', p.id); await fs.mkdir(folder, { recursive: true })
    await fs.writeFile(path.join(folder, 'project.json'), JSON.stringify(p))
    const handlers = {}
    require('./video-workflow.cjs').registerVideoHandlers({ ipcMain: { handle: (name, fn) => { handlers[name] = fn } }, dialog: {}, getProjectRoot: () => root, getSettings: async () => ({}) })
    const result = await handlers['video:save']({}, p.id, { visualOverlays: p.visualOverlays.map(item => item.id === 'polish-title' ? { ...item, style: 'neon' } : item) })
    assert.equal(result.ok, true, result.error)
    assert.equal(result.project.version, p.version + 1)
    assert.equal(result.project.previewVersion, p.previewVersion)
    assert.ok(result.project.visualOverlays.every(clip => clip.style === 'neon'))
    const reopened = await handlers['video:get']({}, p.id)
    assert.equal(reopened.project.version, result.project.version)
    assert.equal(reopened.project.polish.look.theme, 'neon')
    const unchanged = await handlers['video:save']({}, p.id, {})
    assert.equal(unchanged.project.version, result.project.version)
  } finally { await fs.rm(root, { recursive: true, force: true }) }
})
test('retired styles migrate to five styles and migration is idempotent', () => {
  const p = polished(); p.visualOverlays[0].style = 'poetic'
  syncTitleMetadata(p)
  assert.ok(p.visualOverlays.every(clip => clip.style === 'cinema'))
  const snapshot = JSON.stringify(p); syncTitleMetadata(p); assert.equal(JSON.stringify(p), snapshot)
})
