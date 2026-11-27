const { spawn } = require('node:child_process')
const crypto = require('node:crypto')
const fs = require('node:fs/promises')
const fsSync = require('node:fs')
const path = require('node:path')

const VIDEO_EXTENSIONS = new Set(['.mp4', '.mov', '.m4v', '.webm', '.mkv'])
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, Number(n) || 0))
const id = () => crypto.randomUUID()

function binary(name) {
  const candidates = process.platform === 'darwin'
    ? [`/opt/homebrew/bin/${name}`, `/usr/local/bin/${name}`, name]
    : [name]
  return candidates.find((candidate) => candidate === name || fsSync.existsSync(candidate)) || name
}

function command(name, args, onProcess = () => {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(binary(name), args, { windowsHide: true })
    onProcess(child)
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk) => { stdout += chunk.toString() })
    child.stderr.on('data', (chunk) => { stderr = `${stderr}${chunk}`.slice(-3500) })
    child.on('error', (error) => reject(new Error(`${name} 不可用：${error.message}`)))
    child.on('close', (code) => code === 0 ? resolve(stdout) : reject(new Error(`${name} 执行失败：${stderr.trim() || `退出码 ${code}`}`)))
  })
}

function jsonFromModel(text) {
  const cleaned = String(text || '').replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim()
  try { return JSON.parse(cleaned) } catch {
    const first = cleaned.indexOf('{')
    const last = cleaned.lastIndexOf('}')
    if (first >= 0 && last > first) return JSON.parse(cleaned.slice(first, last + 1))
    throw new Error('模型没有返回可用的 JSON')
  }
}

