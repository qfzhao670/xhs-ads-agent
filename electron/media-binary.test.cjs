const { test } = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { binary } = require('./media-binary.cjs')

test('Windows uses bundled executables even in paths containing spaces and Chinese', () => {
  const resourcesPath = path.resolve('测试 安装目录', 'resources')
  for (const name of ['ffmpeg', 'ffprobe']) {
    const expected = path.join(resourcesPath, 'ffmpeg', 'bin', `${name}.exe`)
    assert.equal(binary(name, { platform: 'win32', resourcesPath, exists: file => file === expected }), expected)
  }
})

test('development and older packages can still use PATH', () => {
  for (const platform of ['win32', 'darwin', 'linux']) {
    assert.equal(binary('ffprobe', { platform, resourcesPath: '/missing', exists: () => false }), 'ffprobe')
  }
})

test('macOS retains Homebrew discovery', () => {
  assert.equal(binary('ffmpeg', { platform: 'darwin', resourcesPath: undefined,
    exists: file => file === '/opt/homebrew/bin/ffmpeg' }), '/opt/homebrew/bin/ffmpeg')
})
