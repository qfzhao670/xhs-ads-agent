const fs = require('node:fs/promises')
const crypto = require('node:crypto')

const renderKey = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex')
async function fileIdentity(file) {
  const stat = await fs.stat(file)
  return { path: file, size: stat.size, mtime: stat.mtimeMs, ctime: stat.ctimeMs }
}
// A bounded slot per render stage. Publish its key only after successful output.
async function cachedRender(output, dependencies, build) {
  const key = renderKey(dependencies)
  const manifest = `${output}.cache.json`
  try {
    const previous = JSON.parse(await fs.readFile(manifest, 'utf8'))
    if (previous.key === key && JSON.stringify(previous.file) === JSON.stringify(await fileIdentity(output))) return true
  } catch { /* Missing or incomplete cache: regenerate this stage. */ }
  await fs.rm(manifest, { force: true })
  await build()
  await fs.writeFile(manifest, JSON.stringify({ key, file: await fileIdentity(output) }))
  return false
}
module.exports = { renderKey, fileIdentity, cachedRender }
