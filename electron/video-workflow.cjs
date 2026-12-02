const { spawn } = require('node:child_process')
const crypto = require('node:crypto')
const fs = require('node:fs/promises')
const fsSync = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { normalizePlan, applyPlan, migrateTitleTrack, syncTitleMetadata } = require('./video-polish.cjs')
const { themes, normalizeStyle, lookFilter, transitionAccents } = require('./video-look.cjs')
const { renderCompositionFrames } = require('./video-title.cjs')
const { renderKey, fileIdentity, cachedRender } = require('./video-render-cache.cjs')

const { sanitizeAudio, audibleRanges, musicFilter } = require('./video-audio.cjs')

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

function partialJsonString(text, key) {
  const match = new RegExp(`"${key}"\\s*:\\s*"`).exec(text)
  if (!match) return ''
  const raw = text.slice(match.index + match[0].length)
  let value = ''
  let escaped = false
  for (const char of raw) {
    if (escaped) { value += char === 'n' ? '\n' : char; escaped = false; continue }
    if (char === '\\') { escaped = true; continue }
    if (char === '"') break
    value += char
  }
  return value
}

function partialJsonArrayObjects(text, key) {
  const match = new RegExp(`"${key}"\\s*:\\s*\\[`).exec(text)
  if (!match) return []
  const objects = []
  let start = -1
  let depth = 0
  let quoted = false
  let escaped = false
  for (let index = match.index + match[0].length; index < text.length; index++) {
    const char = text[index]
    if (quoted) {
      if (escaped) escaped = false
      else if (char === '\\') escaped = true
      else if (char === '"') quoted = false
      continue
    }
    if (char === '"') { quoted = true; continue }
    if (char === '{') { if (depth === 0) start = index; depth++ }
    else if (char === '}') {
      depth--
      if (depth === 0 && start >= 0) { objects.push({ raw: text.slice(start, index + 1), complete: true }); start = -1 }
    } else if (char === ']' && depth === 0) break
  }
  if (depth > 0 && start >= 0) objects.push({ raw: text.slice(start), complete: false })
  return objects
}

async function askModel(settings, content, vision = false, onDelta) {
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
      body: JSON.stringify({ model, temperature: 0.2, response_format: { type: 'json_object' }, enable_thinking: false, ...(onDelta ? { stream: true } : {}), messages: [
        { role: 'system', content: '你是宣传视频剪辑助手。只输出合法 JSON。只能依据用户本次输入和提供的视频帧，不编造人物身份、地点、承诺或事实。' },
        { role: 'user', content },
      ] }),
    })
  } catch (error) { clearTimeout(timer); throw new Error(error.name === 'AbortError' ? '模型响应超时' : `模型连接失败：${error.message}`) }
  try {
    if (!response.ok && onDelta && [400, 404, 422].includes(response.status)) return askModel(settings, content, vision)
    if (!response.ok) throw new Error(`模型返回 ${response.status}：${(await response.text()).slice(0, 250)}`)
    if (onDelta && response.body?.getReader && response.headers?.get('content-type')?.includes('text/event-stream')) {
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let pending = ''
      let streamed = ''
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        pending += decoder.decode(value, { stream: true })
        const lines = pending.split(/\r?\n/)
        pending = lines.pop() || ''
        for (const line of lines) {
          if (!line.startsWith('data:')) continue
          const data = line.slice(5).trim()
          if (!data || data === '[DONE]') continue
          const packet = JSON.parse(data)
          const delta = packet.choices?.[0]?.delta?.content
          const chunk = Array.isArray(delta) ? delta.map((part) => part.text || '').join('') : delta
          if (typeof chunk === 'string' && chunk) { streamed += chunk; onDelta(chunk, streamed) }
        }
      }
      return jsonFromModel(streamed)
    }
    const contentResult = (await response.json()).choices?.[0]?.message?.content
    return jsonFromModel(Array.isArray(contentResult) ? contentResult.map((part) => part.text || '').join('') : contentResult)
  } catch (error) { if (error.name === 'AbortError') throw new Error('模型响应超时'); throw error }
  finally { clearTimeout(timer) }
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
    if (end - start < 0.2 - 1e-9) throw new Error(`素材 ${source.name} 的剪辑区间过短`)
    return { id: String(shot.id || id()), sourceId: source.id, start: Number(start.toFixed(3)), end: Number(end.toFixed(3)), cropX: clamp(shot.cropX ?? 0.5, 0, 1), cropY: clamp(shot.cropY ?? 0.5, 0, 1), sourceVolume: clamp(shot.sourceVolume ?? 1, 0, 2), sourceMuted: typeof shot.sourceMuted === 'boolean' ? shot.sourceMuted : undefined, caption: String(shot.caption || '').slice(0, 80), role: String(shot.role || '').slice(0, 80), reason: String(shot.reason || '').slice(0, 180), transition: TRANSITIONS.includes(shot.transition) ? shot.transition : undefined, locked: Boolean(shot.locked) }
  })
}

function inferAspect(sources) {
  const portraitSeconds = sources.reduce((total, source) => total + (source.height > source.width ? source.duration : 0), 0)
  const landscapeSeconds = sources.reduce((total, source) => total + (source.width >= source.height ? source.duration : 0), 0)
  return portraitSeconds > landscapeSeconds ? '9:16' : '16:9'
}

// Validate renderability before saving; source coverage is guided by the prompt.
// Retry malformed plans without requiring every source to appear.
async function completeRoughCutPlan(plan, sources, previousShots, repair) {
  const byId = new Map(sources.map(source => [source.id, source]))
  const locked = previousShots.filter(shot => shot.locked && byId.has(shot.sourceId))
  function validate(candidate) {
    if (!Array.isArray(candidate?.shots)) throw new Error('模型未给出可用分镜')
    if (candidate.shots.length > 100) throw new Error('分镜数量超过 100 个，请精简重复镜头')
    for (const shot of [...candidate.shots, ...locked]) {
      const source = byId.get(shot?.sourceId)
      if (!source) throw new Error('分镜引用了不存在或未启用的素材')
      if (!Number.isFinite(shot.start) || !Number.isFinite(shot.end) || shot.start < 0 || shot.end > source.duration || shot.end - shot.start < 0.2 - 1e-9) {
        throw new Error(`素材 ${source.name} 的剪辑区间无效，必须在原片范围内且至少 0.2 秒`)
      }
    }
    const shots = sanitizeShots(candidate.shots, sources).filter(shot => !locked.some(item => item.sourceId === shot.sourceId && Math.min(item.end, shot.end) > Math.max(item.start, shot.start)))
    for (const shot of locked) shots.splice(Math.min(previousShots.indexOf(shot), shots.length), 0, shot)
    if (!shots.length) throw new Error('模型未给出可用镜头')
    if (shots.length > 100) throw new Error('含锁定镜头的分镜数量超过 100 个')
    return { shots, reason: candidate.reason }
  }
  try { return validate(plan) }
  catch (error) {
    const revised = await repair(error.message)
    try { return validate(revised) }
    catch (error) { throw new Error(`粗剪方案无法生成预览：${error.message}。未替换原剪辑，请重试。`) }
  }
}

const TRANSITIONS = ['none', 'fade', 'wipeleft', 'slideup', 'wiperight', 'circleopen']
const DEFAULT_TRANSITIONS = ['fade', 'wipeleft', 'slideup', 'wiperight', 'circleopen']
const transitionFor = (project, index) => index === 0 ? 'none' : TRANSITIONS.includes(project.shots[index]?.transition) ? project.shots[index].transition : project.motionTransitions ? DEFAULT_TRANSITIONS[(index - 1) % DEFAULT_TRANSITIONS.length] : 'none'
const transitionLength = (left, right) => Math.min(0.4, (left.end - left.start) / 3, (right.end - right.start) / 3)
const timelineDuration = (project) => project.shots.reduce((sum, shot) => sum + shot.end - shot.start, 0) - project.shots.slice(1).reduce((sum, shot, index) => sum + (transitionFor(project, index + 1) === 'none' ? 0 : transitionLength(project.shots[index], shot)), 0)
const imageData = async (file) => `data:image/jpeg;base64,${(await fs.readFile(file)).toString('base64')}`
const materialHash = (value) => /^[a-f0-9]{64}$/.test(String(value || ''))

async function fingerprint(file) {
  const hash = crypto.createHash('sha256')
  for await (const chunk of fsSync.createReadStream(file)) hash.update(chunk)
  return hash.digest('hex')
}