async function askModel(settings, content, vision = false) {
  const model = vision ? settings.visionModel : settings.model
  if (!settings.apiKey || !settings.baseUrl || !model) throw new Error(`请先在设置中配置${vision ? '视觉模型' : '文字模型'}与 API Key`)
  let endpoint = settings.baseUrl.replace(/\/+$/, '')
  if (!endpoint.endsWith('/chat/completions')) endpoint += '/chat/completions'
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 120_000)
  let response
  try {
    response = await fetch(endpoint, {
      method: 'POST', signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${settings.apiKey}` },
      body: JSON.stringify({ model, temperature: 0.2, response_format: { type: 'json_object' }, messages: [
        { role: 'system', content: '你是宣传视频剪辑助手。只输出合法 JSON。只能依据用户本次输入和提供的视频帧，不编造人物身份、地点、承诺或事实。' },
        { role: 'user', content },
      ] }),
    })
  } catch (error) { throw new Error(error.name === 'AbortError' ? '模型响应超时' : `模型连接失败：${error.message}`) }
  finally { clearTimeout(timer) }
  if (!response.ok) throw new Error(`模型返回 ${response.status}：${(await response.text()).slice(0, 250)}`)
  const contentResult = (await response.json()).choices?.[0]?.message?.content
  return jsonFromModel(Array.isArray(contentResult) ? contentResult.map((part) => part.text || '').join('') : contentResult)
}

async function probe(file) {
  const raw = await command('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height', '-of', 'json', file])
  const data = JSON.parse(raw)
  const video = data.streams?.find((stream) => stream.codec_type === 'video')
  const duration = Number(data.format?.duration)
  if (!video || !Number.isFinite(duration) || duration < 0.3) throw new Error('没有足够长的可用视频画面')
  return { duration, width: video.width, height: video.height, hasAudio: data.streams.some((stream) => stream.codec_type === 'audio') }
}

async function writeJson(file, value) {
  const temporary = `${file}.tmp`
  await fs.writeFile(temporary, JSON.stringify(value, null, 2))
  await fs.rename(temporary, file)
}

function sanitizeShots(shots, sources) {
  if (!Array.isArray(shots)) throw new Error('分镜格式错误')
  const byId = new Map(sources.map((source) => [source.id, source]))
  return shots.slice(0, 100).map((shot) => {
    const source = byId.get(String(shot.sourceId || ''))
    if (!source) throw new Error('分镜引用了不存在的素材')
    const start = clamp(shot.start, 0, source.duration - 0.2)
    const end = clamp(shot.end, start + 0.2, source.duration)
    if (end - start < 0.2) throw new Error(`素材 ${source.name} 的剪辑区间过短`)
    return { id: String(shot.id || id()), sourceId: source.id, start: Number(start.toFixed(3)), end: Number(end.toFixed(3)), cropX: clamp(shot.cropX ?? 0.5, 0, 1), cropY: clamp(shot.cropY ?? 0.5, 0, 1), caption: String(shot.caption || '').slice(0, 80), role: String(shot.role || '').slice(0, 80), reason: String(shot.reason || '').slice(0, 180), locked: Boolean(shot.locked) }
  })
}

function inferAspect(sources) {
  const portraitSeconds = sources.reduce((total, source) => total + (source.height > source.width ? source.duration : 0), 0)
  const landscapeSeconds = sources.reduce((total, source) => total + (source.width >= source.height ? source.duration : 0), 0)
  return portraitSeconds > landscapeSeconds ? '9:16' : '16:9'
}

function registerVideoHandlers({ app, ipcMain, dialog, getSettings }) {
  const root = path.join(app.getPath('userData'), 'video-workspace')
  const projectPath = (projectId) => path.join(root, projectId, 'project.json')
  const projectFolder = (projectId) => path.join(root, projectId)
  const active = new Map()
  const progress = (event, phase, current, total, label) => event.sender.send('video:progress', { phase, current, total, label })
  async function load(projectId) {
    if (!/^[a-f0-9-]{36}$/.test(String(projectId))) throw new Error('无效的视频工程')
    return JSON.parse(await fs.readFile(projectPath(projectId), 'utf8'))
  }
  async function save(project) {
    project.updatedAt = new Date().toISOString()
    await writeJson(projectPath(project.id), project)
    return project
  }
  async function withErrors(callback) {
    try { return { ok: true, ...await callback() } }
    catch (error) { return { ok: false, error: error.message || String(error) } }
  }

  ipcMain.handle('video:list', () => withErrors(async () => {
    await fs.mkdir(root, { recursive: true })
    const entries = await fs.readdir(root, { withFileTypes: true })
    const projects = []
    for (const entry of entries) if (entry.isDirectory() && /^[a-f0-9-]{36}$/.test(entry.name)) {
      try { const project = await load(entry.name); projects.push({ id: project.id, name: project.name, updatedAt: project.updatedAt, duration: project.shots?.reduce((sum, shot) => sum + shot.end - shot.start, 0) || 0 }) } catch { /* Skip damaged entry. */ }
    }
    return { projects: projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) }
  }))
  ipcMain.handle('video:create', () => withErrors(async () => {
    const project = { id: id(), name: `宣传视频 ${new Date().toLocaleDateString('zh-CN')}`, brief: '', aspect: '16:9', audioMode: 'keep', musicPath: '', musicVolume: 0.25, sources: [], shots: [], status: 'new', updatedAt: new Date().toISOString(), previewVersion: 0, version: 0 }
    await fs.mkdir(projectFolder(project.id), { recursive: true })
    await save(project)
    return { project }
  }))
  ipcMain.handle('video:get', (_event, projectId) => withErrors(async () => ({ project: await load(projectId) })))
  ipcMain.handle('video:select', (event, projectId) => withErrors(async () => {
    const project = await load(projectId)
    const selection = await dialog.showOpenDialog({ properties: ['openFile', 'multiSelections'], filters: [{ name: '视频', extensions: [...VIDEO_EXTENSIONS].map((ext) => ext.slice(1)) }] })
    if (selection.canceled) return { project }
    const existing = new Set(project.sources.map((source) => source.path))
    const errors = []
    for (const file of selection.filePaths) {
      if (existing.has(file)) continue
      try {
        const metadata = await probe(file)
        const sourceId = id()
        const thumbFile = path.join(projectFolder(projectId), `${sourceId}-thumb.jpg`)
        await command('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-ss', String(Math.min(0.5, metadata.duration / 2)), '-i', file, '-frames:v', '1', '-vf', 'scale=320:-2', '-q:v', '6', '-y', thumbFile])
        const thumb = `data:image/jpeg;base64,${(await fs.readFile(thumbFile)).toString('base64')}`
        project.sources.push({ id: sourceId, path: file, name: path.basename(file), ...metadata, enabled: true, mustInclude: false, summary: '', frames: [], thumb })
        existing.add(file)
      } catch (error) { errors.push(`${path.basename(file)}：${error.message}`) }
    }
    if (!project.shots.length && project.sources.length) project.aspect = inferAspect(project.sources)
    await save(project)
    progress(event, 'selected', project.sources.length, project.sources.length, '素材已导入')
    return { project, errors }
  }))
  ipcMain.handle('video:save', (_event, projectId, changes) => withErrors(async () => {
    const project = await load(projectId)
    const previousRenderSettings = JSON.stringify([project.aspect, project.audioMode, project.musicPath, project.musicVolume])
    if (typeof changes.name === 'string') project.name = changes.name.trim().slice(0, 80) || project.name
    if (typeof changes.brief === 'string') project.brief = changes.brief.trim().slice(0, 1500)
    if (changes.aspect === '16:9' || changes.aspect === '9:16') project.aspect = changes.aspect
    if (changes.audioMode === 'mute' || changes.audioMode === 'keep') project.audioMode = changes.audioMode
    if (Number.isFinite(changes.musicVolume)) project.musicVolume = clamp(changes.musicVolume, 0, 1)
    if (changes.musicPath === '') project.musicPath = ''
    if (Array.isArray(changes.sources)) {
      const states = new Map(changes.sources.map((source) => [source.id, source]))
      project.sources.forEach((source) => { if (states.has(source.id)) { source.enabled = states.get(source.id).enabled !== false; source.mustInclude = Boolean(states.get(source.id).mustInclude); if (typeof states.get(source.id).summary === 'string') source.summary = states.get(source.id).summary.slice(0, 4000) } })
    }
    if (Array.isArray(changes.shots)) { project.shots = sanitizeShots(changes.shots, project.sources); project.version += 1; project.status = 'edited' }
    else if (previousRenderSettings !== JSON.stringify([project.aspect, project.audioMode, project.musicPath, project.musicVolume])) { project.version += 1; project.status = 'edited' }
    await save(project)
    return { project }
  }))
  ipcMain.handle('video:select-music', (_event, projectId) => withErrors(async () => {
    const project = await load(projectId)
    const selection = await dialog.showOpenDialog({ properties: ['openFile'], filters: [{ name: '音频', extensions: ['mp3', 'wav', 'm4a', 'aac', 'flac'] }] })
    if (selection.canceled) return { project }
    project.musicPath = selection.filePaths[0]
    project.version += 1
    await save(project)
    return { project }
  }))
  ipcMain.handle('video:generate', (event, projectId) => withErrors(async () => {
    const project = await load(projectId)
    const sources = project.sources.filter((source) => source.enabled && source.duration > 0)
    if (!sources.length) throw new Error('请先选择可用的视频素材')
    if (active.has(projectId)) throw new Error('这个视频工程正在处理')
    active.set(projectId, true)
    try {
      const settings = await getSettings()
      if (!settings.apiKey || !settings.baseUrl || !settings.visionModel || !settings.model) throw new Error('请先在设置中填写文字模型、视觉模型和 API Key；手动剪辑与导出仍可使用')
      for (let index = 0; index < sources.length; index++) {
        const source = sources[index]
        if (!source.summary) {
          const folder = path.join(projectFolder(projectId), 'frames', source.id)
          await fs.mkdir(folder, { recursive: true })
          const batchId = id()
          progress(event, 'extracting', 0, 1, `正在抽帧 ${source.name}`)
          await command('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', source.path, '-vf', 'fps=1/2:start_time=0:round=up,scale=640:-2', '-q:v', '5', '-start_number', '0', '-y', path.join(folder, `${batchId}-%04d.jpg`)])
          const frameFiles = (await fs.readdir(folder)).filter((file) => file.startsWith(`${batchId}-`) && file.endsWith('.jpg')).sort()
          if (!frameFiles.length) throw new Error(`${source.name} 没有可分析的画面`)
          source.frames = frameFiles.map((file, frameIndex) => ({ at: Math.min(frameIndex * 2, Math.max(0, source.duration - 0.05)), file: path.join(folder, file) }))
          progress(event, 'extracting', 1, 1, `已抽帧 ${source.name}`)
          source.thumb = `data:image/jpeg;base64,${(await fs.readFile(source.frames[0].file)).toString('base64')}`
          const descriptions = []
          for (let offset = 0; offset < source.frames.length; offset += 8) {
            const group = source.frames.slice(offset, offset + 8)
            const content = [{ type: 'text', text: `按时间描述这些来自同一视频的画面。时间戳：${group.map((frame) => frame.at.toFixed(1)).join('、')} 秒。只输出 {"summary":"可见内容和动作","bestMoment":"建议使用的画面及原因","quality":"画质问题或良好"}。` }]
            for (const frame of group) content.push({ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${(await fs.readFile(frame.file)).toString('base64')}` } })
            const result = await askModel(settings, content, true)
            descriptions.push(`${group[0].at.toFixed(1)}-${group.at(-1).at.toFixed(1)}秒：${String(result.summary || '')}；推荐：${String(result.bestMoment || '')}；画质：${String(result.quality || '')}`)
          }
          source.summary = descriptions.join('\n')
          await save(project)
        }
        progress(event, 'analyzing', index + 1, sources.length, `已分析 ${source.name}`)
      }
      progress(event, 'planning', 0, 1, '正在规划分镜与建议时长')
      const lockedShots = project.shots.filter((shot) => shot.locked)
      const planning = await askModel(settings, `你要在用户没有填写任何制作要求的情况下，依据素材内容自动完成宣传视频粗剪。先识别这些素材共同能表达的主题，再选出信息清晰、画面质量较好的自然片段，安排一个容易理解的开头、主体和结尾；素材不足时可以更短，不要为凑时长重复画面。只依据可见内容，不推断品牌、人物身份、活动性质或宣传承诺。画幅：${project.aspect}。素材：${JSON.stringify(sources.map((source) => ({ id: source.id, name: source.name, duration: source.duration, mustInclude: source.mustInclude, summary: source.summary })))}。已锁定镜头：${JSON.stringify(lockedShots)}。时长由有效内容决定，不设固定秒数，不强制用完素材。尽量使用 mustInclude 素材，避免重复已锁定区间。只返回 JSON：{"reason":"简短说明自动选择的主题与建议时长","shots":[{"sourceId":"素材id","start":0,"end":3.5,"role":"不超过12个汉字的镜头名称","reason":"选择原因","caption":"可选短字幕；没有确切依据时留空"}]}。每个片段必须在对应素材时长内。`, false)
      if (!Array.isArray(planning.shots) || !planning.shots.length) throw new Error('模型未给出可用分镜，请修改目标后重试')
      const generated = sanitizeShots(planning.shots, sources).filter((shot) => !lockedShots.some((locked) => locked.sourceId === shot.sourceId && Math.min(locked.end, shot.end) - Math.max(locked.start, shot.start) > 0.5))
      for (const locked of lockedShots) generated.splice(Math.min(project.shots.indexOf(locked), generated.length), 0, locked)
      for (const source of sources.filter((item) => item.mustInclude && !generated.some((shot) => shot.sourceId === item.id))) {
        generated.push(sanitizeShots([{ sourceId: source.id, start: 0, end: Math.min(source.duration, 3), role: '用户必选素材', reason: '用户指定必须出现', caption: '' }], sources)[0])
      }
      project.shots = generated
      project.durationReason = String(planning.reason || '根据有效画面和叙事完整度规划').slice(0, 500)
      project.version += 1
      project.status = 'planned'
      await save(project)
      return { project }
    } finally { active.delete(projectId) }
  }))
  ipcMain.handle('video:render', (event, projectId, overlays = []) => withErrors(async () => {
    const project = await load(projectId)
    return { project: await render(project, event, progress, overlays) }
  }))
  ipcMain.handle('video:export', (_event, projectId) => withErrors(async () => {
    const project = await load(projectId)
    if (project.previewVersion !== project.version) throw new Error('请先更新预览，再导出当前修改')
    const selected = await dialog.showSaveDialog({ defaultPath: `${project.name.replace(/[\\/:*?"<>|]/g, '-')}.mp4`, filters: [{ name: 'MP4 视频', extensions: ['mp4'] }] })
    if (selected.canceled || !selected.filePath) return {}
    await fs.copyFile(path.join(projectFolder(projectId), 'preview.mp4'), selected.filePath)
    return { savedPath: selected.filePath }
  }))
}

