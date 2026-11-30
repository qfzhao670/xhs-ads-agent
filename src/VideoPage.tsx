import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Sparkles, Play, Pause, SkipBack, SkipForward, Maximize, SlidersHorizontal, Check, Clapperboard, Download, Film, FolderOpen, LoaderCircle, Music2, Plus, RefreshCw, Save, Scissors, Trash2, Type, Volume2, VolumeX, WandSparkles, X } from 'lucide-react'
import VideoProcessing from './VideoProcessing'
import VideoUploadDialog, { type PendingVideo } from './VideoUploadDialog'
import './video-page.css'
import './video-studio.css'

const fmt = (n: number) => `${String(Math.floor(Math.max(0, n) / 60)).padStart(2, '0')}:${String(Math.floor(Math.max(0, n) % 60)).padStart(2, '0')}`
const length = (shot: VideoShot) => Math.max(0, shot.end - shot.start)
const transitionLength = (left: VideoShot, right: VideoShot) => Math.min(0.4, length(left) / 3, length(right) / 3)
const transitionOptions: { value: VideoTransition; label: string; detail: string }[] = [
  { value: 'none', label: '无转场', detail: '直接切换' },
  { value: 'fade', label: '叠化', detail: '两段画面柔和交叠' },
  { value: 'wipeleft', label: '向左擦除', detail: '新画面从右侧进入' },
  { value: 'slideup', label: '向上滑动', detail: '画面向上推进' },
  { value: 'wiperight', label: '向右擦除', detail: '新画面从左侧进入' },
  { value: 'circleopen', label: '圆形展开', detail: '从中心打开新画面' },
]
const defaultTransitions: VideoTransition[] = ['fade', 'wipeleft', 'slideup', 'wiperight', 'circleopen']
const transitionFor = (project: VideoProject, index: number): VideoTransition => index === 0 ? 'none' : project.shots[index].transition ?? (project.motionTransitions ? defaultTransitions[(index - 1) % defaultTransitions.length] : 'none')
const videoDuration = (project: VideoProject) => project.shots.reduce((sum, shot) => sum + length(shot), 0) - project.shots.slice(1).reduce((sum, shot, index) => sum + (transitionFor(project, index + 1) === 'none' ? 0 : transitionLength(project.shots[index], shot)), 0)
const transitionGap = 32
function shotPositions(project: VideoProject) {
  let cursor = 0
  return project.shots.map((shot, index) => {
    if (index && transitionFor(project, index) !== 'none') cursor -= transitionLength(project.shots[index - 1], shot)
    const start = cursor
    cursor += length(shot)
    return { shot, start }
  })
}
const newId = () => crypto.randomUUID()

type Selection = { lane: 'visual' | 'video' | 'source' | 'audio'; id: string } | null
const videoExtensions = /\.(mp4|mov|m4v|webm|mkv)$/i

function CacheDialog({ detail, loading, onClose, onMore, onUse, onDelete }: { detail: { material: VideoMaterial; frames: VideoCachedFrame[]; nextOffset: number }; loading: boolean; onClose: () => void; onMore: () => void; onUse: () => void; onDelete: () => void }) {
  const { material, frames, nextOffset } = detail
  return <div className="video-cache-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="video-cache-dialog" role="dialog" aria-modal="true" aria-label={`${material.name} 分析缓存`}><header><div><small>素材缓存 / 分析记录</small><h2>{material.name}</h2><p>{fmt(material.duration)} · {material.width} × {material.height} · {material.frameCount} 帧 · 每 2 秒抽帧</p></div><button className="video-icon-button" onClick={onClose} aria-label="关闭缓存详情"><X size={18} /></button></header><div className="video-cache-body"><div className="video-cache-summary"><div className="video-cache-cover">{material.thumb ? <img src={material.thumb} alt="视频封面" /> : <Film size={42} />}</div><div><small>AI ANALYSIS</small><h3>素材理解</h3>{material.summary ? <div className="video-cache-summary-lines">{material.summary.split('\n').filter(Boolean).map((line, index) => <p key={index}>{line}</p>)}</div> : <p>这段视频尚未完成分析。复用后会继续识别画面。</p>}</div></div><div className="video-cache-frame-head"><div><small>FRAME INDEX</small><h3>逐帧记录</h3></div><span>{frames.length} / {material.frameCount}</span></div><div className="video-cache-frames">{frames.length ? frames.map((frame, index) => <article key={`${frame.at}-${index}`}><div>{frame.thumbnail ? <img src={frame.thumbnail} alt={`${fmt(frame.at)} 画面`} /> : <Film size={24} />}<span>{fmt(frame.at)}</span></div><section><strong>{frame.insight?.scene || '暂无逐帧说明'}</strong>{frame.insight?.action && <p>{frame.insight.action}</p>}{frame.insight?.quality && <small>画质：{frame.insight.quality}</small>}{frame.insight?.recommendation && <small>建议：{frame.insight.recommendation}</small>}{frame.insight?.scope === 'segment' && <em>分段识别结果</em>}</section></article>) : <div className="video-cache-no-frames">暂无逐帧画面记录</div>}</div>{nextOffset < material.frameCount && <button className="video-button video-cache-more" onClick={onMore} disabled={loading}>{loading ? '读取中…' : '加载更多画面'}</button>}</div><footer><button className="video-button danger" onClick={onDelete}><Trash2 size={15} />删除缓存</button><div><button className="video-button" onClick={onClose}>关闭</button><button className="video-button primary" onClick={onUse}><Plus size={15} />复用此素材</button></div></footer></section></div>
}

function VideoToast({ message, onClose }: { message: string; onClose: () => void }) {
  return <aside className="video-toast"><Check size={18} aria-hidden="true" /><p role="status" aria-live="polite">{message}</p><button className="video-icon-button" onClick={onClose} aria-label="关闭通知"><X size={16} /></button></aside>
}

function overlayImages(project: VideoProject) {
  const width = project.aspect === '9:16' ? 720 : 1280
  const height = project.aspect === '9:16' ? 1280 : 720
  return project.visualOverlays.filter((item) => item.type !== 'title' && item.text.trim()).map((item) => {
    const canvas = document.createElement('canvas')
    canvas.width = width; canvas.height = height
    const ctx = canvas.getContext('2d')!
    const fontSize = project.aspect === '9:16' ? 43 : 39
    ctx.font = `600 ${fontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`
    const lines: string[] = []; let line = ''
    for (const char of [...item.text.trim()]) {
      if (line && ctx.measureText(line + char).width > width - 120) { lines.push(line); line = char }
      else line += char
    }
    if (line) lines.push(line)
    const shown = lines.slice(0, 3)
    const lineHeight = fontSize * 1.45
    const boxHeight = shown.length * lineHeight + 26
    const top = height - (project.aspect === '9:16' ? 205 : 66) - boxHeight
    ctx.fillStyle = 'rgba(12, 21, 35, .72)'; ctx.beginPath(); ctx.roundRect(38, top, width - 76, boxHeight, 12); ctx.fill()
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'
    shown.forEach((text, index) => ctx.fillText(text, width / 2, top + 23 + lineHeight * (index + .5)))
    return { id: item.id, dataUrl: canvas.toDataURL('image/png') }
  })
}