function sanitizeVisuals(items, duration) {
  if (!Array.isArray(items)) throw new Error('视觉轨道格式错误')
  return items.slice(0, 100).flatMap((item) => {
    const start = clamp(item.start, 0, duration)
    const end = clamp(item.end, 0, duration)
    if (item.type === 'title') {
      if (!String(item.text || '').trim()) throw new Error('片头主标题不能为空')
      if (end - start < 0.2) throw new Error('动态片头时长至少为 0.2 秒')
      return [{ id: String(item.id || id()), type: 'title', text: [...String(item.text).trim()].slice(0, 8).join(''),
        ...(Array.isArray(item.lines) && item.lines.length === 2 && item.lines.every(line => typeof line === 'string' && line.length > 0) && item.lines.join('') === [...String(item.text).trim()].slice(0, 8).join('') ? { lines: item.lines } : {}),
        ...( ['label', 'outro'].includes(item.variant) ? { variant: item.variant } : {}),
        subtitle: [...String(item.subtitle || '').trim()].slice(0, 22).join(''),
        style: normalizeStyle(item.style),
        position: ['top','center','bottom'].includes(item.position) ? item.position : 'top',
        accent: /^#[0-9a-f]{6}$/i.test(item.accent) ? item.accent : '#e2d7b5', start, end }]
    }
    if (end - start < 0.2 || !String(item.text || '').trim()) return []
    return [{ id: String(item.id || id()), type: 'text', text: String(item.text).slice(0, 80), start, end }]
  })
}

function registerVideoHandlers({ ipcMain, dialog, getProjectRoot, getSettings }) {
  async function previewVideoFile(file) {
    const name = path.basename(file)
    const stat = await fs.stat(file)
    const size = stat.size
    if (!VIDEO_EXTENSIONS.has(path.extname(file).toLowerCase())) return { path: file, name, size, error: '不支持的视频格式' }
    let folder
    try {
      const library = await readLibrary()
      let cacheHit = false
      if (Object.values(library.items || {}).some((item) => item.summary)) {
        const cachedPath = library.paths[file]
        const hash = cachedPath?.size === size && cachedPath?.mtimeMs === stat.mtimeMs ? cachedPath.hash : await fingerprint(file)
        const cached = library.items[hash]
        if (cached?.summary) cacheHit = await fs.access(cached.path).then(() => true, () => false)
      }
      const metadata = await probe(file)
      folder = await fs.mkdtemp(path.join(os.tmpdir(), 'xhs-video-preview-'))
      const frame = path.join(folder, 'frame.jpg')
      await command('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', file, '-frames:v', '1', '-vf', 'scale=480:-2', '-q:v', '5', '-y', frame])
      return { path: file, name, size, duration: metadata.duration, width: metadata.width, height: metadata.height, thumb: await imageData(frame), cacheHit }
    } catch (error) { return { path: file, name, size, error: error.message } }
    finally { if (folder) await fs.rm(folder, { recursive: true, force: true }) }
  }
  const root = () => {
    const selected = getProjectRoot()
    if (!selected) throw new Error('请先选择或创建项目')
    return path.join(selected, '宣传视频')
  }
  const projectPath = (projectId) => path.join(root(), projectId, 'project.json')
  const libraryFolder = (workspace = root()) => path.join(workspace, '素材库')
  const libraryPath = (workspace = root()) => path.join(libraryFolder(workspace), 'index.json')
  const active = new Map()
  const progress = (event, phase, current, total, label, detail = {}) => event.sender.send('video:progress', { phase, current, total, label, ...detail })
  async function readLibrary(workspace = root()) {
    try {
      const library = JSON.parse(await fs.readFile(libraryPath(workspace), 'utf8'))
      for (const item of Object.values(library.items || {})) {
        const candidate = path.join(libraryFolder(workspace), item.hash, path.basename(item.path))
        try { await fs.access(candidate); item.path = candidate } catch { /* Keep the recorded path for error reporting. */ }
        for (const frame of item.frames || []) {
          const image = path.join(libraryFolder(workspace), item.hash, 'frames', path.basename(frame.file))
          try { await fs.access(image); frame.file = image } catch { /* Keep the recorded path. */ }
        }
      }
      return library
    } catch (error) {
      if (error.code === 'ENOENT') return { items: {}, paths: {} }
      throw error
    }
  }
  async function saveLibrary(library, workspace = root()) {
    await fs.mkdir(libraryFolder(workspace), { recursive: true })
    await writeJson(libraryPath(workspace), library)
  }
  function materialSource(item, name = item.name) {
    return { id: id(), hash: item.hash, path: item.path, name, duration: item.duration, width: item.width, height: item.height, hasAudio: item.hasAudio, enabled: true, mustInclude: false, summary: item.summary || '', frameInsights: item.frameInsights || [], frames: item.frames || [], thumb: item.thumb || '', cached: Boolean(item.summary) }
  }
  async function load(projectId) {
    if (!/^[a-f0-9-]{36}$/.test(String(projectId))) throw new Error('无效的视频工程')
    const file = projectPath(projectId)
    const project = JSON.parse(await fs.readFile(file, 'utf8'))
    Object.defineProperty(project, '__projectFile', { value: file })
    project.visualOverlays ||= []
    project.audioClips ||= []
    project.motionTransitions ??= false
    migrateTitleTrack(project)
    const previousVisuals = JSON.stringify([project.visualOverlays, project.polish])
    syncTitleMetadata(project)
    if (JSON.stringify([project.visualOverlays, project.polish]) !== previousVisuals) { project.version += 1; project.status = 'edited' }
    delete project.introTitle
    const workspace = path.dirname(path.dirname(file))
    for (const source of project.sources || []) if (source.hash) {
      const candidate = path.join(libraryFolder(workspace), source.hash, path.basename(source.path))
      try { await fs.access(candidate); source.path = candidate } catch { /* The source may still exist at its recorded path. */ }
      source.frameInsights ||= []
    }
    for (const clip of project.audioClips) {
      const candidate = path.join(path.dirname(file), 'audio', path.basename(clip.path))
      try { await fs.access(candidate); clip.path = candidate } catch { /* Legacy clips may still point outside the project. */ }
    }
    return project
  }
  async function save(project) {
    project.updatedAt = new Date().toISOString()
    await writeJson(project.__projectFile || projectPath(project.id), project)
    return project
  }
  async function withErrors(callback) {
    try { return { ok: true, ...await callback() } }
    catch (error) { return { ok: false, error: error.message || String(error) } }
  }

  ipcMain.handle('video:list', () => withErrors(async () => {
    const workspace = root()
    await fs.mkdir(workspace, { recursive: true })
    const entries = await fs.readdir(workspace, { withFileTypes: true })
    const projects = []
    for (const entry of entries) if (entry.isDirectory() && /^[a-f0-9-]{36}$/.test(entry.name)) {
      try { const project = JSON.parse(await fs.readFile(path.join(workspace, entry.name, 'project.json'), 'utf8')); projects.push({ id: project.id, name: project.name, updatedAt: project.updatedAt, duration: timelineDuration(project) }) } catch { /* Skip damaged entry. */ }
    }
    return { projects: projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) }
  }))
  ipcMain.handle('video:create', () => withErrors(async () => {
    const project = { id: id(), name: `宣传视频 ${new Date().toLocaleDateString('zh-CN')}`, brief: '', aspect: '16:9', audioMode: 'mute', motionTransitions: true, sources: [], shots: [], visualOverlays: [], audioClips: [], status: 'new', updatedAt: new Date().toISOString(), previewVersion: 0, version: 0 }
    const file = projectPath(project.id)
    Object.defineProperty(project, '__projectFile', { value: file })
    await fs.mkdir(path.dirname(file), { recursive: true })
    await save(project)
    return { project }
  }))
  ipcMain.handle('video:get', (_event, projectId) => withErrors(async () => ({ project: await load(projectId) })))
  ipcMain.handle('video:library', () => withErrors(async () => {
    const library = await readLibrary()
    return { materials: Object.values(library.items).map(({ frames, frameInsights, ...item }) => ({ ...item, frameCount: frames?.length || 0 })).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) }
  }))
  ipcMain.handle('video:cache-detail', (_event, hash, offset = 0) => withErrors(async () => {
    if (!materialHash(hash)) throw new Error('无效的素材缓存')
    const library = await readLibrary()
    const item = library.items[hash]
    if (!item) throw new Error('缓存已不存在')
    const start = clamp(offset, 0, item.frames?.length || 0)
    const slice = (item.frames || []).slice(start, start + 24)
    const fallbackInsight = (at) => {
      const row = String(item.summary || '').split('\n').find((line) => { const match = line.match(/^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)秒：/); return match && at >= Number(match[1]) - 0.1 && at <= Number(match[2]) + 0.1 }) || String(item.summary || '').split('\n')[0] || ''
      if (!row) return null
      const description = row.split('；推荐：')[0].replace(/^\d+(?:\.\d+)?-\d+(?:\.\d+)?秒：/, '')
      const marker = `${at.toFixed(1)}秒：`
      const start = description.indexOf(marker)
      const next = start >= 0 ? description.slice(start + marker.length).search(/；\d+(?:\.\d+)?秒：/) : -1
      const scene = start >= 0 ? description.slice(start + marker.length, next >= 0 ? start + marker.length + next : undefined).trim() : description.trim()
      return { at, scene: scene.slice(0, 300), action: '', quality: (row.split('；画质：')[1] || '').slice(0, 180), recommendation: (row.split('；推荐：')[1] || '').split('；画质：')[0].slice(0, 180), scope: 'segment' }
    }
    const frames = await Promise.all(slice.map(async (frame, index) => ({
      at: frame.at, thumbnail: await imageData(frame.file).catch(() => ''),
      insight: item.frameInsights?.[start + index] || fallbackInsight(frame.at),
    })))
    return { material: { hash: item.hash, name: item.name, duration: item.duration, width: item.width, height: item.height, hasAudio: item.hasAudio, summary: item.summary, thumb: item.thumb, frameCount: item.frames?.length || 0, updatedAt: item.updatedAt }, frames, nextOffset: start + frames.length }
  }))
  ipcMain.handle('video:delete', (_event, projectId) => withErrors(async () => {
    if (!/^[a-f0-9-]{36}$/.test(String(projectId))) throw new Error('无效的视频工程')
    if (active.has(projectId)) throw new Error('视频正在处理，完成后再删除')
    const project = await load(projectId)
    await fs.rm(path.dirname(project.__projectFile), { recursive: true })
    return { deletedId: projectId }
  }))
  ipcMain.handle('video:source-delete', (_event, projectId, sourceId) => withErrors(async () => {
    if (active.has(projectId)) throw new Error('视频正在处理，完成后再移除素材')
    const project = await load(projectId)
    const source = project.sources.find((item) => item.id === sourceId)
    if (!source) throw new Error('视频素材已不存在')
    project.sources = project.sources.filter((item) => item.id !== sourceId)
    project.shots = project.shots.filter((shot) => shot.sourceId !== sourceId)
    project.visualOverlays = sanitizeVisuals(project.visualOverlays, timelineDuration(project))
    project.audioClips = sanitizeAudio(project.audioClips, timelineDuration(project))
    if (!project.shots.length) project.durationReason = ''
    project.version += 1
    project.previewVersion = 0
    project.status = 'edited'
    await save(project)
    const ownedFolder = path.join(path.dirname(project.__projectFile), 'media') + path.sep
    if (source.path.startsWith(ownedFolder) && !project.sources.some((item) => item.path === source.path)) await fs.rm(source.path, { force: true })
    return { project }
  }))
  ipcMain.handle('video:cache-delete', (_event, hash) => withErrors(async () => {
    if (!materialHash(hash)) throw new Error('无效的素材缓存')
    if (active.size) throw new Error('有视频正在分析，完成后再删除缓存')
    const workspace = root()
    const library = await readLibrary(workspace)
    const item = library.items[hash]
    if (!item) throw new Error('缓存已不存在')
    const entries = await fs.readdir(workspace, { withFileTypes: true })
    let detachedProjects = 0
    for (const entry of entries) if (entry.isDirectory() && /^[a-f0-9-]{36}$/.test(entry.name)) {
      const file = path.join(workspace, entry.name, 'project.json')
      let project
      try { project = JSON.parse(await fs.readFile(file, 'utf8')) } catch { continue }
      const references = (project.sources || []).filter((source) => source.hash === hash)
      if (!references.length) continue
      const mediaFolder = path.join(workspace, entry.name, 'media')
      await fs.mkdir(mediaFolder, { recursive: true })
      for (const source of references) {
        const stored = path.join(mediaFolder, `${source.id}${path.extname(item.path)}`)
        try { await fs.link(item.path, stored) } catch (error) {
          if (error.code !== 'EEXIST') await fs.copyFile(item.path, stored)
        }
        source.path = stored
        delete source.hash
        source.cached = false
        source.frames = []
        source.frameInsights = []
        source.summary = ''
      }
      project.updatedAt = new Date().toISOString()
      await writeJson(file, project)
      detachedProjects += 1
    }
    delete library.items[hash]
    for (const [file, cached] of Object.entries(library.paths || {})) if (cached.hash === hash) delete library.paths[file]
    await saveLibrary(library, workspace)
    await fs.rm(path.join(libraryFolder(workspace), hash), { recursive: true, force: true })
    return { deletedHash: hash, detachedProjects }
  }))
  ipcMain.handle('video:add-library', (_event, projectId, hashes) => withErrors(async () => {
    const project = await load(projectId)
    const workspace = path.dirname(path.dirname(project.__projectFile))
    const library = await readLibrary(workspace)
    const existing = new Set(project.sources.map((source) => source.hash))
    for (const hash of Array.isArray(hashes) ? hashes : []) {
      const item = library.items[String(hash)]
      if (!item || existing.has(hash)) continue
      await fs.access(item.path)
      project.sources.push(materialSource(item))
      existing.add(hash)
    }
    if (!project.shots.length && project.sources.length) project.aspect = inferAspect(project.sources)
    await save(project)
    return { project }
  }))
  ipcMain.handle('video:choose', () => withErrors(async () => {
    const selection = await dialog.showOpenDialog({ properties: ['openFile', 'multiSelections'], filters: [{ name: '视频', extensions: [...VIDEO_EXTENSIONS].map((ext) => ext.slice(1)) }] })
    if (selection.canceled) return { files: [] }
    return { files: await Promise.all(selection.filePaths.map(previewVideoFile)) }
  }))
  ipcMain.handle('video:preview-files', (_event, paths) => withErrors(async () => {
    if (!Array.isArray(paths) || paths.some((file) => typeof file !== 'string')) throw new Error('无效的视频文件')
    return { files: await Promise.all([...new Set(paths)].map(previewVideoFile)) }
  }))
  async function importVideoFiles(event, projectId, filePaths) {
    const project = await load(projectId)
    const workspace = path.dirname(path.dirname(project.__projectFile))
    if (!Array.isArray(filePaths) || !filePaths.length) return { project }
    if (filePaths.some((file) => typeof file !== 'string' || !VIDEO_EXTENSIONS.has(path.extname(file).toLowerCase()))) throw new Error('请选择支持的视频文件')
    const uniquePaths = [...new Set(filePaths)]
    const existing = new Set(project.sources.map((source) => source.hash))
    const library = await readLibrary(workspace)
    const errors = []
    let reused = 0
    for (let index = 0; index < uniquePaths.length; index++) {
      const file = uniquePaths[index]
      try {
        progress(event, 'importing', index, uniquePaths.length, `正在整理 ${path.basename(file)}`)
        const stat = await fs.stat(file)
        const cachedPath = library.paths[file]
        const hash = cachedPath?.size === stat.size && cachedPath?.mtimeMs === stat.mtimeMs ? cachedPath.hash : await fingerprint(file)
        if (existing.has(hash)) { reused += 1; continue }
        let item = library.items[hash]
        if (item) {
          try { await fs.access(item.path) } catch { item = null }
        }
        if (!item) {
          const metadata = await probe(file)
          const materialFolder = path.join(libraryFolder(workspace), hash)
          await fs.mkdir(materialFolder, { recursive: true })
          const stored = path.join(materialFolder, `source${path.extname(file).toLowerCase()}`)
          await fs.copyFile(file, stored)
          const thumbFile = path.join(materialFolder, 'thumb.jpg')
          await command('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-ss', String(Math.min(0.5, metadata.duration / 2)), '-i', stored, '-frames:v', '1', '-vf', 'scale=320:-2', '-q:v', '6', '-y', thumbFile])
          item = { hash, path: stored, name: path.basename(file), ...metadata, thumb: await imageData(thumbFile), summary: '', frames: [], updatedAt: new Date().toISOString() }
          library.items[hash] = item
        } else reused += 1
        library.paths[file] = { hash, size: stat.size, mtimeMs: stat.mtimeMs }
        project.sources.push(materialSource(item, path.basename(file)))
        existing.add(hash)
        progress(event, 'importing', index + 1, uniquePaths.length, `${path.basename(file)} 已加入素材库`, { sourceName: path.basename(file), thumbnail: item.thumb, reused: Boolean(item.summary) })
      } catch (error) { errors.push(`${path.basename(file)}：${error.message}`) }
    }
    if (!project.shots.length && project.sources.length) project.aspect = inferAspect(project.sources)
    await saveLibrary(library, workspace)
    await save(project)
    progress(event, 'selected', project.sources.length, project.sources.length, `素材已导入，${reused} 段复用缓存`)
    return { project, errors, reused }
  }
  ipcMain.handle('video:import', (event, projectId, filePaths) => withErrors(() => importVideoFiles(event, projectId, filePaths)))
  ipcMain.handle('video:select', (event, projectId) => withErrors(async () => {
    const selection = await dialog.showOpenDialog({ properties: ['openFile', 'multiSelections'], filters: [{ name: '视频', extensions: [...VIDEO_EXTENSIONS].map((ext) => ext.slice(1)) }] })
    return importVideoFiles(event, projectId, selection.canceled ? [] : selection.filePaths)
  }))
  ipcMain.handle('video:save', (_event, projectId, changes) => withErrors(async () => {
    if(active.has(projectId))throw new Error('视频正在处理，完成后再保存')
    const project = await load(projectId)
    const previousRenderSettings = JSON.stringify([project.aspect, project.audioMode, project.motionTransitions, project.visualOverlays, project.audioClips, project.shots, project.polish?.look])
    if (changes.editProtected === true) project.editProtected = true
    if (typeof changes.name === 'string') project.name = changes.name.trim().slice(0, 80) || project.name
    if (typeof changes.brief === 'string') project.brief = changes.brief.trim().slice(0, 1500)
    if (changes.aspect === '16:9' || changes.aspect === '9:16') project.aspect = changes.aspect
    if (changes.audioMode === 'mute' || changes.audioMode === 'keep') project.audioMode = changes.audioMode
    if (typeof changes.motionTransitions === 'boolean') project.motionTransitions = changes.motionTransitions
    if (Array.isArray(changes.sources)) {
      const states = new Map(changes.sources.map((source) => [source.id, source]))
      project.sources.forEach((source) => { if (states.has(source.id)) { source.enabled = states.get(source.id).enabled !== false; source.mustInclude = Boolean(states.get(source.id).mustInclude); if (typeof states.get(source.id).summary === 'string') source.summary = states.get(source.id).summary.slice(0, 4000) } })
    }
    if (Array.isArray(changes.shots)) project.shots = sanitizeShots(changes.shots, project.sources)
    if (Array.isArray(changes.visualOverlays)) project.visualOverlays = sanitizeVisuals(changes.visualOverlays, timelineDuration(project))
    if (Array.isArray(changes.audioClips)) project.audioClips = sanitizeAudio(changes.audioClips, timelineDuration(project))
    syncTitleMetadata(project)
    if (previousRenderSettings !== JSON.stringify([project.aspect, project.audioMode, project.motionTransitions, project.visualOverlays, project.audioClips, project.shots, project.polish?.look])) { project.version += 1; project.status = 'edited' }
    await save(project)
    return { project }
  }))
  ipcMain.handle('video:select-music', (_event, projectId, options = {}) => withErrors(async () => {
    if(active.has(projectId))throw new Error('视频正在处理，完成后再添加音频')
    const project = await load(projectId)
    const previous = options.replaceId ? project.audioClips.find(clip => clip.id === options.replaceId) : null
    if (options.replaceId && !previous) throw new Error('要替换的配乐不存在')
    if (!previous && project.audioClips.length >= 30) throw new Error('最多添加 30 段配乐')
    if (timelineDuration(project) < .2) throw new Error('请先完成视频剪辑，再添加配乐')
    const selection = options.path ? { canceled: false, filePaths: [String(options.path)] } : await dialog.showOpenDialog({ properties: ['openFile'], filters: [{ name: '音频', extensions: ['mp3', 'wav', 'm4a', 'aac', 'flac'] }] })
    if (selection.canceled || !selection.filePaths.length) return { project }
    const chosen = selection.filePaths[0]
    if (!/\.(mp3|wav|m4a|aac|flac)$/i.test(chosen)) throw new Error('请选择 MP3、WAV、M4A、AAC 或 FLAC 音频')
    const raw = await command('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type', '-of', 'json', chosen])
    if (!JSON.parse(raw).streams?.some(stream => stream.codec_type === 'audio')) throw new Error('文件中没有可用音频')
    const musicDuration = Number(JSON.parse(raw).format?.duration)
    if (!Number.isFinite(musicDuration) || musicDuration < 0.2) throw new Error('音频文件时长无效')
    const audioId = id()
    const audioFolder = path.join(path.dirname(project.__projectFile), 'audio')
    await fs.mkdir(audioFolder, { recursive: true })
    const musicPath = path.join(audioFolder, `${audioId}${path.extname(chosen).toLowerCase()}`)
    await fs.copyFile(chosen, musicPath)
    const clip = { id: previous?.id || audioId, start: 0, trimStart: 0, duration: Math.min(musicDuration, timelineDuration(project)), volume: .25, fadeIn: .5, fadeOut: 1, loop: false, ducking: true, duckVolume: .25, ...previous, path: musicPath, name: path.basename(chosen), sourceDuration: musicDuration }
    project.audioClips = sanitizeAudio(previous ? project.audioClips.map(item => item.id === previous.id ? clip : item) : [...project.audioClips, clip], timelineDuration(project))
    project.version += 1
    project.status = 'edited'
    await save(project)
    return { project }
  }))
  ipcMain.handle('video:generate', (event, projectId) => withErrors(async () => {
    const project = await load(projectId)
    const workspace = path.dirname(path.dirname(project.__projectFile))
    const sources = project.sources.filter((source) => source.enabled && source.duration > 0)
    if (!sources.length) throw new Error('请先选择可用的视频素材')
    if (sources.length > 100) throw new Error('每段素材都需要入片，单个工程最多支持 100 段参与粗剪的素材')
    if (active.has(projectId)) throw new Error('这个视频工程正在处理')
    active.set(projectId, true)
    try {
      const settings = await getSettings()
      if (!settings.apiKey || !settings.baseUrl || !settings.visionModel || !settings.model) throw new Error('请先在设置中填写文字模型、视觉模型和 API Key；手动剪辑与导出仍可使用')
      const library = await readLibrary(workspace)
      sources.forEach((source, index) => {
        const cached = source.hash && library.items[source.hash]
        progress(event, 'analyzing', 0, sources.length, `${source.name} 等待分析`, {
          kind: 'source-ready', sourceId: source.id, sourceName: source.name, sourceIndex: index,
          sourceTotal: sources.length, sourceDuration: source.duration, thumbnail: source.thumb,
          reused: Boolean(source.summary || cached?.summary),
        })
      })
      for (let index = 0; index < sources.length; index++) {
        const source = sources[index]
        const cached = source.hash && library.items[source.hash]
        if (!source.summary && cached?.summary) { source.summary = cached.summary; source.frames = cached.frames || []; source.frameInsights = cached.frameInsights || []; source.cached = true }
        if (source.summary) progress(event, 'analyzing', index + 1, sources.length, `${source.name} 已命中缓存，分析完成`, { kind: 'cache-hit', sourceId: source.id, sourceName: source.name, sourceIndex: index, sourceTotal: sources.length, thumbnail: source.thumb, insight: source.summary.split('\n')[0]?.slice(0, 110), reused: true })
        if (!source.summary) {
          progress(event, 'analyzing', index, sources.length, `正在分析 ${source.name}`, { kind: 'source-start', sourceId: source.id, sourceName: source.name, sourceIndex: index, sourceTotal: sources.length, thumbnail: source.thumb })
          const folder = source.hash ? path.join(libraryFolder(workspace), source.hash, 'frames') : path.join(path.dirname(project.__projectFile), 'frames', source.id)
          await fs.mkdir(folder, { recursive: true })
          const batchId = id()
          progress(event, 'extracting', index, sources.length, `正在以每 2 秒一帧扫描 ${source.name}`, { sourceName: source.name, thumbnail: source.thumb })
          await command('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', source.path, '-vf', 'fps=1/2:start_time=0:round=up,scale=640:-2', '-q:v', '5', '-start_number', '0', '-y', path.join(folder, `${batchId}-%04d.jpg`)])
          const frameFiles = (await fs.readdir(folder)).filter((file) => file.startsWith(`${batchId}-`) && file.endsWith('.jpg')).sort()
          if (!frameFiles.length) throw new Error(`${source.name} 没有可分析的画面`)
          source.frames = frameFiles.map((file, frameIndex) => ({ at: Math.min(frameIndex * 2, Math.max(0, source.duration - 0.05)), file: path.join(folder, file) }))
          source.frameInsights = []
          progress(event, 'extracting', index + 1, sources.length, `${source.name} 已提取 ${source.frames.length} 帧`, { sourceName: source.name, thumbnail: source.thumb, frameCount: source.frames.length })
          const descriptions = []
          for (let offset = 0; offset < source.frames.length; offset += 8) {
            const group = source.frames.slice(offset, offset + 8)
            const content = [{ type: 'text', text: `按顺序逐帧理解这些来自同一视频的画面。时间戳：${group.map((frame) => frame.at.toFixed(1)).join('、')} 秒。只依据可见内容，不猜测品牌、人物身份或活动。只输出 JSON，先写 frames 数组并按图片顺序逐帧填写，再写整体概述：{"frames":[{"scene":"该帧可见场景","action":"该帧可见动作","quality":"该帧画质","recommendation":"是否适合入片及原因"}],"summary":"这段画面的客观概述","bestMoment":"建议使用的画面及原因","quality":"整体画质"}。frames 数量与图片数量相同，顺序一一对应。` }]
            const thumbnails = []
            for (let groupIndex = 0; groupIndex < group.length; groupIndex++) {
              const frame = group[groupIndex]
              const thumbnail = `data:image/jpeg;base64,${(await fs.readFile(frame.file)).toString('base64')}`
              thumbnails.push(thumbnail)
              progress(event, 'analyzing', offset + groupIndex, source.frames.length, `正在识别 ${source.name} · ${frame.at.toFixed(0)} 秒`, { kind: 'frame-queued', sourceId: source.id, sourceHash: source.hash, sourceName: source.name, frameIndex: offset + groupIndex, frameAt: frame.at, frameCount: source.frames.length, thumbnail })
              content.push({ type: 'image_url', image_url: { url: thumbnail } })
            }
            progress(event, 'analyzing', offset, source.frames.length, `正在理解 ${source.name} · ${group[0].at.toFixed(0)} 秒`, { kind: 'batch-start', sourceId: source.id, sourceName: source.name, frameIndex: offset, frameAt: group[0].at, frameCount: source.frames.length })
            const lastFrameDraft = new Map()
            const lastFrameAt = new Map()
            const result = await askModel(settings, content, true, (_chunk, raw) => {
              const partial = partialJsonArrayObjects(raw, 'frames')
              for (const [frameInGroup, current] of partial.entries()) {
                if (frameInGroup >= group.length) break
                const insight = {
                  at: group[frameInGroup].at,
                  scene: partialJsonString(current.raw, 'scene').slice(0, 250),
                  action: partialJsonString(current.raw, 'action').slice(0, 250),
                  quality: partialJsonString(current.raw, 'quality').slice(0, 120),
                  recommendation: partialJsonString(current.raw, 'recommendation').slice(0, 250),
                  scope: 'frame',
                }
                const signature = JSON.stringify(insight)
                const previous = lastFrameDraft.get(frameInGroup)
                if (signature !== previous && (current.complete || !previous || Date.now() - (lastFrameAt.get(frameInGroup) || 0) > 70 || signature.length - previous.length > 20)) {
                  lastFrameDraft.set(frameInGroup, signature)
                  lastFrameAt.set(frameInGroup, Date.now())
                  progress(event, 'analyzing', offset + frameInGroup, source.frames.length, `正在理解 ${source.name} · ${group[frameInGroup].at.toFixed(0)} 秒`, { kind: 'frame-stream', sourceId: source.id, sourceName: source.name, sourceIndex: index, sourceTotal: sources.length, frameIndex: offset + frameInGroup, frameAt: group[frameInGroup].at, frameCount: source.frames.length, frameInsight: insight })
                }
              }
            })
            descriptions.push(`${group[0].at.toFixed(1)}-${group.at(-1).at.toFixed(1)}秒：${String(result.summary || '')}；推荐：${String(result.bestMoment || '')}；画质：${String(result.quality || '')}`)
            for (let groupIndex = 0; groupIndex < group.length; groupIndex++) {
              const frame = group[groupIndex]
              const detail = Array.isArray(result.frames) && result.frames[groupIndex] && typeof result.frames[groupIndex] === 'object' ? result.frames[groupIndex] : null
              const frameInsight = { at: frame.at, scene: String(detail?.scene || result.summary || '已识别画面').slice(0, 250), action: String(detail?.action || '').slice(0, 250), quality: String(detail?.quality || result.quality || '').slice(0, 120), recommendation: String(detail?.recommendation || result.bestMoment || '').slice(0, 250), scope: detail ? 'frame' : 'segment' }
              source.frameInsights.push(frameInsight)
              progress(event, 'analyzing', offset + groupIndex + 1, source.frames.length, `已识别 ${source.name} · ${frame.at.toFixed(0)} 秒`, { kind: 'frame-done', sourceId: source.id, sourceHash: source.hash, sourceName: source.name, frameIndex: offset + groupIndex, frameAt: frame.at, frameCount: source.frames.length, thumbnail: thumbnails[groupIndex], frameInsight })
            }
          }
          source.summary = descriptions.join('\n')
          if (cached) { cached.summary = source.summary; cached.frames = source.frames; cached.frameInsights = source.frameInsights; cached.updatedAt = new Date().toISOString(); await saveLibrary(library, workspace) }
          await save(project)
        }
        progress(event, 'analyzing', index + 1, sources.length, `${source.name} 分析完成`, { sourceName: source.name, thumbnail: source.thumb, insight: source.summary.split('\n')[0]?.slice(0, 110), reused: Boolean(source.cached) })
        progress(event, 'analyzing', index + 1, sources.length, `${source.name} ${source.cached ? '已复用缓存' : '分析完成'}`, { kind: 'source-complete', sourceId: source.id, sourceName: source.name, sourceIndex: index, sourceTotal: sources.length, thumbnail: source.thumb, reused: Boolean(source.cached) })
      }
      progress(event, 'planning', 0, sources.length, '正在比较素材并规划分镜', { kind: 'planning-start' })
      for (let index = 0; index < sources.length; index++) progress(event, 'planning', index + 1, sources.length, `已纳入 ${sources[index].name} 的画面理解`, { kind: 'planning-source', sourceId: sources[index].id, sourceName: sources[index].name, thumbnail: sources[index].thumb, insight: sources[index].summary.split('\n')[0]?.slice(0, 140) })
      const lockedShots = project.shots.filter((shot) => shot.locked && sources.some(source => source.id === shot.sourceId))
      let lastReason = ''
      let lastReasonAt = 0
      const lastShotDraft = new Map()
      const lastShotAt = new Map()
      const planningPrompt = `你要在用户没有填写任何制作要求的情况下，依据素材内容自动完成宣传视频粗剪。先识别这些素材共同能表达的主题，再选出信息清晰、画面质量较好的自然片段，安排一个容易理解的开头、主体和结尾；素材不足时可以更短，不要为凑时长重复画面。只依据可见内容，不推断品牌、人物身份、活动性质或宣传承诺。画幅：${project.aspect}。素材：${JSON.stringify(sources.map((source) => ({ id: source.id, name: source.name, duration: source.duration, summary: source.summary, frameInsights: source.frameInsights })))}。已锁定镜头：${JSON.stringify(lockedShots)}。硬性要求：列出的每段素材必须至少选取一个有效片段，不能遗漏任何 sourceId；已有锁定镜头所覆盖的素材视为已选。由你根据画面内容决定每段素材的截取位置、片段时长和整体排列顺序，不要求使用完整原片，不统一截取开头，也不平均分配时长。总时长随有效内容自然变化，不得为了缩短成片而丢弃素材。保留已锁定镜头，避免重复其区间，返回的 shots 仅包含非锁定镜头，系统会合并锁定镜头。合并后的镜头总数不超过 100。只返回 JSON，先写 shots 数组再写 reason：{"shots":[{"sourceId":"素材id","start":0,"end":3.5,"role":"不超过12个汉字的镜头名称","reason":"选择原因","caption":"可选短字幕；没有确切依据时留空"}],"reason":"简短说明自动选择的主题与建议时长"}。每个片段必须在对应素材时长内，end 大于 start 且至少持续 0.2 秒，提交前逐一检查所有素材均已覆盖。`
      const planning = await askModel(settings, planningPrompt, false, (_chunk, raw) => {
        const partial = partialJsonArrayObjects(raw, 'shots')
        for (const [shotIndex, current] of partial.entries()) {
          if (shotIndex >= 100) break
          const draft = {
            sourceId: partialJsonString(current.raw, 'sourceId'),
            start: Number(current.raw.match(/"start"\s*:\s*(-?\d+(?:\.\d+)?)/)?.[1] || 0),
            end: Number(current.raw.match(/"end"\s*:\s*(-?\d+(?:\.\d+)?)/)?.[1] || 0),
            role: partialJsonString(current.raw, 'role').slice(0, 80),
            reason: partialJsonString(current.raw, 'reason').slice(0, 180),
          }
          const signature = JSON.stringify(draft)
          const previous = lastShotDraft.get(shotIndex)
          if (signature !== previous && (current.complete || !previous || Date.now() - (lastShotAt.get(shotIndex) || 0) > 70 || signature.length - previous.length > 20)) {
            lastShotDraft.set(shotIndex, signature)
            lastShotAt.set(shotIndex, Date.now())
            progress(event, 'planning', shotIndex, partial.length, `正在编排第 ${shotIndex + 1} 个镜头`, { kind: 'shot-stream', shotIndex, shotDraft: draft })
          }
        }
        const reason = partialJsonString(raw, 'reason').slice(0, 500)
        if (reason && reason !== lastReason && (Date.now() - lastReasonAt > 80 || reason.length - lastReason.length > 24)) { lastReason = reason; lastReasonAt = Date.now(); progress(event, 'planning', 0, sources.length, '正在生成分镜方案', { kind: 'planning-stream', insight: reason }) }
      })
      if (planning.reason && String(planning.reason) !== lastReason) progress(event, 'planning', 0, sources.length, '正在生成分镜方案', { kind: 'planning-stream', insight: String(planning.reason).slice(0, 500) })
      const completed = await completeRoughCutPlan(planning, sources, project.shots, async (issue) => {
        progress(event, 'planning', 0, sources.length, '正在修正无效分镜', { kind: 'planning-stream', insight: issue })
        return askModel(settings, `${planningPrompt}\n上一版分镜未通过校验：${issue}。上一版：${JSON.stringify(planning)}。请修正并返回完整分镜方案（不是仅返回补充镜头），结合所有素材的画面理解重新安排截取位置、时长和顺序。尽量覆盖所有素材，优先保证有效片段和自然衔接。`)
      })
      const generated = completed.shots
      delete project.polish
      project.editProtected = false
      project.audioClips = project.audioClips.filter(clip => clip.id !== 'polish-score')
      project.shots = generated
      let cursor = 0
      project.visualOverlays = generated.flatMap((shot, index) => {
        if (index && transitionFor(project, index) !== 'none') cursor -= transitionLength(generated[index - 1], shot)
        const start = cursor
        cursor += shot.end - shot.start
        return shot.caption.trim() ? [{ id: id(), type: 'text', text: shot.caption.trim(), start, end: cursor }] : []
      })
      project.durationReason = String(completed.reason || '根据画面内容选择有效片段并规划时长与顺序').slice(0, 500)
      project.version += 1
      project.status = 'planned'
      await save(project)
      generated.forEach((shot, index) => { const source = sources.find((item) => item.id === shot.sourceId); progress(event, 'planning', index + 1, generated.length, `已排定第 ${index + 1} 个镜头`, { kind: 'plan-shot', shotIndex: index, shotTotal: generated.length, shot: { id: shot.id, sourceName: source?.name || '', thumbnail: source?.thumb || '', start: shot.start, end: shot.end, role: shot.role, reason: shot.reason } }) })
      progress(event, 'planning', generated.length, generated.length, `已规划 ${generated.length} 个镜头 · ${Math.round(timelineDuration(project))} 秒`, { kind: 'planning-done', insight: project.durationReason })
      return { project }
    } finally { active.delete(projectId) }
  }))
  ipcMain.handle('video:polish', (event, projectId, overlays = []) => withErrors(async () => {
    if (active.has(projectId)) throw new Error('这个视频工程正在处理')
    const original = await load(projectId)
    if (!original.shots.length) throw new Error('请先完成粗剪')
    if (original.previewVersion !== original.version || !original.previewVersion) throw new Error('请先应用修改，再精修')
    active.set(projectId, true)
    const folder = path.dirname(original.__projectFile)
    const staging = path.join(folder, `polish-${id()}`)
    try {
      await fs.mkdir(staging, { recursive: true })
      progress(event, 'polishing', 1, 5, '正在分析全片构图、光线和运动，设计视觉方案', { polishStage: 0 })
      const mayReorder = !original.editProtected && !original.visualOverlays.length && !original.audioClips.length && !original.shots.some(shot => shot.locked)
      const candidates = original.shots.length <= 24 ? original.shots : [...original.shots.slice(0, 4), ...Array.from({ length: 20 }, (_, index) => original.shots[4 + Math.round((original.shots.length - 5) * index / 19)])]
      const content = [{ type: 'text', text: `你是高端动态海报与创意广告的视觉导演。为视频设计有艺术性、冲击力和节奏起伏的完整视觉包装，不能只做淡入小标题。画面允许大胆的立体字、撞色、笔触、切片和棱镜转场；统一风格，突出素材主题，保留观看实景的时间。不添加声音，不编造品牌、地点或数据。
片头固定两秒居中，title为4至8个汉字（尽量偶数字数，适合分成上下两行），subtitle不超过18字。titleLines是恰好两行的数组，两行拼接必须等于title，按词义断行，禁止切开词语（例如“科技模型/研学”，不要“科技模/型研学”）。只允许从以下五个style中选择一个贯穿全片，不能生成其他风格名，也不要总选kinetic；根据实际素材题材匹配：${Object.entries(themes).map(([key, theme]) => `${key}（${theme.name}）：${theme.description}`).join('；')}。
${mayReorder ? '可从前四个镜头中选择openingShotId。' : '保留第一个镜头作为开场。'} transitions仅在空间发生变化时fade，其余none，现有手动剪辑将保留。
look.palette为neutral/cool/warm。look.shots按shotId分别设计：motion为none/push/pull/left/right/punch，punch是有力度的快速推进后稳定。原片已经运动、人物明显活动、关键内容在边缘时用none；稳定的全景与细节可以push/pull，挑一个最值得强调的静物特写用punch。focusX/Y是主体归一化位置。exposure范围-0.035至0.035，warmth范围-0.025至0.025，正常曝光和色温为0。
中段挑2至3个镜头写label，每个2至6字，是有画面依据的主题关键词，别重复主标题、别使用虚构数字，作为大字海报切片。labelPosition选择top/bottom避让主体。accentCut为进入该镜头时的视觉衔接prism棱镜斜切/shutter分层快门/none，选2至3处形成节奏，别每镜头都加。同一空间的连续近景可none，场景或景别变化时用prism/shutter。未给画面的镜头不设计。
返回JSON：{"title":"","titleLines":["",""],"subtitle":"","style":"kinetic","openingShotId":"","transitions":[{"shotId":"","effect":"none"}],"look":{"palette":"cool","shots":[{"shotId":"","motion":"none","focusX":0.5,"focusY":0.5,"exposure":0,"warmth":0,"label":"","labelPosition":"bottom","accentCut":"prism"}]},"reason":""}。
镜头：${JSON.stringify(original.shots.map(shot=>({id:shot.id,role:shot.role,reason:shot.reason,locked:shot.locked})))}` }]
      for (let index=0;index<candidates.length;index++) {
        const shot=candidates[index], source=original.sources.find(x=>x.id===shot.sourceId)
        progress(event, 'polishing', 1, 5, `正在读取第 ${index + 1} / ${candidates.length} 个候选镜头`, { polishStage: 0, shotIndex: original.shots.indexOf(shot), polishTaskCurrent: index, polishTaskTotal: candidates.length })
        content.push({type:'text',text:`候选镜头 ${shot.id}：${source.summary?.slice(0,900)||shot.role}`})
        for (const fraction of [.15,.7]) {
          const frame=path.join(staging, `candidate-${index}-${fraction}.jpg`)
          await command('ffmpeg',['-hide_banner','-loglevel','error','-ss',String(shot.start+(shot.end-shot.start)*fraction),'-i',source.path,'-frames:v','1','-vf','scale=640:-2','-y',frame])
          content.push({type:'image_url',image_url:{url:await imageData(frame)}})
        }
      }
      progress(event, 'polishing', 1, 5, '画面已读取，正在分析构图并设计视觉方案', { polishStage: 0 })
      const raw=await askModel(await getSettings(),content,true)
      const plan=normalizePlan(raw,original)
      // Only analyzed candidates can become the opening.
      plan.look.shots = plan.look.shots.filter(item => candidates.some(shot => shot.id === item.shotId))
      if(!mayReorder || !original.shots.slice(0,4).some(s=>s.id===plan.openingShotId)) { plan.openingShotId=original.shots[0].id; }
      const refined=applyPlan(original,plan)
      Object.defineProperty(refined,'__projectFile',{value:original.__projectFile})
      const total=timelineDuration(refined)
      refined.polish.originalDuration=original.polish?.originalDuration || timelineDuration(original)
      refined.polish.notes.push('已制作动态艺术字片头')
      if (refined.polish.title.duration > refined.shots[0].end - refined.shots[0].start) refined.polish.notes.push('片头跨开场镜头连续呈现')
      progress(event,'polishing',2,5,'正在编排立体艺术字、画面节奏与转场', { polishStage: 1 })
      refined.polish.notes.push('1080p 高质量成片')
      progress(event,'polishing',3,5,'正在绘制动态海报并合成高清成片', { polishStage: 2 })
      const relay=(ev,phase,current,count,label,details)=>progress(ev,'polishing',3,5,label,{ ...details, polishStage: 2, ...((phase === 'polishing' || details?.kind === 'render-active') ? { polishTaskCurrent: current, polishTaskTotal: count } : {}) })
      await render(refined,staging,event,relay,overlays)
      progress(event,'polishing',4,5,'正在检查成片并保存原版', { polishStage: 3 })
      const probe=JSON.parse(await command('ffprobe',['-v','error','-show_entries','format=duration:stream=width,height','-of','json',path.join(staging,'preview.mp4')]))
      if(Math.abs(Number(probe.format.duration)-total)>.3)throw new Error('精修视频时长校验失败，已保留原版')
      if(!original.polish) {
        await fs.copyFile(path.join(folder,'preview.mp4'),path.join(folder,'original.mp4'))
        await writeJson(path.join(folder,'polish-original.json'),original)
      }
      // Render in isolation. Keep rollback copies until both media and metadata commit.
      await fs.copyFile(path.join(folder,'preview.mp4'),path.join(staging,'rollback.mp4'))
      try {
        await fs.copyFile(path.join(staging,'preview.mp4'),path.join(folder,'preview-next.mp4'))
        await fs.rename(path.join(folder,'preview-next.mp4'),path.join(folder,'preview.mp4'))
        await save(refined)
      } catch(error) {
        await fs.copyFile(path.join(staging,'rollback.mp4'),path.join(folder,'preview.mp4'))
        await save(original);throw error
      }
      progress(event,'polishing',5,5,'精修完成', { polishStage: 4 })
      return {project:refined}
    } finally { active.delete(projectId);await fs.rm(staging,{recursive:true,force:true}) }
  }))
  ipcMain.handle('video:restore-original', (_event, projectId) => withErrors(async () => {
    if(active.has(projectId))throw new Error('请等待当前操作完成')
    active.set(projectId,true)
    try {
      const current=await load(projectId)
      if(!current.polish)throw new Error('没有可恢复的原版')
      const folder=path.dirname(current.__projectFile)
      const original=JSON.parse(await fs.readFile(path.join(folder,'polish-original.json'),'utf8'))
      for (const source of original.sources) await fs.access(source.path)
      for (const clip of original.audioClips) await fs.access(clip.path)
      Object.defineProperty(original,'__projectFile',{value:current.__projectFile})
      original.version=current.version+1;original.previewVersion=original.version
      const rollback=path.join(folder,'restore-rollback.mp4')
      await fs.copyFile(path.join(folder,'preview.mp4'),rollback)
      try {
        await fs.copyFile(path.join(folder,'original.mp4'),path.join(folder,'preview-next.mp4'))
        await fs.rename(path.join(folder,'preview-next.mp4'),path.join(folder,'preview.mp4'))
        await save(original)
      } catch(error) { await fs.copyFile(rollback,path.join(folder,'preview.mp4'));await save(current);throw error }
      finally { await fs.rm(rollback,{force:true}) }
      return {project:original}
    } finally { active.delete(projectId) }
  }))
  ipcMain.handle('video:render', (event, projectId, overlays = []) => withErrors(async () => {
    if (active.has(projectId)) throw new Error('这个视频工程正在处理')
    const project = await load(projectId)
    active.set(projectId, true)
    try { return { project: await render(project, path.dirname(project.__projectFile), event, progress, overlays) } }
    finally { active.delete(projectId) }
  }))
  ipcMain.handle('video:export', (_event, projectId) => withErrors(async () => {
    const project = await load(projectId)
    if (project.previewVersion !== project.version) throw new Error('请先更新预览，再导出当前修改')
    const selected = await dialog.showSaveDialog({ defaultPath: `${project.name.replace(/[\\/:*?"<>|]/g, '-')}.mp4`, filters: [{ name: 'MP4 视频', extensions: ['mp4'] }] })
    if (selected.canceled || !selected.filePath) return {}
    await fs.copyFile(path.join(path.dirname(project.__projectFile), 'preview.mp4'), selected.filePath)
    return { savedPath: selected.filePath }
  }))
}

