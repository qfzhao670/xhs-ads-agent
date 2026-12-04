const fs = require('node:fs')
const path = require('node:path')

function binary(name, { platform = process.platform, resourcesPath = process.resourcesPath, exists = fs.existsSync } = {}) {
  if (!['ffmpeg', 'ffprobe'].includes(name)) throw new Error(`Unknown media tool: ${name}`)
  if (resourcesPath) {
    const bundled = path.join(resourcesPath, 'ffmpeg', 'bin', `${name}${platform === 'win32' ? '.exe' : ''}`)
    if (exists(bundled)) return bundled
  }
  if (platform === 'darwin') {
    for (const prefix of ['/opt/homebrew/bin', '/usr/local/bin']) {
      // These are macOS paths even when discovery is tested on Windows.
      const candidate = path.posix.join(prefix, name)
      if (exists(candidate)) return candidate
    }
  }
  return name
}

module.exports = { binary }
