import { useEffect, useRef, useState } from 'react'
import { Check, Clapperboard, Film, Layers3, ScanEye, Sparkles, Zap } from 'lucide-react'
import './video-processing.css'

const steps = ['整理素材', '扫描画面', '理解内容', '规划剪辑', '制作预览']
const stepFor = (phase?: string) => ({ importing: 0, selected: 0, extracting: 1, analyzing: 2, planning: 3, rendering: 4, compositing: 4, polishing: 4, done: 4 }[phase || 'importing'] ?? 0)
const seconds = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(Math.floor(n % 60)).padStart(2, '0')}`
type SourceState = { id: string; name: string; thumbnail: string; duration: number; index: number; status: 'waiting' | 'active' | 'done'; cached: boolean; frameDone: number; frameTotal: number; insight: string }

export default function VideoProcessing({ progress, history }: { progress: VideoProgress | null; history: VideoProgress[] }) {
  const [selectedFrame, setSelectedFrame] = useState('')
  const [followLive, setFollowLive] = useState(true)
  const frameStrip = useRef<HTMLDivElement>(null)
  const shotList = useRef<HTMLDivElement>(null)
  const assemblyTrack = useRef<HTMLDivElement>(null)
  const active = Math.max(stepFor(progress?.phase), ...history.map(event => stepFor(event.phase)))
  const frameMap = new Map<string, VideoProgress>()
  const finalShots = new Map<number, VideoProgressShot>()
  const draftShots = new Map<number, NonNullable<VideoProgress['shotDraft']>>()
  const sources = new Map<string, VideoProgress>()
  const rendered = new Set<number>()
  const videoMap = new Map<string, SourceState>()
  for (const event of history) {
    if (event.sourceId && event.kind === 'source-ready') videoMap.set(event.sourceId, { id: event.sourceId, name: event.sourceName || '', thumbnail: event.thumbnail || '', duration: event.sourceDuration || 0, index: event.sourceIndex || 0, status: 'waiting', cached: Boolean(event.reused), frameDone: 0, frameTotal: 0, insight: '' })
    const video = event.sourceId ? videoMap.get(event.sourceId) : undefined
    if (video) {
      if (event.kind === 'source-start') video.status = 'active'
      if (['frame-queued', 'frame-stream', 'frame-done'].includes(event.kind || '')) video.frameTotal = Math.max(video.frameTotal, event.frameCount || 0)
      if (event.kind === 'frame-done') video.frameDone = Math.max(video.frameDone, (event.frameIndex || 0) + 1)
      if (event.kind === 'cache-hit') { video.cached = true; video.status = 'done'; video.insight = event.insight || '' }
      if (event.kind === 'source-complete') { video.status = 'done'; video.cached = Boolean(event.reused) }
    }
    if (['frame-queued', 'frame-stream', 'frame-done'].includes(event.kind || '')) {
      const key = `${event.sourceId || event.sourceHash || event.sourceName}:${event.frameIndex}`
      const previous = frameMap.get(key)
      frameMap.set(key, { ...previous, ...event, thumbnail: event.thumbnail || previous?.thumbnail || '' })
    }
    if (event.kind === 'shot-stream' && event.shotIndex !== undefined && event.shotDraft) draftShots.set(event.shotIndex, event.shotDraft)
    if (event.kind === 'plan-shot' && event.shotIndex !== undefined && event.shot) finalShots.set(event.shotIndex, event.shot)
    if (event.kind === 'planning-source' && event.sourceName) sources.set(event.sourceId || event.sourceName, event)
    if (event.kind === 'render-shot' && event.shotIndex !== undefined) rendered.add(event.shotIndex)
  }
  const videos = [...videoMap.values()].sort((a, b) => a.index - b.index)
  const completedVideos = videos.filter((video) => video.status === 'done').length
  const activeVideo = videos.find((video) => video.status === 'active')
  const currentVideo = videos.find((video) => video.id === progress?.sourceId) || activeVideo || videos.at(-1)
  const frames = [...frameMap.entries()].slice(-20)
  const liveFrames = frames.filter(([, frame]) => frame.sourceId === currentVideo?.id && ['frame-stream', 'frame-done'].includes(frame.kind || ''))
  const liveFrame = progress?.kind === 'batch-start' ? frameMap.get(`${progress.sourceId}:${progress.frameIndex}`) : liveFrames.sort((a, b) => (a[1].frameIndex || 0) - (b[1].frameIndex || 0)).at(-1)?.[1]
  const recent = followLive ? liveFrame : frames.find(([key]) => key === selectedFrame)?.[1] || liveFrame
  const activeFrameKey = `${recent?.sourceId || ''}:${recent?.frameIndex ?? ''}`
  const cacheView = currentVideo?.cached && currentVideo.status === 'done' && !recent
  const streamingFrame = recent?.kind === 'frame-stream'
  const planningStream = [...history].reverse().find((event) => event.kind === 'planning-stream')?.insight
  const currentDraftSourceId = [...history].reverse().find((event) => event.kind === 'shot-stream')?.shotDraft?.sourceId
  const shotIndexes = [...(finalShots.size ? finalShots.keys() : draftShots.keys())].sort((a, b) => a - b)
  const shots: Array<[number, VideoProgressShot]> = shotIndexes.map((index) => {
    const final = finalShots.get(index)
    if (final) return [index, final]
    const draft = draftShots.get(index)!
    const source = [...sources.values()].find((item) => item.sourceId === draft.sourceId)
    return [index, { id: `draft-${index}`, sourceName: source?.sourceName || '正在匹配素材', thumbnail: source?.thumbnail || '', start: draft.start, end: draft.end, role: draft.role || '正在生成镜头名称', reason: draft.reason || '' }]
  })
  const currentShot = shots.find(([index]) => index === progress?.shotIndex)?.[1] || shots.find(([index]) => !rendered.has(index))?.[1] || shots.at(-1)?.[1]
  const isPlanning = active === 3
  const isRendering = active === 4
  const isCompositing = progress?.phase === 'compositing' || progress?.phase === 'polishing'
  const totalFrames = currentVideo?.frameTotal || progress?.frameCount || 0
  const doneFrames = [...frameMap.values()].filter((frame) => frame.kind === 'frame-done').length
  const videoTotal = Math.max(videos.length, progress?.sourceTotal || 0, 1)
  const analysisFraction = (completedVideos + (activeVideo && activeVideo.frameTotal ? Math.min(.94, activeVideo.frameDone / activeVideo.frameTotal * .94) : 0)) / videoTotal
  const progressCurrent = isRendering ? rendered.size : isPlanning ? finalShots.size : completedVideos
  const progressTotal = isRendering ? Math.max(progress?.shotTotal || 0, finalShots.size, 1) : isPlanning ? Math.max(progress?.shotTotal || 0, finalShots.size, 1) : videoTotal
  const progressPercent = isRendering || isPlanning ? progressCurrent / progressTotal * 100 : analysisFraction * 100
  useEffect(() => {
    if (!followLive || !frameStrip.current) return
    const strip = frameStrip.current
    const card = strip.querySelector<HTMLElement>('.vp-frame-card.selected')
    if (!card) return
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    if (card.offsetLeft < strip.scrollLeft) strip.scrollTo({ left: Math.max(0, card.offsetLeft - 12), behavior })
    else if (card.offsetLeft + card.offsetWidth > strip.scrollLeft + strip.clientWidth) strip.scrollTo({ left: card.offsetLeft + card.offsetWidth - strip.clientWidth + 12, behavior })
  }, [activeFrameKey, followLive])

  useEffect(() => {
    if (!isRendering || isCompositing) return
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    const list = shotList.current
    const shot = list?.querySelector<HTMLElement>('.vp-shot.cutting')
    if (list && shot) {
      const container = list.getBoundingClientRect()
      const item = shot.getBoundingClientRect()
      if (item.top < container.top || item.bottom > container.bottom) list.scrollTo({ top: list.scrollTop + item.top - container.top - 12, behavior })
    }
    const track = assemblyTrack.current
    const clip = track?.querySelector<HTMLElement>('.vp-assembly-clip.active')
    if (track && clip) {
      const container = track.getBoundingClientRect()
      const item = clip.getBoundingClientRect()
      if (item.left < container.left || item.right > container.right) track.scrollTo({ left: track.scrollLeft + item.left - container.left - 12, behavior })
    }
  }, [progress?.shotIndex, isRendering, isCompositing])

  return <section className={`vp ${isRendering ? 'is-rendering' : isPlanning ? 'is-planning' : 'is-analyzing'} ${isCompositing ? 'is-compositing' : ''}`} aria-label="自动粗剪进度" aria-busy={progress?.phase !== 'done'}>
    <header className="vp-header"><div className="vp-header-title"><span className="vp-symbol"><Sparkles size={19} /></span><div><small>宣传视频 / 自动粗剪</small><h2>{isCompositing ? '让每个镜头，连成故事。' : isRendering ? '好画面，正在成形。' : isPlanning ? '为画面找到叙事顺序。' : '读懂画面，发现精彩。'}</h2><p>{isCompositing ? '正在合成画面与声音，完成后即可预览。' : isRendering ? '按分镜逐段制作，保留每个镜头的自然节奏。' : isPlanning ? '比较内容与景别，编排开头、主体和结尾。' : '逐段理解素材，寻找清晰、有表现力的片段。'}</p></div></div><div className="vp-header-status" role="status" aria-live="polite"><span className="vp-live-dot" />{progress?.label || '正在准备素材…'}</div></header>
    <div className="vp-stepbar">{steps.map((step, index) => <div key={step} aria-current={index === active ? 'step' : undefined} className={index < active ? 'done' : index === active ? 'active' : ''}><span>{index < active ? <Check size={12} /> : String(index + 1).padStart(2, '0')}</span><b>{step}</b></div>)}</div>
    {!isPlanning && !isRendering && videos.length > 0 && <div className="vp-video-queue"><div className="vp-video-queue-head"><div><strong>视频分析进度</strong><span>逐段完成，缓存素材直接复用</span></div><b>{completedVideos} / {videos.length} 段完成</b></div><div className="vp-video-list">{videos.map((video) => <div key={video.id} className={`vp-video-item ${video.status} ${video.cached ? 'cached' : ''}`}><div className="vp-video-thumb">{video.thumbnail ? <img src={video.thumbnail} alt="" /> : <Film size={18} />}</div><div className="vp-video-copy"><strong title={video.name}>{video.name}</strong><span>{video.status === 'done' ? video.cached ? '命中缓存 · 已完成分析' : '画面分析完成' : video.status === 'active' ? video.frameTotal ? `正在分析 · ${video.frameDone}/${video.frameTotal} 帧` : '正在提取画面' : video.cached ? '等待复用缓存' : '等待分析'}</span><i><em style={{ width: `${video.status === 'done' ? 100 : video.frameTotal ? video.frameDone / video.frameTotal * 100 : 0}%` }} /></i></div><span className="vp-video-state">{video.status === 'done' ? video.cached ? <Zap size={14} /> : <Check size={14} /> : video.status === 'active' ? <span className="vp-mini-spinner" /> : String(video.index + 1).padStart(2, '0')}</span></div>)}</div></div>}

    {!isPlanning && !isRendering && <div className="vp-analysis">
      <div className="vp-frame-stage">
        <div className="vp-stage-top"><span><ScanEye size={15} /> 当前画面</span><div className="vp-stage-position"><b>{recent ? `${seconds(recent.frameAt || 0)} / ${recent.sourceName}` : currentVideo?.name || '等待画面进入'}</b>{!followLive && <button type="button" onClick={() => { setFollowLive(true); setSelectedFrame('') }}>回到实时</button>}</div></div>
        <div className="vp-frame-visual">{recent?.thumbnail ? <img key={activeFrameKey} src={recent.thumbnail} alt={`${recent.sourceName} ${seconds(recent.frameAt || 0)} 的视频画面`} /> : currentVideo?.thumbnail ? <img src={currentVideo.thumbnail} alt="当前视频素材" /> : progress?.thumbnail ? <img src={progress.thumbnail} alt="当前视频素材" /> : <div className="vp-visual-empty"><Film size={46} /><span>视频画面即将显示</span></div>}{currentVideo?.status === 'active' && <div className="vp-scan-line" />}<span className={`vp-frame-badge ${streamingFrame ? 'streaming' : ''}`}>{cacheView ? '缓存已完成分析' : streamingFrame ? '正在生成这一帧的理解' : recent?.kind === 'frame-done' ? '这一帧已完成' : '等待识别'}</span></div>
        <div className="vp-stage-foot"><span>{cacheView ? '复用上次的画面理解' : '左侧自动跟随正在分析的画面'}</span><strong>{cacheView ? '无需重复识别' : totalFrames ? `${currentVideo?.frameDone || 0} / ${totalFrames} 帧` : '准备抽帧'}</strong></div>
      </div>
      <div className="vp-insight-panel"><div className="vp-panel-label">逐帧理解 <span>{streamingFrame ? '实时生成' : recent?.frameInsight ? '已完成' : '等待模型'}</span></div>
        {cacheView ? <div className="vp-cache-insight"><span><Zap size={19} /></span><h3>这段视频已完成分析</h3><p>命中本地素材缓存，正在复用上次的逐帧理解结果。</p><blockquote>{currentVideo?.insight || '画面理解已保存，可以直接进入分镜规划。'}</blockquote></div>
          : recent?.frameInsight ? <div className={`vp-insight-content ${streamingFrame ? 'streaming' : ''}`} key={activeFrameKey}>
            <div className="vp-insight-time">{seconds(recent.frameAt || 0)} <span>{recent.sourceName}</span></div>
            <h3>{recent.frameInsight.scene || '正在识别可见场景…'}{streamingFrame && !recent.frameInsight.action && <i className="vp-type-caret" />}</h3>
            <dl><div><dt>动作</dt><dd>{recent.frameInsight.action || '等待动作描述'}{streamingFrame && recent.frameInsight.action && !recent.frameInsight.quality && <i className="vp-type-caret" />}</dd></div><div><dt>画质</dt><dd>{recent.frameInsight.quality || '等待画质判断'}{streamingFrame && recent.frameInsight.quality && !recent.frameInsight.recommendation && <i className="vp-type-caret" />}</dd></div><div><dt>剪辑建议</dt><dd>{recent.frameInsight.recommendation || '等待剪辑建议'}{streamingFrame && recent.frameInsight.recommendation && <i className="vp-type-caret" />}</dd></div></dl>
          </div> : <div className="vp-insight-wait"><span className="vp-pulse"><ScanEye size={26} /></span><h3>{progress?.phase === 'extracting' ? '正在提取真实画面' : '模型正在读取这一组画面'}</h3><p>开始输出后，左侧将跟随当前帧，右侧逐项显示画面理解。</p></div>}
        <div className="vp-insight-footer"><span>{followLive ? '当前素材' : '所选画面'}</span><strong>{recent?.sourceName || currentVideo?.name || progress?.sourceName || '准备中'}</strong></div>
      </div>
      <div className="vp-frame-strip"><div className="vp-strip-heading"><div><span className="vp-live-dot" /><strong>画面扫描记录</strong><small>点击画面，查看识别记录</small></div><b>最近 {doneFrames} 帧已识别</b></div><div className="vp-frame-list" ref={frameStrip}>{frames.length ? frames.map(([key, frame]) => <button key={key} type="button" className={`vp-frame-card ${key === activeFrameKey ? 'selected' : ''} ${frame.kind === 'frame-done' ? 'done' : frame.kind === 'frame-stream' ? 'streaming' : 'pending'}`} onClick={() => { setSelectedFrame(key); setFollowLive(false) }}><div>{frame.thumbnail && <img src={frame.thumbnail} alt="" />}<span>{frame.kind === 'frame-done' ? <Check size={11} /> : <span className="vp-mini-spinner" />}</span></div><b>{seconds(frame.frameAt || 0)}</b><small>{frame.kind === 'frame-done' ? (frame.frameInsight?.scene || '已识别') : frame.kind === 'frame-stream' ? '正在生成' : '等待识别'}</small></button>) : <div className="vp-strip-empty">正在准备逐帧扫描记录…</div>}</div></div>
    </div>}

    {(isPlanning || isRendering) && <div className="vp-editing" key={isPlanning ? 'planning' : 'rendering'}><div className="vp-editing-main"><div className="vp-section-heading"><div><small>{isPlanning ? '素材选取' : isCompositing ? '成片合成' : '镜头制作'}</small><h3>{isPlanning ? '从素材中选择有效片段' : isCompositing ? '正在拼接画面与合成声音' : '按分镜顺序裁剪画面'}</h3></div><span>{isPlanning ? `${sources.size} 段素材进入规划` : `${rendered.size} / ${Math.max(shots.length, 1)} 个镜头已剪好`}</span></div>{isPlanning ? <div className="vp-source-board">{[...sources.values()].map((source) => <div key={source.sourceName} className={`vp-source-card ${currentDraftSourceId === source.sourceId && isPlanning ? 'active' : ''}`}><div>{source.thumbnail ? <img src={source.thumbnail} alt="" /> : <Film size={24} />}</div><strong>{source.sourceName}</strong><p>{source.insight || '画面识别已完成'}</p><span>{currentDraftSourceId === source.sourceId && isPlanning ? <><span className="vp-mini-spinner" /> 正在选取镜头</> : <><Check size={12} /> 已纳入比较</>}</span></div>)}{!sources.size && <div className="vp-board-placeholder"><Layers3 size={35} /><p>正在整理已识别的画面与有效片段…</p></div>}</div> : <div className="vp-render-stage"><div className="vp-render-preview">{currentShot?.thumbnail ? <img src={currentShot.thumbnail} alt="当前剪辑镜头" /> : <Clapperboard size={45} />}<div className="vp-render-index">{isCompositing ? '正在合成成片' : `镜头 ${String((progress?.shotIndex || 0) + 1).padStart(2, '0')} / ${String(shots.length).padStart(2, '0')}`}</div></div><div className="vp-render-meta"><span>当前镜头</span><h4>{currentShot?.role || '准备剪辑'}</h4><p>{currentShot?.reason || '正在根据规划裁剪视频片段'}</p><div><span>{currentShot?.sourceName || '素材'}</span><strong>{currentShot ? `${seconds(currentShot.start)} → ${seconds(currentShot.end)}` : ''}</strong></div></div></div>}</div><div className="vp-sequence"><div className="vp-section-heading"><div><small>{isPlanning ? '叙事结构' : '制作队列'}</small><h3>分镜排序</h3></div><span>{finalShots.size ? `预计 ${seconds(shots.reduce((sum, [, shot]) => sum + Math.max(0, shot.end - shot.start), 0))}` : shots.length ? `${shots.length} 个分镜草稿生成中` : '正在规划合适的时长'}</span></div>{isPlanning && planningStream && shots.length > 0 && <div className="vp-plan-reason"><Sparkles size={13} /><span>{planningStream}</span><i className="vp-type-caret" /></div>}<div className="vp-shot-list" ref={shotList}>{shots.length ? shots.map(([index, shot]) => <div key={shot.id} className={`vp-shot ${rendered.has(index) ? 'rendered' : progress?.shotIndex === index && isRendering ? 'cutting' : isPlanning && !finalShots.has(index) ? 'draft' : ''}`}><span className="vp-shot-number">{String(index + 1).padStart(2, '0')}</span><div className="vp-shot-thumb">{shot.thumbnail && <img src={shot.thumbnail} alt="" />}</div><div className="vp-shot-copy"><strong>{shot.role || shot.sourceName}</strong><span>{shot.sourceName}{shot.end > shot.start ? ` · ${(shot.end - shot.start).toFixed(1)} 秒` : ''}</span><small>{shot.reason || '已加入分镜'}</small></div><span className="vp-shot-status">{rendered.has(index) ? <Check size={15} /> : isPlanning && !finalShots.has(index) ? <span className="vp-mini-spinner" /> : isPlanning ? <Check size={14} /> : progress?.shotIndex === index && isRendering ? <span className="vp-mini-spinner" /> : '待剪'}</span></div>) : <div className="vp-plan-pending"><div className="vp-plan-orbit"><Layers3 size={25} /><i /></div><strong>正在编排镜头顺序</strong><p>{planningStream || `已读取 ${sources.size} 段素材的画面理解，正在比较内容、质量与衔接方式。`}{planningStream && <i className="vp-type-caret" />}</p><div className="vp-plan-slots"><span><b>开头</b><i /></span><span><b>主体</b><i /></span><span><b>结尾</b><i /></span></div><small>模型返回分镜后，会在这里逐条显示</small></div>}</div></div></div>}

    {(isPlanning || isRendering) && shots.length > 0 && <div className="vp-assembly" aria-label="成片镜头序列"><div className="vp-assembly-heading"><span><Film size={14} />成片序列</span><small>{isCompositing ? '正在连接画面与声音' : isPlanning ? '分镜逐步排入时间线' : '已完成镜头依次就位'}</small></div><div className="vp-assembly-track" ref={assemblyTrack}>{shots.map(([index, shot]) => <div key={shot.id} className={`vp-assembly-clip ${rendered.has(index) ? 'ready' : ''} ${progress?.shotIndex === index && isRendering && !isCompositing ? 'active' : ''}`} style={{ flexGrow: Math.max(.5, shot.end - shot.start) }} title={`${shot.role || shot.sourceName} · ${(shot.end - shot.start).toFixed(1)} 秒`}>{shot.thumbnail && <img src={shot.thumbnail} alt="" />}<span>{String(index + 1).padStart(2, '0')}</span><b>{shot.role || shot.sourceName}</b>{rendered.has(index) && <Check size={12} />}</div>)}</div></div>}

    <footer className="vp-footer"><div><span>{isRendering ? '剪辑进度' : isPlanning ? '分镜进度' : '视频进度'}</span><strong>{progress?.label || '正在准备'}</strong></div><div role="progressbar" aria-label="当前阶段进度" aria-valuemin={0} aria-valuemax={100} aria-valuenow={isCompositing || (isPlanning && !finalShots.size) ? undefined : Math.round(progressPercent)} className={`vp-progress-track ${(isPlanning && !finalShots.size) || isCompositing ? 'indeterminate' : ''}`}><span style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }} /></div><b>{isCompositing ? '正在合成预览' : isPlanning && !finalShots.size ? '正在生成分镜' : `${Math.min(progressCurrent, progressTotal)} / ${progressTotal} ${!isPlanning && !isRendering ? '段视频' : isPlanning ? '个镜头' : '个镜头'}`}</b></footer>
  </section>
}