async function render(project, folder, event, progress, overlays = []) {
  if (!project.shots.length) throw new Error('没有可剪辑的镜头')
  const temp = path.join(path.dirname(project.__projectFile || path.join(folder, 'project.json')), 'render-parts')
  await fs.mkdir(temp, { recursive: true })
  const sourceMap = new Map(project.sources.map((source) => [source.id, source]))
  const width = project.aspect === '9:16' ? (project.polish ? 1080 : 720) : (project.polish ? 1920 : 1280)
  const height = project.aspect === '9:16' ? (project.polish ? 1920 : 1280) : (project.polish ? 1080 : 720)
  const lines = []
  const shotKeys = []
  const shotFiles = []
  const overlayImages = new Map(Array.isArray(overlays) ? overlays.map((item) => [item.id, item.dataUrl]) : [])
  project.shots.forEach((shot, index) => { const source = sourceMap.get(shot.sourceId); progress(event, 'rendering', 0, project.shots.length, '正在准备剪辑序列', { kind: 'plan-shot', shotIndex: index, shotTotal: project.shots.length, shot: { id: shot.id, sourceName: source?.name || '', thumbnail: source?.thumb || '', start: shot.start, end: shot.end, role: shot.role, reason: shot.reason } }) })
  for (let index = 0; index < project.shots.length; index++) {
    const shot = project.shots[index]
    const source = sourceMap.get(shot.sourceId)
    if (!source) throw new Error('分镜引用了已丢失的素材')
    const duration = shot.end - shot.start
    const output = path.join(temp, `shot-${renderKey(shot.id)}.mp4`)
    shotFiles.push(output)

    const baseFilter = `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}:(in_w-out_w)*${clamp(shot.cropX ?? 0.5, 0, 1)}:(in_h-out_h)*${clamp(shot.cropY ?? 0.5, 0, 1)},fps=30,format=yuv420p`
    const visualLook = lookFilter(project, shot, width, height)
    const frameFilter = baseFilter + (visualLook ? `,${visualLook}` : '')
    const args = ['-hide_banner', '-loglevel', 'error', '-ss', String(shot.start), '-i', source.path]
    // Keep neutral source audio in the clip cache; volume edits happen after picture assembly.
    const useOriginal = source.hasAudio
    if (!useOriginal) args.push('-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000')
    args.push('-vf', frameFilter, '-map', '0:v:0')
    args.push('-t', String(duration), '-map', useOriginal ? '0:a:0' : '1:a:0', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', project.polish ? '18' : '27', '-c:a', 'aac', '-ar', '48000', '-ac', '2', '-b:a', '128k', '-y', output)
    const shotKey = renderKey({ revision: 1, source: await fileIdentity(source.path), args })
    shotKeys.push(shotKey)
    const reused = await cachedRender(output, shotKey, (reason) => {
      const detail = reason === 'changed-inputs' ? '素材或剪辑参数已变化' : reason === 'missing-cache' ? '首次生成或缓存已清理' : '缓存文件缺失或已变化'
      progress(event, 'rendering', index, project.shots.length, `${detail} · 正在生成第 ${index + 1} 个镜头缓存`, { kind: 'render-active', shotIndex: index, shotTotal: project.shots.length })
      return command('ffmpeg', args)
    })
    lines.push(`file '${output.replace(/'/g, "'\\''")}'`)
    progress(event, 'rendering', index + 1, project.shots.length, reused ? `已复用第 ${index + 1} 个镜头` : `第 ${index + 1} 个镜头已剪好`, { kind: 'render-shot', shotIndex: index, shotTotal: project.shots.length })
  }
  const combined = path.join(temp, 'combined.mp4')
  const combinedKey = renderKey({ revision: 1, shotKeys, transitions: project.shots.map((_, index) => transitionFor(project, index)) })
  await cachedRender(combined, combinedKey, async () => {
    progress(event, 'compositing', 0, 1, '正在按分镜顺序拼接画面', { kind: 'compositing' })
    if (project.shots.some((_, index) => transitionFor(project, index) !== 'none')) {
      const args = ['-hide_banner', '-loglevel', 'error']
      for (const file of shotFiles) args.push('-i', file)
      const filters = []
      for (let index = 0; index < project.shots.length; index++) filters.push(`[${index}:v]settb=AVTB,setpts=PTS-STARTPTS[vin${index}]`)
      let elapsed = project.shots[0].end - project.shots[0].start
      let video = 'vin0'
      let audio = '0:a'
      for (let index = 1; index < project.shots.length; index++) {
        const effect = transitionFor(project, index)
        const overlap = effect === 'none' ? 0 : transitionLength(project.shots[index - 1], project.shots[index])
        if (effect === 'none') {
          filters.push(`[${video}][vin${index}]concat=n=2:v=1:a=0,settb=AVTB[v${index}]`)
          filters.push(`[${audio}][${index}:a]concat=n=2:v=0:a=1[a${index}]`)
        } else {
          filters.push(`[${video}][vin${index}]xfade=transition=${effect}:duration=${overlap}:offset=${elapsed - overlap}[v${index}]`)
          filters.push(`[${audio}][${index}:a]acrossfade=d=${overlap}:c1=tri:c2=tri[a${index}]`)
        }
        video = `v${index}`
        audio = `a${index}`
        elapsed += project.shots[index].end - project.shots[index].start - overlap
      }
      args.push('-filter_complex', filters.join(';'), '-map', `[${video}]`, '-map', `[${audio}]`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', project.polish ? '18' : '25', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-y', combined)
      await command('ffmpeg', args)
    } else {
      const list = path.join(temp, 'clips.txt')
      await fs.writeFile(list, lines.join('\n'))
      await command('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-y', combined])
    }
  })
  const total = timelineDuration(project)
  let baseVideo = combined
  let baseKey = combinedKey
  // Animated titles are authored visual clips, with their own placement and timing.
  syncTitleMetadata(project)
  const titles = (project.visualOverlays || []).filter(item => item.type === 'title' && item.start < total && item.end > item.start)
  const accents = transitionAccents(project)
  if (titles.length || accents.length) {
    const design = { titles, accents, duration: total }
    const artKey = renderKey({ revision: 8, design, width, height })
    const artTrack = path.join(temp, 'motion-art.mov')
    await cachedRender(artTrack, artKey, async () => {
      const frames = await renderCompositionFrames(design, path.join(temp, 'motion-frames'), width, height, (at, count) => progress(event, 'polishing', at, count, '正在绘制动态海报与转场'))
      await command('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-framerate', '30', '-i', frames, '-c:v', 'png', '-pix_fmt', 'rgba', '-t', String(total), '-y', artTrack])
      await fs.rm(path.join(temp, 'motion-frames'), { recursive: true, force: true })
    })
    const composite = path.join(temp, 'motion-composite.mp4')
    const compositeKey = renderKey({ revision: 1, baseKey, artKey })
    await cachedRender(composite, compositeKey, () => command('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', baseVideo, '-i', artTrack,
      '-filter_complex', '[0:v][1:v]overlay=0:0:eof_action=pass:repeatlast=0[vout]', '-map', '[vout]', '-map', '0:a',
      '-c:v', 'libx264', '-preset', 'fast', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'copy', '-t', String(total), '-movflags', '+faststart', '-y', composite]))
    baseVideo = composite
    baseKey = compositeKey
  }
  const visuals = (project.visualOverlays || []).filter(item => item.type !== 'title' && item.text.trim() && overlayImages.has(item.id))
  project.audioClips = (project.audioClips || []).filter(item => item.id !== 'polish-score')
  const audio = project.audioClips.filter((item) => item.start < total && item.duration > 0.2)
  const preview = path.join(folder, 'preview.mp4')
  const pending = path.join(temp, 'preview-pending.mp4')
  if (visuals.length) {
    const visualOutput = path.join(temp, 'visual-composite.mp4')
    const visualKey = renderKey({ revision: 1, baseKey, visuals: visuals.map(item => ({ ...item, image: overlayImages.get(item.id) })) })
    await cachedRender(visualOutput, visualKey, async () => {
      const args = ['-hide_banner', '-loglevel', 'error', '-i', baseVideo]
      const filters = []
      let inputIndex = 1
      let videoLabel = '0:v'
      for (let index = 0; index < visuals.length; index++) {
        const item = visuals[index]
        const data = overlayImages.get(item.id)
        if (typeof data !== 'string' || !data.startsWith('data:image/png;base64,') || data.length > 5_000_000) throw new Error('文字轨道图片格式无效')
        const overlayFile = path.join(temp, `visual-${index}.png`)
        await fs.writeFile(overlayFile, Buffer.from(data.slice('data:image/png;base64,'.length), 'base64'))
        args.push('-loop', '1', '-i', overlayFile)
        const next = `v${index}`
        filters.push(`[${inputIndex}:v]scale=${width}:${height}[overlay${index}];[${videoLabel}][overlay${index}]overlay=0:0:enable='between(t,${item.start},${item.end})'[${next}]`)
        videoLabel = next
        inputIndex += 1
      }
      args.push('-filter_complex', filters.join(';'), '-map', `[${videoLabel}]`, '-map', '0:a:0', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', project.polish ? '18' : '24', '-c:a', 'copy', '-t', String(total), '-y', visualOutput)
      progress(event, 'compositing', 0, 1, '正在合成文字轨道', { kind: 'mixing' })
      await command('ffmpeg', args)
    })
    baseVideo = visualOutput
    baseKey = visualKey
  }
  // Rebuild only audio when source volume/mute changes. Picture and title caches
  // deliberately exclude these controls, including when shots use crossfades.
  const volumes = project.shots.map(shot => (shot.sourceMuted ?? (project.audioMode === 'mute')) ? 0 : clamp(shot.sourceVolume ?? 1, 0, 2))
  let sourceAudio = null
  const sourceAudioKey = renderKey({ revision: 1, combinedKey, volumes })
  if (volumes.some(volume => volume !== 1)) {
    sourceAudio = path.join(temp, 'source-audio.m4a')
    await cachedRender(sourceAudio, sourceAudioKey, async () => {
      progress(event, 'compositing', 0, 1, '正在更新原声音量 · 复用已生成画面', { kind: 'mixing' })
      const args = ['-hide_banner', '-loglevel', 'error']
      for (const file of shotFiles) args.push('-i', file)
      const filters = volumes.map((volume, index) => `[${index}:a]asetpts=PTS-STARTPTS,volume=${volume}[src${index}]`)
      let label = 'src0'
      for (let index = 1; index < project.shots.length; index++) {
        const overlap = transitionFor(project, index) === 'none' ? 0 : transitionLength(project.shots[index - 1], project.shots[index])
        filters.push(`[${label}][src${index}]${overlap ? `acrossfade=d=${overlap}:c1=tri:c2=tri` : 'concat=n=2:v=0:a=1'}[mix${index}]`)
        label = `mix${index}`
      }
      args.push('-filter_complex', filters.join(';'), '-map', `[${label}]`, '-c:a', 'aac', '-b:a', '160k', '-t', String(total), '-y', sourceAudio)
      await command('ffmpeg', args)
    })
  }
  const audioDependencies = await Promise.all(audio.map(async item => ({ ...item, file: await fileIdentity(item.path) })))
  const duckRanges = audibleRanges(project, transitionFor, transitionLength)
  await cachedRender(pending, { revision: 4, baseKey, sourceAudioKey, duckRanges, audio: audioDependencies }, async () => {
    if (audio.length) {
      const args = ['-hide_banner', '-loglevel', 'error', '-i', baseVideo]
      if (sourceAudio) args.push('-i', sourceAudio)
      const filters = []
      let inputIndex = sourceAudio ? 2 : 1
      const audioLabels = [sourceAudio ? '[1:a]' : '[0:a]']
      for (let index = 0; index < audio.length; index++) {
        const item = audio[index]
        await fs.access(item.path)
        args.push('-i', item.path)
        const next = `a${index}`
        const metadata = JSON.parse(await command('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'json', item.path]))
        const actualDuration = Number(metadata.format?.duration)
        if (!Number.isFinite(actualDuration)) throw new Error('无法读取配乐时长')
        filters.push(musicFilter(item, inputIndex, next, total, duckRanges, actualDuration))
        audioLabels.push(`[${next}]`)
        inputIndex += 1
      }
      if (audio.length) filters.push(`${audioLabels.join('')}amix=inputs=${audioLabels.length}:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.95:level=0:latency=1[aout]`)
      args.push('-filter_complex', filters.join(';'), '-map', '0:v:0', '-map', '[aout]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-t', String(total), '-y', pending)
      progress(event, 'compositing', 0, 1, '正在更新配乐混音', { kind: 'mixing' })
      await command('ffmpeg', args)
    } else if (sourceAudio) {
      await command('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', baseVideo, '-i', sourceAudio, '-map', '0:v:0', '-map', '1:a:0', '-c', 'copy', '-t', String(total), '-movflags', '+faststart', '-y', pending])
    } else await fs.copyFile(baseVideo, pending)
  })
  progress(event, 'compositing', 0, 1, '正在保存更新后的预览', { kind: 'mixing' })
  // Keep the cached composite for subsequent edits; replace preview atomically.
  const nextPreview = path.join(folder, 'preview-next.mp4')
  await fs.copyFile(pending, nextPreview)
  await fs.rename(nextPreview, preview)
  project.previewVersion = project.version
  project.status = 'ready'
  project.updatedAt = new Date().toISOString()
  await writeJson(path.join(folder, 'project.json'), project)
  const retainedShots = new Set(shotFiles.map(file => path.basename(file)))
  for (const file of await fs.readdir(temp).catch(() => [])) {
    const clip = file.replace(/\.cache\.json$/, '')
    if (/^(?:shot-[a-f0-9]{64}|[0-9]{3})\.mp4$/.test(clip) && !retainedShots.has(clip)) await fs.rm(path.join(temp, file), { force: true }).catch(() => {})
  }
  progress(event, 'done', 1, 1, project.polish ? '精修预览已完成' : '粗剪预览已完成')
  return project
}

module.exports = { registerVideoHandlers, sanitizeShots, inferAspect, completeRoughCutPlan }
