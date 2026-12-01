const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { cachedRender } = require('./video-render-cache.cjs')

test('render cache invalidates changed inputs, missing output and failed renders', async () => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'render-cache-'))
  const file = path.join(folder, 'clip.mp4')
  let builds = 0
  const reasons = []
  const build = async reason => { reasons.push(reason); builds++; await fs.writeFile(file, `render ${builds}`) }
  try {
    assert.equal(await cachedRender(file, { crop: .5 }, build), false)
    assert.equal(await cachedRender(file, { crop: .5 }, build), true)
    assert.equal(await cachedRender(file, { crop: .2 }, build), false)
    await fs.rm(file)
    assert.equal(await cachedRender(file, { crop: .2 }, build), false)
    await assert.rejects(cachedRender(file, { crop: .8 }, async () => { await fs.writeFile(file, 'partial'); throw new Error('failed') }))
    assert.equal(await cachedRender(file, { crop: .2 }, build), false)
    assert.equal(builds, 4)
    assert.deepEqual(reasons, ['missing-cache', 'changed-inputs', 'missing-output', 'missing-cache'])
    await fs.writeFile(file, 'externally changed output')
    assert.equal(await cachedRender(file, { crop: .2 }, build), false)
    assert.equal(reasons.at(-1), 'changed-output')
  } finally { await fs.rm(folder, { recursive: true, force: true }) }
})