export default function VideoPage({ projectRoot, projectName, chooseFolder }: { projectRoot: string; projectName: string; chooseFolder: () => void }) {
  const [projects, setProjects] = useState<NonNullable<VideoResult['projects']>>([])
  const [materials, setMaterials] = useState<VideoMaterial[]>([])
  const [project, setProject] = useState<VideoProject | null>(null)
  const [busy, setBusy] = useState('')
  const [progress, setProgress] = useState<VideoProgress | null>(null)
  const [history, setHistory] = useState<VideoProgress[]>([])
  const [cacheDetail, setCacheDetail] = useState<{ material: VideoMaterial; frames: VideoCachedFrame[]; nextOffset: number } | null>(null)
  const [cacheLoading, setCacheLoading] = useState(false)
  const [selection, setSelection] = useState<Selection>(null)
  const [transitionMenu, setTransitionMenu] = useState<{ shotId: string; x: number; y: number } | null>(null)
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [uploadOpen, setUploadOpen] = useState(false)
  const [pendingVideos, setPendingVideos] = useState<PendingVideo[]>([])
  const [uploadError, setUploadError] = useState('')
  const [playhead, setPlayhead] = useState(0)
  const [zoom, setZoom] = useState(24)
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(false)
  const [comparing, setComparing] = useState(false)
  const [polishDismissed, setPolishDismissed] = useState(false)
  useEffect(() => { setPolishDismissed(false) }, [project?.id, project?.polish?.createdAt])
  const player = useRef<HTMLVideoElement>(null)
  const timelineScroll = useRef<HTMLDivElement>(null)

  function refresh() {
    void window.workshop.listVideoProjects().then((r) => { if (r.ok) setProjects(r.projects || []) })
    void window.workshop.listVideoMaterials().then((r) => { if (r.ok) setMaterials(r.materials || []) })
  }
  useEffect(() => {
    if (!projectRoot) return
    refresh()
    const dispose = window.workshop.onVideoProgress((event) => { setProgress(event); setHistory((old) => {
      const stream = ['planning-stream', 'frame-stream', 'shot-stream'].includes(event.kind || '')
      const next = [...(stream ? old.filter((item) => item.kind !== event.kind || item.sourceId !== event.sourceId || item.frameIndex !== event.frameIndex || item.shotIndex !== event.shotIndex) : old), event]
      const isFrame = (item: VideoProgress) => ['frame-queued', 'frame-stream', 'frame-done'].includes(item.kind || '')
      return [...next.filter((item) => !isFrame(item)).slice(-320), ...next.filter(isFrame).slice(-96)]
    }) })
    return dispose
  }, [projectRoot])
  useEffect(() => {
    if (!transitionMenu) return
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setTransitionMenu(null) }
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Element && !event.target.closest('.video-transition-popover, .video-transition-node')) setTransitionMenu(null)
    }
    window.addEventListener('keydown', close)
    document.addEventListener('pointerdown', closeOutside)
    return () => { window.removeEventListener('keydown', close); document.removeEventListener('pointerdown', closeOutside) }
  }, [transitionMenu])

  const duration = useMemo(() => project ? videoDuration(project) : 0, [project])
  const previewReady = Boolean(project && project.previewVersion > 0 && project.previewVersion === project.version && project.status === 'ready' && !dirty)
  const selectedShot = project?.shots.find((shot) => shot.id === selection?.id)
  const titleClip = project?.visualOverlays.find(item => item.type === 'title')
  const stackedVisuals = Boolean(titleClip && project?.visualOverlays.some(item => item.type !== 'title'))
  const selectedVisual = project?.visualOverlays.find((item) => item.id === selection?.id)
  const selectedAudio = project?.audioClips.find((item) => item.id === selection?.id)
  const selectedSource = project?.sources.find((item) => item.id === selectedShot?.sourceId)
  const scale = zoom
  const positions = useMemo(() => project ? shotPositions(project) : [], [project])
  const boundaries = positions.slice(1).map(({ start }) => start)
  const timeX = (at: number) => at * scale + transitionGap * boundaries.filter((boundary) => boundary <= at + 0.0001).length
  const beforeX = (at: number) => at * scale + transitionGap * boundaries.filter((boundary) => boundary < at - 0.0001).length
  const xTime = (x: number) => {
    for (let index = 0; index < boundaries.length; index++) {
      const edge = boundaries[index] * scale + index * transitionGap
      if (x <= edge) return Math.max(0, (x - index * transitionGap) / scale)
      if (x < edge + transitionGap) return boundaries[index]
    }
    return Math.max(0, (x - boundaries.length * transitionGap) / scale)
  }
  const timelineWidth = Math.max(320, Math.ceil(timeX(duration)) + 40)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!project || busy || comparing || uploadOpen || transitionMenu || event.altKey || event.ctrlKey || event.metaKey) return
      if (event.target instanceof Element && event.target.closest('input, textarea, select, button, summary, [contenteditable="true"], [role="dialog"]')) return
      if (event.code === 'Space') { event.preventDefault(); togglePlayback() }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); seek(Math.max(0, Math.min(duration, playhead + (event.key === 'ArrowLeft' ? -1 : 1)))) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  useEffect(() => { setPlaying(false); setPlayhead(0) }, [project?.id, project?.previewVersion])
  function togglePlayback() {
    if (!player.current || !previewReady || busy) return
    if (player.current.paused) void player.current.play().catch(() => setError('预览播放失败，请重新生成预览后重试。'))
    else player.current.pause()
  }
  function jumpShot(direction: number) {
    const target = direction < 0 ? [...positions].reverse().find(({ start }) => start < playhead - .1) : positions.find(({ start }) => start > playhead + .1)
    seek(target?.start ?? (direction < 0 ? 0 : duration))
  }
  function fitTimeline() {
    const width = timelineScroll.current?.clientWidth || 800
    setZoom(Math.max(1, Math.min(60, (width - transitionGap * boundaries.length - 40) / Math.max(1, duration))))
    if (timelineScroll.current) timelineScroll.current.scrollLeft = 0
  }

  function update(changes: Partial<VideoProject>) { if (busy) return; player.current?.pause(); setMessage(''); setProject((old) => old ? { ...old, ...changes, ...(changes.shots ? { editProtected: true } : {}) } : old); setDirty(true) }
  function updateShot(id: string, changes: Partial<VideoShot>) { if (project) update({ shots: project.shots.map((s) => s.id === id ? { ...s, ...changes } : s) }) }
  function setShotTransition(index: number, transition: VideoTransition) {
    if (!project || index < 1) return
    const previous = project.shots[index - 1]
    const shot = project.shots[index]
    const overlap = transitionLength(previous, shot)
    const oldOverlap = transitionFor(project, index) === 'none' ? 0 : overlap
    const newOverlap = transition === 'none' ? 0 : overlap
    const start = project.shots.slice(0, index).reduce((sum, item) => sum + length(item), 0)
      - project.shots.slice(1, index).reduce((sum, item, offset) => sum + (transitionFor(project, offset + 1) === 'none' ? 0 : transitionLength(project.shots[offset], item)), 0)
      - oldOverlap
    const shift = oldOverlap - newOverlap
    const move = (time: number) => Math.max(0, time >= start - 0.001 ? time + shift : time)
    update({
      shots: project.shots.map((item, position) => position === index ? { ...item, transition } : item),
      visualOverlays: project.visualOverlays.map((item) => ({ ...item, start: move(item.start), end: Math.max(move(item.start) + 0.2, move(item.end)) })),
      audioClips: project.audioClips.map((item) => ({ ...item, start: move(item.start) })),
    })
    setTransitionMenu(null)
  }
  function updateVisual(id: string, changes: Partial<VideoVisualOverlay>) { if (project) update({ visualOverlays: project.visualOverlays.map((s) => s.id === id ? { ...s, ...changes } : s) }) }
  function updateAudio(id: string, changes: Partial<VideoAudioClip>) { if (project) update({ audioClips: project.audioClips.map((s) => s.id === id ? { ...s, ...changes } : s) }) }
  function accept(result: VideoResult, keepSelection = false) { if (result.project) { setProject(result.project); setDirty(false); if (!keepSelection) setSelection(null); setTransitionMenu(null) } }
  async function act(label: string, job: () => Promise<VideoResult>, done?: (result: VideoResult) => void) {
    setBusy(label); setError(''); setMessage(''); setProgress(null); setHistory([])
    try { const result = await job(); if (!result.ok) throw new Error(result.error || '操作失败'); accept(result, label === 'render'); done?.(result); if (result.errors?.length) setMessage(result.errors.join('；')) }
    catch (reason) { setError(reason instanceof Error ? reason.message : '操作失败') }
    finally { setBusy(''); setProgress(null); refresh() }
  }
  async function persist() {
    if (!project) throw new Error('没有打开的视频工程')
    const result = await window.workshop.saveVideoProject(project.id, { editProtected: project.editProtected, name: project.name, aspect: project.aspect, audioMode: project.audioMode, motionTransitions: project.motionTransitions, shots: project.shots, visualOverlays: project.visualOverlays, audioClips: project.audioClips })
    if (!result.ok || !result.project) throw new Error(result.error || '保存失败')
    setProject(result.project); setDirty(false)
    return result.project
  }
  async function autoCut(id: string) {
    const planned = await window.workshop.generateVideo(id)
    if (!planned.ok || !planned.project) return planned
    setProject(planned.project)
    return window.workshop.renderVideo(id, overlayImages(planned.project))
  }
  function addPending(incoming: PendingVideo[]) { setPendingVideos((old) => { const seen = new Set(old.map((file) => file.path)); return [...old, ...incoming.filter((file) => { if (seen.has(file.path)) return false; seen.add(file.path); return true })] }) }
  function addDropped(files: File[]) { const valid: PendingVideo[] = []; const rejected: string[] = []; for (const file of files) { const path = window.workshop.getPathForFile(file); if (!path || !videoExtensions.test(file.name)) rejected.push(file.name); else valid.push({ path, name: file.name, size: file.size, loading: true }) } addPending(valid); setUploadError(rejected.length ? `不支持这些文件：${rejected.join('、')}` : ''); if (valid.length) void window.workshop.previewVideoFiles(valid.map((file) => file.path)).then((result) => { if (!result.ok) throw new Error(result.error || '无法读取视频首帧'); const previews = new Map((result.files || []).map((file) => [file.path, file])); setPendingVideos((old) => old.map((file) => previews.has(file.path) ? { ...file, ...previews.get(file.path), loading: false } : file)) }).catch((reason) => { setPendingVideos((old) => old.map((file) => valid.some((item) => item.path === file.path) ? { ...file, loading: false, error: reason instanceof Error ? reason.message : '无法读取视频首帧' } : file)) }) }
  async function chooseVideos() { setUploadError(''); try { const result = await window.workshop.chooseVideoFiles(); if (!result.ok) throw new Error(result.error || '选择文件失败'); addPending(result.files || []) } catch (reason) { setUploadError(reason instanceof Error ? reason.message : '选择文件失败') } }
  function openUpload() { setPendingVideos([]); setUploadError(''); setUploadOpen(true) }
  function startEditing() { if (!pendingVideos.length || pendingVideos.some((file) => file.loading || file.error)) return; const paths = pendingVideos.map((file) => file.path); setUploadOpen(false); void act('auto', async () => { let target = project; if (!target) { const made = await window.workshop.createVideoProject(); if (!made.ok || !made.project) return made; target = made.project; setProject(target) } else if (dirty) target = await persist(); const before = target.sources.length; const imported = await window.workshop.importVideoFiles(target.id, paths); if (!imported.ok || !imported.project) return imported; setProject(imported.project); if (imported.project.sources.length === before) return { ...imported, errors: [...(imported.errors || []), '没有新增可剪辑的视频'] }; const result = await autoCut(target.id); return { ...result, errors: imported.errors, reused: imported.reused } }, (result) => { if (result.project?.shots.length) { setPendingVideos([]); setMessage('自动粗剪已完成。') } }) }
  function open(id: string) { void act('open', () => window.workshop.getVideoProject(id)) }
  function addFiles() { openUpload() }
  function useCached(hash: string) { void act('auto', async () => { let target = project; if (!target) { const made = await window.workshop.createVideoProject(); if (!made.ok || !made.project) return made; target = made.project; setProject(target) } else if (dirty) target = await persist(); const added = await window.workshop.addVideoMaterials(target.id, [hash]); if (!added.ok || !added.project) return added; if (added.project.sources.length === target.sources.length) return added; setProject(added.project); return autoCut(target.id) }, () => setMessage('已复用素材缓存并生成预览。')) }
  async function showCache(hash: string) { setCacheLoading(true); setError(''); try { const result = await window.workshop.getVideoMaterialDetail(hash); if (!result.ok || !result.material) throw new Error(result.error || '读取缓存失败'); setCacheDetail({ material: result.material, frames: result.frames || [], nextOffset: result.nextOffset || 0 }) } catch (reason) { setError(reason instanceof Error ? reason.message : '读取缓存失败') } finally { setCacheLoading(false) } }
  async function moreCache() { if (!cacheDetail || cacheLoading) return; setCacheLoading(true); try { const result = await window.workshop.getVideoMaterialDetail(cacheDetail.material.hash, cacheDetail.nextOffset); if (!result.ok) throw new Error(result.error || '读取画面失败'); setCacheDetail((old) => old ? { ...old, frames: [...old.frames, ...(result.frames || [])], nextOffset: result.nextOffset || old.nextOffset } : old) } catch (reason) { setError(reason instanceof Error ? reason.message : '读取画面失败') } finally { setCacheLoading(false) } }
  function deleteCache(hash: string) { if (!window.confirm('删除这段素材缓存？已有视频工程会保留原视频副本，分析记录会被清除。')) return; void act('delete-cache', () => window.workshop.deleteVideoMaterial(hash), (result) => { setCacheDetail(null); setMessage(result.detachedProjects ? `缓存已删除，${result.detachedProjects} 个工程已保留原视频。` : '缓存已删除。') }) }
  function deleteProject(id: string) { if (!window.confirm('删除这个视频工程及其预览？此操作无法撤销。')) return; void act('delete-project', () => window.workshop.deleteVideoProject(id), () => { if (project?.id === id) setProject(null); setMessage('视频工程已删除。') }) }
  function deleteSource(source: VideoSource) { if (!project || !window.confirm(`从当前工程移除 ${source.name}？引用它的分镜也会移除。`)) return; void act('delete-source', async () => { if (dirty) await persist(); return window.workshop.deleteVideoSource(project.id, source.id) }, () => setMessage(`${source.name} 已从工程移除。`)) }
  function regenerate() { if (project) void act('auto', async () => { if (dirty) await persist(); return autoCut(project.id) }, () => setMessage('已重新剪出一版。')) }
  function render() { if (project) void act('render', async () => { const saved = await persist(); return window.workshop.renderVideo(project.id, overlayImages(saved)) }, () => setMessage('轨道修改已应用到预览。')) }
  function save() { if (project) void act('save', async () => ({ ok: true, project: await persist() }), () => setMessage('工程已保存。')) }
  function addAudio() { if (project) void act('audio', async () => { if (dirty) await persist(); return window.workshop.selectVideoMusic(project.id) }, () => setMessage('音频已添加到附加音频轨道。')) }
  function polishVideo() {
    if (!project) return
    player.current?.pause()
    void act('polish', async () => {
      let current = project
      if (!previewReady) {
        current = await persist()
        const rendered = await window.workshop.renderVideo(current.id, overlayImages(current))
        if (!rendered.ok || !rendered.project) return rendered
        current = rendered.project
      }
      return window.workshop.polishVideo(current.id, overlayImages(current))
    }, () => setMessage('精修完成，动态艺术字已合成到开场画面。点击播放片头可直接检查。'))
  }
  function restoreOriginal() {
    if (!project || !window.confirm('恢复到首次精修前的工程和视频？精修后的修改将被替换。')) return
    void act('restore', () => window.workshop.restoreVideoOriginal(project.id), () => setMessage('已恢复精修前的工程和视频。'))
  }
  useEffect(() => {
    if (!comparing) return
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setComparing(false) }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [comparing])
  function exportVideo() { if (project) void act('export', async () => { if (!previewReady) { const saved = await persist(); const rendered = await window.workshop.renderVideo(project.id, overlayImages(saved)); if (!rendered.ok) return rendered } return window.workshop.exportVideo(project.id) }, (r) => { if (r.savedPath) setMessage(`已导出：${r.savedPath}`) }) }
  function back() { if (dirty && !window.confirm('当前修改尚未保存，确定返回工程列表吗？')) return; setProject(null); setSelection(null); refresh() }
  function follow(at: number) { if (transitionMenu) return; const view = timelineScroll.current; const x = timeX(at); if (view && (x < view.scrollLeft + 20 || x > view.scrollLeft + view.clientWidth - 80)) view.scrollLeft = Math.max(0, x - view.clientWidth * 0.35) }
  function seek(at: number) { setPlayhead(at); follow(at); if (previewReady && player.current) player.current.currentTime = Math.min(at, Math.max(0, duration - 0.05)) }
  function select(lane: NonNullable<Selection>['lane'], id: string, at: number) { setTransitionMenu(null); setSelection({ lane, id }); player.current?.pause(); seek(at) }
  function shotPreviewAt(index: number, start: number) {
    if (!project || index === 0) return start
    const incoming = transitionFor(project, index) === 'none' ? 0 : transitionLength(project.shots[index - 1], project.shots[index])
    return Math.min(Math.max(0, duration - 0.05), start + incoming + 0.05)
  }
  function addText() { if (!project || !duration) return; const start = Math.min(Math.max(0, playhead), Math.max(0, duration - 0.3)); const item: VideoVisualOverlay = { id: newId(), type: 'text', text: '在这里输入文字', start, end: Math.min(duration, start + 3) }; update({ visualOverlays: [...project.visualOverlays, item] }); setSelection({ lane: 'visual', id: item.id }) }
  function moveShot(index: number, delta: number) { if (!project || index + delta < 0 || index + delta >= project.shots.length) return; const shots = [...project.shots]; [shots[index], shots[index + delta]] = [shots[index + delta], shots[index]]; update({ shots }) }

  if (!projectRoot) return <div className="video-page video-gate"><FolderOpen size={38} /><h1>先打开一个项目</h1><p>视频工程、素材和分析缓存会保存在当前项目文件夹中。</p><button className="video-button primary" onClick={chooseFolder}>选择项目</button></div>

  if (!project) return <div className="video-page video-home">
    <div className="video-kicker">{projectName} / 宣传视频</div>
    {busy === 'auto' ? <VideoProcessing progress={progress} history={history} /> : <div className="video-hero"><div><span>AUTOMATIC VIDEO STUDIO</span><h1>把素材交给 AI，<br />很快得到第一版。</h1><p>上传视频后确认素材列表，再开始理解画面、安排叙事和生成预览。</p><button className="video-button primary large" onClick={openUpload} disabled={!!busy}><Plus size={18} />上传视频素材</button></div><div className="video-hero-art"><Clapperboard size={48} /><small>UPLOAD → UNDERSTAND → EDIT</small></div></div>}
    {uploadOpen && <VideoUploadDialog files={pendingVideos} addFiles={addDropped} removeFile={(path) => setPendingVideos((old) => old.filter((file) => file.path !== path))} chooseFiles={() => void chooseVideos()} start={startEditing} close={() => setUploadOpen(false)} error={uploadError} />}
    {error && <div className="video-feedback error" role="alert">{error}</div>}
    {message && <VideoToast message={message} onClose={() => setMessage('')} />}
    {projects.length > 0 && <section className="video-home-section"><div className="video-section-head"><h2>最近工程</h2><span>保存在当前项目中</span></div><div className="video-project-list">{projects.map((item) => <div className="video-project-card" key={item.id}><button className="video-project-open" onClick={() => open(item.id)} disabled={!!busy}><Film size={18} /><strong>{item.name}</strong><small>{item.duration ? fmt(item.duration) : '尚未生成'} · {new Date(item.updatedAt).toLocaleDateString('zh-CN')}</small><span>↗</span></button><button className="video-card-delete" onClick={() => deleteProject(item.id)} disabled={!!busy} title={`删除${item.name}`} aria-label={`删除${item.name}`}><Trash2 size={16} /></button></div>)}</div></section>}
    {materials.length > 0 && <section className="video-home-section"><div className="video-section-head"><h2>素材缓存</h2><span>{materials.length} 段素材 · 点击查看 AI 分析记录</span></div><div className="video-material-grid">{materials.map((item) => <button key={item.hash} onClick={() => void showCache(item.hash)} disabled={!!busy || cacheLoading}><span className="video-material-thumb">{item.thumb && <img src={item.thumb} alt="" />}</span><span><strong title={item.name}>{item.name}</strong><small>{fmt(item.duration)} · {item.frameCount} 帧 · {item.summary ? '已分析' : '等待分析'}</small></span><span className="video-card-arrow">查看 ↗</span></button>)}</div></section>}
    {cacheDetail && <CacheDialog detail={cacheDetail} loading={cacheLoading} onClose={() => setCacheDetail(null)} onMore={() => void moreCache()} onUse={() => { const hash = cacheDetail.material.hash; setCacheDetail(null); useCached(hash) }} onDelete={() => deleteCache(cacheDetail.material.hash)} />}
  </div>
  const tickStep = zoom >= 36 ? 2 : zoom >= 16 ? 5 : zoom >= 6 ? 10 : 30
  const ticks = Array.from({ length: Math.floor(duration / tickStep) + 1 }, (_, index) => index * tickStep)
  return <div className={`video-page video-studio ${project.shots.length ? 'has-shots' : ''}`}><header className="video-studio-header"><div className="video-project-title"><button className="video-icon-button" onClick={back} title="返回工程列表" disabled={!!busy}><ArrowLeft size={17} /></button><div><small>{projectName} / 宣传视频</small><input aria-label="工程名称" value={project.name} disabled={!!busy} onChange={(event) => update({ name: event.target.value })} /><span>{project.sources.length} 段素材 · {project.shots.length} 个镜头 · {fmt(duration)}</span></div></div><div className="video-header-actions"><span className={`video-save-state ${dirty ? 'pending' : ''}`}><span />{dirty ? '有未保存修改' : '工程已保存'}</span>{dirty && <button className="video-button" onClick={save} disabled={!!busy}><Save size={15} />保存</button>}<button className="video-button" onClick={addFiles} disabled={!!busy}><Plus size={15} />添加视频</button><button className="video-button primary" onClick={exportVideo} disabled={!!busy || !project.shots.length}><Download size={15} />{busy === 'export' ? '正在导出…' : '导出 MP4'}</button></div></header>
    {uploadOpen && <VideoUploadDialog files={pendingVideos} addFiles={addDropped} removeFile={(path) => setPendingVideos((old) => old.filter((file) => file.path !== path))} chooseFiles={() => void chooseVideos()} start={startEditing} close={() => setUploadOpen(false)} error={uploadError} />}
    {project.shots.length > 0 && <aside className="video-storyboard"><header><h2><Film size={15} />镜头序列</h2><span>{project.shots.length}</span></header><div className="video-storyboard-list">{positions.map(({ shot, start }, index) => { const source = project.sources.find((item) => item.id === shot.sourceId); return <button key={shot.id} disabled={!!busy} className={`video-shot-card ${selection?.id === shot.id ? 'selected' : ''}`} aria-pressed={selection?.id === shot.id} onClick={() => select('video', shot.id, shotPreviewAt(index, start))}><div className="video-shot-thumb">{source?.thumb ? <img src={source.thumb} alt="" /> : <Film size={22} />}<b>{String(index + 1).padStart(2, '0')}</b><span>{length(shot).toFixed(1)}s</span></div><strong>{shot.role || source?.name || '视频片段'}</strong><small>{fmt(start)} <span>{source?.name}</span></small></button> })}</div><footer>点击镜头，预览并调整片段</footer></aside>}
    {busy === 'auto' && !project.shots.length ? <VideoProcessing progress={progress} history={history} /> :
      <section className="video-viewer">
        <div className="video-panel-head">
          <div><h2>成片预览 <span className="video-format-badge">{project.aspect}</span></h2></div>
          <div className="video-preview-actions">
            <button className="video-button video-polish-button" onClick={polishVideo} disabled={!!busy || !project.shots.length}><Sparkles size={15} />{busy === 'polish' ? '正在精修…' : 'AI 一键精修'}</button>
            {project.polish && polishDismissed && <button className="video-button" onClick={() => setPolishDismissed(false)}>精修详情</button>}
            <details className="video-source-menu"><summary>素材 {project.sources.length} 段</summary><div className="video-source-menu-content">{project.sources.map((source) => <div className="video-source" key={source.id}><span>{source.thumb && <img src={source.thumb} alt="" />}</span><div><strong title={source.name}>{source.name}</strong><small>{fmt(source.duration)} · {source.width}×{source.height}</small></div><button className="video-source-delete" title={`移除${source.name}`} aria-label={`移除${source.name}`} onClick={() => deleteSource(source)} disabled={!!busy}><Trash2 size={14} /></button></div>)}</div></details>
            <button className="video-button" onClick={regenerate} disabled={!!busy || !project.sources.length}><WandSparkles size={15} />重新剪辑</button>
            {!previewReady && project.shots.length > 0 && <button className="video-button primary" onClick={render} disabled={!!busy}><RefreshCw size={15} />应用修改</button>}
          </div>
        </div>
        <div className={`video-screen ${project.aspect === '9:16' ? 'portrait' : ''}`}>
          {project.previewVersion ? <video ref={player} key={`${project.id}-${project.previewVersion}`} muted={muted} onLoadedData={(event) => { if (titleClip) { const at = titleClip.start + Math.min(1.4, (titleClip.end - titleClip.start) * .45); event.currentTarget.currentTime = at; setPlayhead(at) } }} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} onError={() => setError('预览无法读取，请点击应用修改重新生成。')} src={`xhs-video://preview/${project.id}/preview.mp4?v=${project.previewVersion}`} onTimeUpdate={(event) => { setPlayhead(event.currentTarget.currentTime); follow(event.currentTarget.currentTime) }} /> : <div className="video-screen-empty"><Clapperboard size={35} /><span>自动剪辑完成后在这里预览</span></div>}
          {project.previewVersion > 0 && !previewReady && <span className="video-stale">当前为上一版预览 · 应用修改后更新</span>}
        </div>
        {(busy === 'render' || busy === 'auto' || busy === 'polish') && <div className="video-render-status" role="status"><LoaderCircle className="spin" size={15} /><span>{progress?.label || '正在更新成片预览…'}</span><div><i style={{ width: `${progress?.total ? Math.min(100, Math.round((progress.current / progress.total) * 100)) : 10}%` }} /></div></div>}
        <div className="video-transport"><span className="video-timecode">{fmt(playhead)}<small> / {fmt(duration)}</small></span><div><button className="video-icon-button" aria-label="上一个镜头" onClick={() => jumpShot(-1)} disabled={!previewReady || !!busy}><SkipBack size={16} /></button><button className="video-play-button" aria-label={playing ? '暂停' : '播放'} title="播放 / 暂停（空格）" onClick={togglePlayback} disabled={!previewReady || !!busy}>{playing ? <Pause size={18} /> : <Play size={18} />}</button><button className="video-icon-button" aria-label="下一个镜头" onClick={() => jumpShot(1)} disabled={!previewReady || !!busy}><SkipForward size={16} /></button></div><div><button className="video-icon-button" aria-label={muted ? '取消预览静音' : '预览静音'} aria-pressed={muted} onClick={() => setMuted(!muted)}>{muted ? <VolumeX size={16} /> : <Volume2 size={16} />}</button><button className="video-icon-button" aria-label="全屏预览" disabled={!project.previewVersion} onClick={() => { void player.current?.requestFullscreen().catch(() => setError('无法进入全屏预览。')) }}><Maximize size={15} /></button></div></div>
        <div className="video-viewer-foot"><span>{project.durationReason || '成片时长由素材内容决定'}</span><strong>空格 播放 / 暂停</strong></div>
      </section>}
    {project.polish && !polishDismissed && <div className="video-polish-result"><div><Sparkles size={16} /><span><strong>{titleClip ? `${titleClip.text} · 动态片头` : 'AI 精修版'}</strong><small>{titleClip ? '片头已加入附加视觉轨道 · 点击片段可编辑文字、风格和时段' : '片头已移除 · 应用修改后更新成片'}</small></span></div><div><button className="video-button" disabled={!!busy || !previewReady || !titleClip} onClick={() => { seek(titleClip?.start ?? 0); void player.current?.play().catch(() => setError('片头播放失败，请重新应用修改。')) }}>播放片头</button><button className="video-button" disabled={!!busy || !previewReady} onClick={() => { player.current?.pause(); setComparing(true) }}>对比原版</button><button className="video-button" disabled={!!busy} onClick={restoreOriginal}>恢复原版</button><button className="video-icon-button" aria-label="关闭精修结果" onClick={() => setPolishDismissed(true)}><X size={16} /></button></div></div>}
    {comparing && <div className="video-compare-backdrop" onClick={(event) => { if (event.target === event.currentTarget) setComparing(false) }}><section className="video-compare-dialog" role="dialog" aria-modal="true" aria-label="对比精修前后"><header><div><h2>精修前后对比</h2><p>分别播放，检查片头和画面节奏的变化</p></div><button autoFocus className="video-icon-button" aria-label="关闭对比" onClick={() => setComparing(false)}><X size={18} /></button></header><div className="video-compare-panes"><div><h3>原版</h3><video controls src={`xhs-video://preview/${project.id}/original.mp4?v=${project.polish?.createdAt}`} /></div><div><h3>精修版</h3><video controls src={`xhs-video://preview/${project.id}/preview.mp4?v=${project.previewVersion}`} /></div></div></section></div>}
    {project.shots.length > 0 && <section className={`video-timeline ${stackedVisuals ? 'stacked-visuals' : ''}`}>
      <div className="video-timeline-header">
        <div><h2>剪辑时间线</h2><span>{project.shots.length} 个镜头</span></div>
        <div><button className="video-button" onClick={addText} disabled={!!busy}><Type size={15} />添加文字</button><button className="video-button" onClick={addAudio} disabled={!!busy}><Music2 size={15} />添加音频</button><button className="video-button" onClick={fitTimeline} title="让全部镜头显示在时间线内">适配</button><label className="video-zoom">缩放 <input aria-label="时间线缩放" type="range" min="1" max="60" step="1" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} /></label><select value={project.aspect} disabled={!!busy} aria-label="画幅" onChange={(event) => update({ aspect: event.target.value as VideoProject['aspect'] })}><option value="16:9">16:9 横版</option><option value="9:16">9:16 竖版</option></select></div>
      </div>
      <div className="video-timeline-body" inert={!!busy}>
        <div className="video-track-labels"><div>时间</div><div><Type size={15} /><span>附加视觉<small>动态片头 / 文字</small></span></div><div><Film size={15} /><span>视频<small>原片</small></span></div><div><button className="video-lane-toggle" onClick={() => update({ audioMode: project.audioMode === 'mute' ? 'keep' : 'mute' })} title="切换原声">{project.audioMode === 'mute' ? <VolumeX size={15} /> : <Volume2 size={15} />}</button><span>原视频音频<small>{project.audioMode === 'mute' ? '静音' : '开启'}</small></span></div><div><Music2 size={15} /><span>附加音频<small>配乐 / 音效</small></span></div></div>
        <div className="video-timeline-scroll" ref={timelineScroll}><div className="video-timeline-canvas" style={{ width: timelineWidth }}>
          <div className="video-timeline-grid" aria-hidden="true">{ticks.map((tick) => <i key={tick} style={{ left: timeX(tick) }} />)}</div>
          <div className="video-ruler" onClick={(event) => seek(Math.max(0, Math.min(duration, xTime(event.clientX - event.currentTarget.getBoundingClientRect().left))))}>{ticks.map((tick) => <span key={tick} style={{ left: timeX(tick) }}>{fmt(tick)}</span>)}</div>
          <div className="video-lane visual">{!project.visualOverlays.length && <button className="video-empty-lane" onClick={addText} disabled={!!busy}><Plus size={12} />添加标题或说明文字</button>}{project.visualOverlays.map((item) => <button key={item.id} className={`video-clip visual ${item.type === 'title' ? 'title-clip' : 'text-clip'} ${selection?.id === item.id ? 'selected' : ''}`} style={{ left: timeX(item.start), width: Math.max(1, timeX(item.end) - timeX(item.start)) }} onClick={() => select('visual', item.id, item.type === 'title' ? item.start + Math.min(1.4, (item.end - item.start) * .45) : item.start)} title={`${item.type === 'title' ? '动态片头 · ' : ''}${item.text} · 点击编辑`} aria-label={`${item.type === 'title' ? '动态片头' : '文字'}：${item.text}`} >{item.type === 'title' ? <Sparkles size={13} /> : <Type size={13} />}<span>{item.text}</span></button>)}</div>
          <div className="video-lane footage">
            {positions.map(({ shot, start }, index) => { const source = project.sources.find((item) => item.id === shot.sourceId); const end = positions[index + 1]?.start ?? duration; return <button key={shot.id} className={`video-clip footage ${selection?.id === shot.id && selection.lane === 'video' ? 'selected' : ''}`} style={{ left: timeX(start), width: Math.max(1, (index + 1 < positions.length ? beforeX(end) : timeX(end)) - timeX(start)) }} onClick={() => select('video', shot.id, shotPreviewAt(index, start))} title={shot.role || source?.name}>{source?.thumb && <img src={source.thumb} alt="" />}<span>{shot.role || source?.name}</span></button> })}
            {positions.slice(1).map(({ shot, start }, offset) => { const effect = transitionFor(project, offset + 1); const label = transitionOptions.find((item) => item.value === effect)?.label || '转场'; return <button key={`transition-${shot.id}`} className={`video-transition-node ${effect === 'none' ? 'is-cut' : ''}`} disabled={!!busy} style={{ left: beforeX(start) }} title={`${label}，点击修改`} aria-label={`第 ${offset + 1}、${offset + 2} 个镜头之间：${label}，点击修改`} onPointerDown={(event) => { if (event.pointerType === 'mouse') event.preventDefault() }} onClick={(event) => { event.stopPropagation(); const rect = event.currentTarget.getBoundingClientRect(); setTransitionMenu({ shotId: shot.id, x: Math.max(12, Math.min(rect.left - 100, window.innerWidth - 250)), y: Math.max(12, Math.min(rect.bottom + 8, window.innerHeight - 390)) }) }}><span className="video-transition-mark"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M4 5l7 7-7 7V5Zm16 0-7 7 7 7V5Z" /></svg></span></button> })}
          </div>
          <div className={`video-lane source-audio ${project.audioMode === 'mute' ? 'muted' : ''}`}>{positions.map(({ shot, start }, index) => { const source = project.sources.find((item) => item.id === shot.sourceId); const end = positions[index + 1]?.start ?? duration; return <button key={shot.id} className={`video-clip source-audio ${selection?.id === shot.id && selection.lane === 'source' ? 'selected' : ''}`} style={{ left: timeX(start), width: Math.max(1, (index + 1 < positions.length ? beforeX(end) : timeX(end)) - timeX(start)) }} onClick={() => select('source', shot.id, shotPreviewAt(index, start))} title={source?.hasAudio ? `${source.name} 原声` : '无原声'}><i /><span>{source?.hasAudio ? source.name : '无原声'}</span></button> })}</div>
          <div className="video-lane added-audio">{!project.audioClips.length && <button className="video-empty-lane" onClick={addAudio} disabled={!!busy}><Plus size={12} />添加背景音乐</button>}{project.audioClips.map((item) => <button key={item.id} className={`video-clip added-audio ${selection?.id === item.id ? 'selected' : ''}`} style={{ left: timeX(item.start), width: Math.max(1, timeX(item.start + item.duration) - timeX(item.start)) }} onClick={() => select('audio', item.id, item.start)} title={item.name}><i /><span>{item.name}</span></button>)}</div>
          <div className="video-playhead" style={{ left: timeX(playhead) }} />
        </div></div>
      </div>
      <div className="video-timeline-foot"><span><Scissors size={14} /> {project.shots.length} 个镜头 · {Math.max(0, project.shots.length - 1)} 处衔接</span><span>点击时间尺定位 · {fmt(duration)}</span></div>
    </section>}
    {selection && <section className="video-inspector" inert={!!busy}><div className="video-inspector-title"><div><small>片段属性</small><h2>{selection.lane === 'video' ? '视频片段' : selection.lane === 'source' ? '原视频音频' : selection.lane === 'visual' ? (selectedVisual?.type === 'title' ? '动态艺术字' : '附加文字') : '附加音频'}</h2></div><button className="video-icon-button" onClick={() => setSelection(null)} title="关闭" aria-label="关闭属性编辑"><X size={16} /></button></div><div className="video-inspector-fields">{selection.lane === 'video' && selectedShot && <><div className="video-inspector-cover">{selectedSource?.thumb && <img src={selectedSource.thumb} alt="所选镜头" />}<strong>{selectedShot.role || selectedSource?.name}</strong><small>{selectedSource?.name} · {length(selectedShot).toFixed(1)} 秒</small>{selectedShot.reason && <p>{selectedShot.reason}</p>}</div><label>原片开始 <input type="number" min={0} max={selectedShot.end - 0.2} step="0.1" value={selectedShot.start} onChange={(e) => updateShot(selectedShot.id, { start: Number(e.target.value) })} /> 秒</label><label>原片结束 <input type="number" min={selectedShot.start + 0.2} max={selectedSource?.duration} step="0.1" value={selectedShot.end} onChange={(e) => updateShot(selectedShot.id, { end: Number(e.target.value) })} /> 秒</label><button className="video-button" onClick={() => moveShot(project.shots.indexOf(selectedShot), -1)} disabled={project.shots[0].id === selectedShot.id}>前移</button><button className="video-button" onClick={() => moveShot(project.shots.indexOf(selectedShot), 1)} disabled={project.shots.at(-1)?.id === selectedShot.id}>后移</button><button className="video-button danger" onClick={() => { update({ shots: project.shots.filter((s) => s.id !== selectedShot.id) }); setSelection(null) }}><Trash2 size={14} />删除</button></>}{selection.lane === 'source' && selectedShot && <><strong>{selectedSource?.name} · 原声</strong><label>片段音量 <input type="range" min="0" max="2" step="0.05" value={selectedShot.sourceVolume ?? 1} onChange={(e) => updateShot(selectedShot.id, { sourceVolume: Number(e.target.value) })} /> {Math.round((selectedShot.sourceVolume ?? 1) * 100)}%</label><button className="video-button" onClick={() => update({ audioMode: project.audioMode === 'mute' ? 'keep' : 'mute' })}>{project.audioMode === 'mute' ? '开启原声轨道' : '静音原声轨道'}</button></>}{selection.lane === 'visual' && selectedVisual && <><label className="wide">{selectedVisual.type === 'title' ? '主标题' : '文字'} <input maxLength={selectedVisual.type === 'title' ? 8 : 80} value={selectedVisual.text} onChange={(e) => updateVisual(selectedVisual.id, { text: e.target.value })} /></label>{selectedVisual.type === 'title' && <>
  <label className="wide">副标题 <input maxLength={22} value={selectedVisual.subtitle || ''} onChange={e => updateVisual(selectedVisual.id, { subtitle: e.target.value })} /></label>
  <label>艺术风格 <select aria-label="艺术风格" value={selectedVisual.style || 'poetic'} onChange={e => updateVisual(selectedVisual.id, { style: e.target.value as VideoTitleStyle })}><option value="youth">青春色块</option><option value="brush">书法写意</option><option value="poetic">疏朗诗意</option><option value="city">城市分栏</option></select></label>
  <label>画面位置 <select aria-label="画面位置" value={selectedVisual.position || 'top'} onChange={e => updateVisual(selectedVisual.id, { position: e.target.value as VideoVisualOverlay['position'] })}><option value="top">上方</option><option value="center">居中</option><option value="bottom">下方</option></select></label>
  <label>点缀颜色 <input type="color" value={selectedVisual.accent || '#e2d7b5'} onChange={e => updateVisual(selectedVisual.id, { accent: e.target.value })} /></label>
  <p className="video-title-hint">保留动态入场与退场。编辑后点击「应用修改」更新预览和导出视频。</p>
</>}<label>开始 <input type="number" min={0} max={selectedVisual.end - 0.2} step="0.1" value={selectedVisual.start} onChange={(e) => updateVisual(selectedVisual.id, { start: Number(e.target.value) })} /> 秒</label><label>结束 <input type="number" min={selectedVisual.start + 0.2} max={duration} step="0.1" value={selectedVisual.end} onChange={(e) => updateVisual(selectedVisual.id, { end: Number(e.target.value) })} /> 秒</label><button className="video-button danger" onClick={() => { update({ visualOverlays: project.visualOverlays.filter((s) => s.id !== selectedVisual.id) }); setSelection(null) }}><Trash2 size={14} />删除</button></>}{selection.lane === 'audio' && selectedAudio && <><strong>{selectedAudio.name}</strong><label>时间线起点 <input type="number" min={0} max={duration} step="0.1" value={selectedAudio.start} onChange={(e) => updateAudio(selectedAudio.id, { start: Number(e.target.value) })} /> 秒</label><label>素材起点 <input type="number" min={0} step="0.1" value={selectedAudio.trimStart} onChange={(e) => updateAudio(selectedAudio.id, { trimStart: Number(e.target.value) })} /> 秒</label><label>时长 <input type="number" min="0.2" max={duration} step="0.1" value={selectedAudio.duration} onChange={(e) => updateAudio(selectedAudio.id, { duration: Number(e.target.value) })} /> 秒</label><label>音量 <input type="range" min={0} max={1} step={0.05} value={selectedAudio.volume} onChange={(e) => updateAudio(selectedAudio.id, { volume: Number(e.target.value) })} /> {Math.round(selectedAudio.volume * 100)}%</label><button className="video-button danger" onClick={() => { update({ audioClips: project.audioClips.filter((s) => s.id !== selectedAudio.id) }); setSelection(null) }}><Trash2 size={14} />删除</button></>}</div></section>}
    {!selection && project.shots.length > 0 && <section className="video-inspector video-inspector-idle"><div className="video-inspector-title"><h2><SlidersHorizontal size={16} />工程概览</h2></div><div className="video-project-summary"><span>画幅<strong>{project.aspect === '9:16' ? '9:16 竖版' : '16:9 横版'}</strong></span><span>成片时长<strong>{fmt(duration)}</strong></span><span>素材数量<strong>{project.sources.length} 段</strong></span><span>镜头数量<strong>{project.shots.length} 个</strong></span></div><div className="video-selection-hint"><Scissors size={26} /><h3>精修每一个镜头</h3><p>选择左侧镜头或时间线片段，调整时长、文字和音量。</p></div><div className="video-shortcuts"><span>播放 / 暂停<kbd>Space</kbd></span><span>前后定位一秒<kbd>← →</kbd></span><p>调整后点击「应用修改」更新预览。</p></div></section>}
    {transitionMenu && <section className="video-transition-popover" role="dialog" aria-label="选择镜头转场" style={{ left: transitionMenu.x, top: transitionMenu.y }}><header><div><strong>选择衔接方式</strong><span>应用到这两个镜头之间</span></div><button className="video-icon-button" aria-label="关闭转场选择" onClick={() => setTransitionMenu(null)}><X size={15} /></button></header><div className="video-transition-options">{transitionOptions.map((option) => { const index = project.shots.findIndex((shot) => shot.id === transitionMenu.shotId); const active = index > 0 && transitionFor(project, index) === option.value; return <button key={option.value} className={active ? 'active' : ''} onClick={() => setShotTransition(index, option.value)}><span className={`video-transition-swatch ${option.value}`}><i /><i /></span><span><strong>{option.label}</strong><small>{option.detail}</small></span>{active && <Check size={16} />}</button> })}</div></section>}
    {busy && busy !== 'auto' && busy !== 'render' && busy !== 'polish' && <div className="video-feedback" role="status"><LoaderCircle className="spin" size={15} />{progress?.label || '正在处理…'}</div>}{error && <div className="video-feedback error" role="alert">{error}</div>}{message && <VideoToast message={message} onClose={() => setMessage('')} />}
  </div>
}