async function render(project, event, progress, overlays = []) {
  if (!project.shots.length) throw new Error('没有可剪辑的镜头')
  const folder = path.join(require('electron').app.getPath('userData'), 'video-workspace', project.id)
  const temp = path.join(folder, 'render-parts')
  await fs.mkdir(temp, { recursive: true })
  const sourceMap = new Map(project.sources.map((source) => [source.id, source]))
  const width = project.aspect === '9:16' ? 720 : 1280
  const height = project.aspect === '9:16' ? 1280 : 720
  const lines = []
  const captionImages = new Map(Array.isArray(overlays) ? overlays.map((item) => [item.shotId, item.dataUrl]) : [])
  for (let index = 0; index < project.shots.length; index++) {
    const shot = project.shots[index]
    const source = sourceMap.get(shot.sourceId)
    if (!source) throw new Error('分镜引用了已丢失的素材')
    const duration = shot.end - shot.start
    const output = path.join(temp, `${String(index).padStart(3, '0')}.mp4`)
    const frameFilter = `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}:(in_w-out_w)*${clamp(shot.cropX ?? 0.5, 0, 1)}:(in_h-out_h)*${clamp(shot.cropY ?? 0.5, 0, 1)},fps=30,format=yuv420p`
    const args = ['-hide_banner', '-loglevel', 'error', '-ss', String(shot.start), '-i', source.path]
    const useOriginal = source.hasAudio && project.audioMode === 'keep'
    if (!useOriginal) args.push('-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000')
    const overlay = captionImages.get(shot.id)
    if (shot.caption.trim() && overlay) {
      if (typeof overlay !== 'string' || !overlay.startsWith('data:image/png;base64,') || overlay.length > 5_000_000) throw new Error('字幕图片格式无效')
      const overlayFile = path.join(temp, `${String(index).padStart(3, '0')}-caption.png`)
      await fs.writeFile(overlayFile, Buffer.from(overlay.slice('data:image/png;base64,'.length), 'base64'))
      args.push('-loop', '1', '-i', overlayFile)
      const overlayInput = useOriginal ? 1 : 2
      args.push('-filter_complex', `[0:v]${frameFilter}[base];[base][${overlayInput}:v]overlay=0:0:shortest=1,format=yuv420p[v]`, '-map', '[v]')
    } else args.push('-vf', frameFilter, '-map', '0:v:0')
    args.push('-t', String(duration), '-map', useOriginal ? '0:a:0' : '1:a:0', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '27', '-c:a', 'aac', '-ar', '48000', '-ac', '2', '-b:a', '128k', '-y', output)
    await command('ffmpeg', args)
    lines.push(`file '${output.replace(/'/g, "'\\''")}'`)
    progress(event, 'rendering', index + 1, project.shots.length, `正在剪辑第 ${index + 1} 个镜头`)
  }
  const list = path.join(temp, 'clips.txt')
  await fs.writeFile(list, lines.join('\n'))
  const combined = path.join(temp, 'combined.mp4')
  await command('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-y', combined])
  const preview = path.join(folder, 'preview.mp4')
  if (project.musicPath) {
    await fs.access(project.musicPath)
    await command('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', combined, '-stream_loop', '-1', '-i', project.musicPath, '-filter_complex', `[0:a]volume=${project.audioMode === 'keep' ? 0.75 : 0}[base];[1:a]volume=${clamp(project.musicVolume ?? 0.25, 0, 1)}[music];[base][music]amix=inputs=2:duration=first:dropout_transition=0[a]`, '-map', '0:v:0', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-t', String(project.shots.reduce((sum, shot) => sum + shot.end - shot.start, 0)), '-y', preview])
  } else await fs.copyFile(combined, preview)
  project.previewVersion = project.version
  project.status = 'ready'
  project.updatedAt = new Date().toISOString()
  await writeJson(path.join(folder, 'project.json'), project)
  progress(event, 'done', 1, 1, '粗剪预览已完成')
  return project
}

module.exports = { registerVideoHandlers, sanitizeShots, inferAspect }
