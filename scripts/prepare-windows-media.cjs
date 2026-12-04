const fs = require('node:fs/promises')
const path = require('node:path')
const os = require('node:os')
const { createHash } = require('node:crypto')
const AdmZip = require('adm-zip')

const url = 'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip'

async function download(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(300000) })
  if (!response.ok) throw new Error(`Download failed (${response.status}): ${url}`)
  return Buffer.from(await response.arrayBuffer())
}

// Runs for every Windows packaging entry point, including electron-builder directly.
module.exports = async function prepareWindowsMedia(context) {
  if (context.electronPlatformName !== 'win32') return
  if (context.arch !== 1) throw new Error('Bundled FFmpeg currently supports Windows x64 only.')
  console.log('Downloading Windows FFmpeg and ffprobe (with SHA-256 verification)…')
  const checksum = (await download(`${url}.sha256`)).toString().trim().split(/\s+/)[0]
  const archive = await download(url)
  const actual = createHash('sha256').update(archive).digest('hex')
  if (!/^[a-f0-9]{64}$/i.test(checksum) || actual !== checksum.toLowerCase()) {
    throw new Error('FFmpeg checksum mismatch; retry the build if the upstream release changed.')
  }
  const staging = await fs.mkdtemp(path.join(os.tmpdir(), 'xhs-ffmpeg-'))
  try {
    new AdmZip(archive).extractAllTo(staging, true)
    const roots = await fs.readdir(staging)
    if (roots.length !== 1) throw new Error('Unexpected FFmpeg archive layout')
    const root = path.join(staging, roots[0])
    for (const file of ['bin/ffmpeg.exe', 'bin/ffprobe.exe', 'LICENSE']) {
      const info = await fs.stat(path.join(root, file))
      if (!info.isFile() || !info.size) throw new Error(`Missing FFmpeg resource: ${file}`)
    }
    const destination = path.join(context.packager.projectDir, 'build', 'ffmpeg', 'win32-x64')
    await fs.rm(destination, { recursive: true, force: true })
    // Keep upstream license, README and documentation alongside the executables.
    await fs.cp(root, destination, { recursive: true })
    await fs.rm(path.join(destination, 'bin', 'ffplay.exe'), { force: true })
    await fs.writeFile(path.join(destination, 'ORIGIN.txt'),
      `Windows FFmpeg build by Gyan Doshi\nDownload: ${url}\nSHA-256: ${actual}\nBuild details and source links: https://www.gyan.dev/ffmpeg/builds/\nArchive root: ${roots[0]}\n`)
  } finally {
    await fs.rm(staging, { recursive: true, force: true })
  }
}
