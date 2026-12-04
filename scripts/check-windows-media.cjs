const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const assert = require('node:assert/strict')
const { binary } = require('../electron/media-binary.cjs')

assert.equal(process.platform, 'win32', 'Run this smoke test on Windows')
const resourcesPath = path.resolve('release/win-unpacked/resources')
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), '视频 media check '))
// Prove the packaged tools work without a system FFmpeg installation.
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => key.toLowerCase() !== 'path'))
env.PATH = ''
const run = (name, args) => {
  const executable = binary(name, { resourcesPath })
  assert.ok(path.isAbsolute(executable), `Missing bundled ${name}`)
  return execFileSync(executable, args, { env, windowsHide: true, encoding: 'utf8' })
}
try {
  const video = path.join(tmp, '测试 clip.mp4')
  run('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=red:s=64x64:r=10', '-t', '1', '-c:v', 'libx264', '-y', video])
  const info = JSON.parse(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=width,height', '-of', 'json', video]))
  assert.equal(info.streams[0].width, 64)
  assert.ok(Number(info.format.duration) > 0)
  run('ffmpeg', ['-v', 'error', '-i', video, '-frames:v', '1', '-y', path.join(tmp, 'thumb.jpg')])
  assert.ok(fs.statSync(path.join(tmp, 'thumb.jpg')).size > 0)
  console.log('Bundled FFmpeg: encode, probe and thumbnail passed with empty PATH.')
} finally {
  fs.rmSync(tmp, { recursive: true, force: true })
}
