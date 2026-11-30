// Visual QA against a supplied project; all output lives in a separate temporary workspace.
const { app } = require('electron')
const fs = require('node:fs/promises')
const path = require('node:path')
const os = require('node:os')
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { normalizePlan, applyPlan } = require('./video-polish.cjs')
const { registerVideoHandlers } = require('./video-workflow.cjs')
app.setPath('userData', require('node:fs').mkdtempSync(path.join(os.tmpdir(), 'look-electron-')))
app.on('window-all-closed', () => {})
app.whenReady().then(async () => {
  try {
    const input = process.argv[2]
    const live = process.argv.includes('--live')
    if (!input) throw new Error('Supply a project.json for visual QA')
    const original = JSON.parse(await fs.readFile(input, 'utf8'))
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'look-qa-'))
    const folder = path.join(root, '宣传视频', original.id)
    await fs.mkdir(folder, { recursive: true })
    // A deterministic art direction fixture isolates renderer quality from model variability.
    const plan = normalizePlan({ title: '科技模型研学', subtitle: '走近模型，发现细节', style: 'kinetic', look: { palette: 'neutral', shots: original.shots.map((shot, index) => ({ shotId: shot.id, motion: index === 2 ? 'punch' : 'none', focusX: .5, focusY: .5, label: index === 1 ? '硬核模型' : index === 2 ? '细节拉满' : '', labelPosition: 'bottom', exposure: 0, warmth: 0 })) } }, original)
    let project = live ? { ...original, polish: undefined, visualOverlays: [], audioClips: [], editProtected: true, previewVersion: 0, version: original.version + 1 } : applyPlan({ ...original, visualOverlays: [], audioClips: [], editProtected: true }, plan)
    await fs.writeFile(path.join(folder, 'project.json'), JSON.stringify(project))
    const handlers = {}
    registerVideoHandlers({ ipcMain: { handle: (name, fn) => { handlers[name] = fn } }, dialog: {}, getProjectRoot: () => root, getSettings: async () => { const settings = JSON.parse(await fs.readFile(process.env.XHS_QA_SETTINGS || path.join(app.getPath('appData'), 'xhs-automation-workshop', 'settings.json'), 'utf8')); return { ...settings, visionModel: settings.visionModel || settings.model } } })
    const event = { sender: { send: (_, p) => { if (!p.label.includes('绘制')) console.log(p.label) } } }
    let result = await handlers['video:render'](event, project.id, [])
    assert.equal(result.ok, true, result.error)
    if (live) { result = await handlers['video:polish'](event, project.id, []); assert.equal(result.ok, true, result.error); project = result.project; console.log('MODEL_PLAN', JSON.stringify({ title: project.polish.title.title, style: project.polish.title.style, lines: project.polish.title.lines, look: project.polish.look })) }
    assert.equal(result.ok, true, result.error)
    if (process.argv.includes('--cycle')) {
      const previewFile = path.join(folder, 'preview.mp4')
      const ffmpegBin = process.platform === 'darwin' ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg'
      for (const style of Object.keys(require('./title-assets/styles.json'))) {
        // Deliberately leave all other clips unchanged: the save handler must link them.
        const edited = await handlers['video:save']({}, project.id, { visualOverlays: project.visualOverlays.map(item => item.id === 'polish-title' ? { ...item, style } : item) })
        assert.equal(edited.ok, true, edited.error)
        assert.ok(edited.project.visualOverlays.filter(item => item.id.startsWith('polish-')).every(item => item.style === style))
        assert.equal(edited.project.polish.look.theme, style)
        const rendered = await handlers['video:render'](event, project.id, [])
        assert.equal(rendered.ok, true, rendered.error)
        project = rendered.project
        await fs.copyFile(previewFile, path.join(root, `${style}.mp4`))
        for (const [i, item] of project.visualOverlays.entries()) execFileSync(ffmpegBin, ['-hide_banner', '-loglevel', 'error', '-ss', String(item.start + (item.end - item.start) * .6), '-i', previewFile, '-frames:v', '1', '-vf', 'scale=960:-2', '-y', path.join(root, `${style}-${i}.png`)])
        console.log('STYLE_VERIFIED', style)
      }
    }
    const save = await handlers['video:save']({}, project.id, { visualOverlays: project.visualOverlays })
    assert.equal(save.ok, true, save.error)
    assert.deepEqual(save.project.visualOverlays, project.visualOverlays)
    const preview = path.join(folder, 'preview.mp4')
    const ffmpeg = process.platform === 'darwin' ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg'
    for (const [index, overlay] of project.visualOverlays.entries()) execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-ss', String(overlay.start + (overlay.end - overlay.start) * .6), '-i', preview, '-frames:v', '1', '-vf', 'scale=960:-2', '-y', path.join(root, `frame-${index}.png`)])
    for (const [index, at] of [0.2, 0.65, 1.2, 2.8, 3.0, 3.2, 6.1].entries()) execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-ss', String(at), '-i', preview, '-frames:v', '1', '-vf', 'scale=960:-2', '-y', path.join(root, `motion-${index}.png`)])
    console.log('VISUAL_QA', root, preview)
    app.exit(0)
  } catch (error) { console.error(error); app.exit(1) }
})
