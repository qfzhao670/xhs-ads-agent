const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { completeRoughCutPlan, registerVideoHandlers } = require('./video-workflow.cjs')

const sources = Array.from({ length: 6 }, (_, index) => ({ id: `source-${index}`, name: `${index}.mp4`, duration: 12, enabled: true, mustInclude: false, summary: '清晰的模型展示', frameInsights: [{ at: 4, recommendation: '模型特写清晰' }] }))
const shot = (index, start = index + .5, end = start + 1.5) => ({ sourceId: sources[index].id, start, end })
const noRepair = () => assert.fail('complete plans must not request another model call')

test('rough cut keeps AI timing and order while covering all six sources', async () => {
  const shots = [shot(4), shot(1, 2, 6), shot(0), shot(5), shot(3), shot(2), shot(1, 7, 9)]
  const result = await completeRoughCutPlan({ shots }, sources, [], noRepair)
  assert.deepEqual(result.shots.map(({ sourceId, start, end }) => ({ sourceId, start, end })), shots)
})

test('partial source coverage is accepted without another model call', async () => {
  const shots = sources.slice(0, 5).map((_, i) => shot(i))
  const result = await completeRoughCutPlan({ shots, reason: '保留清晰片段' }, sources, [], noRepair)
  assert.equal(result.shots.length, 5)
  assert.equal(result.reason, '保留清晰片段')
})

test('locked shots count toward coverage and overlapping model shots are removed', async () => {
  const locked = { ...shot(5, 1, 3), id: 'locked', locked: true, cropX: .2 }
  const result = await completeRoughCutPlan({ shots: [shot(5, 2.9, 4), ...sources.slice(0, 5).map((_, i) => shot(i))] }, sources, [locked], noRepair)
  assert.equal(result.shots.length, 6)
  assert.equal(result.shots[0], locked)
})

test('invalid intervals cannot stand in for source coverage; short valid footage is accepted', async () => {
  for (const invalid of [{ start: 9, end: 4 }, { start: 12, end: 15 }, { start: 0, end: .1 }, { start: 0, end: NaN }]) {
    let calls = 0
    await completeRoughCutPlan({ shots: [{ ...shot(0), ...invalid }] }, sources.slice(0, 1), [], async issue => {
      calls++
      assert.match(issue, /区间无效/)
      return { shots: [shot(0)] }
    })
    assert.equal(calls, 1)
  }
  const result = await completeRoughCutPlan({ shots: [{ ...shot(0), start: .1, end: .3 }] }, [{ ...sources[0], duration: .3 }], [], noRepair)
  assert.equal(result.shots[0].end, .3)
})

test('unrenderable plans still fail safely after repair', async () => {
  await assert.rejects(completeRoughCutPlan({ shots: [{ ...shot(0), sourceId: 'missing' }] }, sources, [], async () => ({ shots: [{ ...shot(0), sourceId: 'disabled' }] })), /未替换原剪辑/)
  await assert.rejects(completeRoughCutPlan({ shots: Array.from({ length: 101 }, () => shot(0)) }, sources.slice(0, 1), [], async () => ({ shots: [] })), /未给出可用镜头/)
})

test('generation IPC accepts omissions, excludes disabled sources, and preserves saved edits on invalid repair', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'xhs-coverage-'))
  const originalFetch = global.fetch
  try {
    const handlers = {}
    registerVideoHandlers({ ipcMain: { handle(name, handler) { handlers[name] = handler } }, dialog: {}, getProjectRoot: () => root, getSettings: async () => ({ apiKey: 'test', baseUrl: 'http://example.test/v1', model: 'text', visionModel: 'vision' }) })
    const events = []
    const event = { sender: { send(_name, payload) { events.push(payload) } } }
    const { project } = await handlers['video:create'](event)
    const file = path.join(root, '宣传视频', project.id, 'project.json')
    project.sources = [...sources, { ...sources[0], id: 'disabled', enabled: false }].map(item => ({ ...item, path: path.join(root, item.name) }))
    await fs.writeFile(file, JSON.stringify(project))
    let calls = 0
    let failRepair = false
    global.fetch = async (_url, options) => {
      calls++
      const prompt = JSON.parse(options.body).messages[1].content
      assert.match(prompt, /每段素材必须至少选取一个有效片段/)
      const input = JSON.parse(prompt.match(/素材：(\[[\s\S]*?\])。已锁定镜头：/)[1])
      assert.equal(input.length, 6)
      assert.ok(input.every(item => item.id !== 'disabled'))
      const answer = { shots: failRepair ? [{ ...shot(0), sourceId: 'disabled' }] : sources.slice(0, 5).map((_, i) => shot(i)), reason: '选择五段素材' }
      return { ok: true, headers: { get: () => 'application/json' }, json: async () => ({ choices: [{ message: { content: JSON.stringify(answer) } }] }) }
    }
    const result = await handlers['video:generate'](event, project.id)
    assert.equal(result.ok, true, result.error)
    assert.equal(calls, 1)
    assert.equal(result.project.shots.length, 5)
    assert.equal(result.project.shots[0].sourceId, sources[0].id)
    assert.equal(result.project.durationReason, '选择五段素材')
    assert.equal(events.filter(item => item.kind === 'plan-shot').length, 5)
    const saved = await fs.readFile(file, 'utf8')
    failRepair = true
    const failed = await handlers['video:generate'](event, project.id)
    assert.equal(failed.ok, false)
    assert.match(failed.error, /未替换原剪辑/)
    assert.equal(calls, 3)
    assert.equal(await fs.readFile(file, 'utf8'), saved)
  } finally {
    global.fetch = originalFetch
    await fs.rm(root, { recursive: true, force: true })
  }
})
