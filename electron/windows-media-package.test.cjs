const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { createHash } = require('node:crypto')
const AdmZip = require('adm-zip')
const prepare = require('../scripts/prepare-windows-media.cjs')

test('Windows packaging verifies downloads and includes tools and upstream license', async t => {
  const projectDir = await fs.mkdtemp(path.join(os.tmpdir(), 'xhs-package-test-'))
  t.after(() => fs.rm(projectDir, { recursive: true, force: true }))
  const zip = new AdmZip()
  for (const name of ['bin/ffmpeg.exe', 'bin/ffprobe.exe', 'bin/ffplay.exe', 'LICENSE', 'README.txt']) {
    zip.addFile(`ffmpeg-test/${name}`, Buffer.from(name))
  }
  const data = zip.toBuffer()
  let checksum = createHash('sha256').update(data).digest('hex')
  t.mock.method(global, 'fetch', async url => new Response(url.endsWith('.sha256') ? checksum : data))
  const context = { electronPlatformName: 'win32', arch: 1, packager: { projectDir } }
  await prepare(context)
  const output = path.join(projectDir, 'build/ffmpeg/win32-x64')
  assert.equal(await fs.readFile(path.join(output, 'bin/ffprobe.exe'), 'utf8'), 'bin/ffprobe.exe')
  assert.equal(await fs.readFile(path.join(output, 'bin/ffmpeg.exe'), 'utf8'), 'bin/ffmpeg.exe')
  assert.equal(await fs.readFile(path.join(output, 'LICENSE'), 'utf8'), 'LICENSE')
  await assert.rejects(fs.access(path.join(output, 'bin/ffplay.exe')))
  checksum = '0'.repeat(64)
  await assert.rejects(prepare(context), /checksum mismatch/)
})

test('non-Windows packaging does not download Windows tools', async t => {
  t.mock.method(global, 'fetch', () => { throw new Error('Unexpected download') })
  await prepare({ electronPlatformName: 'darwin' })
  await assert.rejects(prepare({ electronPlatformName: 'win32', arch: 3 }), /x64 only/)
})
