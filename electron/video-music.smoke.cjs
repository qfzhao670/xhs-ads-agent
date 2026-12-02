// Isolated editor UI check. Run: npx electron electron/video-music.smoke.cjs
const { app, BrowserWindow, ipcMain } = require('electron')
const fs = require('node:fs/promises')
const path = require('node:path')
const os = require('node:os')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { registerVideoHandlers } = require('./video-workflow.cjs')
app.setPath('userData', require('node:fs').mkdtempSync(path.join(os.tmpdir(), 'music-ui-user-')))
app.on('window-all-closed', () => {})
app.whenReady().then(async () => {
 let server
 try {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'music-ui-'))
  const repo = path.dirname(__dirname)
  const media = (args) => { const r = spawnSync(process.platform === 'darwin' ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg', ['-v', 'error', ...args]); assert.equal(r.status, 0, r.stderr.toString()) }
  const source = path.join(root, 'sample.mp4'), audio = path.join(root, 'background.wav')
  media(['-f', 'lavfi', '-i', 'color=c=0x304050:s=320x180:r=24', '-f', 'lavfi', '-i', 'sine=frequency=440', '-t', '6', '-c:v', 'libx264', '-c:a', 'aac', '-y', source])
  media(['-f', 'lavfi', '-i', 'sine=frequency=660', '-t', '4', '-y', audio])
  const handlers = {}
  registerVideoHandlers({ ipcMain: { handle(name, handler) { handlers[name] = handler; ipcMain.handle(name, handler) } }, dialog: { showOpenDialog: async () => ({ canceled: false, filePaths: [audio] }) }, getProjectRoot: () => root, getSettings: async () => ({}) })
  const call = async (name, ...args) => { const r = await handlers[name]({ sender: { send() {} } }, ...args); assert.equal(r.ok, true, r.error); return r.project }
  let project = await call('video:create')
  project = await call('video:import', project.id, [source])
  project = await call('video:save', project.id, { shots: [{ id: 'one', sourceId: project.sources[0].id, start: 0, end: 3, transition: 'none' }, { id: 'two', sourceId: project.sources[0].id, start: 3, end: 6, transition: 'none', sourceMuted: false }] })
  const { createServer } = await import('vite')
  server = await createServer({ root: repo, server: { host: '127.0.0.1', port: 0 }, optimizeDeps: { include: ['react', 'react-dom/client'] }, plugins: [{ name: 'music-smoke', configureServer(s) { s.middlewares.use('/music-smoke', async (_req, res) => {
   res.setHeader('Content-Type', 'text/html')
   res.end(await s.transformIndexHtml('/music-smoke', `<html><div id="root"></div><script type="module">import React from '/node_modules/.vite/deps/react.js';import ReactDOM from '/node_modules/.vite/deps/react-dom_client.js';const {createRoot}=ReactDOM;import VideoPage from '/src/VideoPage.tsx';import '/src/styles.css';createRoot(document.getElementById('root')).render(React.createElement(VideoPage,{projectRoot:${JSON.stringify(root)},projectName:'配乐验证',chooseFolder:()=>{}}));</script></html>`))
  }) } }] })
  await server.listen()
  const win = new BrowserWindow({ show: false, width: 1440, height: 1000, webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true } })
  const errors = []
  win.webContents.on('console-message', (event) => { if (event.level === 'error') errors.push(event.message) })
  await win.loadURL(`http://127.0.0.1:${server.httpServer.address().port}/music-smoke`)
  const js = code => win.webContents.executeJavaScript(code)
  const wait = async selector => { for (let i = 0; i < 100; i++) { if (await js(`!!document.querySelector(${JSON.stringify(selector)})`)) return; await new Promise(resolve => setTimeout(resolve, 100)) } throw Error(`Missing ${selector}: ${errors.join('\n')}`) }
  await wait('.video-project-open'); await js("document.querySelector('.video-project-open').click()")
  await wait('.added-audio .video-empty-lane'); await js("document.querySelector('.added-audio .video-empty-lane').click()")
  await wait('.video-music-editor')
  assert.equal(await js("document.querySelector('.music-duck input[type=checkbox]').checked"), true)
  assert.ok((await js("document.querySelector('.music-duck p').textContent")).includes('1 段'))
  await js("document.querySelector('.music-fill').click()")
  await js("document.querySelector('.video-header-actions button').click()")
  for (let i = 0; i < 50; i++) { if ((await call('video:get', project.id)).audioClips[0].loop) break; await new Promise(resolve => setTimeout(resolve, 100)) }
  const saved = await call('video:get', project.id)
  assert.equal(saved.audioClips[0].loop, true); assert.equal(saved.audioClips[0].duration, 6)
  await js("document.querySelector('.video-clip.added-audio').click()")
  await wait('.video-music-editor')
  const layout = await js(`(() => {const panel=document.querySelector('.video-music-editor');return {width:panel.clientWidth,scroll:panel.scrollWidth,check:getComputedStyle(panel.querySelector('input[type=checkbox]')).width}})()`)
  assert.ok(layout.scroll <= layout.width + 2, JSON.stringify(layout)); assert.equal(layout.check, '16px')
  await fs.writeFile(path.join(root, 'music-editor.png'), (await win.webContents.capturePage()).toPNG())
  console.log('PASS: import, ducking defaults, retained original sound, loop fill, persistence, panel layout')
  console.log('ARTIFACTS', root)
  win.destroy(); await server.close(); app.exit(0)
 } catch (error) { console.error(error); if (server) await server.close(); app.exit(1) }
})
