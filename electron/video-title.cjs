const fs = require('node:fs/promises')
const path = require('node:path')
async function renderFrames(config, folder, width, height, onProgress = () => {}, renderer = 'drawTitle') {
  const { BrowserWindow } = require('electron')
  const win = new BrowserWindow({ show: false, width: 640, height: 480, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  try {
    await fs.mkdir(folder, { recursive: true })
    // A shortened title must not pick up frames left by an earlier, longer render.
    for (const file of await fs.readdir(folder)) {
      if (/^\d+\.png$/.test(file)) await fs.unlink(path.join(folder, file))
    }
    await win.loadFile(path.join(__dirname, 'title-assets/title.html'))
    const loaded = await win.webContents.executeJavaScript('window.prepareTitle()')
    if (!loaded) throw new Error('片头字体加载失败')
    const frames = Math.ceil(config.duration * 30)
    for (let frame = 0; frame < frames; frame++) {
      const data = await win.webContents.executeJavaScript(`window.${renderer}(${JSON.stringify(config)},${frame / 30},${width},${height})`)
      await fs.writeFile(path.join(folder, `${String(frame).padStart(4, '0')}.png`), Buffer.from(data.split(',')[1], 'base64'))
      if (frame % 15 === 0) onProgress(frame, frames)
    }
    return path.join(folder, '%04d.png')
  } finally { win.destroy() }
}
const renderTitleFrames = (...args) => renderFrames(...args)
const renderCompositionFrames = (config, folder, width, height, onProgress) => renderFrames(config, folder, width, height, onProgress, 'drawComposition')
module.exports = { renderTitleFrames, renderCompositionFrames }
